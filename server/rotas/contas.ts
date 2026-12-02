import { Hono } from "hono"
import { dividir, mesValido } from "../../shared/dinheiro.ts"
import type { Divisao, ErroCampo, NovaConta, Pessoa, Repeticao } from "../../shared/tipos.ts"
import type { Ambiente } from "../auth.ts"
import { UUID, erroCampo, lerJson, mesFechado } from "../http.ts"
import type { Deps } from "../index.ts"
import { buscarConta, divisaoParaBanco, inserirConta, repeticaoParaBanco } from "../repo.ts"

const inteiro = (v: unknown, min: number, max: number) => typeof v === "number" && Number.isInteger(v) && v >= min && v <= max
const erro = (campo: string, mensagem: string): ErroCampo => ({ campo, mensagem })

function validarDivisao(d: unknown): Divisao | ErroCampo {
  const x = d as Partial<Divisao> & Record<string, unknown>
  if (x?.tipo === "nenhuma" || x?.tipo === "50_50") return { tipo: x.tipo }
  if (x?.tipo === "percentual" && inteiro(x.fernandoPct, 0, 100)) return { tipo: "percentual", fernandoPct: x.fernandoPct as number }
  if (x?.tipo === "valor" && inteiro(x.fernandoCentavos, 0, 1e9)) return { tipo: "valor", fernandoCentavos: x.fernandoCentavos as number }
  return erro("divisao", "Escolha como dividir a conta.")
}

function validarRepeticao(r: unknown): Repeticao | ErroCampo {
  const x = r as Record<string, unknown>
  if (x?.tipo === "avulsa" || x?.tipo === "fixa") return { tipo: x.tipo }
  if (x?.tipo === "parcelada") {
    if (inteiro(x.total, 1, 99) && inteiro(x.atual, 1, x.total as number)) return { tipo: "parcelada", atual: x.atual as number, total: x.total as number }
    return erro("repeticao", "A parcela deve ficar entre 1 e o total (até 99).")
  }
  return erro("repeticao", "Escolha se a conta é avulsa, fixa ou parcelada.")
}

/** Valida o corpo de uma nova conta (sem biblioteca). */
export function validarNovaConta(b: Record<string, unknown>): NovaConta | ErroCampo {
  if (typeof b.mes !== "string" || !mesValido(b.mes)) return erro("mes", "Mês inválido.")
  const descricao = typeof b.descricao === "string" ? b.descricao.trim() : ""
  if (!descricao || descricao.length > 80) return erro("descricao", "Dê um nome à conta (até 80 letras).")
  if (b.valorCentavos !== null && !inteiro(b.valorCentavos, 0, 1e9)) return erro("valorCentavos", "Valor inválido.")
  if (b.pagador !== "fernando" && b.pagador !== "fernanda") return erro("pagador", "Escolha quem paga.")
  if (b.origemId != null && (typeof b.origemId !== "string" || !UUID.test(b.origemId))) return erro("origemId", "Origem inválida.")
  if (b.vencimentoDia != null && !inteiro(b.vencimentoDia, 1, 31)) return erro("vencimentoDia", "O vencimento deve ser um dia entre 1 e 31.")
  const repeticao = validarRepeticao(b.repeticao)
  if ("campo" in repeticao) return repeticao
  const divisao = validarDivisao(b.divisao)
  if ("campo" in divisao) return divisao
  return {
    // 0 é "sem valor ainda": o primeiro pagamento define o valor.
    mes: b.mes, descricao, valorCentavos: (b.valorCentavos as number | null) || null, pagador: b.pagador as Pessoa,
    origemId: (b.origemId as string | null) ?? null, vencimentoDia: (b.vencimentoDia as number | null) ?? null, repeticao, divisao,
  }
}

export function partes(n: Pick<NovaConta, "valorCentavos" | "divisao" | "pagador">): { parteFernando: number; parteFernanda: number } | ErroCampo {
  try {
    const p = dividir(n.valorCentavos ?? 0, n.divisao, n.pagador)
    return { parteFernando: p.fernando, parteFernanda: p.fernanda }
  } catch (e) {
    return erro("divisao", e instanceof Error && e.message === "parte maior que o valor" ? "A parte do Fernando é maior que o valor." : "Divisão inválida.")
  }
}

export function rotasContas(deps: Deps) {
  const { sql } = deps
  const r = new Hono<Ambiente>()

  r.post("/", async (c) => {
    const b = await lerJson(c)
    if (!b) return erroCampo(c, "corpo", "Corpo inválido.")
    const n = validarNovaConta(b)
    if ("campo" in n) return c.json(n, 422)
    const p = partes(n)
    if ("campo" in p) return c.json(p, 422)
    if (await mesFechado(sql, n.mes)) return c.json({ mensagem: "mês fechado" }, 409)
    const id = await inserirConta(sql, { ...n, ...p })
    return c.json(await buscarConta(sql, id), 201)
  })

  r.patch("/:id", async (c) => {
    const id = c.req.param("id")
    const atual = UUID.test(id) ? await buscarConta(sql, id) : null
    if (!atual || atual.excluida) return c.json({ mensagem: "conta não encontrada" }, 404)
    const b = await lerJson(c)
    if (!b) return erroCampo(c, "corpo", "Corpo inválido.")
    const { id: _i, pagamentos: _p, parteFernando: _a, parteFernanda: _b, excluida: _e, ...base } = atual
    const n = validarNovaConta({ ...base, ...b })
    if ("campo" in n) return c.json(n, 422)
    if (await mesFechado(sql, atual.mes) || await mesFechado(sql, n.mes)) return c.json({ mensagem: "mês fechado" }, 409)
    const p = partes(n)
    if ("campo" in p) return c.json(p, 422)
    const d = divisaoParaBanco(n.divisao)
    const rep = repeticaoParaBanco(n.repeticao)
    await sql`update conta set mes = ${n.mes}, descricao = ${n.descricao}, valor_centavos = ${n.valorCentavos}, pagador_id = ${n.pagador},
      origem_id = ${n.origemId}, vencimento_dia = ${n.vencimentoDia}, tipo = ${rep.tipo}, parcela_atual = ${rep.parcela_atual},
      parcelas_total = ${rep.parcelas_total}, divisao = ${d.divisao}, divisao_param = ${d.divisao_param},
      parte_fernando_centavos = ${p.parteFernando}, parte_fernanda_centavos = ${p.parteFernanda}
      where id = ${id}`
    return c.json(await buscarConta(sql, id))
  })

  r.delete("/:id", async (c) => {
    const id = c.req.param("id")
    const atual = UUID.test(id) ? await buscarConta(sql, id) : null
    if (!atual || atual.excluida) return c.json({ mensagem: "conta não encontrada" }, 404)
    if (await mesFechado(sql, atual.mes)) return c.json({ mensagem: "mês fechado" }, 409)
    await sql`update conta set excluida_em = now() where id = ${id}`
    return c.body(null, 204)
  })

  r.post("/:id/restaurar", async (c) => {
    const id = c.req.param("id")
    const atual = UUID.test(id) ? await buscarConta(sql, id) : null
    if (!atual) return c.json({ mensagem: "conta não encontrada" }, 404)
    if (await mesFechado(sql, atual.mes)) return c.json({ mensagem: "mês fechado" }, 409)
    await sql`update conta set excluida_em = null where id = ${id}`
    return c.json(await buscarConta(sql, id))
  })

  return r
}
