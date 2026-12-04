import { describe, it, expect, beforeAll, afterAll } from "vitest"
import { appDeTeste, type AppDeTeste } from "./teste-app.ts"

let t: AppDeTeste
beforeAll(async () => (t = await appDeTeste()))
afterAll(() => t.fim())

type C = { id: string; descricao: string; pagador: string; valorCentavos: number | null; grupoId: string | null; divisao: { tipo: string }; repeticao: { tipo: string; atual?: number; total?: number }; status?: string }

const nova = (extra: Record<string, unknown> = {}) => ({
  mes: "2026-12", descricao: "Lava-louças", valorCentavos: 400000, pagador: "fernando", origemId: null, vencimentoDia: null,
  repeticao: { tipo: "avulsa" }, divisao: { tipo: "50_50" }, ...extra,
})
const criar = (extra: Record<string, unknown> = {}, pessoa = "fernando") => t.req("/api/contas", { method: "POST", json: nova(extra), pessoa })
const doMes = async (descricao: string, mes = "2026-12") =>
  ((await (await t.req(`/api/meses/${mes}`)).json()).contas as C[]).filter((c) => c.descricao === descricao)

describe("conta dividida: uma parte para cada pessoa", () => {
  it("50/50 de R$ 4.000 vira R$ 2.000 para cada um, ligadas pelo mesmo grupo", async () => {
    const r = await criar()
    expect(r.status).toBe(201)
    const minha = (await r.json()) as C
    expect(minha.pagador).toBe("fernando") // a resposta é a parte de quem criou
    const partes = await doMes("Lava-louças")
    expect(partes.map((c) => [c.pagador, c.valorCentavos, c.divisao.tipo]).sort()).toEqual([["fernanda", 200000, "nenhuma"], ["fernando", 200000, "nenhuma"]])
    expect(partes[0].grupoId).toBeTruthy()
    expect(partes[0].grupoId).toBe(partes[1].grupoId)
  })
  it("o centavo que sobra fica com quem paga", async () => {
    await criar({ descricao: "Centavo", valorCentavos: 11325, pagador: "fernanda" })
    const p = await doMes("Centavo")
    expect(Object.fromEntries(p.map((c) => [c.pagador, c.valorCentavos]))).toEqual({ fernando: 5662, fernanda: 5663 })
  })
  it("proporcional: 70% para o Fernando", async () => {
    await criar({ descricao: "Proporcional", valorCentavos: 10000, divisao: { tipo: "percentual", fernandoPct: 70 } })
    const p = await doMes("Proporcional")
    expect(Object.fromEntries(p.map((c) => [c.pagador, c.valorCentavos]))).toEqual({ fernando: 7000, fernanda: 3000 })
  })
  it("parte zero não vira conta", async () => {
    await criar({ descricao: "Toda dele", valorCentavos: 10000, divisao: { tipo: "percentual", fernandoPct: 100 } })
    const p = await doMes("Toda dele")
    expect(p.map((c) => [c.pagador, c.valorCentavos])).toEqual([["fernando", 10000]])
  })
  it("parcelada: as duas partes levam a mesma parcela", async () => {
    await criar({ descricao: "Parcelada", valorCentavos: 40000, repeticao: { tipo: "parcelada", atual: 2, total: 10 } })
    const p = await doMes("Parcelada")
    expect(p).toHaveLength(2)
    for (const c of p) expect(c.repeticao).toEqual({ tipo: "parcelada", atual: 2, total: 10 })
  })
  it("sem valor ainda continua sendo uma conta só", async () => {
    await criar({ descricao: "Sem valor", valorCentavos: null })
    const p = await doMes("Sem valor")
    expect(p).toHaveLength(1)
    expect(p[0].grupoId).toBeNull()
  })
  it("sem dividir continua uma conta só, de quem paga", async () => {
    await criar({ descricao: "Só dela", pagador: "fernanda", divisao: { tipo: "nenhuma" } })
    const p = await doMes("Só dela")
    expect(p.map((c) => [c.pagador, c.valorCentavos, c.grupoId])).toEqual([["fernanda", 400000, null]])
  })
})

