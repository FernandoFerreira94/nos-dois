import { describe, it, expect, beforeAll, afterAll } from "vitest"
import { appDeTeste, type AppDeTeste } from "./teste-app.ts"

let t: AppDeTeste
const enviados: { endpoint: string; payload: string }[] = []
beforeAll(async () => {
  t = await appDeTeste({ push: async (s, p) => (enviados.push({ endpoint: s.endpoint, payload: p }), { statusCode: 201 }) })
  await t.sql`delete from push_subscription`
  await t.sql`insert into push_subscription (pessoa_id, endpoint, p256dh, auth) values
    ('fernanda', 'https://push/fernanda', 'p', 'a'), ('fernando', 'https://push/fernando', 'p', 'a')`
})
afterAll(() => t.fim())

type C = { id: string; descricao: string; pagador: string; criadoPor: string | null; particular: boolean }
const MES = "2027-03"
const nova = (extra: Record<string, unknown> = {}) => ({
  mes: MES, descricao: "Luz", valorCentavos: 12000, pagador: "fernanda", origemId: null, vencimentoDia: 10,
  repeticao: { tipo: "fixa" }, divisao: { tipo: "nenhuma" }, particular: false, ...extra,
})
const criar = async (extra: Record<string, unknown> = {}, pessoa = "fernando") => {
  const r = await t.req("/api/contas", { method: "POST", json: nova(extra), pessoa })
  expect(r.status).toBe(201)
  return (await r.json()) as C
}
const contas = async (pessoa: string) => ((await (await t.req(`/api/meses/${MES}`, { pessoa })).json()) as { contas: C[] }).contas
const pagar = (id: string, pessoa: string) => t.req(`/api/contas/${id}/pagamentos`, { method: "POST", json: { valorCentavos: 12000, pagoEm: "2027-03-05" }, pessoa })
const esperarAvisos = () => new Promise((r) => setTimeout(r, 50))

describe("conta apontada para a outra pessoa pagar", () => {
  let id = ""
  it("guarda quem criou e quem paga, e avisa só quem paga", async () => {
    enviados.length = 0
    const c = await criar()
    id = c.id
    expect([c.pagador, c.criadoPor]).toEqual(["fernanda", "fernando"])
    await esperarAvisos()
    expect(enviados.map((e) => e.endpoint)).toEqual(["https://push/fernanda"])
    expect(JSON.parse(enviados[0].payload).titulo).toBe("Fernando pôs Luz para você pagar")
  })
  it("os dois veem a conta, com quem criou", async () => {
    for (const p of ["fernando", "fernanda"]) expect((await contas(p)).find((c) => c.id === id)?.criadoPor).toBe("fernando")
  })
  it("quem criou não pode pagar; só quem paga", async () => {
    const r = await pagar(id, "fernando")
    expect(r.status).toBe(403)
    expect(((await r.json()) as { mensagem: string }).mensagem).toBe("Só Fernanda pode marcar esta conta como paga.")
    expect((await pagar(id, "fernanda")).status).toBe(201)
  })
  it("vale nos dois sentidos", async () => {
    const c = await criar({ descricao: "Internet", pagador: "fernando" }, "fernanda")
    expect([c.pagador, c.criadoPor]).toEqual(["fernando", "fernanda"])
    expect((await pagar(c.id, "fernanda")).status).toBe(403)
  })
  it("conta própria não avisa ninguém", async () => {
    enviados.length = 0
    const c = await criar({ descricao: "Gasolina", pagador: "fernando" })
    expect(c.criadoPor).toBe("fernando")
    await esperarAvisos()
    expect(enviados).toEqual([])
  })
  it("particular nunca vai para o outro nem avisa", async () => {
    enviados.length = 0
    const c = await criar({ descricao: "Presente", particular: true })
    expect([c.pagador, c.criadoPor]).toEqual(["fernando", "fernando"])
    await esperarAvisos()
    expect(enviados).toEqual([])
    expect((await contas("fernanda")).map((x) => x.id)).not.toContain(c.id)
  })
  it("fechar o mês leva quem criou para a cópia", async () => {
    expect((await t.req(`/api/meses/${MES}/fechar`, { method: "POST", pessoa: "fernando" })).status).toBe(200)
    const r = (await (await t.req(`/api/meses/2027-04`, { pessoa: "fernanda" })).json()) as { contas: C[] }
    expect(r.contas.find((c) => c.descricao === "Luz")).toMatchObject({ pagador: "fernanda", criadoPor: "fernando" })
  })
})
