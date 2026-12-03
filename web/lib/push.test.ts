// @vitest-environment happy-dom
import { describe, it, expect, vi, beforeEach } from "vitest"
import { sincronizarAvisos } from "./push.ts"
import { salvarSessao } from "./sessao.ts"

beforeEach(() => salvarSessao({ codigo: "novo", pessoa: "fernanda" }))

describe("sincronizarAvisos (revisão I5)", () => {
  it("reenvia ao servidor a inscrição que o aparelho já tem", async () => {
    const sub = { endpoint: "https://push/x", toJSON: () => ({ endpoint: "https://push/x", keys: { p256dh: "p", auth: "a" } }) }
    vi.stubGlobal("Notification", { permission: "granted" })
    Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: { getRegistration: async () => ({ pushManager: { getSubscription: async () => sub } }) } })
    const f = vi.fn(async () => new Response("{}", { status: 201 }))
    vi.stubGlobal("fetch", f)
    expect(await sincronizarAvisos()).toBe(true)
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe("/api/push/inscricao")
    expect(init.method).toBe("POST")
    expect(new Headers(init.headers).get("authorization")).toBe("Bearer novo")
  })
  it("sem inscrição no aparelho não chama o servidor", async () => {
    vi.stubGlobal("Notification", { permission: "granted" })
    Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: { getRegistration: async () => ({ pushManager: { getSubscription: async () => null } }) } })
    const f = vi.fn()
    vi.stubGlobal("fetch", f)
    expect(await sincronizarAvisos()).toBe(false)
    expect(f).not.toHaveBeenCalled()
  })
})
