"use server"

import { revalidatePath } from "next/cache"
import { authorizationMessage, requireMember } from "@/lib/auth"
import type { ActionResult } from "@/lib/action-result"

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
  const { data, error } = await member.supabase.rpc("prepare_reservas_first_contact_batch", { p_count: Number(count) })
  const result = data as { ok?: boolean; error?: string; count?: number } | null
  if (error || !result?.ok) return { error: PREPARE_ERRORS[result?.error ?? ""] ?? "No se pudo preparar la tanda. No se envió nada." }
  revalidatePath(path)
  return { ok: true, message: `Tanda de ${result.count} lista para revisar. Todavía no se envió nada.` }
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
  return { ok: true, message: "Aprobada. Los mensajes salen de a uno en los horarios indicados." }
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
