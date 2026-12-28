import { beforeEach, describe, expect, it, vi } from "vitest"
import { approveFirstContactBatch, cancelFirstContactBatch, prepareFirstContactBatch, resolveFirstContactItem, saveFirstContactDraft, sendFirstContactItem } from "./actions"

const mock = vi.hoisted(() => ({ member: vi.fn(), rpc: vi.fn(), revalidate: vi.fn(), config: vi.fn(), send: vi.fn() }))
vi.mock("@/lib/auth", () => ({ requireMember: mock.member, authorizationMessage: () => "Acceso denegado" }))
vi.mock("next/cache", () => ({ revalidatePath: mock.revalidate }))
vi.mock("@/lib/evolution", () => ({ evolutionConfig: mock.config, sendEvolutionText: mock.send }))
beforeEach(() => { mock.rpc.mockReset().mockResolvedValue({ data: { ok: true, batch_id: "a0000000-0000-0000-0000-000000000001", count: 5, status: "preview" }, error: null }); mock.member.mockReset().mockResolvedValue({ supabase: { rpc: mock.rpc } }); mock.revalidate.mockReset() })

describe("batch server actions", () => {
  it("validates size and authorizes before touching SQL", async () => {
    const form = new FormData(); form.set("count", "7")
    expect(await prepareFirstContactBatch(null, form)).toHaveProperty("error")
    expect(mock.rpc).not.toHaveBeenCalled()
    form.set("count", "5")
    mock.member.mockRejectedValueOnce(new Error("unauthorized"))
    expect(await prepareFirstContactBatch(null, form)).toHaveProperty("error")
    expect(mock.rpc).not.toHaveBeenCalled()
  })
  it("prepares any allowed size through the dedicated RPC", async () => {
    const form = new FormData(); form.set("count", "20")
    expect(await prepareFirstContactBatch(null, form)).toMatchObject({ ok: true })
    expect(mock.rpc).toHaveBeenCalledWith("prepare_reservas_first_contact_batch", { p_count: 20, p_mode: "scheduled" })
    expect(mock.revalidate).toHaveBeenCalledWith("/reservas-prospectos/lotes")
    mock.rpc.mockResolvedValueOnce({ data: { ok: false, error: "no_eligible_contacts" }, error: null })
    expect(await prepareFirstContactBatch(null, form)).toHaveProperty("error")
  })
  it("approves and cancels only a UUID", async () => {
    const form = new FormData(); form.set("batch_id", "invalid")
    expect(await approveFirstContactBatch(null, form)).toHaveProperty("error")
    expect(await cancelFirstContactBatch(null, form)).toHaveProperty("error")
    expect(mock.rpc).not.toHaveBeenCalled()
    form.set("batch_id", "a0000000-0000-0000-0000-000000000001")
    mock.rpc.mockResolvedValueOnce({ data: { ok: true, status: "approved" }, error: null })
    expect(await approveFirstContactBatch(null, form)).toMatchObject({ ok: true })
    expect(mock.rpc).toHaveBeenCalledWith("approve_reservas_first_contact_batch", { p_batch_id: "a0000000-0000-0000-0000-000000000001" })
    mock.rpc.mockResolvedValueOnce({ data: { ok: true, skipped: 3 }, error: null })
    expect(await cancelFirstContactBatch(null, form)).toMatchObject({ ok: true })
    expect(mock.rpc).toHaveBeenCalledWith("cancel_reservas_first_contact_batch", { p_batch_id: "a0000000-0000-0000-0000-000000000001" })
  })
})

