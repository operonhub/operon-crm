import React from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"
import { runStatus, type ReviewItem } from "@/lib/reservas-inbox"
import { ReviewInbox } from "./review-inbox"

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }))
vi.mock("@/app/(app)/reservas-prospectos/actions", () => ({
  bookReservasMeeting: vi.fn(), prepareReservasWithAgent: vi.fn(), queueReservasReply: vi.fn(), reviewReservasAgent: vi.fn(),
}))

const approved: ReviewItem = {
  prospect_id: "p1", lead_id: "l1", name: "Posada sintética", phone_e164: "+5492254400001", do_not_contact: false,
  locality: "Pinamar", destination_name: "Pinamar", region: "Costa Atlántica", destination_source: "localidad", season: "alta",
  stale: false, older_pending: 0, conversation_id: "c1", messages: [],
  run: { id: "r1", status: "review", approval: "approved", error_code: null, approved_message: "Hola", appointment_id: null,
    delivery_state: "none", created_at: "2026-12-28T12:00:00Z",
    result: { intent: "question", action: "draft_message", reason: "Prueba", confidence: .8, draft: "Hola" } } as ReviewItem["run"],
}
const render = (pilot: boolean) => renderToStaticMarkup(
  <ReviewInbox bucket="attention" items={[approved]} now={Date.parse("2026-12-28T13:00:00Z")} agentReady pilot={pilot} />)

describe("approved but unsent replies", () => {
  it("says in the pilot that nothing was sent and offers the pilot send", () => {
    const html = render(true)
    expect(html).toContain("Aprobado · sin enviar (piloto)")
    expect(html).toContain("Enviar por WhatsApp (piloto)")
    expect(html).not.toContain("Confirmar en la cola")
  })
  it("keeps the queue wording outside the pilot", () => {
    const html = render(false)
    expect(html).toContain("Falta confirmar en cola")
    expect(html).toContain("Confirmar en la cola")
    expect(html).not.toContain("(piloto)")
  })
  it("does not relabel sent replies or meetings", () => {
    expect(runStatus({ ...approved.run, delivery_state: "sent" }, false, true).label).toBe("Enviado")
    expect(runStatus({ ...approved.run, result: { ...approved.run.result!, action: "book_meeting" } }, false, true).label).toBe("Falta guardar en agenda")
  })
})
