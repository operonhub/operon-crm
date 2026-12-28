"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"
import type { BatchProgressData } from "@/lib/reservas-batch-progress"

const REFRESH_MS = 20_000
const hour = new Intl.DateTimeFormat("es-AR", { timeZone: "America/Argentina/Buenos_Aires", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
const TITLE = { active: "En curso", review: "Sin aprobar", finished: "Terminada", stopped: "Frenada" }

function detail(p: BatchProgressData, sendReady: boolean) {
  if (p.state === "review") return "No sale nada hasta que la apruebes."
  if (p.state !== "active") return null
  if (p.sending && p.manual) return "Hay un envío sin confirmar. Resolvelo abajo para poder seguir."
  if (p.manual && !sendReady) return "No está saliendo ningún mensaje: falta conectar WhatsApp (Evolution) en el servidor."
  if (p.manual) return `Los mensajes no salen solos: tocá Enviar en cada uno.${p.minMinutes ? ` Con la pausa de 2 minutos, faltan al menos ${p.minMinutes} min.` : ""}`
  return p.endsAt ? `Salen solos, de a uno. El último está previsto para las ${hour.format(new Date(p.endsAt))}.` : "Enviando el último mensaje."
}

export function BatchProgress({ progress: p, sendReady }: { progress: BatchProgressData; sendReady: boolean }) {
  const router = useRouter()
  const active = p.state === "active"
  // Trae lo que salió desde otra computadora o desde el servidor, sin perder los borradores en edición.
  useEffect(() => {
    if (!active) return
    const timer = setInterval(() => { if (document.visibilityState === "visible") router.refresh() }, REFRESH_MS)
    return () => clearInterval(timer)
  }, [active, router])

  const width = (n: number) => ({ width: `${p.total ? (n / p.total) * 100 : 0}%` })
  const note = detail(p, sendReady)
  const alert = active && p.manual && (!sendReady || p.sending > 0)
  return <div className={active ? "space-y-2 rounded-md border bg-card p-3 md:sticky md:top-2 md:z-10 md:shadow-sm" : "space-y-2"}>
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
      <p className={active ? "text-lg font-semibold tabular-nums" : "text-sm font-medium tabular-nums"}>{p.sent} de {p.total} enviados</p>
      <p className="text-sm tabular-nums text-muted-foreground">{active && p.manual && !sendReady ? "Sin conexión" : TITLE[p.state]}{active || p.state === "review" ? ` · ${p.remaining === 1 ? "falta 1" : `faltan ${p.remaining}`}` : ""}</p>
    </div>
    <div role="progressbar" aria-label="Avance de la tanda" aria-valuemin={0} aria-valuemax={p.total} aria-valuenow={p.done}
      aria-valuetext={`${p.sent} enviados, ${p.failed + p.skipped} no enviados, ${p.remaining} pendientes`}
      className="flex h-2 overflow-hidden rounded-full bg-muted">
      <span className="bg-success transition-[width] duration-500 motion-reduce:transition-none" style={width(p.sent)} />
      <span className="bg-destructive transition-[width] duration-500 motion-reduce:transition-none" style={width(p.failed)} />
      <span className="bg-muted-foreground/50 transition-[width] duration-500 motion-reduce:transition-none" style={width(p.skipped)} />
    </div>
    {(p.failed > 0 || p.skipped > 0) && <p className="text-xs text-muted-foreground">{[
      p.failed ? `${p.failed} con error` : "", p.skipped ? `${p.skipped} sin enviar` : "",
    ].filter(Boolean).join(" · ")}</p>}
    {p.next && <p className="text-sm">Sigue: <strong className="font-medium">{p.next.name}</strong>{p.manual ? "" : ` · ${hour.format(new Date(p.next.plannedAt))}`}</p>}
    {note && <p className={alert ? "text-sm text-destructive" : "text-xs text-muted-foreground"}>{note}</p>}
  </div>
}
