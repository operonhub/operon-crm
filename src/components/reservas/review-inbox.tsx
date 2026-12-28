"use client"

import { useEffect, useMemo, useRef, useState, useTransition } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowLeft, Bot, CalendarCheck, Check, ChevronLeft, ChevronRight, CircleCheck, Mic, Paperclip, RefreshCw, Search, Sun, X } from "lucide-react"
import { toast } from "sonner"
import { bookReservasMeeting, prepareReservasWithAgent, queueReservasReply, reviewReservasAgent } from "@/app/(app)/reservas-prospectos/actions"
import type { ActionResult } from "@/lib/action-result"
import { placeLabel, REVIEW_BUCKETS, runStatus, timeAgo, type ReviewBucket, type ReviewItem, type ReviewMessage } from "@/lib/reservas-inbox"
import { reservasTimestamp } from "@/lib/reservas-sales"
import { cn } from "@/lib/utils"
import { EmptyState } from "@/components/shell/empty-state"
import { SeasonBadge } from "@/components/reservas/season-badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"

const MAX_DRAFT = 2000
const STATUS_TONE = {
  primary: "bg-primary", warning: "bg-warning", success: "bg-success", destructive: "bg-destructive", muted: "bg-muted-foreground/40",
}

function lastInbound(item: ReviewItem) {
  return item.messages.findLast(message => message.direction === "inbound")
}
function messageText(message: ReviewMessage | undefined) {
  return message?.body || message?.transcript || (message?.has_attachment ? "Adjunto" : "")
}

function ListRow({ item, selected, now, pilot, onSelect }: { item: ReviewItem; selected: boolean; now: number; pilot: boolean; onSelect: () => void }) {
  const status = runStatus(item.run, item.stale, pilot), inbound = lastInbound(item)
  return <li>
    <button type="button" onClick={onSelect} aria-current={selected ? "true" : undefined}
      className={cn("w-full border-b px-4 py-3 text-left outline-none transition-colors duration-150 focus-visible:bg-muted focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
        selected ? "bg-accent" : "hover:bg-muted/60")}>
      <span className="flex items-baseline justify-between gap-3">
        <span className="truncate font-medium">{item.name}</span>
        <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{timeAgo(inbound?.sent_at ?? item.run.created_at, now)}</span>
      </span>
      <span className="mt-0.5 line-clamp-1 text-sm text-muted-foreground">{messageText(inbound) || "Sin mensajes sincronizados"}</span>
      <span className="mt-2 flex items-center justify-between gap-2 text-xs">
        <span className="flex min-w-0 items-center gap-1.5"><span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full", STATUS_TONE[status.tone])} /><span className="truncate">{status.label}</span></span>
        <span className="flex min-w-0 items-center gap-1 text-muted-foreground">{item.season === "alta" && <Sun className="size-3 shrink-0" aria-label="Temporada alta" />}<span className="truncate">{item.destination_source === "telefono" ? item.region : placeLabel(item)}</span></span>
      </span>
    </button>
  </li>
}

function Conversation({ item }: { item: ReviewItem }) {
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }) }, [item.prospect_id, item.messages.length])
  if (item.messages.length === 0) return <div className="flex flex-1 items-center justify-center p-6 text-center text-sm text-muted-foreground">No hay mensajes sincronizados para este alojamiento.</div>
  return <div className="min-h-0 flex-1 overflow-y-auto bg-muted/30 px-4 py-4 sm:px-6" tabIndex={0} role="log" aria-label={`Conversación con ${item.name}`}>
    <ol className="space-y-2">
      {item.messages.map(message => {
        const mine = message.direction === "outbound"
        return <li key={message.id} className={cn("flex", mine ? "justify-end" : "justify-start")}>
          <div className={cn("max-w-[85%] rounded-2xl px-3.5 py-2 text-sm sm:max-w-[70%]", mine ? "bg-accent text-accent-foreground" : "border bg-card")}>
            <span className="sr-only">{mine ? "Operon: " : `${item.name}: `}</span>
            {message.body && <p className="break-words whitespace-pre-wrap">{message.body}</p>}
            {message.transcript && <p className="mt-1 flex gap-1.5 whitespace-pre-wrap"><Mic className="mt-0.5 size-3.5 shrink-0" aria-label="Audio transcripto" />{message.transcript}</p>}
            {message.has_attachment && !message.transcript && <p className="mt-1 flex items-center gap-1.5 text-xs"><Paperclip className="size-3.5" />Adjunto, abrilo en el chat</p>}
            <time dateTime={message.sent_at} className="mt-1 block text-right text-xs tabular-nums opacity-70">{reservasTimestamp(message.sent_at)}</time>
          </div>
        </li>
      })}
    </ol>
    <div ref={end} />
  </div>
}

