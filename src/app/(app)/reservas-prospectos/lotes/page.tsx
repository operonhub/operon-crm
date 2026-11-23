import Link from "next/link"
import { redirect } from "next/navigation"
import { AuthorizationError, requireMember } from "@/lib/auth"
import { PageHeader } from "@/components/page-header"
import { ApproveBatchForm, CancelBatchForm, DraftItemForm, PrepareBatchForm, ResolveItemForm } from "./forms"

type ItemStatus = "pending" | "sending" | "sent" | "failed" | "skipped"
type Item = { id: string; prospect_id: string; accommodation_name: string; message_body: string; planned_at: string; phone_e164?: string; status: ItemStatus; sent_at?: string | null; error: string | null }
type Batch = { id: string; planned_date: string; status: "preview" | "approved" | "cancelled"; send_mode?: "manual" | "scheduled"; requested_count: number; items: Item[] }
type Ledger = { today: string; now?: string; next_send_at?: string | null; sending?: boolean; eligible: number; excluded: number; batches: Batch[] }

const ITEM_LABEL: Record<ItemStatus, string> = { pending: "Programado", sending: "Enviando…", sent: "Enviado", failed: "No se pudo enviar", skipped: "No se envió" }
const BATCH_LABEL: Record<Batch["status"], string> = { preview: "Para revisar", approved: "Aprobada · enviando", cancelled: "Frenada" }
const MANUAL_ITEM_LABEL: Record<ItemStatus, string> = { pending: "Borrador", sending: "Envío sin confirmar", sent: "Enviado", failed: "No se pudo enviar", skipped: "Omitido" }
const ERROR_LABEL: Record<string, string> = { no_longer_eligible: "ya no se puede contactar", expired: "venció el horario programado", cancelled: "tanda frenada", confirmado_a_mano: "confirmado a mano", no_salio_confirmado_a_mano: "no salió (confirmado a mano)" }
const hour = new Intl.DateTimeFormat("es-AR", { timeZone: "America/Argentina/Buenos_Aires", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })

export default async function FirstContactBatchesPage() {
  let member
  try { member = await requireMember() } catch (error) {
    if (error instanceof AuthorizationError && error.status === 401) redirect("/login")
    return <div className="p-6">Acceso restringido.</div>
  }
  const { data, error } = await member.supabase.rpc("get_reservas_first_contact_batches")
  const ledger = data as Ledger | null
  return <main className="space-y-6 p-4 sm:p-6">
    <PageHeader title="Tandas de primer contacto" eyebrow="Operon Reservas" description="Elegí cuántos alojamientos contactar hoy. Cada uno queda como borrador: lo revisás, lo editás si hace falta y lo enviás desde acá (con 2 minutos entre envíos, de 9:30 a 20:30)." />
    <Link href="/reservas-prospectos" className="text-sm underline">Volver a prospectos</Link>
    {error || !ledger || !Array.isArray(ledger.batches) ? <p role="alert">No se pudieron cargar las tandas. Por seguridad no se puede preparar ninguna.</p> : <>
      <section className="space-y-3" aria-label="Preparar">
        <p className="text-sm">Alojamientos disponibles para un primer contacto: <strong>{ledger.eligible}</strong>. Quedan afuera los ya contactados, los bloqueados y los teléfonos repetidos ({ledger.excluded} teléfonos con contacto previo).</p>
        <PrepareBatchForm />
      </section>
      <section className="space-y-4" aria-label="Tandas">
        <h2 className="font-semibold">Tandas</h2>
        {ledger.batches.length === 0 && <p className="text-sm text-muted-foreground">Todavía no hay tandas. Preparar no envía nada.</p>}
        {ledger.batches.map(batch => {
          const sent = batch.items.filter(i => i.status === "sent").length
          const manual = batch.send_mode === "manual"
          const serverNow = ledger.now ?? new Date().toISOString()
          return <article key={batch.id} className="space-y-4 rounded-lg border bg-card p-4">
            <div><h3 className="font-semibold">{batch.planned_date} · {batch.requested_count} alojamientos · {manual ? (batch.status === "cancelled" ? "Frenada" : "Envío manual") : BATCH_LABEL[batch.status]}</h3>
              <p className="text-xs text-muted-foreground">{sent} de {batch.items.length} enviados.</p></div>
            <ol className="space-y-3">{batch.items.map(item => <li key={item.id} className="rounded-md border p-3 text-sm">
              <p className="font-medium">{item.accommodation_name}{manual && item.phone_e164 ? <span className="font-normal text-muted-foreground"> · {item.phone_e164}</span> : null} · {manual ? (item.status === "sent" && item.sent_at ? `Enviado ${hour.format(new Date(item.sent_at))}` : MANUAL_ITEM_LABEL[item.status]) : `${hour.format(new Date(item.planned_at))} · ${ITEM_LABEL[item.status]}`}</p>
              {item.error && (item.status !== "sent" || manual) && <p className="text-xs text-muted-foreground">Motivo: {ERROR_LABEL[item.error] ?? item.error}</p>}
              {manual && item.status === "pending" && batch.status === "approved"
                ? <DraftItemForm itemId={item.id} message={item.message_body} nextSendAt={ledger.next_send_at ?? null} serverNow={serverNow} blocked={Boolean(ledger.sending)} />
                : <pre className="mt-2 whitespace-pre-wrap font-sans text-sm">{item.message_body}</pre>}
              {manual && item.status === "sending" && <ResolveItemForm itemId={item.id} />}
            </li>)}</ol>
            <div className="flex flex-wrap gap-3">
              {batch.status === "preview" && !manual && <ApproveBatchForm batchId={batch.id} />}
              {batch.status !== "cancelled" && <CancelBatchForm batchId={batch.id} />}
            </div>
          </article>
        })}
      </section>
    </>}
  </main>
}
