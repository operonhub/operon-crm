import type { ReservasAgentPanel } from "./reservas-agent"

export type Season = "alta" | "media" | "baja" | "sin_zona"
export const SEASON_LABELS: Record<Season, string> = {
  alta: "Temporada alta", media: "Temporada media", baja: "Temporada baja", sin_zona: "Sin zona",
}

export const REVIEW_BUCKETS = {
  approve: { label: "Por aprobar", empty: "No queda nada por aprobar", hint: "Cuando un alojamiento responda y el agente prepare un borrador, aparece acá." },
  attention: { label: "Necesita atención", empty: "Nada trabado", hint: "Acá caen las consultas para el equipo, los borradores desactualizados y los envíos sin confirmar." },
  working: { label: "En preparación", empty: "El agente no está preparando nada", hint: "Los borradores nuevos pasan solos a «Por aprobar»." },
  done: { label: "Resueltos", empty: "Todavía no hay casos resueltos", hint: "Aprobados, rechazados y cerrados." },
} as const
export type ReviewBucket = keyof typeof REVIEW_BUCKETS
export const isReviewBucket = (value: unknown): value is ReviewBucket =>
  typeof value === "string" && Object.hasOwn(REVIEW_BUCKETS, value)

export type ReviewRun = Omit<ReservasAgentPanel["runs"][number], "prospect_id" | "name">
export type ReviewMessage = {
  id: string; direction: "inbound" | "outbound"; body: string | null
  sent_at: string; transcript: string | null; has_attachment: boolean | null
}
export type ReviewItem = {
  prospect_id: string; lead_id: string; name: string; phone_e164: string; do_not_contact: boolean
  locality: string | null; destination_name: string | null; region: string | null
  destination_source: "localidad" | "telefono" | null; season: Season
  stale: boolean; older_pending: number; conversation_id: string | null
  run: ReviewRun; messages: ReviewMessage[]
}
export type ReviewCounts = Record<ReviewBucket, number>
export type ReviewInbox = { bucket: ReviewBucket; limit: number; counts: ReviewCounts; items: ReviewItem[] }

type SeasonTotals = { total: number; available: number; contacted: number; responded: number }
export type SeasonDestination = SeasonTotals & {
  id: string; name: string; province: string; region: string; season: Season; peak_months: number[]; estimated: number
}
export type SeasonPanel = {
  month: number
  seasons: (SeasonTotals & { season: Season })[]
  destinations: SeasonDestination[]
  next: { prospect_id: string; lead_id: string; name: string; phone_e164: string; destination_name: string | null
    region: string | null; destination_source: "localidad" | "telefono" | null; season: Season; is_mobile: boolean }[]
}

/** Por teléfono sólo se conoce la zona, no el pueblo: no se afirma una localidad. */
export function placeLabel(item: Pick<ReviewItem, "destination_name" | "region" | "destination_source"> & { locality?: string | null }) {
  if (item.destination_source === "telefono") return `${item.region} (zona estimada)`
  return item.locality ?? item.destination_name ?? "Sin zona"
}

export function runStatus(run: ReviewRun, stale: boolean, pilot = false): { label: string; tone: "primary" | "warning" | "success" | "muted" | "destructive" } {
  if (run.status === "queued") return { label: "En espera", tone: "muted" }
  if (run.status === "running") return { label: "Analizando", tone: "muted" }
  if (run.status === "failed") return { label: "Falló el análisis", tone: "destructive" }
  if (run.status === "blocked") return run.error_code === "context_changed"
    ? { label: "Conversación actualizada", tone: "warning" } : { label: "Detenido", tone: "muted" }
  const action = run.result?.action
  if (run.approval === "rejected") return { label: "Descartado", tone: "muted" }
  if (run.approval === "pending") {
    if (stale) return { label: "Borrador desactualizado", tone: "warning" }
    if (action === "request_human") return { label: "Consulta para el equipo", tone: "warning" }
    if (action === "book_meeting") return { label: "Reunión por confirmar", tone: "primary" }
    return action === "no_action" ? { label: "Sin acción", tone: "muted" } : { label: "Borrador listo", tone: "primary" }
  }
  if (action === "book_meeting") return run.appointment_id
    ? { label: "Reunión agendada", tone: "success" } : { label: "Falta guardar en agenda", tone: "warning" }
  if (pilot && run.delivery_state === "none") return { label: "Aprobado · sin enviar (piloto)", tone: "warning" }
  return ({
    none: { label: "Falta confirmar en cola", tone: "warning" }, transferring: { label: "Cola sin confirmar", tone: "warning" },
    queued: { label: "En cola", tone: "success" }, sent: { label: "Enviado", tone: "success" },
    blocked: { label: "Envío detenido", tone: "destructive" },
  } as const)[run.delivery_state]
}

const MINUTE = 60_000
export function timeAgo(value: string, now: number) {
  const minutes = Math.max(0, Math.floor((now - Date.parse(value)) / MINUTE))
  if (minutes < 1) return "ahora"
  if (minutes < 60) return `${minutes} min`
  if (minutes < 1440) return `${Math.floor(minutes / 60)} h`
  return `${Math.floor(minutes / 1440)} d`
}