type Run = (action: (form: FormData) => Promise<ActionResult>, fields: Record<string, string>, success: string, leaves?: boolean) => void

function Composer({ item, draft, onDraft, pending, agentReady, pilot, run }: {
  item: ReviewItem; draft: string; onDraft: (value: string) => void; pending: boolean; agentReady: boolean; pilot: boolean; run: Run
}) {
  const current = item.run, result = current.result, action = result?.action, runId = { run_id: current.id }
  const open = current.status === "review" && current.approval === "pending"
  const writable = open && !item.stale && (action === "draft_message" || action === "follow_up")
  const booking = open && !item.stale && action === "book_meeting"
  const retryable = !item.do_not_contact && (item.stale || current.status === "failed" || (current.status === "blocked" && current.error_code === "context_changed"))
  const dismiss = (label: string) => <Button type="button" variant="outline" size="lg" disabled={pending}
    onClick={() => run(reviewReservasAgent, { ...runId, decision: "rejected" }, "Listo, salió de tus pendientes.", true)}><X />{label}</Button>

  return <div className="max-h-[55%] shrink-0 space-y-3 overflow-y-auto border-t bg-card p-4 sm:px-6">
    {result && <details className="group text-sm">
      <summary className="cursor-pointer text-muted-foreground outline-none hover:text-foreground focus-visible:underline">
        <Bot className="mr-1.5 inline size-4 align-text-bottom" aria-hidden="true" />Por qué lo propone · {Math.round(result.confidence * 100)}% de confianza
      </summary>
      <p className="mt-2 whitespace-pre-wrap">{result.reason}</p>
    </details>}
    {writable && <>
      <label htmlFor="review-draft" className="sr-only">Borrador para {item.name}</label>
      <Textarea id="review-draft" value={draft} onChange={event => onDraft(event.target.value)} maxLength={MAX_DRAFT} disabled={pending} className="max-h-60 min-h-28 bg-background" />
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" size="lg" disabled={pending || !draft.trim()}
          onClick={() => run(reviewReservasAgent, { ...runId, decision: "approved", message: draft }, `Respuesta aprobada para ${item.name}.`, true)}><Check />{pending ? "Guardando…" : "Aprobar respuesta"}</Button>
        {dismiss("Descartar")}
        <span className="ml-auto text-xs tabular-nums text-muted-foreground">{draft.length > MAX_DRAFT * .9 ? `${draft.length} de ${MAX_DRAFT}` : draft !== result?.draft ? "Editado" : ""}</span>
      </div>
    </>}
    {booking && result?.meeting && <>
      <p className="flex items-center gap-2 font-medium"><CalendarCheck className="size-4" />{reservasTimestamp(result.meeting.start)}</p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="lg" disabled={pending} onClick={() => run(reviewReservasAgent, { ...runId, decision: "approved" }, `Reunión agendada con ${item.name}.`, true)}><Check />Aprobar y agendar</Button>
        {dismiss("Descartar")}
      </div>
    </>}
    {open && !item.stale && action === "request_human" && <>
      <p className="text-sm">El agente no puede resolverlo solo. Respondé desde el chat y después marcalo como resuelto.</p>
      {dismiss("Marcar resuelto")}
    </>}
    {retryable && <>
      <p className="text-sm">{current.status === "failed" ? "El análisis no terminó." : "La conversación cambió después de preparar este borrador, así que ya no se puede aprobar."}</p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="lg" disabled={pending || !agentReady} onClick={() => run(prepareReservasWithAgent, { prospect_id: item.prospect_id, request_id: crypto.randomUUID() }, "Preparando un borrador nuevo.")}><RefreshCw />Preparar de nuevo</Button>
        {open && dismiss("Descartar")}
      </div>
      {!agentReady && <p className="text-xs text-muted-foreground">El agente está apagado en este entorno.</p>}
    </>}
    {current.approval === "approved" && <>
      {current.approved_message && <p className="max-h-40 overflow-y-auto text-sm whitespace-pre-wrap">{current.approved_message}</p>}
      <p className="text-sm text-muted-foreground">{runStatus(current, item.stale, pilot).label}</p>
      {action === "book_meeting" && !current.appointment_id && <Button type="button" size="lg" variant="outline" disabled={pending} onClick={() => run(bookReservasMeeting, runId, "Reunión guardada en la agenda.")}>Reintentar agenda</Button>}
      {action !== "book_meeting" && current.delivery_state === "none" && <Button type="button" size="lg" variant="outline" disabled={pending} onClick={() => run(queueReservasReply, runId, pilot ? "El envío ya estaba registrado." : "La cola confirmó la recepción.")}>{pilot ? "Enviar por WhatsApp (piloto)" : "Confirmar en la cola"}</Button>}
      {current.appointment_id && <Link href="/calendario" className="text-sm underline">Ver en el calendario</Link>}
    </>}
    {["queued", "running"].includes(current.status) && <p className="text-sm text-muted-foreground">El agente está leyendo la conversación. Cuando termine vas a ver el borrador acá.</p>}
    {item.older_pending > 0 && <p className="text-xs text-muted-foreground">{item.older_pending === 1 ? "Hay 1 borrador anterior, reemplazado por éste." : `Hay ${item.older_pending} borradores anteriores, reemplazados por éste.`}</p>}
  </div>
}

