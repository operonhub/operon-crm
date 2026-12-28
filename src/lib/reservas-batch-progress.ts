export type BatchItemStatus = "pending" | "sending" | "sent" | "failed" | "skipped"
type ProgressItem = { accommodation_name: string; planned_at: string; status: BatchItemStatus }
type ProgressBatch = { status: "preview" | "approved" | "cancelled"; send_mode?: "manual" | "scheduled"; items: ProgressItem[] }

/** Pausa mínima entre envíos manuales (la impone claim_reservas_first_contact_manual). */
export const MANUAL_GAP_MINUTES = 2

/** Avance de una tanda. `done` cuenta lo ya resuelto, haya salido o no. */
export function batchProgress(batch: ProgressBatch) {
  const count = (status: BatchItemStatus) => batch.items.filter(item => item.status === status).length
  const sent = count("sent"), failed = count("failed"), skipped = count("skipped"), sending = count("sending")
  const queue = batch.items.filter(item => item.status === "pending").sort((a, b) => Date.parse(a.planned_at) - Date.parse(b.planned_at))
  const manual = batch.send_mode === "manual"
  const total = batch.items.length
  const remaining = queue.length + sending
  const state = batch.status === "cancelled" ? "stopped" as const
    : remaining === 0 ? "finished" as const
    : batch.status === "preview" ? "review" as const
    : "active" as const
  return {
    total, sent, failed, skipped, sending, remaining, state, manual,
    done: total - remaining,
    next: state === "active" && queue[0] ? { name: queue[0].accommodation_name, plannedAt: queue[0].planned_at } : null,
    /** Manual: minutos de espera obligatoria que quedan entre un mensaje y otro. */
    minMinutes: state === "active" && manual ? Math.max(0, remaining - 1) * MANUAL_GAP_MINUTES : null,
    /** Programada: horario del último mensaje. */
    endsAt: state === "active" && !manual ? queue.at(-1)?.planned_at ?? null : null,
  }
}
export type BatchProgressData = ReturnType<typeof batchProgress>
