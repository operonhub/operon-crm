import Link from "next/link"
import { ArrowLeft } from "lucide-react"
import { requireMember } from "@/lib/auth"
import { salesHermesConfig } from "@/lib/reservas-hermes"
import { PageHeader } from "@/components/page-header"
import { Button } from "@/components/ui/button"
import { OfferFormView } from "@/components/reservas/offer-form"

export const dynamic = "force-dynamic"

export default async function JordanOfferPage() {
  await requireMember()
  const config = salesHermesConfig()
  let saved: { form?: Record<string, unknown> | null; offer?: Record<string, unknown> | null } | null = null
  if (config) {
    try {
      const response = await fetch(`${config.baseUrl}/v1/operon/jordan/offer`, {
        cache: "no-store", redirect: "error", signal: AbortSignal.timeout(6000),
        headers: { Authorization: `Bearer ${config.apiKey}` },
      })
      if (response.ok) saved = await response.json()
    } catch { saved = null }
  }
  const offer = saved?.offer ?? null
  return <>
    <PageHeader title="Qué vende Jordan" eyebrow="Operon Reservas · Agente comercial"
      description="Completá esto en palabras simples. Jordan sólo usa lo que esté aprobado; si falta algo, deriva la consulta a ustedes.">
      <Button variant="outline" nativeButton={false} render={<Link href="/reservas-prospectos" />}><ArrowLeft /> Volver</Button>
    </PageHeader>
    <div className="mx-auto max-w-3xl space-y-4 p-4 sm:p-6">
      {!config && <p role="alert" className="text-sm text-destructive">La conexión con Jordan no está configurada.</p>}
      {offer && <p className="rounded-lg border bg-card p-3 text-sm">
        {offer.status === "approved"
          ? <>Jordan está usando la <b>versión {String(offer.version)}</b>, aprobada por {String(offer.approved_by)}.</>
          : <>Hay un borrador guardado (versión {String(offer.version)}). Jordan todavía no lo usa.</>}
      </p>}
      <OfferFormView initial={(saved?.form ?? {}) as Record<string, string>} version={Number(offer?.version ?? 0)} />
    </div>
  </>
}
