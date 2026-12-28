import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { prepareReservasWithAgent, recordReservasMilestone } from "./actions"

const mocks = vi.hoisted(() => ({ requireMember: vi.fn(), rpc: vi.fn(), revalidate: vi.fn() }))
vi.mock("@/lib/auth", () => ({ requireMember: mocks.requireMember, authorizationMessage: () => "No autorizado" }))
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidate }))

beforeEach(() => {
  mocks.rpc.mockReset().mockResolvedValue({ data: { ok: true }, error: null })
  mocks.requireMember.mockReset().mockResolvedValue({ supabase: { rpc: mocks.rpc } })
  mocks.revalidate.mockReset()
})
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals() })
function form(type = "meeting_scheduled") {
  const f = new FormData()
  f.set("prospect_id", "a0000000-0000-0000-0000-000000000001")
  f.set("event_id", "a0000000-0000-0000-0000-000000000002")
  f.set("event_type", type)
  f.set("occurred_at", "2026-10-01T17:30")
  f.set("scheduled_for", "2026-10-02T17:30")
  return f
}
describe("Pilot preflight before CRM work", () => {
  it("blocks another sender before creating a run or invoking n8n", async () => {
    vi.stubEnv("RESERVAS_AGENT_READY", "true")
    vi.stubEnv("RESERVAS_JORDAN_PILOT_MODE", "true")
    vi.stubEnv("RESERVAS_HERMES_API_URL", "https://pilot.example.invalid:10000/jordan")
    vi.stubEnv("RESERVAS_HERMES_API_KEY", "fixture-token-not-real")
    vi.stubEnv("N8N_INGEST_SECRET", "fixture-ingest-secret")
    mocks.rpc.mockResolvedValueOnce({ data: { ok: true, phone_e164: "+5491100000000", do_not_contact: false }, error: null })
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: { code: "sender_not_allowed" } }), { status: 403 }))
    vi.stubGlobal("fetch", fetchMock)
    const f = new FormData(); f.set("prospect_id", "a0000000-0000-0000-0000-000000000001"); f.set("request_id", "a0000000-0000-0000-0000-000000000002")
    expect(await prepareReservasWithAgent(f)).toHaveProperty("error")
    expect(mocks.rpc).toHaveBeenCalledWith("get_reservas_contact_state", { p_secret: expect.any(String), p_prospect_id: "a0000000-0000-0000-0000-000000000001" })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(mocks.rpc).not.toHaveBeenCalledWith("request_reservas_agent", expect.anything())
  })
})

describe("Manual Reservas milestones", () => {
  it("authorizes the user before writing", async () => {
    mocks.requireMember.mockRejectedValue(new Error("not a member"))
    expect(await recordReservasMilestone(form())).toEqual({ error: "No autorizado" })
    expect(mocks.rpc).not.toHaveBeenCalled()
  })
  it("converts confirmed Argentina dates and delegates the actor to SQL", async () => {
    expect(await recordReservasMilestone(form())).toEqual({ ok: true })
    expect(mocks.rpc).toHaveBeenCalledWith("record_reservas_event", {
      p_payload: { prospect_id: "a0000000-0000-0000-0000-000000000001", event_id: "a0000000-0000-0000-0000-000000000002",
        event_type: "meeting_scheduled", occurred_at: "2026-10-01T20:30:00.000Z",
        details: { scheduled_for: "2026-10-02T20:30:00.000Z", timezone: "America/Argentina/Buenos_Aires" } },
    })
  })
  it("requires a reason to clear suppression and rejects invalid local dates", async () => {
    expect(await recordReservasMilestone(form("unsuppressed"))).toHaveProperty("error")
    const invalid = form()
    invalid.set("occurred_at", "2026-02-31T20:00")
    expect(await recordReservasMilestone(invalid)).toHaveProperty("error")
    expect(mocks.rpc).not.toHaveBeenCalled()
  })
  it("reports a rejected write and only refreshes successful writes", async () => {
    mocks.rpc.mockResolvedValue({ data: { ok: false }, error: null })
    expect(await recordReservasMilestone(form())).toHaveProperty("error")
    expect(mocks.revalidate).not.toHaveBeenCalled()
  })
})

