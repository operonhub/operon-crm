import { describe, expect, it } from "vitest"
import { buildOffer, OFFER_FIELDS, type OfferForm } from "./jordan-offer"

const empty = Object.fromEntries(OFFER_FIELDS.map(f => [f.name, ""])) as OfferForm
const full: OfferForm = { ...empty, name: "Plan", audience: "Cabañas", includes: "Calendario", price: "USD 1" }

describe("Jordan offer form", () => {
  it("refuses approval while required answers are missing", () => {
    expect(buildOffer(empty, true, 1, "Santiago", new Date())).toHaveProperty("error")
  })
  it("a draft is never usable by Jordan", () => {
    const r = buildOffer(full, false, 1, "Santiago", new Date())
    expect("offer" in r && r.offer?.status).toBe("draft")
    expect("offer" in r && r.offer?.approved_by).toBe("")
  })
  it("an approval carries version, approver and timestamp", () => {
    const r = buildOffer(full, true, 3, "Santiago", new Date("2026-10-14T12:00:00Z"))
    expect("offer" in r && r.offer).toMatchObject({ status: "approved", version: "3", approved_by: "Santiago", approved_at: "2026-10-14T12:00:00.000Z" })
  })
  it("without a price Jordan is told to hand off", () => {
    const r = buildOffer({ ...full, price: "" }, true, 1, "Santiago", new Date())
    expect("offer" in r && r.offer?.price).toMatch(/derivar/)
  })
})
