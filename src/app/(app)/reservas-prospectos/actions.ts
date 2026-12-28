"use server"

import { revalidatePath } from "next/cache"
import { authorizationMessage, requireMember } from "@/lib/auth"
import type { ActionResult } from "@/lib/action-result"
import { argentineInputTimestamp } from "@/lib/reservas-sales"
import { salesHermesConfig, salesPilotAllowedPhone } from "@/lib/reservas-hermes"
import { readZernioConfig } from "@/lib/zernio/config"
import { sendMessage, zernioRequest } from "@/lib/zernio/client"
import { createClient } from "@supabase/supabase-js"

const PILOT_SEND_DISABLED = "Aprobado. Envío deshabilitado en el piloto: no se mandó nada por WhatsApp."

function revalidateReservas() {
  revalidatePath("/reservas-prospectos")
  revalidatePath("/reservas-prospectos/respuestas")
}

export async function prepareReservasWithAgent(form: FormData): Promise<ActionResult> {
  let member
  try { member = await requireMember() } catch (error) { return { error: authorizationMessage(error) } }
  if (process.env.RESERVAS_AGENT_READY !== "true") return { error: "Falta completar y probar la conexión del perfil de ventas de Hermes." }
  const prospectId = String(form.get("prospect_id") ?? "")
  const requestId = String(form.get("request_id") ?? "")
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
  if (!uuid.test(prospectId) || !uuid.test(requestId)) return { error: "Solicitud inválida." }
  if (process.env.RESERVAS_JORDAN_PILOT_MODE === "true") {
    const config = salesHermesConfig()
    const token = process.env.N8N_INGEST_SECRET
    if (!config || !token) return { error: "El piloto de Jordan no está configurado." }
    const { data, error: lookupError } = await member.supabase.rpc("get_reservas_contact_state", {
      p_secret: token, p_prospect_id: prospectId,
    })
    const prospect = data as { ok?: boolean; phone_e164?: string; do_not_contact?: boolean } | null
    if (lookupError || !prospect?.ok || prospect.do_not_contact !== false ||
        !await salesPilotAllowedPhone(config, prospect.phone_e164 ?? "")) {
      return { error: "El piloto está habilitado sólo para el contacto autorizado." }
    }
  }
  const { data, error } = await member.supabase.rpc("request_reservas_agent", { p_prospect_id: prospectId, p_request_id: requestId })
  const result = data as { ok?: boolean; run_id?: string; status?: string } | null
  if (error || !result?.ok || !result.run_id) return { error: "El agente interviene después de la respuesta al primer mensaje. Revisá la conversación y si el contacto está bloqueado." }
  if (result.status !== "queued") return { ok: true }
  const token = process.env.N8N_INGEST_SECRET
  if (!token) return { error: "No está configurada la conexión con n8n." }
  try {
    const response = await fetch("https://automatizaciones-n8n.mtgb7s.easypanel.host/webhook/operon-reservas-agente", {
      method: "POST", headers: { "Authorization": `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ run_id: result.run_id }), signal: AbortSignal.timeout(15000), cache: "no-store",
    })
    const accepted = await response.json() as { ok?: boolean }
    if (!response.ok || accepted.ok !== true) return { error: "n8n no confirmó la solicitud. No se enviaron mensajes." }
  } catch { return { error: "No se pudo confirmar la respuesta de n8n. Revisá el estado antes de reintentar." } }
  revalidateReservas()
  return { ok: true }
}

/** Pilot only: links the authorized number's unassigned WhatsApp chat to its own prospect. */
export async function linkPilotConversation(form: FormData): Promise<ActionResult> {
  let member
  try { member = await requireMember() } catch (error) { return { error: authorizationMessage(error) } }
  if (process.env.RESERVAS_JORDAN_PILOT_MODE !== "true") return { error: "Disponible sólo en el piloto." }
  const prospectId = String(form.get("prospect_id") ?? "")
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(prospectId)) return { error: "Solicitud inválida." }
  const config = salesHermesConfig()
  const token = process.env.N8N_INGEST_SECRET
  if (!config || !token) return { error: "El piloto de Jordan no está configurado." }
  const { data, error: lookupError } = await member.supabase.rpc("get_reservas_contact_state", { p_secret: token, p_prospect_id: prospectId })
  const prospect = data as { ok?: boolean; phone_e164?: string; do_not_contact?: boolean } | null
  const phone = prospect?.phone_e164 ?? ""
  if (lookupError || !prospect?.ok || prospect.do_not_contact !== false || !await salesPilotAllowedPhone(config, phone)) {
    return { error: "El piloto está habilitado sólo para el contacto autorizado." }
  }
  const tail = phone.replace(/\D/g, "").slice(-10)
  const samePhone = (v: unknown) => { const d = String(v ?? "").replace(/\D/g, ""); return d.length >= 10 && d.slice(-10) === tail }
  type Chat = { id: string; zernio_conversation_id: string; participant_handle: string | null; participant_external_id: string | null; participant_name: string | null; social_accounts: { zernio_account_id: string } | { zernio_account_id: string }[] | null }
  const { data: chats, error: chatError } = await member.supabase.from("social_conversations")
    .select("id, zernio_conversation_id, participant_handle, participant_external_id, participant_name, social_accounts(zernio_account_id)")
    .eq("platform", "whatsapp").is("lead_id", null).order("last_inbound_at", { ascending: false, nullsFirst: false }).limit(200)
  if (chatError) return { error: "No se pudieron leer los chats." }
  const rows = (chats ?? []) as unknown as Chat[]
  let matches = rows.filter((c) => [c.participant_handle, c.participant_external_id, c.participant_name].some(samePhone))
  let checked = 0
  if (matches.length === 0) {
    // The inbox row may only hold a provider id; ask the provider for the recent chats' details.
    const zernio = readZernioConfig()
    if (zernio.configured) {
      const hasPhone = (value: unknown, depth = 0): boolean => depth < 6 && (typeof value === "string" || typeof value === "number" ? samePhone(value)
        : Array.isArray(value) ? value.some((v) => hasPhone(v, depth + 1))
        : !!value && typeof value === "object" && Object.values(value).some((v) => hasPhone(v, depth + 1)))
      for (const chat of rows.slice(0, 15)) {
        const account = Array.isArray(chat.social_accounts) ? chat.social_accounts[0] : chat.social_accounts
        checked++
        const detail = await zernioRequest(`/inbox/conversations/${encodeURIComponent(chat.zernio_conversation_id)}`,
          { query: { accountId: account?.zernio_account_id } }, { config: zernio, timeoutMs: 6000 })
        if (detail.ok && hasPhone(detail.data)) matches.push(chat)
      }
    }
  }
  matches = [...new Map(matches.map((c) => [c.id, c])).values()]
  if (matches.length !== 1) return { error: matches.length ? "Hay más de un chat posible; vinculalo manualmente."
    : `No encontré un chat sin vincular de ese número (revisé ${rows.length} chats sin vincular y ${checked} en el proveedor).` }
  const { data: linked, error } = await member.supabase.rpc("link_reservas_conversation", { p_prospect_id: prospectId, p_conversation_id: matches[0].id })
  if (error || !(linked as { ok?: boolean } | null)?.ok) return { error: "No se pudo vincular el chat." }
  revalidateReservas()
  revalidatePath("/bandeja")
  return { ok: true }
}

export async function reviewReservasAgent(form: FormData): Promise<ActionResult> {
  let member
  try { member = await requireMember() } catch (error) { return { error: authorizationMessage(error) } }
  const runId = String(form.get("run_id") ?? "")
  const decision = String(form.get("decision") ?? "")
  const message = String(form.get("message") ?? "").trim()
  if (!/^[0-9a-f-]{36}$/i.test(runId) || !["approved", "rejected"].includes(decision) || message.length > 2000) return { error: "Revisión inválida." }
  const { data, error } = await member.supabase.rpc("review_reservas_agent", { p_run_id: runId, p_decision: decision, p_message: message })
  const reviewed = data as { ok?: boolean; action?: string } | null
  if (error || !reviewed?.ok) return { error: "No se pudo guardar: el caso puede haber cambiado o estar bloqueado. Prepará un borrador nuevo." }
  // La decisión ya quedó guardada, aunque después falle la agenda o el envío.
  revalidateReservas()
  if (decision === "approved" && reviewed.action === "book_meeting") return bookReservasMeeting(form)
  if (decision === "approved" && ["draft_message", "follow_up"].includes(reviewed.action ?? "")) return queueReservasReply(form)
  return { ok: true }
}

export async function queueReservasReply(form: FormData): Promise<ActionResult> {
  let member
  try { member = await requireMember() } catch (error) { return { error: authorizationMessage(error) } }
  const runId = String(form.get("run_id") ?? "")
  const token = process.env.N8N_INGEST_SECRET
  if (!token || !/^[0-9a-f-]{36}$/i.test(runId)) return { error: "No se pudo identificar el borrador o la conexión." }
  // Server Action callers cannot transfer other people's unapproved work.
  const { data } = await member.supabase.from("reservas_agent_runs").select("approval,delivery_state").eq("id", runId).maybeSingle()
  if (!data || data.approval !== "approved") return { error: "El mensaje requiere aprobación en el CRM." }
  if (["queued", "sent"].includes(data.delivery_state)) return { ok: true }
  // Pilot: the old n8n sender stays off. An approved reply goes out through the same
  // Inbox chat, only to an authorized number, at most once per run.
  if (process.env.RESERVAS_JORDAN_PILOT_MODE === "true") {
    if (process.env.RESERVAS_JORDAN_PILOT_SEND !== "true") {
      revalidateReservas()
      return { ok: true, message: PILOT_SEND_DISABLED }
    }
    return sendPilotReply(member, runId, token)
  }
  try {
    const response = await fetch("https://automatizaciones-n8n.mtgb7s.easypanel.host/webhook/operon-reservas-agente", {
      method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ run_id: runId, command: "queue" }), signal: AbortSignal.timeout(15000), cache: "no-store",
    })
    const result = await response.json() as { ok?: boolean; status?: string }
    if (!response.ok || !result.ok || !["queued", "sent"].includes(result.status ?? "")) return { error: "Mensaje aprobado; la cola todavía no confirmó la recepción. Revisá el estado antes de reintentar." }
  } catch { return { error: "La cola no confirmó la recepción. La aprobación está guardada; no repitas el envío manualmente." } }
  revalidateReservas()
  return { ok: true }
}

type Member = Awaited<ReturnType<typeof requireMember>>

async function agentCommand(token: string, payload: Record<string, unknown>) {
  const client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false } })
  const { data, error } = await client.rpc("reservas_agent_command", { p_secret: token, p_payload: payload })
  return error ? null : data as Record<string, unknown> | null
}

async function sendPilotReply(member: Member, runId: string, token: string): Promise<ActionResult> {
  const config = salesHermesConfig()
  const zernio = readZernioConfig()
  if (!config || !zernio.configured) return { error: "El envío del piloto no está configurado. No se mandó nada." }
  const { data: run } = await member.supabase.from("reservas_agent_runs").select("prospect_id,approved_message").eq("id", runId).maybeSingle()
  const message = (run?.approved_message ?? "").trim()
  if (!run || !message) return { error: "No hay un mensaje aprobado para enviar." }
  const { data: state } = await member.supabase.rpc("get_reservas_contact_state", { p_secret: token, p_prospect_id: run.prospect_id })
  const prospect = state as { ok?: boolean; phone_e164?: string; lead_id?: string; do_not_contact?: boolean } | null
  if (!prospect?.ok || prospect.do_not_contact !== false || !await salesPilotAllowedPhone(config, prospect.phone_e164 ?? "")) {
    return { error: "Envío bloqueado: sólo se envía a números autorizados del piloto. No se mandó nada." }
  }
  type Chat = { zernio_conversation_id: string; social_accounts: { zernio_account_id: string; is_active: boolean } | { zernio_account_id: string; is_active: boolean }[] | null }
  const { data: chats } = await member.supabase.from("social_conversations")
    .select("zernio_conversation_id, social_accounts(zernio_account_id, is_active)")
    .eq("lead_id", prospect.lead_id ?? "").eq("platform", "whatsapp").neq("status", "archived")
    .order("last_inbound_at", { ascending: false, nullsFirst: false }).limit(1)
  const chat = (chats ?? [])[0] as unknown as Chat | undefined
  const account = chat && (Array.isArray(chat.social_accounts) ? chat.social_accounts[0] : chat.social_accounts)
  if (!chat || !account?.is_active) return { error: "No hay un chat de WhatsApp activo vinculado. No se mandó nada." }
  // Durable once-only guard in the CRM: a second click or retry cannot claim again.
  const claim = await agentCommand(token, { action: "dispatch", run_id: runId })
  if (!claim?.ok) return { error: "No se pudo reservar el envío. No se mandó nada." }
  if (claim.claimed !== true) {
    revalidateReservas()
    return claim.status === "sent" ? { ok: true, message: "Ya se había enviado." } : { error: "Este envío ya está en curso o el contexto cambió. Revisá la Bandeja antes de reintentar." }
  }
  const queued = await agentCommand(token, { action: "queued", run_id: runId, lease_id: claim.lease_id })
  if (!queued?.ok) return { error: "No se pudo registrar el envío. No se mandó nada." }
  const sent = await sendMessage({ config: zernio, timeoutMs: 15000 }, {
    conversationId: chat.zernio_conversation_id, accountId: account.zernio_account_id,
    body: message, idempotencyKey: `jordan-pilot:${runId}`,
  })
  if (!sent.ok) return { error: `WhatsApp no confirmó el envío (${sent.code}). No reintentes: revisá la Bandeja.` }
  if (sent.data.messageId) await agentCommand(token, { action: "delivered", run_id: runId, provider_message_id: sent.data.messageId })
  revalidateReservas()
  revalidatePath("/bandeja")
  return { ok: true, message: "Enviado por WhatsApp al número autorizado del piloto." }
}

export async function bookReservasMeeting(form: FormData): Promise<ActionResult> {
  try { await requireMember() } catch (error) { return { error: authorizationMessage(error) } }
  const runId = String(form.get("run_id") ?? "")
  const token = process.env.N8N_INGEST_SECRET
  if (!token || !/^[0-9a-f-]{36}$/i.test(runId)) return { error: "No se pudo identificar la reunión o la conexión." }
  try {
    const response = await fetch("https://automatizaciones-n8n.mtgb7s.easypanel.host/webhook/operon-reservas-agente", {
      method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ run_id: runId, command: "book" }), signal: AbortSignal.timeout(15000), cache: "no-store",
    })
    const result = await response.json() as { ok?: boolean; error?: string }
    if (!response.ok || !result.ok) return { error: result.error === "slot_taken" ? "Ese horario ya está ocupado. Coordiná otro horario." : "El borrador quedó aprobado, pero la agenda no confirmó la reunión. Podés reintentar: no se duplicará." }
  } catch { return { error: "No se pudo confirmar el guardado en la agenda. Reintentá; el pedido evita duplicados." } }
  revalidatePath("/calendario")
  revalidateReservas()
  return { ok: true }
}

export async function recordReservasMilestone(form: FormData): Promise<ActionResult> {
  let member
  try { member = await requireMember() } catch (error) { return { error: authorizationMessage(error) } }
  const prospectId = String(form.get("prospect_id") ?? "")
  const eventId = String(form.get("event_id") ?? "")
  const eventType = String(form.get("event_type") ?? "")
  const occurredAt = argentineInputTimestamp(String(form.get("occurred_at") ?? ""))
  const reason = String(form.get("reason") ?? "").trim()
  const note = String(form.get("note") ?? "").trim()
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
  if (!uuid.test(prospectId) || !uuid.test(eventId)) return { error: "No se pudo identificar el prospecto o el evento." }
  if (!["meeting_scheduled", "meeting_held", "meeting_cancelled", "proposal_sent", "won", "lost", "suppressed", "unsuppressed"].includes(eventType)) {
    return { error: "Elegí un hito válido." }
  }
  if (!occurredAt || Date.parse(occurredAt) > Date.now() + 300_000) return { error: "La fecha del hecho debe ser válida y no estar en el futuro." }
  if (reason.length > 500 || note.length > 2000) return { error: "El motivo o la nota supera el largo permitido." }
  if (["lost", "suppressed", "unsuppressed"].includes(eventType) && !reason) return { error: "Agregá el motivo de este cambio." }
  const scheduledFor = eventType === "meeting_scheduled"
    ? argentineInputTimestamp(String(form.get("scheduled_for") ?? "")) : null
  if (eventType === "meeting_scheduled" && (!scheduledFor || Date.parse(scheduledFor) < Date.parse(occurredAt))) {
    return { error: "La fecha confirmada de reunión debe ser posterior al momento en que se acordó." }
  }
  const { data, error } = await member.supabase.rpc("record_reservas_event", {
    p_payload: { prospect_id: prospectId, event_id: eventId, event_type: eventType,
      occurred_at: occurredAt, details: { ...(scheduledFor ? { scheduled_for: scheduledFor } : {}),
        timezone: "America/Argentina/Buenos_Aires", ...(reason ? { reason } : {}), ...(note ? { note } : {}) } },
  })
  const result = data as { ok?: boolean } | null
  if (error || !result?.ok) return { error: "No se pudo registrar el hito. Revisá los datos y reintentá." }
  revalidateReservas()
  revalidatePath("/bandeja")
  return { ok: true }
}
