import { describe, it, expect, beforeAll, afterAll } from "vitest"
import { appDeTeste, type AppDeTeste } from "./teste-app.ts"

let t: AppDeTeste
const enviados: string[] = []
beforeAll(async () => {
  t = await appDeTeste({ push: async (_s, p) => (enviados.push(p), { statusCode: 201 }) })
  await t.sql`delete from push_subscription`
  await t.sql`insert into push_subscription (pessoa_id, endpoint, p256dh, auth) values ('fernanda', 'https://push/particular', 'p', 'a')`
})
afterAll(() => t.fim())

type C = { id: string; descricao: string; pagador: string; valorCentavos: number | null; particular: boolean; divisao: { tipo: string } }
type R = { contas: C[]; totais: { total: number }; particulares: { total: number; pago: number; falta: number } }

const MES = "2027-02"
const nova = (extra: Record<string, unknown> = {}) => ({
  mes: MES, descricao: "Academia", valorCentavos: 12000, pagador: "fernando", origemId: null, vencimentoDia: 10,
  repeticao: { tipo: "fixa" }, divisao: { tipo: "nenhuma" }, particular: true, ...extra,
})
const criar = (extra: Record<string, unknown> = {}, pessoa = "fernando") => t.req("/api/contas", { method: "POST", json: nova(extra), pessoa })
const resumo = async (pessoa: string) => (await (await t.req(`/api/meses/${MES}`, { pessoa })).json()) as R

describe("conta particular: só o dono vê, fora das contas do casal", () => {
  let id = ""
  it("criada como particular é do dono e não é dividida", async () => {
    const r = await criar({ divisao: { tipo: "50_50" }, pagador: "fernanda" })
    expect(r.status).toBe(201)
    const c = (await r.json()) as C
    id = c.id
    expect([c.particular, c.pagador, c.divisao.tipo, c.valorCentavos]).toEqual([true, "fernando", "nenhuma", 12000])
  })
  it("o dono vê na lista, fora do total do casal, com total próprio", async () => {
    await t.req("/api/contas", { method: "POST", json: nova({ descricao: "Luz", particular: false, valorCentavos: 5000 }), pessoa: "fernando" })
    const r = await resumo("fernando")
    expect(r.contas.find((c) => c.descricao === "Academia")?.particular).toBe(true)
    expect(r.totais.total).toBe(5000)
    expect(r.particulares).toEqual({ total: 12000, pago: 0, falta: 12000 })
  })
  it("a Fernanda não vê nem mexe", async () => {
    const r = await resumo("fernanda")
    expect(r.contas.map((c) => c.descricao)).not.toContain("Academia")
    expect(r.particulares.total).toBe(0)
    expect((await t.req(`/api/contas/${id}`, { method: "PATCH", json: { descricao: "x" }, pessoa: "fernanda" })).status).toBe(404)
    expect((await t.req(`/api/contas/${id}`, { method: "DELETE", pessoa: "fernanda" })).status).toBe(404)
    const pg = await t.req(`/api/contas/${id}/pagamentos`, { method: "POST", json: { valorCentavos: 100, pagoEm: "2027-02-05" }, pessoa: "fernanda" })
    expect(pg.status).toBe(404)
  })
  it("pagar a particular não avisa a Fernanda", async () => {
    const antes = enviados.length
    const pg = await t.req(`/api/contas/${id}/pagamentos`, { method: "POST", json: { valorCentavos: 12000, pagoEm: "2027-02-05" }, pessoa: "fernando" })
    expect(pg.status).toBe(201)
    await new Promise((ok) => setTimeout(ok, 50))
    expect(enviados.length).toBe(antes)
    expect((await resumo("fernando")).particulares).toEqual({ total: 12000, pago: 12000, falta: 0 })
    // Conta do casal continua avisando.
    const luz = (await resumo("fernando")).contas.find((c) => c.descricao === "Luz")!
    await t.req(`/api/contas/${luz.id}/pagamentos`, { method: "POST", json: { valorCentavos: 100, pagoEm: "2027-02-05" }, pessoa: "fernando" })
    await new Promise((ok) => setTimeout(ok, 50))
    expect(enviados.length).toBe(antes + 1)
  })
  it("o dono pode tornar uma conta dele particular, mas não uma dividida", async () => {
    const luz = (await resumo("fernando")).contas.find((c) => c.descricao === "Luz")!
    const r = await t.req(`/api/contas/${luz.id}`, { method: "PATCH", json: { particular: true }, pessoa: "fernando" })
    expect(r.status).toBe(200)
    expect(((await r.json()) as C).particular).toBe(true)
  })
  it("ao fechar o mês a fixa particular continua particular", async () => {
    await t.req(`/api/meses/${MES}/fechar`, { method: "POST", pessoa: "fernando" })
    const r = (await (await t.req(`/api/meses/2027-03`, { pessoa: "fernando" })).json()) as R
    expect(r.contas.find((c) => c.descricao === "Academia")?.particular).toBe(true)
    const dela = (await (await t.req(`/api/meses/2027-03`, { pessoa: "fernanda" })).json()) as R
    expect(dela.contas.map((c) => c.descricao)).not.toContain("Academia")
  })
})
