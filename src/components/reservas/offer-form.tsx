"use client"
import { useActionState } from "react"
import { saveJordanOffer } from "@/app/(app)/reservas-prospectos/oferta/actions"
import type { ActionResult } from "@/lib/action-result"
import { OFFER_FIELDS } from "@/lib/jordan-offer"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"

export function OfferFormView({ initial, version }: { initial: Record<string, string>; version: number }) {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(saveJordanOffer, null)
  return <form action={action} className="space-y-5 rounded-xl border bg-card p-5">
    <input type="hidden" name="version" value={version} />
    {OFFER_FIELDS.map(field => <div key={field.name} className="space-y-1.5">
      <label htmlFor={field.name} className="block text-sm font-medium">{field.label}{field.required && <span className="text-muted-foreground"> *</span>}</label>
      <p className="text-xs text-muted-foreground">{field.help}</p>
      <Textarea id={field.name} name={field.name} rows={field.rows} maxLength={1500}
        defaultValue={typeof initial[field.name] === "string" ? initial[field.name] : ""} placeholder={field.placeholder} />
    </div>)}
    <label className="flex items-start gap-2 rounded-lg border p-3 text-sm">
      <input type="checkbox" name="approve" className="mt-1" defaultChecked={Boolean(initial.approved)} />
      <span><b>Apruebo esta información.</b> Jordan la va a usar con los prospectos. Si no lo marcás, queda guardado como borrador.</span>
    </label>
    <div className="flex items-center gap-3">
      <Button type="submit" disabled={pending}>{pending ? "Guardando…" : "Guardar"}</Button>
      {state && <p role="status" className={"error" in state ? "text-sm text-destructive" : "text-sm text-muted-foreground"}>
        {"error" in state ? state.error : state.message}
      </p>}
    </div>
  </form>
}
