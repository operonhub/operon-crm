import { randomUUID } from "node:crypto"
import { readFile } from "node:fs/promises"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { createTestDb, seedIdentities, SANTIAGO, EXTRANO, type TestDb } from "./harness"
import type { ReviewInbox, SeasonPanel } from "../reservas-inbox"

let db: TestDb
let account: string
const secret = "CAMBIAR_ESTE_SECRETO"
let sequence = 0

beforeAll(async () => {
  db = await createTestDb(); await seedIdentities(db)
  const [row] = await db.admin<{ id: string }>("insert into public.social_accounts(zernio_account_id,platform) values('season-wa','whatsapp') returning id")
  account = row.id
}, 120_000)
afterAll(async () => { await db?.close() })

async function prospect(phone: string, name = "Cabañas de prueba") {
  const [row] = await db.admin<{ v: { ok: boolean; prospect_id: string; lead_id: string } }>("select public.ingest_reservas_prospect($1,$2::jsonb) v",
    [secret, JSON.stringify({ sheet_id: "season", sheet_lead_id: `row-${sequence++}`, sheet_url: "https://docs.google.com/spreadsheets/d/season/edit", empresa: name, phone_e164: phone, do_not_contact: false })])
  expect(row.v.ok).toBe(true)
  return { id: row.v.prospect_id, lead: row.v.lead_id }
}
async function place(id: string, locality: string, province?: string, token = secret) {
  const [row] = await db.as<{ v: { ok: boolean; error?: string; destination_id?: string | null } }>(null,
    "select public.set_reservas_prospect_place($1,$2,$3,$4) v", [token, id, locality, province ?? null])
  return row.v
}
async function chat(lead: string) {
  const [c] = await db.admin<{ id: string }>("insert into public.social_conversations(zernio_conversation_id,social_account_id,platform,lead_id) values($1,$2,'whatsapp',$3) returning id", [randomUUID(), account, lead])
  await db.admin("insert into public.social_messages(conversation_id,direction,body,sent_at) values($1,'outbound','Hola',now()-interval '2 hours'),($1,'inbound','¿Cuánto sale?',now()-interval '1 hour')", [c.id])
  return c.id
}
async function draft(prospectId: string, action = "draft_message", ago = "0 minutes") {
  const id = randomUUID()
  await db.admin(`insert into public.reservas_agent_runs(id,prospect_id,status,context_version,result,created_at)
    values($1,$2,'review',public.reservas_agent_context($2)->>'context_version',$3::jsonb,now()-$4::interval)`,
    [id, prospectId, JSON.stringify({ intent: "question", action, reason: "Prueba", confidence: .8, draft: "Borrador" }), ago])
  return id
}
async function inbox(bucket: string) {
  const [row] = await db.as<{ v: ReviewInbox }>(SANTIAGO, "select public.get_reservas_review_inbox($1) v", [bucket])
  return row.v
}

describe("destination and season", () => {
  it("keeps the database catalogue identical to the one the prospector uses", async () => {
    const file = JSON.parse(await readFile("scripts/prospeccion/destinos.json", "utf8"))
    const rows = await db.admin(`select id,name nombre,province provincia,region,peak_months meses_alta,shoulder_months meses_media,
      area_codes codigos_area,localities localidades,needs_province exige_provincia from public.reservas_destinations order by sort_order`)
    expect(rows).toEqual(file)
  })
  it("estimates from the phone, and prefers the locality once it is known", async () => {
    const p = await prospect("+5492255400001")
    const read = async () => (await db.admin<{ destination_id: string | null; destination_source: string | null }>("select destination_id,destination_source from public.reservas_prospects where id=$1", [p.id]))[0]
    expect(await read()).toEqual({ destination_id: "villa-gesell", destination_source: "telefono" })
    expect(await place(p.id, "CARILO", "Provincia de Buenos Aires")).toMatchObject({ ok: true, destination_id: "pinamar" })
    expect(await read()).toEqual({ destination_id: "pinamar", destination_source: "localidad" })
    // Una localidad fuera del catálogo no se reemplaza por la zona del teléfono.
    expect(await place(p.id, "Olavarría")).toMatchObject({ ok: true, destination_id: null })
    expect(await place(p.id, "Pinamar", undefined, "otro")).toEqual({ ok: false, error: "unauthorized" })
  })
  it("does not confuse towns that share a name", async () => {
    const amba = await prospect("+5491144000001"), sanLuis = await prospect("+5492656400001")
    expect((await place(amba.id, "Merlo")).destination_id).toBeNull()
    expect((await place(amba.id, "Merlo", "Buenos Aires")).destination_id).toBeNull()
    expect((await place(amba.id, "Merlo", "San Luis")).destination_id).toBe("merlo")
    expect((await place(sanLuis.id, "Merlo")).destination_id).toBe("merlo")
  })
  it("never touches updated_at, which would invalidate pending drafts", async () => {
    const p = await prospect("+5492254400009")
    const read = async () => (await db.admin<{ v: string }>("select public.reservas_agent_context($1)->>'context_version' v", [p.id]))[0].v
    const before = await read()
    await place(p.id, "Pinamar")
    expect(await read()).toBe(before)
  })
  it("ranks January destinations first and unknown zones before low season", async () => {
    const rows = await db.admin<{ id: string; s: string }>("select id,public.reservas_season(peak_months,shoulder_months,1) s from public.reservas_destinations")
    const season = Object.fromEntries(rows.map(r => [r.id, r.s]))
    expect(season).toMatchObject({ pinamar: "alta", bariloche: "alta", salta: "media", ibera: "baja" })
    const [rank] = await db.admin<{ r: number[] }>("select array(select public.reservas_season_rank(s) from unnest(array['alta','media','sin_zona','baja']) s) r")
    expect(rank.r).toEqual([0, 1, 2, 3])
  })
  it("lists only never-contacted prospects as next, ordered by season", async () => {
    const contacted = await prospect("+5492257400001"); await chat(contacted.lead)
    const [row] = await db.as<{ v: SeasonPanel }>(SANTIAGO, "select public.get_reservas_season_panel() v")
    expect(row.v.destinations).toHaveLength(46)
    expect(row.v.next.map(n => n.prospect_id)).not.toContain(contacted.id)
    const order = ["alta", "media", "sin_zona", "baja"], ranks = row.v.next.map(n => order.indexOf(n.season))
    expect(ranks).toEqual([...ranks].sort((a, b) => a - b))
    expect(row.v.destinations.find(d => d.id === "san-bernardo")).toMatchObject({ total: 1, available: 0, contacted: 1, responded: 1 })
  })
})

