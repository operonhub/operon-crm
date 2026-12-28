"use server"

import { revalidatePath } from "next/cache"
import { authorizationMessage, requireMember } from "@/lib/auth"
import type { ActionResult } from "@/lib/action-result"
import { evolutionConfig, sendEvolutionText } from "@/lib/evolution"

const path = "/reservas-prospectos/lotes"
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const PREPARE_ERRORS: Record<string, string> = {
  no_eligible_contacts: "No hay suficientes alojamientos sin contactar para esa cantidad. Probá con una tanda más chica.",
  daily_batch_exists: "Ya hay una tanda para hoy. Frenala si querés armar otra.",
  window_closed: "Esa tanda ya no entra en el horario de hoy (hasta las 20:00). Probá con menos o mañana.",
}

export async function prepareFirstContactBatch(_previous: ActionResult | null, form: FormData): Promise<ActionResult> {
  let member
  try { member = await requireMember() } catch (error) { return { error: authorizationMessage(error) } }
  const count = String(form.get("count") ?? "")
  if (!["5", "10", "15", "20"].includes(count)) return { error: "Elegí 5, 10, 15 o 20." }
  const { data, error } = await member.supabase.rpc("prepare_reservas_first_contact_batch", { p_count: Number(count), p_mode: "scheduled" })
  const result = data as { ok?: boolean; error?: string; count?: number } | null
  if (error || !result?.ok) return { error: PREPARE_ERRORS[result?.error ?? ""] ?? "No se pudo preparar la tanda. No se envió nada." }
  revalidatePath(path)
  return { ok: true, message: `Tanda de ${result.count} lista, todavía no sale nada. Revisala y tocá «Aprobar y enviar».` }
}

export async function approveFirstContactBatch(_previous: ActionResult | null, form: FormData): Promise<ActionResult> {
  let member
  try { member = await requireMember() } catch (error) { return { error: authorizationMessage(error) } }
  const batchId = String(form.get("batch_id") ?? "")
  if (!uuid.test(batchId)) return { error: "Tanda inválida." }
  const { data, error } = await member.supabase.rpc("approve_reservas_first_contact_batch", { p_batch_id: batchId })
  const result = data as { ok?: boolean; error?: string; status?: string } | null
  if (error || !result?.ok || result.status !== "approved") return { error: result?.error === "preview_stale"
    ? "Algo cambió desde que la preparaste (contacto, teléfono o fecha). Frenala y prepará otra."
    : "No se pudo aprobar la tanda." }
  revalidatePath(path)
  return { ok: true, message: "Aprobada. Los mensajes salen solos, de a uno, en los horarios indicados." }
}

export async function cancelFirstContactBatch(_previous: ActionResult | null, form: FormData): Promise<ActionResult> {
  let member
  try { member = await requireMember() } catch (error) { return { error: authorizationMessage(error) } }
  const batchId = String(form.get("batch_id") ?? "")
  if (!uuid.test(batchId)) return { error: "Tanda inválida." }
  const { data, error } = await member.supabase.rpc("cancel_reservas_first_contact_batch", { p_batch_id: batchId })
  const result = data as { ok?: boolean; skipped?: number } | null
  if (error || !result?.ok) return { error: "No se pudo frenar la tanda." }
  revalidatePath(path)
  return { ok: true, message: `Tanda frenada. ${result.skipped ?? 0} mensajes no se van a enviar.` }
}

const CLAIM_ERRORS: Record<string, string> = {
  previous_send_unresolved: "Hay un envío sin confirmar. Resolvelo antes de mandar otro.",
  outside_window: "Fuera de horario: los primeros contactos se envían entre las 9:30 y las 20:30.",
  no_longer_eligible: "Este alojamiento ya no se puede contactar (tiene chat, contacto previo o bloqueo). Se omitió.",
  not_pending: "Este mensaje ya no está pendiente.",
  batch_not_sendable: "Esta tanda no se envía desde acá.",
  not_found: "No encontramos ese mensaje.",
}

function itemId(form: FormData) {
  const id = String(form.get("item_id") ?? "")
  return uuid.test(id) ? id : null
}

