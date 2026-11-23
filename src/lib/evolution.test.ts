import { describe, expect, it, vi } from "vitest"
import { evolutionConfig, sendEvolutionText } from "./evolution"

const config = { baseUrl: "https://evo.example.com", apiKey: "k".repeat(32), instance: "prospeccion" }
const send = (fetch: typeof globalThis.fetch) => sendEvolutionText({ phoneE164: "+5491155000001", text: "Hola" }, { config, fetch })

describe("evolutionConfig", () => {
  it("requires https, a long key and a safe instance name", () => {
    const env = { EVOLUTION_API_URL: "https://evo.example.com/", EVOLUTION_API_KEY: "k".repeat(32), EVOLUTION_INSTANCE: "prospeccion" }
    expect(evolutionConfig(env)).toEqual(config)
    expect(evolutionConfig({ ...env, EVOLUTION_API_URL: "http://evo.example.com" })).toBeNull()
    expect(evolutionConfig({ ...env, EVOLUTION_API_URL: "https://user:pass@evo.example.com" })).toBeNull()
    expect(evolutionConfig({ ...env, EVOLUTION_API_KEY: "short" })).toBeNull()
    expect(evolutionConfig({ ...env, EVOLUTION_INSTANCE: "../admin" })).toBeNull()
    expect(evolutionConfig({})).toBeNull()
  })
})

describe("sendEvolutionText", () => {
  it("posts digits-only number and returns the provider id", async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify({ key: { id: "3EB0ABC" } }), { status: 201 }))
    expect(await send(fetch)).toEqual({ status: "sent", providerMessageId: "3EB0ABC" })
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe("https://evo.example.com/message/sendText/prospeccion")
    expect(JSON.parse(String(init.body))).toEqual({ number: "5491155000001", text: "Hola" })
    expect((init.headers as Record<string, string>).apikey).toBe(config.apiKey)
    expect(init.redirect).toBe("error")
  })
  it("treats 2xx without id as sent, 4xx as rejected and 5xx as unknown", async () => {
    expect(await send(vi.fn(async () => new Response("ok", { status: 200 })))).toEqual({ status: "sent", providerMessageId: null })
    expect(await send(vi.fn(async () => new Response("{}", { status: 400 })))).toEqual({ status: "rejected", reason: "http_400" })
    expect(await send(vi.fn(async () => new Response("{}", { status: 502 })))).toEqual({ status: "unknown", reason: "http_502" })
  })
  it("never guesses after a timeout or network error, and hides the error text", async () => {
    const timeout = vi.fn(async () => { throw Object.assign(new Error("https://evo.example.com?apikey=secret"), { name: "TimeoutError" }) })
    expect(await send(timeout)).toEqual({ status: "unknown", reason: "timeout" })
    expect(await send(vi.fn(async () => { throw new TypeError("fetch failed") }))).toEqual({ status: "unknown", reason: "network" })
  })
  it("rejects an invalid phone without calling Evolution", async () => {
    const fetch = vi.fn()
    expect(await sendEvolutionText({ phoneE164: "11-5555", text: "Hola" }, { config, fetch })).toEqual({ status: "rejected", reason: "invalid_phone" })
    expect(fetch).not.toHaveBeenCalled()
  })
})
