import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest"
import { avisarParceiro } from "./push.ts"
import { appDeTeste, type AppDeTeste } from "./teste-app.ts"
import type { InscricaoPush } from "./tipos-push.ts"

let t: AppDeTeste
beforeAll(async () => (t = await appDeTeste({ seed: true })))
afterAll(() => t.fim())
beforeEach(async () => {
  await t.sql`delete from push_subscription`
  await t.sql`insert into push_subscription (pessoa_id, endpoint, p256dh, auth) values
    ('fernanda', 'https://push/fa1', 'k', 'a'), ('fernanda', 'https://push/fa2', 'k', 'a'), ('fernando', 'https://push/fo1', 'k', 'a')`
})

const evento = { tipo: "pagamento" as const, quem: "fernando" as const, conta: "Nubank", valor: 6700, restante: 0, mes: "2026-12" }

describe("avisarParceiro", () => {
  it("envia só para as inscrições da outra pessoa", async () => {
    const chamadas: string[] = []
    const r = await avisarParceiro(t.sql, async (s: InscricaoPush) => (chamadas.push(s.endpoint), { statusCode: 201 }), "fernando", evento)
    expect(chamadas.sort()).toEqual(["https://push/fa1", "https://push/fa2"])
    expect(r).toEqual({ enviados: 2, removidos: 0 })
  })
  it("410 apaga a inscrição", async () => {
    const r = await avisarParceiro(t.sql, async (s) => ({ statusCode: s.endpoint.endsWith("fa1") ? 410 : 201 }), "fernando", evento)
    expect(r).toEqual({ enviados: 1, removidos: 1 })
    const linhas = await t.sql`select endpoint from push_subscription where pessoa_id = 'fernanda'`
    expect(linhas.map((l) => l.endpoint)).toEqual(["https://push/fa2"])
  })
  it("erro de rede não rejeita", async () => {
    await expect(avisarParceiro(t.sql, async () => { throw new Error("rede") }, "fernando", evento)).resolves.toEqual({ enviados: 0, removidos: 0 })
  })
})

describe("rotas de push", () => {
  it("chave pública sem código", async () => {
    const r = await t.app.request("/api/push/chave")
    expect(await r.json()).toEqual({ chave: "chave-publica-teste" })
  })
  it("inscrição: upsert por endpoint ligado ao X-Pessoa, e DELETE", async () => {
    const sub = { endpoint: "https://push/novo", keys: { p256dh: "p", auth: "a" } }
    expect((await t.req("/api/push/inscricao", { method: "POST", json: sub, pessoa: "fernando" })).status).toBe(201)
    expect((await t.req("/api/push/inscricao", { method: "POST", json: sub, pessoa: "fernanda" })).status).toBe(201)
    const [l] = await t.sql`select pessoa_id from push_subscription where endpoint = 'https://push/novo'`
    expect(l.pessoa_id).toBe("fernanda")
    expect((await t.req("/api/push/inscricao", { method: "DELETE", json: { endpoint: sub.endpoint } })).status).toBe(204)
    expect(await t.sql`select 1 from push_subscription where endpoint = 'https://push/novo'`).toHaveLength(0)
  })
  it("inscrição sem https → 422", async () => {
    expect((await t.req("/api/push/inscricao", { method: "POST", json: { endpoint: "http://x", keys: { p256dh: "p", auth: "a" } } })).status).toBe(422)
  })
  it("teste manda aviso para a própria pessoa", async () => {
    t.enviados.length = 0
    expect((await t.req("/api/push/teste", { method: "POST", pessoa: "fernando" })).status).toBe(200)
    expect(t.enviados.map((e) => e.endpoint)).toEqual(["https://push/fo1"])
  })
  it("pagamento avisa a parceira com o título certo", async () => {
    t.enviados.length = 0
    const r = await t.req("/api/contas/00000000-0000-4000-8000-000000000010/pagamentos", { method: "POST", json: { valorCentavos: 3000, pagoEm: "2026-12-10" } })
    expect(r.status).toBe(201)
    await new Promise((ok) => setTimeout(ok, 50))
    expect(t.enviados.map((e) => e.endpoint).sort()).toEqual(["https://push/fa1", "https://push/fa2"])
    expect(JSON.parse(t.enviados[0].payload).titulo).toBe("Fernando pagou Nubank")
  })
})

describe("push quebrado não derruba o pagamento", () => {
  it("serviço lançando erro: pagamento gravado e 201", async () => {
    const q = await appDeTeste({ seed: true, push: async () => { throw new Error("rede") } })
    await q.sql`insert into push_subscription (pessoa_id, endpoint, p256dh, auth) values ('fernanda', 'https://push/x', 'k', 'a')`
    const r = await q.req("/api/contas/00000000-0000-4000-8000-000000000010/pagamentos", { method: "POST", json: { valorCentavos: 100, pagoEm: "2026-12-10" } })
    expect(r.status).toBe(201)
    const [{ n }] = await q.sql`select count(*)::int n from pagamento where conta_id = '00000000-0000-4000-8000-000000000010'`
    expect(n).toBe(1)
    await new Promise((ok) => setTimeout(ok, 50))
    await q.fim()
  })
})
