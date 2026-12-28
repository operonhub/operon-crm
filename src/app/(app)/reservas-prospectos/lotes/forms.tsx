"use client"

import { useActionState, useEffect, useState } from "react"
import { approveFirstContactBatch, cancelFirstContactBatch, prepareFirstContactBatch, resolveFirstContactItem, saveFirstContactDraft, sendFirstContactItem } from "./actions"

export function PrepareBatchForm() {
  const [state, action, pending] = useActionState(prepareFirstContactBatch, null)
  return <form action={action} className="flex flex-wrap items-end gap-3 rounded-lg border bg-card p-4">
    <div><label htmlFor="batch-count" className="block text-sm font-medium">Cantidad de alojamientos</label>
      <select id="batch-count" name="count" defaultValue="5" className="mt-1 rounded-md border bg-background p-2 text-sm">
        {[5, 10, 15, 20].map(size => <option key={size} value={size}>{size}</option>)}
      </select></div>
    <button type="submit" disabled={pending} className="rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground">{pending ? "Preparando…" : "Preparar tanda de hoy"}</button>
    {state && <span role="status" className={"error" in state ? "text-sm text-destructive" : "text-sm"}>{"error" in state ? state.error : state.message}</span>}
  </form>
}

export function ApproveBatchForm({ batchId }: { batchId: string }) {
  const [state, action, pending] = useActionState(approveFirstContactBatch, null)
  return <form action={action} className="flex flex-wrap items-center gap-3">
    <input type="hidden" name="batch_id" value={batchId} />
    <button type="submit" disabled={pending} className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">{pending ? "Aprobando…" : "Aprobar y enviar"}</button>
    {state && <span role="status" className={"error" in state ? "text-sm text-destructive" : "text-sm"}>{"error" in state ? state.error : state.message}</span>}
  </form>
}

export function CancelBatchForm({ batchId }: { batchId: string }) {
  const [state, action, pending] = useActionState(cancelFirstContactBatch, null)
  return <form action={action} className="flex flex-wrap items-center gap-3">
    <input type="hidden" name="batch_id" value={batchId} />
    <button type="submit" disabled={pending} className="rounded-md border px-3 py-2 text-sm font-medium">{pending ? "Frenando…" : "Frenar tanda"}</button>
    {state && <span role="status" className={"error" in state ? "text-sm text-destructive" : "text-sm"}>{"error" in state ? state.error : state.message}</span>}
  </form>
}

function Feedback({ state }: { state: { error: string } | { ok: true; message?: string } | null }) {
  if (!state) return null
  return <span role={"error" in state ? "alert" : "status"} className={"error" in state ? "text-sm text-destructive" : "text-sm text-muted-foreground"}>{"error" in state ? state.error : state.message}</span>
}

/** Segundos que faltan para poder enviar, corregidos por la diferencia de reloj con el servidor. */
function useWait(nextSendAt: string | null, serverNow: string) {
  const [offset] = useState(() => Date.now() - Date.parse(serverNow))
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!nextSendAt) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [nextSendAt])
  return nextSendAt ? Math.max(0, Math.ceil((Date.parse(nextSendAt) - (now - offset)) / 1000)) : 0
}

export function DraftItemForm({ itemId, message, nextSendAt, serverNow, blocked }: {
  itemId: string; message: string; nextSendAt: string | null; serverNow: string; blocked: boolean
}) {
  const [sendState, send, sending] = useActionState(sendFirstContactItem, null)
  const [saveState, save, saving] = useActionState(saveFirstContactDraft, null)
  const [draft, setDraft] = useState(message)
  const wait = useWait(nextSendAt, serverNow)
  const busy = sending || saving
  const label = sending ? "Enviando…" : blocked ? "Hay un envío sin confirmar" : wait > 0 ? `Enviar en ${Math.floor(wait / 60)}:${String(wait % 60).padStart(2, "0")}` : "Enviar"
  return <form action={send} className="relative mt-2 space-y-2">
    <input type="hidden" name="item_id" value={itemId} />
    <label htmlFor={`draft-${itemId}`} className="sr-only">Mensaje</label>
    <textarea id={`draft-${itemId}`} name="message" value={draft} onChange={event => setDraft(event.target.value)} rows={7} maxLength={1000}
      className="w-full rounded-md border bg-background p-2 text-sm" />
    <div className="flex flex-wrap items-center gap-3">
      <button type="submit" suppressHydrationWarning disabled={busy || blocked || wait > 0 || !draft.trim()} className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50">{label}</button>
      <button type="submit" formAction={save} disabled={busy || draft.trim() === message.trim() || !draft.trim()} className="rounded-md border px-3 py-2 text-sm disabled:opacity-50">{saving ? "Guardando…" : "Guardar cambios"}</button>
      <Feedback state={sendState ?? saveState} />
    </div>
  </form>
}

export function ResolveItemForm({ itemId }: { itemId: string }) {
  const [state, action, pending] = useActionState(resolveFirstContactItem, null)
  return <form action={action} className="mt-2 flex flex-wrap items-center gap-3">
    <input type="hidden" name="item_id" value={itemId} />
    <span className="text-sm">¿El mensaje llegó a WhatsApp?</span>
    <button type="submit" name="outcome" value="sent" disabled={pending} className="rounded-md bg-primary px-3 py-1.5 text-sm text-primary-foreground">Sí, salió</button>
    <button type="submit" name="outcome" value="failed" disabled={pending} className="rounded-md border px-3 py-1.5 text-sm">No salió</button>
    <Feedback state={state} />
  </form>
}
