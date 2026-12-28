import { beforeEach, describe, expect, it, vi } from "vitest"
import { NextRequest } from "next/server"

const rpc = vi.hoisted(() => vi.fn())
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ rpc }) }))
import { POST } from "./route"

const send = (body: object) => POST(new NextRequest("http://crm.test/api/ingest/reservas", {
  method: "POST", headers: { authorization: "Bearer s" }, body: JSON.stringify(body),
}))
const imported = { data: { ok: true, prospect_id: "p1", action: "created" }, error: null }

describe("Reservas ingest place", () => {
  beforeEach(() => { rpc.mockReset(); vi.stubEnv("N8N_INGEST_SECRET", "s") })

  it("stores the locality after a successful import", async () => {
    rpc.mockResolvedValueOnce(imported).mockResolvedValueOnce({ data: { ok: true, destination_id: "pinamar" }, error: null })
    const response = await send({ kind: "prospect", localidad: "Cariló", provincia: "Buenos Aires" })
    expect(await response.json()).toMatchObject({ ok: true, prospect_id: "p1", destination_id: "pinamar" })
    expect(rpc).toHaveBeenLastCalledWith("set_reservas_prospect_place", { p_secret: "s", p_prospect_id: "p1", p_locality: "Cariló", p_province: "Buenos Aires" })
  })
  it("keeps the import valid when the place cannot be saved", async () => {
    rpc.mockResolvedValueOnce(imported).mockResolvedValueOnce({ data: null, error: { message: "x" } })
    const response = await send({ kind: "prospect", localidad: "Cariló" })
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({ ok: true, place_error: "database_error" })
  })
  it("does not change requests without a locality or rejected imports", async () => {
    rpc.mockResolvedValueOnce(imported)
    await send({ kind: "prospect" })
    rpc.mockResolvedValueOnce({ data: { ok: false, error: "identity_conflict" }, error: null })
    expect((await send({ kind: "prospect", localidad: "Cariló" })).status).toBe(400)
    expect(rpc).toHaveBeenCalledTimes(2)
  })
})
