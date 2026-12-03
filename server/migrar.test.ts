import { describe, it, expect, beforeAll, afterAll } from "vitest"
import type { Sql } from "postgres"
import { bancoDeTeste } from "./teste-db.ts"
import { migrar, codigoInicial, separarContasAntigas } from "./migrar.ts"
import { hashCodigo } from "./codigo.ts"
import { seedDemo } from "./seed-demo.ts"
import { buscarConta, contasDoMes, inserirConta } from "./repo.ts"

let sql: Sql, fim: () => Promise<void>
beforeAll(async () => ({ sql, fim } = await bancoDeTeste()))
afterAll(() => fim())

describe("migrar", () => {
  it("aplica uma vez e depois não faz nada", async () => {
    expect(await migrar(sql)).toEqual(["001_inicial", "002_revisao", "003_chave_pix", "004_grupo_conta", "005_particular", "006_criado_por"])
    expect(await migrar(sql)).toEqual([])
  })
  it("cria as 2 pessoas, 5 origens e 8 categorias", async () => {
    const [{ n: pessoas }] = await sql`select count(*)::int n from pessoa`
    const [{ n: origens }] = await sql`select count(*)::int n from origem`
    const [{ n: categorias }] = await sql`select count(*)::int n from categoria`
    expect([pessoas, origens, categorias]).toEqual([2, 5, 8])
  })
  it("recusa vencimento fora de 1..31", async () => {
    await expect(sql`insert into conta (mes, descricao, pagador_id, vencimento_dia, tipo, divisao, parte_fernando_centavos, parte_fernanda_centavos)
      values ('2026-12', 'x', 'fernando', 32, 'avulsa', 'nenhuma', 0, 0)`).rejects.toThrow()
  })
  it("seedDemo grava dezembro e janeiro com os pagamentos", async () => {
    await seedDemo(sql)
    const [{ n: contas }] = await sql`select count(*)::int n from conta`
    const [{ total }] = await sql`select sum(valor_centavos)::int total from pagamento`
    expect(contas).toBe(11)
    expect(total).toBe(17024)
  })
  it("codigoInicial grava o hash só quando o casal ainda não existe", async () => {
    const h1 = hashCodigo("primeiro-codigo-do-casal"), h2 = hashCodigo("outro")
    expect(await codigoInicial(sql, h1)).toBe(true)
    expect(await codigoInicial(sql, h2)).toBe(false)
    const [{ codigo_hash }] = await sql`select codigo_hash from casal where id = 1`
    expect(codigo_hash).toBe(h1)
  })
  it("codigoInicial recusa hash que não é SHA-256 hex", async () => {
    await expect(codigoInicial(sql, "texto-puro")).rejects.toThrow()
  })
})

describe("separarContasAntigas", () => {
  const antiga = (descricao: string, extra: Record<string, unknown> = {}) => ({
    mes: "2026-12", descricao, valorCentavos: 400000, pagador: "fernando" as const, origemId: null, vencimentoDia: 10,
    repeticao: { tipo: "avulsa" as const }, divisao: { tipo: "50_50" as const }, parteFernando: 200000, parteFernanda: 200000, grupoId: null, ...extra,
  })

  it("separa só a conta dividida sem pagamento, em uma parte por pessoa, e roda uma vez", async () => {
    const { sql: db, fim: acabar } = await bancoDeTeste()
    await migrar(db)
    const semPagar = await inserirConta(db, antiga("Lava-louças"))
    const paga = await inserirConta(db, antiga("Mercado"))
    await db`insert into pagamento (conta_id, valor_centavos, pago_em, registrado_por) values (${paga}, 1000, '2026-12-10', 'fernando')`
    const inteira = await inserirConta(db, antiga("Só dele", { divisao: { tipo: "nenhuma" }, parteFernando: 400000, parteFernanda: 0 }))
    const proporcional = await inserirConta(db, antiga("Setenta", { valorCentavos: 10000, divisao: { tipo: "percentual", fernandoPct: 70 }, parteFernando: 7000, parteFernanda: 3000, pagador: "fernanda" }))
    const toda = await inserirConta(db, antiga("Toda dela", { valorCentavos: 10000, divisao: { tipo: "percentual", fernandoPct: 0 }, parteFernando: 0, parteFernanda: 10000 }))

    expect(await separarContasAntigas(db)).toBe(3)

    const todas = await contasDoMes(db, "2026-12")
    const por = (d: string) => todas.filter((c) => c.descricao === d).map((c) => [c.pagador, c.valorCentavos, c.divisao.tipo, c.parteFernando, c.parteFernanda]).sort()
    expect(por("Lava-louças")).toEqual([["fernanda", 200000, "nenhuma", 0, 200000], ["fernando", 200000, "nenhuma", 200000, 0]])
    expect(por("Setenta")).toEqual([["fernanda", 3000, "nenhuma", 0, 3000], ["fernando", 7000, "nenhuma", 7000, 0]])
    expect(por("Toda dela")).toEqual([["fernanda", 10000, "nenhuma", 0, 10000]]) // a parte zero não vira conta
    expect(por("Mercado")).toEqual([["fernando", 400000, "50_50", 200000, 200000]]) // com pagamento: fica como estava
    expect(por("Só dele")).toEqual([["fernando", 400000, "nenhuma", 400000, 0]])
    const lava = todas.filter((c) => c.descricao === "Lava-louças")
    expect(lava[0].grupoId).toBeTruthy()
    expect(lava[0].grupoId).toBe(lava[1].grupoId)
    expect((await buscarConta(db, semPagar))!.grupoId).toBe(lava[0].grupoId) // a conta original continua existindo
    void [inteira, proporcional, toda]

    expect(await separarContasAntigas(db)).toBe(0)
    await acabar()
  })
})