describe("só o dono da parte paga; os dois editam e apagam", () => {
  const pagar = (id: string, pessoa: string, valor = 1000) =>
    t.req(`/api/contas/${id}/pagamentos`, { method: "POST", pessoa, json: { valorCentavos: valor, pagoEm: "2026-12-10" } })

  it("Fernando não paga a parte da Fernanda; cada um paga a sua e a outra continua pendente", async () => {
    await criar({ descricao: "Dono" })
    const partes = await doMes("Dono")
    const dele = partes.find((c) => c.pagador === "fernando")!
    const dela = partes.find((c) => c.pagador === "fernanda")!
    const recusa = await pagar(dela.id, "fernando")
    expect(recusa.status).toBe(403)
    expect((await recusa.json()).mensagem).toMatch(/só/i)
    expect((await pagar(dele.id, "fernando", 200000)).status).toBe(201)
    const depois = await doMes("Dono")
    expect(depois.find((c) => c.pagador === "fernando")!.status).toBe("pago")
    expect(depois.find((c) => c.pagador === "fernanda")!.status).toBe("pendente")
    expect((await pagar(dela.id, "fernanda", 200000)).status).toBe(201)
  })
  it("o outro edita e apaga a minha parte, sem trocar quem paga", async () => {
    await criar({ descricao: "Minha parte" })
    const dele = (await doMes("Minha parte")).find((c) => c.pagador === "fernando")!
    const editada = await t.req(`/api/contas/${dele.id}`, { method: "PATCH", pessoa: "fernanda", json: { valorCentavos: 150000 } })
    expect(editada.status).toBe(200)
    expect(await editada.json()).toMatchObject({ valorCentavos: 150000, pagador: "fernando" })
    const trocar = await t.req(`/api/contas/${dele.id}`, { method: "PATCH", pessoa: "fernanda", json: { pagador: "fernanda" } })
    expect(trocar.status).toBe(422)
    expect((await t.req(`/api/contas/${dele.id}`, { method: "DELETE", pessoa: "fernanda" })).status).toBe(204)
    expect((await t.req(`/api/contas/${dele.id}/restaurar`, { method: "POST", pessoa: "fernanda" })).status).toBe(200)
  })
  it("a parte não pode ser dividida de novo nem passada para o outro", async () => {
    await criar({ descricao: "Travada" })
    const dele = (await doMes("Travada")).find((c) => c.pagador === "fernando")!
    const dividir = await t.req(`/api/contas/${dele.id}`, { method: "PATCH", pessoa: "fernando", json: { divisao: { tipo: "50_50" } } })
    expect(dividir.status).toBe(422)
    expect((await dividir.json()).campo).toBe("divisao")
    const trocar = await t.req(`/api/contas/${dele.id}`, { method: "PATCH", pessoa: "fernando", json: { pagador: "fernanda" } })
    expect(trocar.status).toBe(422)
    expect((await trocar.json()).campo).toBe("pagador")
  })
  it("conta que não é dividida também só é paga por quem paga", async () => {
    const c = (await (await criar({ descricao: "Da Fernanda", pagador: "fernanda", divisao: { tipo: "nenhuma" } }, "fernanda")).json()) as C
    expect((await pagar(c.id, "fernando")).status).toBe(403)
    expect((await pagar(c.id, "fernanda")).status).toBe(201)
  })
  it("conta sem grupo (antiga) continua podendo ser dividida pelo PATCH? não: só criando de novo", async () => {
    const c = (await (await criar({ descricao: "Avulsa dele", divisao: { tipo: "nenhuma" } })).json()) as C
    const r = await t.req(`/api/contas/${c.id}`, { method: "PATCH", json: { divisao: { tipo: "50_50" } } })
    expect(r.status).toBe(422)
    expect((await r.json()).campo).toBe("divisao")
  })
})
