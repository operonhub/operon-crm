"use server"

import { revalidatePath } from "next/cache"
import { authorizationMessage, requireMember } from "@/lib/auth"
import type { ActionResult } from "@/lib/action-result"
import { salesHermesConfig } from "@/lib/reservas-hermes"
import { buildOffer, OFFER_FIELDS, type OfferForm } from "@/lib/jordan-offer"

export async function saveJordanOffer(_prev: unknown, form: FormData): Promise<ActionResult> {
  let member
  try { member = await requireMember() } catch (error) { return { error: authorizationMessage(error) } }
  const config = salesHermesConfig()
  if (!config) return { error: "La conexión con Jordan no está configurada." }
  const values = Object.fromEntries(OFFER_FIELDS.map(f => [f.name, String(form.get(f.name) ?? "").trim().slice(0, 1500)])) as OfferForm
  const approve = form.get("approve") === "on"
  const previous = Number(form.get("version") ?? "0")
  const approver = member.profile.full_name ?? member.user.email ?? "Equipo Operon"
  const built = buildOffer(values, approve, Number.isFinite(previous) ? previous + 1 : 1, approver, new Date())
  if ("error" in built) return { error: built.error }
  try {
    const response = await fetch(`${config.baseUrl}/v1/operon/jordan/offer`, {
      method: "PUT", redirect: "error", cache: "no-store", signal: AbortSignal.timeout(8000),
      headers: { Authorization: `Bearer ${config.apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ form: { ...values, version: built.offer.version, approved: approve }, offer: built.offer }),
    })
    if (!response.ok) return { error: "Jordan no confirmó el guardado. Reintentá en un minuto." }
  } catch { return { error: "No se pudo conectar con Jordan. Reintentá en un minuto." } }
  revalidatePath("/reservas-prospectos/oferta")
  return { ok: true, message: approve ? `Guardado y aprobado (versión ${built.offer.version}). Jordan ya lo usa en la próxima respuesta.` : "Guardado como borrador. Jordan no lo usa hasta que lo apruebes." }
}
