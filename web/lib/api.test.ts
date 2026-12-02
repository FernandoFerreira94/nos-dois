// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, vi } from "vitest"
import { api, ErroApi } from "./api.ts"
import { lerSessao, salvarSessao } from "./sessao.ts"

beforeEach(() => {
  localStorage.clear()
  salvarSessao({ codigo: "abc", pessoa: "fernanda" })
})

describe("api", () => {
  it("envia o código e a pessoa", async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200 }))
    vi.stubGlobal("fetch", f)
    expect(await api("/api/x")).toEqual({ ok: true })
    const h = new Headers((f.mock.calls[0] as unknown as [string, RequestInit])[1].headers)
    expect(h.get("authorization")).toBe("Bearer abc")
    expect(h.get("x-pessoa")).toBe("fernanda")
  })
  it("401 limpa a sessão e vai para /entrar", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 401 })))
    await expect(api("/api/x")).rejects.toBeInstanceOf(ErroApi)
    expect(lerSessao()).toBeNull()
    expect(location.pathname).toBe("/entrar")
  })
  it("422 vira ErroApi com campo e mensagem", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ campo: "valorCentavos", mensagem: "maior que o que falta" }), { status: 422 })))
    const e = await api("/api/x").catch((x) => x)
    expect(e).toMatchObject({ status: 422, campo: "valorCentavos", mensagem: "maior que o que falta" })
  })
  it("sem rede vira ErroApi status 0", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("Failed to fetch") }))
    expect(await api("/api/x").catch((x) => x)).toMatchObject({ status: 0 })
  })
})
