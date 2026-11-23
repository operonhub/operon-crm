import { beforeEach, describe, expect, it, vi } from "vitest"
import { approveFirstContactBatch, cancelFirstContactBatch, prepareFirstContactBatch } from "./actions"

const mock = vi.hoisted(() => ({ member: vi.fn(), rpc: vi.fn(), revalidate: vi.fn() }))
vi.mock("@/lib/auth", () => ({ requireMember: mock.member, authorizationMessage: () => "Acceso denegado" }))
vi.mock("next/cache", () => ({ revalidatePath: mock.revalidate }))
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
    expect(mock.rpc).toHaveBeenCalledWith("prepare_reservas_first_contact_batch", { p_count: 20 })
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
