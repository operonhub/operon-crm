import Link from "next/link"
import { redirect } from "next/navigation"
import { AuthorizationError, requireMember } from "@/lib/auth"
import { PageHeader } from "@/components/page-header"
import { ApproveBatchForm, CancelBatchForm, PrepareBatchForm } from "./forms"

type ItemStatus = "pending" | "sending" | "sent" | "failed" | "skipped"
type Item = { id: string; prospect_id: string; accommodation_name: string; message_body: string; planned_at: string; status: ItemStatus; error: string | null }
type Batch = { id: string; planned_date: string; status: "preview" | "approved" | "cancelled"; requested_count: number; items: Item[] }
type Ledger = { today: string; eligible: number; excluded: number; batches: Batch[] }

const ITEM_LABEL: Record<ItemStatus, string> = { pending: "Programado", sending: "Enviando…", sent: "Enviado", failed: "No se pudo enviar", skipped: "No se envió" }
const BATCH_LABEL: Record<Batch["status"], string> = { preview: "Para revisar", approved: "Aprobada · enviando", cancelled: "Frenada" }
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
    <PageHeader title="Tandas de primer contacto" eyebrow="Operon Reservas" description="Elegí cuántos alojamientos contactar hoy, revisá los mensajes y aprobá. Salen de a uno, cada 12 minutos, entre las 10 y las 20." />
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
          return <article key={batch.id} className="space-y-4 rounded-lg border bg-card p-4">
            <div><h3 className="font-semibold">{batch.planned_date} · {batch.requested_count} alojamientos · {BATCH_LABEL[batch.status]}</h3>
              <p className="text-xs text-muted-foreground">{sent} de {batch.items.length} enviados.</p></div>
            <ol className="space-y-3">{batch.items.map(item => <li key={item.id} className="rounded-md border p-3 text-sm">
              <p className="font-medium">{item.accommodation_name} · {hour.format(new Date(item.planned_at))} · {ITEM_LABEL[item.status]}</p>
              {item.error && item.status !== "sent" && <p className="text-xs text-muted-foreground">Motivo: {item.error}</p>}
              <pre className="mt-2 whitespace-pre-wrap font-sans text-sm">{item.message_body}</pre>
            </li>)}</ol>
            <div className="flex flex-wrap gap-3">
              {batch.status === "preview" && <ApproveBatchForm batchId={batch.id} />}
              {batch.status !== "cancelled" && <CancelBatchForm batchId={batch.id} />}
            </div>
          </article>
        })}
      </section>
    </>}
  </main>
}
