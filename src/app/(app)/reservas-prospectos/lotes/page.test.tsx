import React from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import Page from "./page"

const mock = vi.hoisted(() => ({ member: vi.fn(), rpc: vi.fn() }))
vi.mock("@/lib/auth", () => ({ requireMember: mock.member, AuthorizationError: class extends Error {} }))
vi.mock("next/link", () => ({ default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a> }))
vi.mock("next/navigation", () => ({ redirect: vi.fn(), useRouter: () => ({ refresh: vi.fn() }) }))
beforeEach(() => {
  mock.rpc.mockResolvedValue({ data: { today: "2026-10-16", eligible: 249, excluded: 643, batches: [] }, error: null })
  mock.member.mockResolvedValue({ supabase: { rpc: mock.rpc } })
})

describe("first-contact batches UI", () => {
  it("offers 5/10/15/20 and shows how many are available", async () => {
    const html = renderToStaticMarkup(await Page())
    for (const size of ["5", "10", "15", "20"]) expect(html).toContain(`value="${size}"`)
    expect(html).toContain("249")
    expect(html).toContain("Preparar tanda de hoy")
    expect(mock.rpc).toHaveBeenCalledWith("get_reservas_first_contact_batches")
  })
  it("shows the preview with approve and stop controls, and per-message status", async () => {
    mock.rpc.mockResolvedValue({ data: { today: "2026-10-16", eligible: 0, excluded: 0, batches: [{
      id: "a0000000-0000-0000-0000-000000000001", planned_date: "2026-10-16", status: "preview", requested_count: 5,
      items: [{ id: "b0000000-0000-0000-0000-000000000001", prospect_id: "c0000000-0000-0000-0000-000000000001", accommodation_name: "Posada Uno", message_body: "Hola, ¿cómo estás?\n\nEstuve mirando Posada Uno", planned_at: "2026-10-16T13:00:00Z", status: "pending", error: null }],
    }] }, error: null })
    const html = renderToStaticMarkup(await Page())
    expect(html).toContain("Posada Uno")
    expect(html).toContain("Estuve mirando Posada Uno")
    expect(html).toContain("Aprobar y enviar")
    expect(html).toContain("Frenar tanda")
    expect(html).toContain("10:00")
    expect(html).toContain("Programado")
  })
  it("fails closed when the list cannot be loaded", async () => {
    mock.rpc.mockResolvedValue({ data: null, error: new Error("offline") })
    const html = renderToStaticMarkup(await Page())
    expect(html).toContain("No se pudieron cargar")
    expect(html).not.toContain("Preparar tanda")
  })
})

describe("manual batches", () => {
  it("shows each pending item as an editable draft with a send button, and asks to resolve an unconfirmed send", async () => {
    mock.rpc.mockResolvedValue({ data: { today: "2026-11-23", now: "2026-11-23T14:00:00Z", next_send_at: null, sending: true, eligible: 10, excluded: 0, batches: [{
      id: "a0000000-0000-0000-0000-000000000002", planned_date: "2026-11-23", status: "approved", send_mode: "manual", requested_count: 5,
      items: [
        { id: "b0000000-0000-0000-0000-000000000011", prospect_id: "c1", accommodation_name: "Cabañas Sol", message_body: "Estuve mirando Cabañas Sol", planned_at: "2026-11-23T14:00:00Z", phone_e164: "+5491155000011", status: "pending", error: null },
        { id: "b0000000-0000-0000-0000-000000000012", prospect_id: "c2", accommodation_name: "Posada Luna", message_body: "Estuve mirando Posada Luna", planned_at: "2026-11-23T14:00:01Z", phone_e164: "+5491155000012", status: "sending", error: null },
        { id: "b0000000-0000-0000-0000-000000000013", prospect_id: "c3", accommodation_name: "Hostería Río", message_body: "Hola", planned_at: "2026-11-23T14:00:02Z", status: "sent", sent_at: "2026-11-23T13:30:00Z", error: null },
      ],
    }] }, error: null })
    const html = renderToStaticMarkup(await Page())
    expect(html).toContain("Envío manual")
    expect(html).toContain("<textarea")
    expect(html).toContain("Estuve mirando Cabañas Sol")
    expect(html).toContain("+5491155000011")
    expect(html).toContain("Hay un envío sin confirmar")
    expect(html).toContain("¿El mensaje llegó a WhatsApp?")
    expect(html).toContain("Enviado 10:30")
    expect(html).toContain("1 de 3 enviados")
    expect(html).toContain("faltan 2")
    expect(html).toContain("Hay un envío sin confirmar. Resolvelo abajo")
    expect(html).not.toContain("Aprobar y enviar")
  })
})

describe("batch progress", () => {
  const batch = (status: string, send_mode: string, statuses: string[]) => ({
    id: "a0000000-0000-0000-0000-000000000003", planned_date: "2026-12-28", status, send_mode, requested_count: statuses.length,
    items: statuses.map((s, i) => ({ id: `b0000000-0000-0000-0000-0000000000${20 + i}`, prospect_id: `p${i}`, accommodation_name: `Cabañas ${i}`,
      message_body: "Hola", planned_at: `2026-12-28T1${3 + i}:00:00Z`, status: s, error: null })),
  })
  const render = async (b: ReturnType<typeof batch>) => {
    mock.rpc.mockResolvedValue({ data: { today: "2026-12-28", eligible: 1, excluded: 0, batches: [b] }, error: null })
    return renderToStaticMarkup(await Page())
  }
  afterEach(() => vi.unstubAllEnvs())

  it("says nothing is going out when WhatsApp is not connected", async () => {
    vi.stubEnv("EVOLUTION_API_URL", "")
    const html = await render(batch("approved", "manual", ["pending", "pending"]))
    expect(html).toContain("0 de 2 enviados")
    expect(html).toContain("No está saliendo ningún mensaje")
    expect(html).toContain("Sin conexión · faltan 2")
  })
  it("asks to press send, with the minimum time left, once connected", async () => {
    for (const name of ["EVOLUTION_API_KEY", "EVOLUTION_INSTANCE"]) vi.stubEnv(name, "prueba-de-mas-de-16")
    vi.stubEnv("EVOLUTION_API_URL", "https://evolution.test")
    const html = await render(batch("approved", "manual", ["sent", "pending", "pending", "pending"]))
    expect(html).toContain("tocá Enviar en cada uno")
    expect(html).toContain("al menos 4 min")
    expect(html).toContain("Cabañas 1</strong>")
  })
  it("shows when an automatic batch ends", async () => {
    const html = await render(batch("approved", "scheduled", ["sent", "failed", "pending", "pending"]))
    expect(html).toContain("1 con error")
    expect(html).toContain("Cabañas 2</strong> · 12:00")
    expect(html).toContain("previsto para las 13:00")
  })
  it("marks a batch as finished even if some failed, and offers nothing to stop", async () => {
    const html = await render(batch("approved", "scheduled", ["sent", "failed"]))
    expect(html).toContain("Terminada")
    expect(html).toContain('aria-valuenow="2"')
    expect(html).not.toContain("Frenar tanda")
  })
  it("does not announce a next message for a stopped batch", async () => {
    const html = await render(batch("cancelled", "manual", ["sent", "skipped"]))
    expect(html).toContain("Frenada")
    expect(html).toContain("1 sin enviar")
    expect(html).not.toContain("Sigue:")
  })
})
