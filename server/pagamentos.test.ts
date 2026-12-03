import { describe, it, expect, beforeAll, afterAll } from "vitest"
import fs from "node:fs"
import path from "node:path"
import { appDeTeste, type AppDeTeste } from "./teste-app.ts"

let t: AppDeTeste
beforeAll(async () => (t = await appDeTeste({ seed: true })))
afterAll(() => t.fim())

const NUBANK_DEZ = "00000000-0000-4000-8000-000000000010"
const CAIXA_JAN = "00000000-0000-4000-8000-000000000130"
const pagar = (id: string, valorCentavos: number, extra: Record<string, unknown> = {}) =>
  t.req(`/api/contas/${id}/pagamentos`, { method: "POST", json: { valorCentavos, pagoEm: "2026-12-10", ...extra } })

describe("pagamentos", () => {
  let primeiro: string
  it("pagar 3000 de 6700 → parcial, faltam 3700", async () => {
    const r = await pagar(NUBANK_DEZ, 3000)
    expect(r.status).toBe(201)
    const b = await r.json()
    primeiro = b.pagamento.id
    expect(b.pagamento.registradoPor).toBe("fernando")
    expect(b.status).toEqual({ status: "parcial", pagoCentavos: 3000, restanteCentavos: 3700 })
  })
  it("1 centavo a mais que o restante → 422", async () => {
    const r = await pagar(NUBANK_DEZ, 3701)
    expect(r.status).toBe(422)
    expect((await r.json()).mensagem).toBe("maior que o que falta")
  })
  it("pagar os 3700 → pago", async () => {
    expect((await (await pagar(NUBANK_DEZ, 3700)).json()).status.status).toBe("pago")
  })
  it("DELETE desfaz o pagamento", async () => {
    expect((await t.req(`/api/pagamentos/${primeiro}`, { method: "DELETE" })).status).toBe(204)
    const m = await (await t.req("/api/meses/2026-12")).json()
    expect(m.contas.find((c: { id: string }) => c.id === NUBANK_DEZ).restanteCentavos).toBe(3000)
  })
  it("conta sem valor: o pagamento define o valor e fica pago", async () => {
    const r = await pagar(CAIXA_JAN, 5000, { pagoEm: "2027-01-05" })
    expect(r.status).toBe(201)
    expect((await r.json()).status.status).toBe("pago")
    const m = await (await t.req("/api/meses/2027-01")).json()
    const caixa = m.contas.find((c: { id: string }) => c.id === CAIXA_JAN)
    expect(caixa.valorCentavos).toBe(5000)
    expect(caixa.parteFernando).toBe(5000)
  })
  it("valor zero ou data inválida → 422", async () => {
    expect((await pagar(NUBANK_DEZ, 0)).status).toBe(422)
    expect((await pagar(NUBANK_DEZ, 100, { pagoEm: "10/12/2026" })).status).toBe(422)
  })
  it("mês fechado → 409", async () => {
    const c = await (await t.req("/api/contas", { method: "POST", json: { mes: "2026-10", descricao: "X", valorCentavos: 100, pagador: "fernando", origemId: null, vencimentoDia: null, repeticao: { tipo: "avulsa" }, divisao: { tipo: "nenhuma" } } })).json()
    await t.sql`insert into mes_fechado (mes) values ('2026-10')`
    expect((await pagar(c.id, 100)).status).toBe(409)
  })
})

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0])
const enviar = (bytes: Buffer, nome: string, tipo: string) => {
  const f = new FormData()
  f.append("arquivo", new File([new Uint8Array(bytes)], nome, { type: tipo }))
  return t.req("/api/comprovantes", { method: "POST", body: f })
}

describe("comprovantes", () => {
  it("PNG → 201, grava no volume e devolve a imagem", async () => {
    const r = await enviar(PNG, "nota.png", "image/png")
    expect(r.status).toBe(201)
    const { id } = await r.json()
    expect(fs.existsSync(path.join(t.dirComprovantes, id))).toBe(true)
    const g = await t.req(`/api/comprovantes/${id}`)
    expect(g.status).toBe(200)
    expect(g.headers.get("content-type")).toBe("image/png")
  })
  it("PDF renomeado para .png → 415", async () => {
    expect((await enviar(Buffer.from("%PDF-1.7 xxxxx"), "nota.png", "image/png")).status).toBe(415)
  })
  it("6 MB → 413", async () => {
    const grande = Buffer.concat([PNG, Buffer.alloc(6 * 1024 * 1024)])
    expect((await enviar(grande, "g.png", "image/png")).status).toBe(413)
  })
  it("id com caminho → 404", async () => {
    expect((await t.req("/api/comprovantes/..%2F..%2Fetc%2Fpasswd")).status).toBe(404)
  })
})
