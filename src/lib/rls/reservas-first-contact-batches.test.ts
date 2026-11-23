import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { createTestDb, seedIdentities, SANTIAGO, EXTRANO, type TestDb } from "./harness"

let db: TestDb
const secret = "CAMBIAR_ESTE_SECRETO" // Local fixture only.
const sheet = "synthetic-sheet"
const copy = (name: string) => `Hola, ¿cómo estás?\n\nSoy Santiago, del equipo de Operon. Ayudamos a alojamientos y cabañas a ordenar las consultas que reciben y convertir más de ellas en reservas directas.\n\nEstuve mirando ${name} y preparé una demo breve con una idea concreta para ustedes.\n\n¿Te la paso?`

beforeAll(async () => { db = await createTestDb(); await seedIdentities(db) }, 120_000)
afterAll(async () => { await db?.close() })

async function prospect(row: number, blocked = false) {
  const phone = `+5491155${String(row).padStart(6, "0")}`
  const [result] = await db.admin<{ value: { prospect_id: string; lead_id: string } }>(
    "select public.ingest_reservas_prospect($1,$2::jsonb) as value",
    [secret, JSON.stringify({ sheet_id: sheet, sheet_lead_id: `row-${row}`, sheet_url: `https://docs.google.com/spreadsheets/d/${sheet}/edit`, empresa: `Posada ${row}`, phone_e164: phone, do_not_contact: blocked })])
  expect(result.value.prospect_id).toBeTruthy()
  return { id: result.value.prospect_id, leadId: result.value.lead_id, phone }
}
async function call(user: string | null, name: string, args: unknown[] = []) {
  const params = args.map((_, index) => `$${index + 1}`).join(",")
  const [row] = await db.as<{ value: Record<string, unknown> }>(user, `select public.${name}(${params}) as value`, args)
  return row.value
}
async function admin(name: string, args: unknown[] = []) {
  const params = args.map((_, index) => `$${index + 1}`).join(",")
  const [row] = await db.admin<{ value: Record<string, unknown> }>(`select public.${name}(${params}) as value`, args)
  return row.value
}
// Fix the batch clock inside Argentina's day so the test never depends on the real time.
async function atArgentina(time: string, day = "2026-10-16") {
  await db.admin(`create or replace function public.reservas_clock() returns timestamptz language sql stable as $$ select (date '${day}' + time '${time}') at time zone 'America/Argentina/Buenos_Aires' $$`)
}

