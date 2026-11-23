"use client"

import { useActionState } from "react"
import { approveFirstContactBatch, cancelFirstContactBatch, prepareFirstContactBatch } from "./actions"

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
