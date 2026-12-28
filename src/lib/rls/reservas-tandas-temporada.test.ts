import { randomUUID } from "node:crypto"
import { readFile } from "node:fs/promises"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { createTestDb, seedIdentities, SANTIAGO, EXTRANO, type TestDb } from "./harness"
import type { SeasonPanel } from "../reservas-inbox"

let db: TestDb
const secret = "CAMBIAR_ESTE_SECRETO"
let sequence = 0

beforeAll(async () => {
  db = await createTestDb(); await seedIdentities(db)
  // Mes fijo (enero): la prueba no depende de cuándo se corre.
  await db.admin("create or replace function public.reservas_season_month() returns int language sql stable as $$ select 1 $$")
}, 120_000)
afterAll(async () => { await db?.close() })

async function prospect(phone: string, blocked = false) {
  const row = sequence++
  const [result] = await db.admin<{ v: { prospect_id: string; lead_id: string } }>("select public.ingest_reservas_prospect($1,$2::jsonb) v",
    [secret, JSON.stringify({ sheet_id: "tandas", sheet_lead_id: `row-${row}`, sheet_url: "https://docs.google.com/spreadsheets/d/tandas/edit", empresa: `Posada ${row}`, phone_e164: phone, do_not_contact: blocked })])
  // Orden de carga explícito: cada uno es posterior al anterior.
  await db.admin("update public.reservas_prospects set created_at=timestamptz '2026-10-01'+$2*interval '1 minute' where id=$1", [result.v.prospect_id, row])
  expect(result.v.prospect_id).toBeTruthy()
  return { id: result.v.prospect_id, lead: result.v.lead_id, phone }
}
async function prepare(count = 5) {
  const [row] = await db.as<{ v: { ok: boolean; batch_id: string; send_mode: string; error?: string } }>(SANTIAGO, "select public.prepare_reservas_first_contact_batch($1) v", [count])
  return row.v
}
async function chosen(batch: string) {
  return (await db.admin<{ prospect_id: string }>("select prospect_id from public.reservas_first_contact_items where batch_id=$1 order by planned_at", [batch])).map(i => i.prospect_id)
}
async function panel() {
  return (await db.as<{ v: SeasonPanel }>(SANTIAGO, "select public.get_reservas_season_panel() v"))[0].v
}
const available = (data: SeasonPanel) => data.seasons.reduce((sum, item) => sum + item.available, 0)
async function eligible() {
  return (await db.as<{ v: { eligible: number } }>(SANTIAGO, "select public.get_reservas_first_contact_batches() v"))[0].v.eligible
}

describe("season-first batches", () => {
  let low: string, unknown: string, landline: string, high: string[]

  it("picks high season first, then mobiles, then the oldest", async () => {
    // Cargados en el orden inverso al esperado.
    low = (await prospect("+5493773400001")).id
    unknown = (await prospect("+5491144000001")).id
    const shoulder = (await prospect("+5493874400001")).id
    landline = (await prospect("+542254400001")).id
    high = [(await prospect("+5492254400002")).id, (await prospect("+5492255400003")).id]
    const seasons = await db.admin<{ prospect_id: string; season: string }>("select prospect_id,season from public.reservas_prospect_season")
    expect(Object.fromEntries(seasons.map(s => [s.prospect_id, s.season]))).toEqual({
      [low]: "baja", [unknown]: "sin_zona", [shoulder]: "media", [landline]: "alta", [high[0]]: "alta", [high[1]]: "alta" })

    const expected = [...high, landline, shoulder, unknown]
    expect((await panel()).next.map(n => n.prospect_id)).toEqual([...expected, low])
    const batch = await prepare()
    expect(batch).toMatchObject({ ok: true, send_mode: "manual" })
    expect(await chosen(batch.batch_id)).toEqual(expected)
  })

  it("counts as available only what can still enter a batch", async () => {
    expect((await panel()).next.map(n => n.prospect_id)).toEqual([low])
    expect(available(await panel())).toBe(await eligible())
    // Frenar la tanda omite los pendientes: vuelven a estar disponibles.
    await db.as(SANTIAGO, "select public.cancel_reservas_first_contact_batch(id) from public.reservas_first_contact_batches where status='approved'")
    expect(available(await panel())).toBe(6)
    expect(await eligible()).toBe(6)
  })

  it("never picks contacted, excluded, suppressed or duplicated phones, even in high season", async () => {
    const contacted = await prospect("+5492254400010"), excluded = await prospect("+5492254400011")
    const suppressed = await prospect("+5492254400012", true), twins = [await prospect("+5492254400013"), await prospect("+5492254400014")]
    // El alta rechaza un teléfono repetido; puede aparecer si se corrige después.
    await db.admin("update public.reservas_prospects set phone_e164=$2 where id=$1", [twins[1].id, twins[0].phone])
    expect(await db.admin("select id from public.reservas_prospects where phone_e164=$1", [twins[0].phone])).toHaveLength(2)
    const [account] = await db.admin<{ id: string }>("insert into public.social_accounts(zernio_account_id,platform) values('tandas-wa','whatsapp') returning id")
    await db.admin("insert into public.social_conversations(zernio_conversation_id,social_account_id,platform,lead_id) values($1,$2,'whatsapp',$3)", [randomUUID(), account.id, contacted.lead])
    await db.admin("select public.sync_reservas_first_contact_exclusions($1,$2::jsonb)", [secret, JSON.stringify([{ phone_e164: excluded.phone, reason: "historial" }])])
    const blocked = [contacted, excluded, suppressed, ...twins].map(p => p.id)

    const data = await panel()
    for (const id of blocked) expect(data.next.map(n => n.prospect_id)).not.toContain(id)
    expect(available(data)).toBe(await eligible())
    const batch = await prepare()
    expect(batch.ok).toBe(true)
    const picked = await chosen(batch.batch_id)
    expect(picked.slice(0, 3)).toEqual([...high, landline])
    for (const id of blocked) expect(picked).not.toContain(id)
  })

  it("keeps the eligibility helper private and the functions closed to outsiders", async () => {
    expect(await db.tryAs(SANTIAGO, "select public.reservas_first_contact_eligible($1)", [low])).toMatchObject({ code: "42501" })
    for (const sql of ["select public.get_reservas_season_panel()", "select public.prepare_reservas_first_contact_batch(5)"]) {
      expect(await db.tryAs(EXTRANO, sql)).toMatchObject({ code: "42501" })
      expect(await db.tryAs(null, sql)).toMatchObject({ code: "42501" })
    }
  })

  it("changes nothing but the selection with respect to the manual-send version", async () => {
    const body = async (file: string) => {
      const sql = (await readFile(`supabase/migrations/${file}`, "utf8")).replaceAll("\r\n", "\n")
      const start = sql.search(/create (or replace )?function public\.prepare_reservas_first_contact_batch/)
      return sql.slice(start, sql.indexOf("\n$$;", start)).split("\n").slice(1)
    }
    const before = await body("20261124010000_reservas_first_contact_manual_send.sql")
    const after = await body("20261228020000_reservas_tandas_temporada.sql")
    expect(after.filter(line => !before.includes(line)).map(line => line.trim())).toEqual([
      "join public.reservas_prospect_season s on s.prospect_id = p.id",
      "order by s.season_rank, s.is_mobile desc, p.created_at, p.id"])
    expect(before.filter(line => !after.includes(line)).map(line => line.trim())).toEqual(["order by p.created_at, p.id"])
  })
})
