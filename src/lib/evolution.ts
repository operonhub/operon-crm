/** Envío de primeros contactos por Evolution API (número de prospección). Sólo servidor. */

export type EvolutionConfig = { baseUrl: string; apiKey: string; instance: string }

export type EvolutionSendResult =
  | { status: "sent"; providerMessageId: string | null }
  // Evolution respondió que no lo envió: se puede marcar como fallido sin riesgo de duplicar.
  | { status: "rejected"; reason: string }
  // No sabemos si salió (timeout, red, 5xx). Nunca se reintenta solo.
  | { status: "unknown"; reason: string }

export function evolutionConfig(env: Record<string, string | undefined> = process.env): EvolutionConfig | null {
  const baseUrl = env.EVOLUTION_API_URL?.trim().replace(/\/+$/, "")
  const apiKey = env.EVOLUTION_API_KEY?.trim()
  const instance = env.EVOLUTION_INSTANCE?.trim()
  if (!baseUrl || !apiKey || apiKey.length < 16 || !instance || !/^[A-Za-z0-9_-]{1,64}$/.test(instance)) return null
  try {
    const url = new URL(baseUrl)
    if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash) return null
  } catch { return null }
  return { baseUrl, apiKey, instance }
}

export async function sendEvolutionText(
  input: { phoneE164: string; text: string },
  deps: { config: EvolutionConfig; fetch?: typeof fetch; timeoutMs?: number },
): Promise<EvolutionSendResult> {
  if (!/^\+[1-9][0-9]{7,14}$/.test(input.phoneE164)) return { status: "rejected", reason: "invalid_phone" }
  const doFetch = deps.fetch ?? fetch
  let response: Response
  try {
    response = await doFetch(`${deps.config.baseUrl}/message/sendText/${encodeURIComponent(deps.config.instance)}`, {
      method: "POST",
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(deps.timeoutMs ?? 20_000),
      headers: { apikey: deps.config.apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({ number: input.phoneE164.slice(1), text: input.text }),
    })
  } catch (error) {
    // El mensaje del error puede incluir la URL o la clave: sólo se conserva el tipo.
    return { status: "unknown", reason: (error as Error)?.name === "TimeoutError" ? "timeout" : "network" }
  }
  if (response.status >= 500) return { status: "unknown", reason: `http_${response.status}` }
  if (!response.ok) return { status: "rejected", reason: `http_${response.status}` }
  let id: string | null = null
  try {
    const body = await response.json() as { key?: { id?: unknown } }
    id = typeof body?.key?.id === "string" && body.key.id.trim() ? body.key.id.trim().slice(0, 200) : null
  } catch { /* 2xx sin JSON: salió, pero sin id del proveedor. */ }
  return { status: "sent", providerMessageId: id }
}
