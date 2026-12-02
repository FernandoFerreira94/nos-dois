import { describe, it, expect, beforeAll, afterAll } from "vitest"
import type { Sql } from "postgres"
import { bancoDeTeste } from "./teste-db.ts"
import { migrar, codigoInicial } from "./migrar.ts"
import { hashCodigo } from "./codigo.ts"
import { seedDemo } from "./seed-demo.ts"

let sql: Sql, fim: () => Promise<void>
beforeAll(async () => ({ sql, fim } = await bancoDeTeste()))
afterAll(() => fim())

describe("migrar", () => {
  it("aplica uma vez e depois não faz nada", async () => {
    expect(await migrar(sql)).toEqual(["001_inicial", "002_revisao", "003_chave_pix"])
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