describe("manual send actions", () => {
  const item = "b0000000-0000-0000-0000-000000000001"
  const form = (extra: Record<string, string> = {}) => { const f = new FormData(); f.set("item_id", item); for (const [k, v] of Object.entries(extra)) f.set(k, v); return f }
  const claimed = { data: { ok: true, item: { id: item, phone_e164: "+5491155000001", message: "Hola" } }, error: null }
  beforeEach(() => {
    mock.config.mockReset().mockReturnValue({ baseUrl: "https://evo.example.com", apiKey: "k".repeat(32), instance: "prospeccion" })
    mock.send.mockReset()
    mock.rpc.mockReset().mockResolvedValue({ data: { ok: true }, error: null })
  })

  it("does nothing without Evolution configured or with an invalid id", async () => {
    mock.config.mockReturnValue(null)
    expect(await sendFirstContactItem(null, form())).toMatchObject({ error: expect.stringContaining("no configurado") })
    const bad = new FormData(); bad.set("item_id", "x")
    mock.config.mockReturnValue({ baseUrl: "https://e", apiKey: "k".repeat(32), instance: "p" })
    expect(await sendFirstContactItem(null, bad)).toHaveProperty("error")
    expect(mock.rpc).not.toHaveBeenCalled()
    expect(mock.send).not.toHaveBeenCalled()
  })

  it("saves the edited draft, claims, sends and records the provider id", async () => {
    mock.rpc.mockResolvedValueOnce({ data: { ok: true }, error: null }).mockResolvedValueOnce(claimed).mockResolvedValueOnce({ data: { ok: true }, error: null })
    mock.send.mockResolvedValue({ status: "sent", providerMessageId: "EVO-1" })
    expect(await sendFirstContactItem(null, form({ message: "  Hola  " }))).toMatchObject({ ok: true })
    expect(mock.rpc.mock.calls.map(c => c[0])).toEqual(["update_reservas_first_contact_draft", "claim_reservas_first_contact_manual", "complete_reservas_first_contact_manual"])
    expect(mock.rpc).toHaveBeenNthCalledWith(1, "update_reservas_first_contact_draft", { p_item_id: item, p_body: "Hola" })
    expect(mock.send).toHaveBeenCalledWith({ phoneE164: "+5491155000001", text: "Hola" }, expect.anything())
    expect(mock.rpc).toHaveBeenLastCalledWith("complete_reservas_first_contact_manual", { p_item_id: item, p_status: "sent", p_provider_message_id: "EVO-1" })
  })

  it("explains the pause and never calls Evolution when the claim is refused", async () => {
    mock.rpc.mockResolvedValueOnce({ data: { ok: false, error: "too_soon", wait_seconds: 45 }, error: null })
    expect(await sendFirstContactItem(null, form())).toMatchObject({ error: expect.stringContaining("45 segundos") })
    expect(mock.send).not.toHaveBeenCalled()
  })

  it("marks a rejected send as failed and leaves an unknown one for a person to confirm", async () => {
    mock.rpc.mockResolvedValueOnce(claimed).mockResolvedValueOnce({ data: { ok: true }, error: null })
    mock.send.mockResolvedValueOnce({ status: "rejected", reason: "http_400" })
    expect(await sendFirstContactItem(null, form())).toMatchObject({ error: expect.stringContaining("http_400") })
    expect(mock.rpc).toHaveBeenLastCalledWith("complete_reservas_first_contact_manual", { p_item_id: item, p_status: "failed", p_error: "evolution_http_400" })
    mock.rpc.mockReset().mockResolvedValueOnce(claimed)
    mock.send.mockResolvedValueOnce({ status: "unknown", reason: "timeout" })
    expect(await sendFirstContactItem(null, form())).toMatchObject({ error: expect.stringContaining("Revisá en WhatsApp") })
    expect(mock.rpc).toHaveBeenCalledTimes(1)
  })

  it("saves drafts and resolves an unconfirmed send", async () => {
    expect(await saveFirstContactDraft(null, form({ message: "" }))).toHaveProperty("error")
    expect(await saveFirstContactDraft(null, form({ message: "Nuevo texto" }))).toMatchObject({ ok: true })
    expect(await resolveFirstContactItem(null, form({ outcome: "maybe" }))).toHaveProperty("error")
    expect(await resolveFirstContactItem(null, form({ outcome: "sent" }))).toMatchObject({ ok: true })
    expect(mock.rpc).toHaveBeenLastCalledWith("complete_reservas_first_contact_manual", { p_item_id: item, p_status: "sent", p_error: "confirmado_a_mano" })
  })
})
