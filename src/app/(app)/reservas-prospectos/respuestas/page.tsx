import Link from "next/link"
import { redirect } from "next/navigation"
import { AuthorizationError, requireMember } from "@/lib/auth"
import { isReviewBucket, REVIEW_BUCKETS, type ReviewBucket, type ReviewInbox as Inbox } from "@/lib/reservas-inbox"
import { PageHeader } from "@/components/page-header"
import { EmptyState } from "@/components/shell/empty-state"
import { UrlTabs } from "@/components/shell/url-tabs"
import { ReservasNav } from "@/components/reservas/reservas-nav"
import { ReviewInbox } from "@/components/reservas/review-inbox"
import { Button } from "@/components/ui/button"

const path = "/reservas-prospectos/respuestas"
const currentTime = () => Date.now()

export default async function ReservasReviewPage({ searchParams }: { searchParams: Promise<{ estado?: string | string[] }> }) {
  let member
  try { member = await requireMember() } catch (error) {
    if (error instanceof AuthorizationError && error.status === 401) redirect("/login")
    return <div className="p-6"><EmptyState title="Acceso restringido" description="Esta sección requiere una cuenta del equipo de Operon." /></div>
  }
  const pilot = process.env.RESERVAS_JORDAN_PILOT_MODE === "true"
  const { estado } = await searchParams
  const bucket: ReviewBucket = isReviewBucket(estado) ? estado : "approve"
  const { data, error } = await member.supabase.rpc("get_reservas_review_inbox", { p_bucket: bucket })
  const inbox = error || !data ? null : data as unknown as Inbox
  return <>
    <PageHeader title="Respuestas" eyebrow="Operon Reservas" description="Un alojamiento a la vez: leé la conversación, ajustá el borrador y aprobalo." />
    <div className="space-y-4 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <ReservasNav active="respuestas" pending={inbox?.counts.approve} />
        {inbox && <UrlTabs id="reservas-estado" size="sm" active={bucket} tabs={Object.entries(REVIEW_BUCKETS).map(([value, item]) => ({
          value, label: item.label, count: inbox.counts[value as ReviewBucket], href: value === "approve" ? path : `${path}?estado=${value}`,
        }))} />}
      </div>
      {!inbox ? <EmptyState title="No pudimos cargar las respuestas" description="Los datos no están disponibles en este momento. No se aprobó ni se envió nada."
        action={<Button nativeButton={false} render={<Link href={path} />}>Volver a intentar</Button>} />
        : <>
          {pilot && <p className="text-xs text-muted-foreground">Piloto: los mensajes aprobados sólo se envían a números autorizados, por el mismo chat de la Bandeja.</p>}
          <ReviewInbox key={bucket} bucket={bucket} items={inbox.items} now={currentTime()} agentReady={process.env.RESERVAS_AGENT_READY === "true"} pilot={pilot} />
          {inbox.counts[bucket] > inbox.limit && <p className="text-xs text-muted-foreground">Se muestran {inbox.limit} de {inbox.counts[bucket]}. {bucket === "done" ? "Son los más recientes." : "Al resolver estos aparecen los siguientes."}</p>}
        </>}
    </div>
  </>
}