describe("Pilot chat linking", () => {
  it("never links when the number is not the authorized pilot number", async () => {
    vi.stubEnv("RESERVAS_JORDAN_PILOT_MODE", "true")
    vi.stubEnv("RESERVAS_HERMES_API_URL", "https://pilot.example.invalid:10000/jordan")
    vi.stubEnv("RESERVAS_HERMES_API_KEY", "fixture-token-not-real")
    vi.stubEnv("N8N_INGEST_SECRET", "fixture-ingest-secret")
    mocks.rpc.mockResolvedValueOnce({ data: { ok: true, phone_e164: "+549****0000", do_not_contact: false }, error: null })
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 403 })))
    const { linkPilotConversation } = await import("./actions")
    const f = new FormData(); f.set("prospect_id", "a0000000-0000-0000-0000-000000000001")
    expect(await linkPilotConversation(f)).toHaveProperty("error")
    expect(mocks.rpc).not.toHaveBeenCalledWith("link_reservas_conversation", expect.anything())
  })
  it("is unavailable outside pilot mode", async () => {
    const { linkPilotConversation } = await import("./actions")
    const f = new FormData(); f.set("prospect_id", "a0000000-0000-0000-0000-000000000001")
    expect(await linkPilotConversation(f)).toEqual({ error: "Disponible sólo en el piloto." })
    expect(mocks.rpc).not.toHaveBeenCalled()
  })
})

describe("Pilot approval without sending", () => {
  it("never calls the WhatsApp queue in pilot mode", async () => {
    vi.stubEnv("RESERVAS_JORDAN_PILOT_MODE", "true")
    vi.stubEnv("N8N_INGEST_SECRET", "fixture-ingest-secret")
    const single = vi.fn().mockResolvedValue({ data: { approval: "approved", delivery_state: "none" } })
    mocks.requireMember.mockResolvedValue({ supabase: { rpc: mocks.rpc, from: () => ({ select: () => ({ eq: () => ({ maybeSingle: single }) }) }) } })
    const fetchMock = vi.fn()
    vi.stubGlobal("fetch", fetchMock)
    const { queueReservasReply } = await import("./actions")
    const f = new FormData(); f.set("run_id", "a0000000-0000-0000-0000-000000000003")
    const result = await queueReservasReply(f)
    expect(result).toMatchObject({ ok: true, message: expect.stringContaining("Envío deshabilitado en el piloto") })
    expect(fetchMock).not.toHaveBeenCalled()
  })
  it("refreshes the review inbox after a decision, even when the next step fails", async () => {
    const { reviewReservasAgent } = await import("./actions")
    const f = new FormData(); f.set("run_id", "a0000000-0000-0000-0000-000000000003"); f.set("decision", "rejected")
    expect(await reviewReservasAgent(f)).toEqual({ ok: true })
    expect(mocks.revalidate).toHaveBeenCalledWith("/reservas-prospectos/respuestas")
    mocks.revalidate.mockReset()
    mocks.rpc.mockResolvedValue({ data: { ok: true, action: "draft_message" }, error: null })
    vi.stubEnv("N8N_INGEST_SECRET", "")
    f.set("decision", "approved"); f.set("message", "Hola")
    expect(await reviewReservasAgent(f)).toHaveProperty("error")
    expect(mocks.revalidate).toHaveBeenCalledWith("/reservas-prospectos/respuestas")
  })
})

describe("Pilot send gate", () => {
  it("does not send to a number outside the pilot allowlist", async () => {
    vi.stubEnv("RESERVAS_JORDAN_PILOT_MODE", "true")
    vi.stubEnv("RESERVAS_JORDAN_PILOT_SEND", "true")
    vi.stubEnv("N8N_INGEST_SECRET", "fixture-ingest-secret")
    vi.stubEnv("RESERVAS_HERMES_API_URL", "https://pilot.example.invalid:10000/jordan")
    vi.stubEnv("RESERVAS_HERMES_API_KEY", "fixture-token-not-real")
    vi.stubEnv("ZERNIO_API_KEY", "sk_" + "a".repeat(64))
    const maybeSingle = vi.fn()
      .mockResolvedValueOnce({ data: { approval: "approved", delivery_state: "none" } })
      .mockResolvedValueOnce({ data: { prospect_id: "a0000000-0000-0000-0000-000000000001", approved_message: "Hola" } })
    mocks.rpc.mockResolvedValue({ data: { ok: true, phone_e164: "+549****0000", lead_id: "a0000000-0000-0000-0000-000000000009", do_not_contact: false }, error: null })
    mocks.requireMember.mockResolvedValue({ supabase: { rpc: mocks.rpc, from: () => ({ select: () => ({ eq: () => ({ maybeSingle }) }) }) } })
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: { code: "sender_not_allowed" } }), { status: 403 }))
    vi.stubGlobal("fetch", fetchMock)
    const { queueReservasReply } = await import("./actions")
    const f = new FormData(); f.set("run_id", "a0000000-0000-0000-0000-000000000003")
    expect(await queueReservasReply(f)).toHaveProperty("error")
    // Nothing reached the WhatsApp provider: at most the allowlist check went out.
    for (const call of fetchMock.mock.calls) expect(String(call[0])).toContain("/v1/operon/jordan/allow")
  })
})