describe("review inbox", () => {
  it("shows one entry per property, counts older drafts and flags stale ones", async () => {
    const p = await prospect("+5492262400001", "Hostería Uno"), conversation = await chat(p.lead)
    await draft(p.id, "draft_message", "30 minutes")
    const latest = await draft(p.id)
    const mine = async (bucket: string) => (await inbox(bucket)).items.filter(i => i.prospect_id === p.id)
    const [item, ...rest] = await mine("approve")
    expect(rest).toEqual([])
    expect(item).toMatchObject({ name: "Hostería Uno", conversation_id: conversation, older_pending: 1, stale: false, run: { id: latest } })
    expect(item.messages.map(m => m.body)).toEqual(["Hola", "¿Cuánto sale?"])
    await db.admin("insert into public.social_messages(conversation_id,direction,body) values($1,'inbound','¿Siguen ahí?')", [conversation])
    expect(await mine("approve")).toEqual([])
    expect((await mine("attention"))[0]).toMatchObject({ stale: true })
    // El aviso coincide con lo que respondería la aprobación.
    const [review] = await db.as<{ v: { ok: boolean; error: string } }>(SANTIAGO, "select public.review_reservas_agent($1,'approved','Texto') v", [latest])
    expect(review.v).toEqual({ ok: false, error: "stale_or_blocked" })
  })
  it("moves resolved work out of the way and separates what needs a person", async () => {
    const human = await prospect("+5492262400002"); await chat(human.lead); const run = await draft(human.id, "request_human")
    expect((await inbox("attention")).items.map(i => i.run.id)).toContain(run)
    await db.as(SANTIAGO, "select public.review_reservas_agent($1,'rejected','')", [run])
    expect((await inbox("attention")).items.map(i => i.run.id)).not.toContain(run)
    expect((await inbox("done")).items.map(i => i.run.id)).toContain(run)
  })
  it("does not hide old pending drafts behind a recent-only cut", async () => {
    const ids: string[] = []
    for (let i = 0; i < 25; i++) { const p = await prospect(`+54922624100${String(i).padStart(2, "0")}`); ids.push(await draft(p.id, "draft_message", `${i} hours`)) }
    const data = await inbox("approve")
    expect(data.items.map(i => i.run.id)).toEqual(expect.arrayContaining(ids))
    const [summary] = await db.as<{ v: ReviewInbox["counts"] }>(SANTIAGO, "select public.get_reservas_review_summary() v")
    expect(summary.v).toEqual(data.counts)
  })
  it("is closed to outsiders and keeps the helper private", async () => {
    for (const sql of ["select public.get_reservas_review_inbox('approve')", "select public.get_reservas_review_summary()", "select public.get_reservas_season_panel()"]) {
      expect(await db.tryAs(EXTRANO, sql)).toMatchObject({ code: "42501" })
      expect(await db.tryAs(null, sql)).toMatchObject({ code: "42501" })
    }
    expect(await db.tryAs(SANTIAGO, "select * from public.reservas_review_latest()")).toMatchObject({ code: "42501" })
  })
})