describe("first-contact batches", () => {
  it("rejects invalid sizes and outsiders", async () => {
    for (const size of [0, 4, 6, 21, null]) expect(await call(SANTIAGO, "prepare_reservas_first_contact_batch", [size])).toMatchObject({ ok: false, error: "invalid_size" })
    expect(await db.tryAs(EXTRANO, "select public.prepare_reservas_first_contact_batch(5)")).not.toBeNull()
  })

  it("skips contacted, excluded and suppressed prospects", async () => {
    for (let row = 1; row <= 7; row++) await prospect(row)
    await prospect(8, true)
    const excluded = await prospect(9)
    const contacted = await prospect(10)
    expect(await admin("sync_reservas_first_contact_exclusions", [secret, JSON.stringify([{ phone_e164: excluded.phone, reason: "historial" }, { phone_e164: "malo" }])])).toMatchObject({ ok: true, upserted: 1 })
    expect(await admin("sync_reservas_first_contact_exclusions", ["incorrecto", "[]"])).toMatchObject({ ok: false, error: "unauthorized" })
    const [account] = await db.admin<{ id: string }>("insert into public.social_accounts(zernio_account_id,platform,username) values ('wa_batch','whatsapp','operon') returning id")
    await db.admin("insert into public.social_conversations(zernio_conversation_id,social_account_id,platform,lead_id) values ('wa_batch_chat',$1,'whatsapp',$2::uuid)", [account.id, contacted.leadId])
    const overview = await call(SANTIAGO, "get_reservas_first_contact_batches") as { eligible: number }
    expect(overview.eligible).toBe(7)
  })

  it("prepares an exact-copy preview spaced inside today's window, without sending", async () => {
    await atArgentina("09:00")
    const created = await call(SANTIAGO, "prepare_reservas_first_contact_batch", [5, "scheduled"])
    expect(created).toMatchObject({ ok: true, count: 5, status: "preview" })
    const items = await db.admin<{ accommodation_name: string; message_body: string; planned_at: string; status: string }>(
      "select accommodation_name,message_body,planned_at::text,status from public.reservas_first_contact_items where batch_id=$1::uuid order by planned_at", [created.batch_id])
    expect(items).toHaveLength(5)
    for (const item of items) { expect(item.message_body).toBe(copy(item.accommodation_name)); expect(item.status).toBe("pending") }
    for (let i = 1; i < items.length; i++) expect(Date.parse(items[i].planned_at) - Date.parse(items[i - 1].planned_at)).toBe(12 * 60_000)
    expect(await call(SANTIAGO, "prepare_reservas_first_contact_batch", [5, "scheduled"])).toMatchObject({ ok: false, error: "daily_batch_exists" })
    await atArgentina("12:00")
    expect(await admin("claim_reservas_first_contact", [secret])).toMatchObject({ ok: true, item: null })
  })

  it("dispatches one at a time after approval and never resends an unresolved send", async () => {
    await atArgentina("10:05")
    const [{ id }] = await db.admin<{ id: string }>("select id from public.reservas_first_contact_batches where status='preview'")
    expect(await call(SANTIAGO, "approve_reservas_first_contact_batch", [id])).toMatchObject({ ok: true, status: "approved" })
    expect(await admin("claim_reservas_first_contact", ["incorrecto"])).toMatchObject({ ok: false, error: "unauthorized" })
    const first = await admin("claim_reservas_first_contact", [secret]) as { item: { id: string; phone_e164: string; message: string } }
    expect(first.item.message).toContain("Estuve mirando Posada")
    await atArgentina("10:40")
    expect(await admin("claim_reservas_first_contact", [secret])).toMatchObject({ item: null, reason: "previous_send_unresolved" })
    expect(await admin("complete_reservas_first_contact", [secret, first.item.id, "sent", null, null])).toMatchObject({ ok: false, error: "invalid_status" })
    expect(await admin("complete_reservas_first_contact", [secret, first.item.id, "sent", "EVO-1", null])).toMatchObject({ ok: true })
    expect(await db.admin("select 1 from public.reservas_first_contact_exclusions where phone_e164=$1", [first.item.phone_e164])).toHaveLength(1)
    const second = await admin("claim_reservas_first_contact", [secret]) as { item: { id: string } }
    expect(second.item.id).not.toBe(first.item.id)
    expect(await admin("complete_reservas_first_contact", [secret, second.item.id, "failed", null, "http 400"])).toMatchObject({ ok: true })
  })

  it("does not send outside hours and stops on cancel", async () => {
    await atArgentina("21:00")
    expect(await admin("claim_reservas_first_contact", [secret])).toMatchObject({ item: null, reason: "outside_window" })
    const [{ id }] = await db.admin<{ id: string }>("select id from public.reservas_first_contact_batches where status='approved'")
    expect(await call(SANTIAGO, "cancel_reservas_first_contact_batch", [id])).toMatchObject({ ok: true })
    await atArgentina("10:50")
    expect(await admin("claim_reservas_first_contact", [secret])).toMatchObject({ item: null })
    const states = await db.admin<{ status: string; n: number }>("select status, count(*)::int n from public.reservas_first_contact_items group by status order by status")
    expect(states).toEqual([{ status: "failed", n: 1 }, { status: "sent", n: 1 }, { status: "skipped", n: 3 }])
  })
})

