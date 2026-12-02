import { describe, it, expect, beforeAll, afterAll } from "vitest"
import { appDeTeste, CODIGO, type AppDeTeste } from "./teste-app.ts"
import { gerarCodigo, hashCodigo } from "./codigo.ts"

let t: AppDeTeste
beforeAll(async () => (t = await appDeTeste()))
afterAll(() => t.fim())

describe("código do casal", () => {
  it("gerarCodigo tem 22 caracteres base64url e é aleatório", () => {
    const a = gerarCodigo()
    expect(a).toMatch(/^[A-Za-z0-9_-]{22}$/)
    expect(gerarCodigo()).not.toBe(a)
  })
  it("hashCodigo é sha256 em hex", () => expect(hashCodigo("x")).toMatch(/^[0-9a-f]{64}$/))
})

describe("exigirCodigo", () => {
  it("sem header → 401", async () => {
    expect((await t.req("/api/casal/entrar", { method: "POST", codigo: "" })).status).toBe(401)
  })
  it("código errado → 401", async () => {
    expect((await t.req("/api/casal/entrar", { method: "POST", codigo: "errado", ip: "10.0.0.2" })).status).toBe(401)
  })
  it("código certo e X-Pessoa válido → 200", async () => {
    const r = await t.req("/api/casal/entrar", { method: "POST" })
    expect(r.status).toBe(200)
    expect(await r.json()).toEqual({ ok: true })
  })
  it("código certo sem X-Pessoa válido → 400", async () => {
    expect((await t.req("/api/casal/entrar", { method: "POST", pessoa: "joao" })).status).toBe(400)
  })
  it("11ª falha do mesmo IP → 429 com Retry-After", async () => {
    for (let i = 0; i < 10; i++) {
      expect((await t.req("/api/casal/entrar", { method: "POST", codigo: "errado" + i, ip: "10.9.9.9" })).status).toBe(401)
    }
    const r = await t.req("/api/casal/entrar", { method: "POST", ip: "10.9.9.9" })
    expect(r.status).toBe(429)
    expect(Number(r.headers.get("retry-after"))).toBeGreaterThan(0)
  })
  it("acerto zera o contador de falhas", async () => {
    for (let i = 0; i < 9; i++) await t.req("/api/casal/entrar", { method: "POST", codigo: "x", ip: "10.7.7.7" })
    expect((await t.req("/api/casal/entrar", { method: "POST", ip: "10.7.7.7" })).status).toBe(200)
    for (let i = 0; i < 9; i++) await t.req("/api/casal/entrar", { method: "POST", codigo: "x", ip: "10.7.7.7" })
    expect((await t.req("/api/casal/entrar", { method: "POST", ip: "10.7.7.7" })).status).toBe(200)
  })
  it("novo-codigo invalida o antigo e apaga as inscrições de push", async () => {
    await t.sql`insert into push_subscription (pessoa_id, endpoint, p256dh, auth) values ('fernanda', 'https://push/1', 'k', 'a')`
    const r = await t.req("/api/casal/novo-codigo", { method: "POST", ip: "10.0.0.5" })
    expect(r.status).toBe(200)
    const { codigo } = await r.json()
    expect(codigo).toMatch(/^[A-Za-z0-9_-]{22}$/)
    expect((await t.req("/api/casal/entrar", { method: "POST", codigo: CODIGO, ip: "10.0.0.6" })).status).toBe(401)
    expect((await t.req("/api/casal/entrar", { method: "POST", codigo, ip: "10.0.0.6" })).status).toBe(200)
    const [{ n }] = await t.sql`select count(*)::int n from push_subscription`
    expect(n).toBe(0)
  })
})
