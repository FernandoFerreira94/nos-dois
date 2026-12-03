import { describe, it, expect, beforeAll, afterAll } from "vitest"
import { appDeTeste, type AppDeTeste } from "./teste-app.ts"

let t: AppDeTeste
beforeAll(async () => (t = await appDeTeste({ seed: true })))
afterAll(() => t.fim())

const nova = (extra: Record<string, unknown> = {}) => ({
  mes: "2026-12", descricao: "Viagem", valorCentavos: 11325, pagador: "fernanda", origemId: null, vencimentoDia: null,
  repeticao: { tipo: "avulsa" }, divisao: { tipo: "50_50" }, ...extra,
})

describe("GET /api/meses/:mes", () => {
  it("dezembro com os dados reais", async () => {
    const r = await t.req("/api/meses/2026-12")
    expect(r.status).toBe(200)
    const m = await r.json()
    expect(m.totais.total).toBe(73724)
    expect(m.acerto.valorCentavos).toBe(5662)
    expect(m.fechado).toBe(false)
    expect(m.acertado).toBe(false)
    expect(m.contas).toHaveLength(5)
    expect(m.contas.find((c: { descricao: string }) => c.descricao === "Viagem").status).toBe("pago")
    expect(m.porCategoria).toContainEqual({ categoria: "Viagem", centavos: 11324 })
    expect(m.porCategoria).toContainEqual({ categoria: "Sem categoria", centavos: 5700 })
  })
  it("parceiroComAvisos reflete as inscrições da outra pessoa", async () => {
    expect((await (await t.req("/api/meses/2026-12")).json()).parceiroComAvisos).toBe(false)
    await t.sql`insert into push_subscription (pessoa_id, endpoint, p256dh, auth) values ('fernanda', 'https://push/fa', 'k', 'a')`
    expect((await (await t.req("/api/meses/2026-12", { pessoa: "fernando" })).json()).parceiroComAvisos).toBe(true)
    expect((await (await t.req("/api/meses/2026-12", { pessoa: "fernanda" })).json()).parceiroComAvisos).toBe(false)
    await t.sql`delete from push_subscription`
  })
  it("mês inválido → 422", async () => expect((await t.req("/api/meses/2026-13")).status).toBe(422))
})

describe("contas", () => {
  it("POST calcula as partes no servidor e devolve a parte de quem criou (centavo extra com quem paga)", async () => {
    const r = await t.req("/api/contas", { method: "POST", json: nova({ descricao: "Viagem de dois", parteFernando: 1, parteFernanda: 1 }) })
    expect(r.status).toBe(201)
    const c = await r.json()
    expect([c.pagador, c.valorCentavos, c.parteFernando, c.parteFernanda]).toEqual(["fernando", 5662, 5662, 0])
    const m = await (await t.req("/api/meses/2026-12")).json()
    const doPar = m.contas.filter((x: { descricao: string }) => x.descricao === "Viagem de dois")
    expect(doPar.map((x: { pagador: string; valorCentavos: number }) => [x.pagador, x.valorCentavos]).sort()).toEqual([["fernanda", 5663], ["fernando", 5662]])
  })
  it("valor 0 é tratado como sem valor (revisão I2)", async () => {
    const c = await (await t.req("/api/contas", { method: "POST", json: nova({ descricao: "Caixa", valorCentavos: 0 }) })).json()
    expect(c.valorCentavos).toBeNull()
    const r = await t.req(`/api/contas/${c.id}/pagamentos`, { method: "POST", pessoa: c.pagador, json: { valorCentavos: 5000, pagoEm: "2026-12-10" } })
    expect(r.status).toBe(201)
  })
  it("vencimentoDia 32 → 422 com campo", async () => {
    const r = await t.req("/api/contas", { method: "POST", json: nova({ vencimentoDia: 32 }) })
    expect(r.status).toBe(422)
    expect((await r.json()).campo).toBe("vencimentoDia")
  })
  it("valor negativo ou quebrado → 422", async () => {
    expect((await (await t.req("/api/contas", { method: "POST", json: nova({ valorCentavos: 10.5 }) })).json()).campo).toBe("valorCentavos")
  })
  it("parcelada exige 1 ≤ atual ≤ total ≤ 99", async () => {
    const r = await t.req("/api/contas", { method: "POST", json: nova({ repeticao: { tipo: "parcelada", atual: 11, total: 10 } }) })
    expect(r.status).toBe(422)
    expect((await r.json()).campo).toBe("repeticao")
  })
  it("parte maior que o valor → 422 em divisao", async () => {
    const r = await t.req("/api/contas", { method: "POST", json: nova({ divisao: { tipo: "valor", fernandoCentavos: 99999 } }) })
    expect(r.status).toBe(422)
    expect((await r.json()).campo).toBe("divisao")
  })
  it("PATCH muda o valor da minha parte e recalcula as partes", async () => {
    const c = await (await t.req("/api/contas", { method: "POST", json: nova({ descricao: "Mercado", valorCentavos: 5000 }) })).json()
    const r = await t.req(`/api/contas/${c.id}`, { method: "PATCH", json: { valorCentavos: 6001 } })
    expect(r.status).toBe(200)
    const d = await r.json()
    expect([d.valorCentavos, d.parteFernando, d.parteFernanda]).toEqual([6001, 6001, 0])
  })
  it("DELETE e restaurar", async () => {
    const c = await (await t.req("/api/contas", { method: "POST", json: nova({ descricao: "Apagar" }) })).json()
    expect((await t.req(`/api/contas/${c.id}`, { method: "DELETE" })).status).toBe(204)
    let m = await (await t.req("/api/meses/2026-12")).json()
    expect(m.contas.some((x: { id: string }) => x.id === c.id)).toBe(false)
    expect((await t.req(`/api/contas/${c.id}/restaurar`, { method: "POST" })).status).toBe(200)
    m = await (await t.req("/api/meses/2026-12")).json()
    expect(m.contas.some((x: { id: string }) => x.id === c.id)).toBe(true)
  })
  it("conta inexistente → 404", async () => {
    expect((await t.req("/api/contas/00000000-0000-4000-8000-999999999999", { method: "DELETE" })).status).toBe(404)
    expect((await t.req("/api/contas/nao-e-uuid", { method: "DELETE" })).status).toBe(404)
  })
  it("mês fechado → 409", async () => {
    await t.sql`insert into mes_fechado (mes) values ('2026-11')`
    const r = await t.req("/api/contas", { method: "POST", json: nova({ mes: "2026-11" }) })
    expect(r.status).toBe(409)
    expect((await r.json()).mensagem).toBe("mês fechado")
  })
})

describe("catálogo", () => {
  it("lista origens e categorias", async () => {
    const c = await (await t.req("/api/catalogo")).json()
    expect(c.origens).toHaveLength(5)
    expect(c.categorias).toHaveLength(8)
  })
  it("nova categoria → 201, repetida → 409", async () => {
    expect((await t.req("/api/categorias", { method: "POST", json: { nome: "Farmácia" } })).status).toBe(201)
    expect((await t.req("/api/categorias", { method: "POST", json: { nome: "farmácia " } })).status).toBe(409)
    expect((await t.req("/api/origens", { method: "POST", json: { nome: "Inter" } })).status).toBe(201)
  })
})