export function ReviewInbox({ bucket, items, now, agentReady, pilot = false }: { bucket: ReviewBucket; items: ReviewItem[]; now: number; agentReady: boolean; pilot?: boolean }) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [selectedId, setSelectedId] = useState(items[0]?.prospect_id ?? null)
  // En el teléfono se ve la lista o el detalle, nunca los dos.
  const [detailOpen, setDetailOpen] = useState(false)
  const [lastIndex, setLastIndex] = useState(0)
  const [search, setSearch] = useState("")
  const [peakOnly, setPeakOnly] = useState(false)
  // Por ejecución: cambiar de alojamiento no pierde lo que estabas editando.
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [resolved, setResolved] = useState<ReadonlySet<string>>(new Set())

  const visible = useMemo(() => {
    const term = search.trim().toLocaleLowerCase("es-AR")
    return items.filter(item => !resolved.has(item.run.id) && (!peakOnly || item.season === "alta")
      && (!term || `${item.name} ${item.phone_e164} ${placeLabel(item)}`.toLocaleLowerCase("es-AR").includes(term)))
  }, [items, peakOnly, resolved, search])
  // Si el elegido salió de la lista al refrescar, se sigue desde el mismo lugar.
  const found = visible.findIndex(item => item.prospect_id === selectedId)
  const index = found >= 0 ? found : Math.max(0, Math.min(lastIndex, visible.length - 1))
  const item = visible[index]

  const run: Run = (action, fields, success, leaves = false) => {
    if (!item) return
    const form = new FormData()
    Object.entries(fields).forEach(([key, value]) => form.set(key, value))
    const next = visible[index + 1] ?? visible[index - 1]
    setLastIndex(index)
    startTransition(async () => {
      let result: ActionResult
      try { result = await action(form) } catch { result = { error: "Se cortó la conexión. Revisá el estado antes de reintentar." } }
      if ("error" in result) toast.error(result.error)
      else {
        toast.success(result.message ?? success)
        if (leaves) { setResolved(previous => new Set(previous).add(item.run.id)); setSelectedId(next?.prospect_id ?? null); if (!next) setDetailOpen(false) }
      }
      // También ante un error: la aprobación puede haber quedado guardada.
      router.refresh()
    })
  }

  const filtering = Boolean(search.trim()) || peakOnly
  if (visible.length === 0 && !filtering) return <EmptyState icon={<CircleCheck />} title={REVIEW_BUCKETS[bucket].empty} description={REVIEW_BUCKETS[bucket].hint} />

  return <div className="grid h-[calc(100dvh-17rem)] min-h-[30rem] grid-cols-1 overflow-hidden rounded-2xl border bg-card shadow-sm lg:grid-cols-[21rem_minmax(0,1fr)]">
    <section aria-label="Alojamientos" className={cn("flex min-h-0 min-w-0 flex-col lg:border-r", detailOpen && "hidden lg:flex")}>
      <div className="flex items-center gap-2 border-b p-3">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute top-2 left-2.5 size-4 text-muted-foreground" aria-hidden="true" />
          <Input value={search} onChange={event => setSearch(event.target.value)} placeholder="Buscar alojamiento" aria-label="Buscar alojamiento" className="pl-8" />
        </div>
        <Button type="button" variant={peakOnly ? "default" : "outline"} aria-pressed={peakOnly} aria-label="Sólo temporada alta" onClick={() => setPeakOnly(value => !value)}><Sun />Alta</Button>
      </div>
      {visible.length === 0 ? <p className="p-6 text-center text-sm text-muted-foreground">Nada coincide con la búsqueda.</p>
        : <ul className="min-h-0 flex-1 overflow-y-auto">{visible.map(row => <ListRow key={row.prospect_id} item={row} now={now} pilot={pilot} selected={row.prospect_id === item?.prospect_id}
          onSelect={() => { setSelectedId(row.prospect_id); setDetailOpen(true) }} />)}</ul>}
    </section>
    <section aria-label="Detalle" className={cn("min-h-0 min-w-0 flex-col bg-card lg:static lg:z-auto lg:flex", detailOpen ? "fixed inset-0 z-50 flex" : "hidden")}>
      {item ? <>
        <header className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b px-4 py-3 sm:px-6">
          <Button type="button" variant="ghost" size="icon" className="size-10 lg:hidden" aria-label="Volver a la lista" onClick={() => setDetailOpen(false)}><ArrowLeft /></Button>
          <div className="min-w-0 flex-1 basis-3/5 sm:basis-0">
            <h2 className="truncate font-heading text-lg font-semibold"><Link href={`/leads/${item.lead_id}`} className="hover:underline">{item.name}</Link></h2>
            <p className="truncate text-xs text-muted-foreground">{placeLabel(item)} · {item.phone_e164}</p>
          </div>
          <SeasonBadge season={item.season} className="hidden sm:inline-flex" />
          {item.conversation_id && <Button variant="outline" nativeButton={false} render={<Link href={`/bandeja?tab=chats&canal=whatsapp&conversation=${item.conversation_id}`} />}>Abrir chat</Button>}
          <div className="ml-auto flex items-center gap-1">
            <Button type="button" variant="ghost" size="icon" aria-label="Alojamiento anterior" disabled={index === 0} onClick={() => setSelectedId(visible[index - 1].prospect_id)}><ChevronLeft /></Button>
            <span className="text-xs tabular-nums text-muted-foreground">{index + 1} de {visible.length}</span>
            <Button type="button" variant="ghost" size="icon" aria-label="Alojamiento siguiente" disabled={index >= visible.length - 1} onClick={() => setSelectedId(visible[index + 1].prospect_id)}><ChevronRight /></Button>
          </div>
        </header>
        <Conversation item={item} />
        <Composer key={item.run.id} item={item} pending={pending} agentReady={agentReady} pilot={pilot} run={run}
          draft={drafts[item.run.id] ?? item.run.result?.draft ?? ""} onDraft={value => setDrafts(previous => ({ ...previous, [item.run.id]: value }))} />
      </> : <div className="flex flex-1 items-center justify-center p-6 text-sm text-muted-foreground">Elegí un alojamiento.</div>}
    </section>
  </div>
}