export async function saveFirstContactDraft(_previous: ActionResult | null, form: FormData): Promise<ActionResult> {
  let member
  try { member = await requireMember() } catch (error) { return { error: authorizationMessage(error) } }
  const id = itemId(form)
  if (!id) return { error: "Mensaje inválido." }
  const body = String(form.get("message") ?? "").trim()
  if (!body || body.length > 1000) return { error: "El mensaje tiene que tener entre 1 y 1000 caracteres." }
  const { data, error } = await member.supabase.rpc("update_reservas_first_contact_draft", { p_item_id: id, p_body: body })
  const result = data as { ok?: boolean } | null
  if (error || !result?.ok) return { error: "No se pudo guardar. Puede que el mensaje ya se haya enviado." }
  revalidatePath(path)
  return { ok: true, message: "Borrador guardado." }
}

export async function sendFirstContactItem(_previous: ActionResult | null, form: FormData): Promise<ActionResult> {
  let member
  try { member = await requireMember() } catch (error) { return { error: authorizationMessage(error) } }
  const id = itemId(form)
  if (!id) return { error: "Mensaje inválido." }
  const config = evolutionConfig()
  if (!config) return { error: "Envío no configurado: faltan las credenciales de Evolution en el servidor. No se envió nada." }

  // Si hay cambios sin guardar en el borrador, se guardan antes de reservar el envío.
  const edited = form.get("message")
  if (typeof edited === "string") {
    const body = edited.trim()
    if (!body || body.length > 1000) return { error: "El mensaje tiene que tener entre 1 y 1000 caracteres." }
    const saved = await member.supabase.rpc("update_reservas_first_contact_draft", { p_item_id: id, p_body: body })
    if (saved.error || !(saved.data as { ok?: boolean } | null)?.ok) return { error: "No se pudo guardar el borrador. No se envió nada." }
  }

  const claimed = await member.supabase.rpc("claim_reservas_first_contact_manual", { p_item_id: id })
  const claim = claimed.data as { ok?: boolean; error?: string; wait_seconds?: number; item?: { id: string; phone_e164: string; message: string } } | null
  if (claimed.error || !claim?.ok || !claim.item) {
    revalidatePath(path)
    if (claim?.error === "too_soon") return { error: `Esperá ${claim.wait_seconds ?? 120} segundos entre envíos para cuidar el número.` }
    return { error: CLAIM_ERRORS[claim?.error ?? ""] ?? "No se pudo reservar el envío. No se envió nada." }
  }

  const sent = await sendEvolutionText({ phoneE164: claim.item.phone_e164, text: claim.item.message }, { config })
  if (sent.status === "unknown") {
    // Queda en "enviando": una persona confirma si salió. Nunca se reintenta solo.
    revalidatePath(path)
    return { error: "Evolution no respondió a tiempo. Revisá en WhatsApp si el mensaje salió y marcalo abajo." }
  }
  const completed = await member.supabase.rpc("complete_reservas_first_contact_manual", sent.status === "sent"
    ? { p_item_id: claim.item.id, p_status: "sent", p_provider_message_id: sent.providerMessageId ?? undefined }
    : { p_item_id: claim.item.id, p_status: "failed", p_error: `evolution_${sent.reason}` })
  revalidatePath(path)
  if (completed.error || !(completed.data as { ok?: boolean } | null)?.ok) {
    return { error: sent.status === "sent"
      ? "El mensaje salió, pero no se pudo registrar. Marcalo como enviado abajo."
      : "Evolution rechazó el envío y no se pudo registrar el error." }
  }
  return sent.status === "sent" ? { ok: true, message: "Enviado." } : { error: `Evolution no lo envió (${sent.reason}). Quedó marcado como fallido.` }
}

export async function resolveFirstContactItem(_previous: ActionResult | null, form: FormData): Promise<ActionResult> {
  let member
  try { member = await requireMember() } catch (error) { return { error: authorizationMessage(error) } }
  const id = itemId(form)
  const outcome = String(form.get("outcome") ?? "")
  if (!id || !["sent", "failed"].includes(outcome)) return { error: "Opción inválida." }
  const { data, error } = await member.supabase.rpc("complete_reservas_first_contact_manual", outcome === "sent"
    ? { p_item_id: id, p_status: "sent", p_error: "confirmado_a_mano" }
    : { p_item_id: id, p_status: "failed", p_error: "no_salio_confirmado_a_mano" })
  if (error || !(data as { ok?: boolean } | null)?.ok) return { error: "No se pudo registrar." }
  revalidatePath(path)
  return { ok: true, message: outcome === "sent" ? "Marcado como enviado." : "Marcado como no enviado." }
}