describe("manual first-contact sending from the CRM", () => {
  const day = "2026-10-17"
  let batchId = ""
  let items: { id: string; prospect_id: string; phone: string }[] = []

  it("prepares a manual batch that is ready without approval and invisible to the VPS dispatcher", async () => {
    await atArgentina("09:00", day)
    const created = await call(SANTIAGO, "prepare_reservas_first_contact_batch", [5])
    expect(created).toMatchObject({ ok: true, count: 5, send_mode: "manual", status: "approved" })
    batchId = String(created.batch_id)
    items = await db.admin<{ id: string; prospect_id: string; phone: string }>(
      "select id, prospect_id, phone_e164_snapshot phone from public.reservas_first_contact_items where batch_id=$1::uuid order by planned_at", [batchId])
    expect(items).toHaveLength(5)
    await atArgentina("10:00", day)
    expect(await admin("claim_reservas_first_contact", [secret])).toMatchObject({ ok: true, item: null })
    await atArgentina("13:00", day)
    expect(await admin("claim_reservas_first_contact", [secret])).toMatchObject({ ok: true, item: null, expired: 0 })
    const pending = await db.admin("select 1 from public.reservas_first_contact_items where batch_id=$1::uuid and status='pending'", [batchId])
    expect(pending).toHaveLength(5)
  })

  it("lets members edit a pending draft and blocks outsiders", async () => {
    expect(await call(SANTIAGO, "update_reservas_first_contact_draft", [items[0].id, "   "])).toMatchObject({ ok: false, error: "invalid_body" })
    expect(await call(SANTIAGO, "update_reservas_first_contact_draft", [items[0].id, "Hola, mensaje editado"])).toMatchObject({ ok: true })
    expect(await db.tryAs(EXTRANO, "select public.update_reservas_first_contact_draft($1::uuid, 'x')", [items[0].id])).not.toBeNull()
    expect(await db.tryAs(EXTRANO, "select public.claim_reservas_first_contact_manual($1::uuid)", [items[0].id])).not.toBeNull()
  })

  it("sends one at a time, inside hours, never two in flight", async () => {
    await atArgentina("09:00", day)
    expect(await call(SANTIAGO, "claim_reservas_first_contact_manual", [items[0].id])).toMatchObject({ ok: false, error: "outside_window" })
    await atArgentina("10:00", day)
    const first = await call(SANTIAGO, "claim_reservas_first_contact_manual", [items[0].id]) as { ok: boolean; item: { message: string; phone_e164: string } }
    expect(first).toMatchObject({ ok: true, item: { message: "Hola, mensaje editado", phone_e164: items[0].phone } })
    expect(await call(SANTIAGO, "claim_reservas_first_contact_manual", [items[1].id])).toMatchObject({ ok: false, error: "previous_send_unresolved" })
    expect(await admin("claim_reservas_first_contact", [secret])).toMatchObject({ item: null, reason: "previous_send_unresolved" })
    expect(await admin("complete_reservas_first_contact", [secret, items[0].id, "sent", "EVO-X", null])).toMatchObject({ ok: false, error: "not_sending" })
    expect(await call(SANTIAGO, "complete_reservas_first_contact_manual", [items[0].id, "sent", "EVO-M1", null])).toMatchObject({ ok: true })
    expect(await db.admin("select 1 from public.reservas_first_contact_exclusions where phone_e164=$1", [items[0].phone])).toHaveLength(1)
    expect(await call(SANTIAGO, "update_reservas_first_contact_draft", [items[0].id, "tarde"])).toMatchObject({ ok: false, error: "not_editable" })
    expect(await call(SANTIAGO, "claim_reservas_first_contact_manual", [items[0].id])).toMatchObject({ ok: false, error: "not_pending" })
  })

  it("enforces two minutes between sends and accepts a hand-confirmed send", async () => {
    await atArgentina("10:01", day)
    expect(await call(SANTIAGO, "claim_reservas_first_contact_manual", [items[1].id])).toMatchObject({ ok: false, error: "too_soon", wait_seconds: 60 })
    await atArgentina("10:02", day)
    expect(await call(SANTIAGO, "claim_reservas_first_contact_manual", [items[1].id])).toMatchObject({ ok: true })
    expect(await call(SANTIAGO, "complete_reservas_first_contact_manual", [items[1].id, "skipped", null, null])).toMatchObject({ ok: false, error: "invalid_status" })
    expect(await call(SANTIAGO, "complete_reservas_first_contact_manual", [items[1].id, "sent", null, "confirmado_a_mano"])).toMatchObject({ ok: true })
    const [row] = await db.admin<{ sent_by: string; provider_message_id: string | null }>("select sent_by, provider_message_id from public.reservas_first_contact_items where id=$1::uuid", [items[1].id])
    expect(row).toEqual({ sent_by: SANTIAGO, provider_message_id: null })
    const ledger = await call(SANTIAGO, "get_reservas_first_contact_batches") as { next_send_at: string; sending: boolean; batches: { id: string; send_mode: string; items: { phone_e164: string }[] }[] }
    expect(Date.parse(ledger.next_send_at)).toBe(Date.parse(`${day}T13:04:00Z`))
    expect(ledger.sending).toBe(false)
    const batch = ledger.batches.find(b => b.id === batchId)!
    expect(batch.send_mode).toBe("manual")
    expect(batch.items[0].phone_e164).toBe(items[0].phone)
  })

  it("skips a prospect that became ineligible and stops the rest on cancel", async () => {
    await db.admin("update public.reservas_prospects set do_not_contact = true where id=$1::uuid", [items[2].prospect_id])
    await atArgentina("10:05", day)
    expect(await call(SANTIAGO, "claim_reservas_first_contact_manual", [items[2].id])).toMatchObject({ ok: false, error: "no_longer_eligible" })
    expect(await call(SANTIAGO, "cancel_reservas_first_contact_batch", [batchId])).toMatchObject({ ok: true, skipped: 2 })
    expect(await call(SANTIAGO, "claim_reservas_first_contact_manual", [items[3].id])).toMatchObject({ ok: false, error: "batch_not_sendable" })
    const states = await db.admin<{ status: string; n: number }>("select status, count(*)::int n from public.reservas_first_contact_items where batch_id=$1::uuid group by status order by status", [batchId])
    expect(states).toEqual([{ status: "sent", n: 2 }, { status: "skipped", n: 3 }])
  })
})
