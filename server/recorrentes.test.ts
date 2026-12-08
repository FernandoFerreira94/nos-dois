import { describe, it, expect, beforeEach, afterEach } from "vitest"
import { appDeTeste, type AppDeTeste } from "./teste-app.ts"

type C = { id: string; descricao: string; valorCentavos: number | null; status: string; repeticao: Record<string, unknown> }
const conta = (mes: string, descricao: string, repeticao: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({
  mes, descricao, valorCentavos: 30000, pagador: "fernando", origemId: null, vencimentoDia: 10, repeticao, divisao: { tipo: "nenhuma" }, ...extra,
})

describe("fixas e parceladas nos próximos meses", () => {
  let t: AppDeTeste
  const mes = async (m: string) => (await (await t.req(`/api/meses/${m}`)).json()) as { contas: C[]; totais: { total: number } }
  const achar = async (m: string, d: string) => (await mes(m)).contas.find((c) => c.descricao === d)
  const criar = async (c: unknown) => (await (await t.req("/api/contas", { method: "POST", json: c })).json()) as C

  beforeEach(async () => {
    t = await appDeTeste()
    await criar(conta("2026-12", "Empréstimo", { tipo: "parcelada", atual: 3, total: 5 }))
    await criar(conta("2026-12", "Internet", { tipo: "fixa" }, { valorCentavos: 10000 }))
    await criar(conta("2026-12", "Avulsa", { tipo: "avulsa" }))
  })
  afterEach(() => t.fim())

  it("aparecem ao abrir o mês seguinte (sem fechar), com a parcela certa e nos totais", async () => {
    const jan = await mes("2027-01")
    expect(jan.contas.map((c) => c.descricao).sort()).toEqual(["Empréstimo", "Internet"])
    expect(jan.contas.find((c) => c.descricao === "Empréstimo")!.repeticao).toEqual({ tipo: "parcelada", atual: 4, total: 5 })
    expect(jan.totais.total).toBe(40000)
    expect(jan.contas.every((c) => c.status === "pendente")).toBe(true)
  })

  it("pular meses copia a cadeia toda e a parcelada termina na última", async () => {
    const mar = await mes("2027-03")
    expect(mar.contas.map((c) => c.descricao)).toEqual(["Internet"])
    expect((await achar("2027-02", "Empréstimo"))!.repeticao).toEqual({ tipo: "parcelada", atual: 5, total: 5 })
    // Abrir de novo não duplica.
    expect((await mes("2027-03")).contas).toHaveLength(1)
    expect((await mes("2027-02")).contas).toHaveLength(2)
  })

  it("pago é por mês: pagar janeiro não paga fevereiro", async () => {
    const jan = (await achar("2027-01", "Internet"))!
    expect((await t.req(`/api/contas/${jan.id}/pagamentos`, { method: "POST", json: { valorCentavos: 10000, pagoEm: "2027-01-05" } })).status).toBe(201)
    expect((await achar("2027-01", "Internet"))!.status).toBe("pago")
    expect((await achar("2027-02", "Internet"))!.status).toBe("pendente")
    expect((await achar("2026-12", "Internet"))!.status).toBe("pendente")
  })

  it("editar a fixa leva o novo valor para os meses seguintes ainda não pagos", async () => {
    await mes("2027-02")
    const dez = (await achar("2026-12", "Internet"))!
    const jan = (await achar("2027-01", "Internet"))!
    await t.req(`/api/contas/${jan.id}/pagamentos`, { method: "POST", json: { valorCentavos: 10000, pagoEm: "2027-01-05" } })
    expect((await t.req(`/api/contas/${dez.id}`, { method: "PATCH", json: { valorCentavos: 12000 } })).status).toBe(200)
    expect((await achar("2027-01", "Internet"))!.valorCentavos).toBe(10000) // já paga: fica como estava
    expect((await achar("2027-02", "Internet"))!.valorCentavos).toBe(12000)
  })

  it("virar avulsa tira as cópias futuras; apagar e desfazer traz de volta", async () => {
    await mes("2027-02")
    const dez = (await achar("2026-12", "Internet"))!
    expect((await t.req(`/api/contas/${dez.id}`, { method: "DELETE" })).status).toBe(204)
    expect(await achar("2027-01", "Internet")).toBeUndefined()
    expect(await achar("2027-02", "Internet")).toBeUndefined()
    expect((await t.req(`/api/contas/${dez.id}/restaurar`, { method: "POST" })).status).toBe(200)
    expect(await achar("2027-02", "Internet")).toBeDefined()
    await t.req(`/api/contas/${dez.id}`, { method: "PATCH", json: { repeticao: { tipo: "avulsa" } } })
    expect(await achar("2027-01", "Internet")).toBeUndefined()
  })

  it("parcela editada no meio renumera as seguintes", async () => {
    await mes("2027-02")
    const dez = (await achar("2026-12", "Empréstimo"))!
    await t.req(`/api/contas/${dez.id}`, { method: "PATCH", json: { repeticao: { tipo: "parcelada", atual: 2, total: 5 } } })
    expect((await achar("2027-01", "Empréstimo"))!.repeticao).toEqual({ tipo: "parcelada", atual: 3, total: 5 })
    expect((await achar("2027-02", "Empréstimo"))!.repeticao).toEqual({ tipo: "parcelada", atual: 4, total: 5 })
    expect((await achar("2027-03", "Empréstimo"))!.repeticao).toEqual({ tipo: "parcelada", atual: 5, total: 5 })
  })

  it("não cria nada longe demais no futuro", async () => {
    expect((await mes("2030-01")).contas).toEqual([])
  })
})

describe("voltar conta para não paga", () => {
  let t: AppDeTeste
  beforeEach(async () => { t = await appDeTeste() })
  afterEach(() => t.fim())

  it("apaga os pagamentos; só quem paga; não em mês fechado", async () => {
    const c = await (await t.req("/api/contas", { method: "POST", json: conta("2026-12", "Luz", { tipo: "avulsa" }) })).json()
    await t.req(`/api/contas/${c.id}/pagamentos`, { method: "POST", json: { valorCentavos: 10000, pagoEm: "2026-12-05" } })
    await t.req(`/api/contas/${c.id}/pagamentos`, { method: "POST", json: { valorCentavos: 20000, pagoEm: "2026-12-06" } })
    expect((await t.req(`/api/contas/${c.id}/pagamentos`, { method: "DELETE", pessoa: "fernanda" })).status).toBe(403)
    expect((await t.req(`/api/contas/${c.id}/pagamentos`, { method: "DELETE" })).status).toBe(204)
    const dez = await (await t.req("/api/meses/2026-12")).json()
    expect(dez.contas[0]).toMatchObject({ status: "pendente", pagoCentavos: 0, pagamentos: [] })
    await t.req(`/api/contas/${c.id}/pagamentos`, { method: "POST", json: { valorCentavos: 30000, pagoEm: "2026-12-05" } })
    await t.req("/api/meses/2026-12/fechar", { method: "POST" })
    expect((await t.req(`/api/contas/${c.id}/pagamentos`, { method: "DELETE" })).status).toBe(409)
  })
})
