import { describe, it, expect, beforeAll, afterAll } from "vitest"
import { inserirConta } from "./repo.ts"
import { appDeTeste, type AppDeTeste } from "./teste-app.ts"

const conta = (mes: string, descricao: string, repeticao: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({
  mes, descricao, valorCentavos: 30000, pagador: "fernanda", origemId: null, vencimentoDia: 10, repeticao, divisao: { tipo: "nenhuma" }, ...extra,
})

describe("fechar mês", () => {
  let t: AppDeTeste
  beforeAll(async () => {
    t = await appDeTeste()
    const criar = (c: unknown) => t.req("/api/contas", { method: "POST", json: c })
    await criar(conta("2026-12", "Empréstimo", { tipo: "parcelada", atual: 3, total: 10 }))
    await criar(conta("2026-12", "Nubank", { tipo: "fixa" }, { valorCentavos: 6700, pagador: "fernando" }))
    await criar(conta("2026-12", "Carro", { tipo: "parcelada", atual: 10, total: 10 }))
    await criar(conta("2026-12", "Avulsa", { tipo: "avulsa" }))
  })
  afterAll(() => t.fim())

  it("copia fixas e parcelas não terminadas para o mês seguinte", async () => {
    const r = await t.req("/api/meses/2026-12/fechar", { method: "POST" })
    expect(r.status).toBe(200)
    expect(await r.json()).toEqual({ copiadas: 2, mesSeguinte: "2027-01" })
    const jan = await (await t.req("/api/meses/2027-01")).json()
    const emp = jan.contas.find((c: { descricao: string }) => c.descricao === "Empréstimo")
    expect(emp.repeticao).toEqual({ tipo: "parcelada", atual: 4, total: 10 })
    expect(emp.pagamentos).toEqual([])
    expect(jan.contas.map((c: { descricao: string }) => c.descricao).sort()).toEqual(["Empréstimo", "Nubank"])
  })
  it("fechar de novo não duplica", async () => {
    expect(await (await t.req("/api/meses/2026-12/fechar", { method: "POST" })).json()).toEqual({ copiadas: 0, mesSeguinte: "2027-01" })
    const jan = await (await t.req("/api/meses/2027-01")).json()
    expect(jan.contas).toHaveLength(2)
  })
  it("o mês fica marcado como fechado", async () => {
    expect((await (await t.req("/api/meses/2026-12")).json()).fechado).toBe(true)
  })
})

describe("conta fixa sem valor (revisão I3)", () => {
  it("o valor vindo do pagamento não passa para o mês seguinte", async () => {
    const t = await appDeTeste()
    const c = await (await t.req("/api/contas", { method: "POST", json: conta("2026-12", "Caixa", { tipo: "fixa" }, { valorCentavos: null }) })).json()
    expect((await t.req(`/api/contas/${c.id}/pagamentos`, { method: "POST", pessoa: "fernanda", json: { valorCentavos: 18000, pagoEm: "2026-12-10" } })).status).toBe(201)
    await t.req("/api/meses/2026-12/fechar", { method: "POST" })
    const jan = await (await t.req("/api/meses/2027-01")).json()
    expect(jan.contas.find((x: { descricao: string }) => x.descricao === "Caixa").valorCentavos).toBeNull()
    await t.fim()
  })
})

describe("fechar com o seed real", () => {
  it("o Empréstimo de janeiro já ligado não é copiado de novo", async () => {
    const t = await appDeTeste({ seed: true })
    expect((await (await t.req("/api/meses/2026-12/fechar", { method: "POST" })).json()).copiadas).toBe(0)
    await t.fim()
  })
})

describe("acerto", () => {
  let t: AppDeTeste
  beforeAll(async () => {
    t = await appDeTeste({ seed: true })
    await t.sql`insert into push_subscription (pessoa_id, endpoint, p256dh, auth) values ('fernanda', 'https://push/fa', 'k', 'a')`
  })
  afterAll(() => t.fim())

  it("dezembro → 201 e avisa a Fernanda", async () => {
    const r = await t.req("/api/meses/2026-12/acerto", { method: "POST", pessoa: "fernando" })
    expect(r.status).toBe(201)
    expect(await r.json()).toMatchObject({ de: "fernando", para: "fernanda", valorCentavos: 5662 })
    await new Promise((ok) => setTimeout(ok, 50))
    expect(t.enviados).toHaveLength(1)
    expect(t.enviados[0].endpoint).toBe("https://push/fa")
    expect(JSON.parse(t.enviados[0].payload).titulo).toBe("Fernando acertou com você")
    expect((await (await t.req("/api/meses/2026-12")).json()).acertado).toBe(true)
  })
  it("de novo sem nada novo → 409", async () => {
    expect((await t.req("/api/meses/2026-12/acerto", { method: "POST" })).status).toBe(409)
  })
  it("pagamento dividido depois do acerto gera um acerto novo só da diferença (revisão I4)", async () => {
    // Conta dividida antiga (uma só, paga por quem adiantou): criada direto no banco, porque o app agora separa por pessoa.
    await inserirConta(t.sql, {
      mes: "2026-12", descricao: "Mercado", valorCentavos: 24000, pagador: "fernanda", origemId: null, vencimentoDia: 10,
      repeticao: { tipo: "avulsa" }, divisao: { tipo: "50_50" }, parteFernando: 12000, parteFernanda: 12000, grupoId: null,
    })
    const antiga = ((await (await t.req("/api/meses/2026-12")).json()).contas as { id: string; descricao: string }[]).find((x) => x.descricao === "Mercado")!
    await t.req(`/api/contas/${antiga.id}/pagamentos`, { method: "POST", pessoa: "fernanda", json: { valorCentavos: 24000, pagoEm: "2026-12-12" } })
    const m = await (await t.req("/api/meses/2026-12")).json()
    expect(m.acerto).toEqual({ de: "fernando", para: "fernanda", valorCentavos: 12000 })
    expect(m.acertado).toBe(false)
    expect(m.acertadoCentavos).toBe(5662)
    const r = await t.req("/api/meses/2026-12/acerto", { method: "POST", pessoa: "fernando" })
    expect(r.status).toBe(201)
    expect((await r.json()).valorCentavos).toBe(12000)
    const m2 = await (await t.req("/api/meses/2026-12")).json()
    expect(m2.acerto).toBeNull()
    expect(m2.acertado).toBe(true)
  })
  it("sem acerto devido → 422", async () => {
    expect((await t.req("/api/meses/2027-01/acerto", { method: "POST" })).status).toBe(422)
  })
})
