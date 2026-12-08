import { Hono } from "hono"
import { dividir, mesValido } from "../../shared/dinheiro.ts"
import type { EventoAviso } from "../../shared/aviso.ts"
import { outra, type Conta, type Divisao, type ErroCampo, type NovaConta, type Pessoa, type Repeticao } from "../../shared/tipos.ts"
import type { Ambiente } from "../auth.ts"
import { UUID, erroCampo, lerJson, mesFechado } from "../http.ts"
import type { Deps } from "../index.ts"
import { avisarParceiro } from "../push.ts"
import { buscarConta, divisaoParaBanco, inserirConta, repeticaoParaBanco } from "../repo.ts"
import { apagarComFuturas, propagarEdicao, restaurarComFuturas } from "../recorrentes.ts"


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
  if (b.particular != null && typeof b.particular !== "boolean") return erro("particular", "Particular inválido.")
  return {
    particular: b.particular === true,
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

  /** Conta do outro (antes ou depois) mudou ou foi apagada: avisa o outro. Sem await: nunca atrasa a resposta. */
  function avisarMudanca(eu: Pessoa, antes: Conta, depois: NovaConta | null) {
    if (antes.particular || depois?.particular) return
    const outro = outra(eu)
    if (antes.pagador !== outro && depois?.pagador !== outro) return
    let e: EventoAviso
    if (!depois) e = { tipo: "alterada", de: eu, conta: antes.descricao, valor: antes.valorCentavos, mes: antes.mes, acao: "apagou" }
    // Passei a minha conta para o outro pagar: é o mesmo aviso de quando se cria assim.
    else if (antes.pagador === eu) e = { tipo: "apontada", de: eu, conta: depois.descricao, valor: depois.valorCentavos, dividida: false, mes: depois.mes }
    else if (antes.descricao === depois.descricao && antes.valorCentavos === depois.valorCentavos && antes.mes === depois.mes
      && antes.vencimentoDia === depois.vencimentoDia && antes.pagador === depois.pagador && antes.repeticao.tipo === depois.repeticao.tipo
      && JSON.stringify(antes.divisao) === JSON.stringify(depois.divisao) && antes.origemId === depois.origemId) return
    else e = { tipo: "alterada", de: eu, conta: depois.descricao, valor: depois.valorCentavos, mes: depois.mes, acao: "editou" }
    void avisarParceiro(sql, deps.enviarPush, eu, e).catch(() => {})
  }

  r.post("/", async (c) => {
    const b = await lerJson(c)
    if (!b) return erroCampo(c, "corpo", "Corpo inválido.")
    const v = validarNovaConta(b)
    if ("campo" in v) return c.json(v, 422)
    // Particular é sempre de quem cria e nunca dividida.
    const n: NovaConta = v.particular ? { ...v, pagador: c.get("pessoa"), divisao: { tipo: "nenhuma" } } : v
    const p = partes(n)
    if ("campo" in p) return c.json(p, 422)
    if (await mesFechado(sql, n.mes)) return c.json({ mensagem: "mês fechado" }, 409)
    // Conta dividida (e com valor) vira uma conta por pessoa: cada um vê e paga a sua parte.
    const eu = c.get("pessoa")
    const valores: Record<Pessoa, number> = { fernando: p.parteFernando, fernanda: p.parteFernanda }
    const dividida = !n.particular && n.divisao.tipo !== "nenhuma" && n.valorCentavos !== null
    const ids = await sql.begin(async (tx) => {
      if (!dividida) return [await inserirConta(tx, { ...n, ...p, grupoId: null, criadoPor: eu })]
      const grupoId = crypto.randomUUID()
      const donos = ([eu, outra(eu)] as Pessoa[]).filter((d) => valores[d] > 0)
      const criadas: string[] = []
      for (const d of donos) {
        criadas.push(await inserirConta(tx, {
          ...n, pagador: d, valorCentavos: valores[d], divisao: { tipo: "nenhuma" },
          parteFernando: d === "fernando" ? valores[d] : 0, parteFernanda: d === "fernanda" ? valores[d] : 0, grupoId, criadoPor: eu,
        }))
      }
      return criadas
    })
    // Conta (ou parte) apontada para o outro pagar: avisa quem paga. Sem await: o aviso nunca atrasa a resposta.
    const doOutro = n.particular ? undefined : dividida ? valores[outra(eu)] || undefined : n.pagador !== eu ? n.valorCentavos : undefined
    if (doOutro !== undefined) {
      void avisarParceiro(sql, deps.enviarPush, eu, { tipo: "apontada", de: eu, conta: n.descricao, valor: doOutro, dividida, mes: n.mes }).catch(() => {})
    }
    return c.json(await buscarConta(sql, ids[0]), 201)
  })

  r.patch("/:id", async (c) => {
    const id = c.req.param("id")
    const atual = UUID.test(id) ? await buscarConta(sql, id, c.get("pessoa")) : null
    if (!atual || atual.excluida) return c.json({ mensagem: "conta não encontrada" }, 404)
    const b = await lerJson(c)
    if (!b) return erroCampo(c, "corpo", "Corpo inválido.")
    // Contas do casal: qualquer um dos dois edita (particular do outro nem chega aqui: 404). Pagar continua só de quem paga.
    const { id: _i, pagamentos: _p, parteFernando: _a, parteFernanda: _b, excluida: _e, grupoId: _g, ...base } = atual
    const n = validarNovaConta({ ...base, ...b })
    if ("campo" in n) return c.json(n, 422)
    if (n.particular && (n.pagador !== c.get("pessoa") || n.divisao.tipo !== "nenhuma" || atual.grupoId))
      return erroCampo(c, "particular", "Só uma conta sua e não dividida pode ser particular.")
    // Dividir só ao criar: cada parte é de uma pessoa e não muda de dono.
    if (n.divisao.tipo !== "nenhuma" && atual.divisao.tipo === "nenhuma") return erroCampo(c, "divisao", "Para dividir, crie a conta de novo.")
    if (atual.grupoId && n.pagador !== atual.pagador) return erroCampo(c, "pagador", "Esta parte é de quem paga e não troca de dono.")
    if (await mesFechado(sql, atual.mes) || await mesFechado(sql, n.mes)) return c.json({ mensagem: "mês fechado" }, 409)
    const p = partes(n)
    if ("campo" in p) return c.json(p, 422)
    const d = divisaoParaBanco(n.divisao)
    const rep = repeticaoParaBanco(n.repeticao)
    await sql.begin(async (tx) => {
      await tx`update conta set mes = ${n.mes}, descricao = ${n.descricao}, valor_centavos = ${n.valorCentavos}, pagador_id = ${n.pagador},
      origem_id = ${n.origemId}, vencimento_dia = ${n.vencimentoDia}, tipo = ${rep.tipo}, parcela_atual = ${rep.parcela_atual},
      parcelas_total = ${rep.parcelas_total}, divisao = ${d.divisao}, divisao_param = ${d.divisao_param},
      parte_fernando_centavos = ${p.parteFernando}, parte_fernanda_centavos = ${p.parteFernanda}, particular = ${n.particular}
      where id = ${id}`
      // Fixa ou parcelada: as cópias dos próximos meses ainda sem pagamento seguem a edição.
      if (n.mes === atual.mes && (atual.repeticao.tipo !== "avulsa" || n.repeticao.tipo !== "avulsa")) await propagarEdicao(tx, id)
    })
    avisarMudanca(c.get("pessoa"), atual, n)
    return c.json(await buscarConta(sql, id))
  })

  r.delete("/:id", async (c) => {
    const id = c.req.param("id")
    const atual = UUID.test(id) ? await buscarConta(sql, id, c.get("pessoa")) : null
    if (!atual || atual.excluida) return c.json({ mensagem: "conta não encontrada" }, 404)
    if (await mesFechado(sql, atual.mes)) return c.json({ mensagem: "mês fechado" }, 409)
    await sql.begin((tx) => apagarComFuturas(tx, id))
    avisarMudanca(c.get("pessoa"), atual, null)
    return c.body(null, 204)
  })

  r.post("/:id/restaurar", async (c) => {
    const id = c.req.param("id")
    const atual = UUID.test(id) ? await buscarConta(sql, id, c.get("pessoa")) : null
    if (!atual) return c.json({ mensagem: "conta não encontrada" }, 404)
    if (await mesFechado(sql, atual.mes)) return c.json({ mensagem: "mês fechado" }, 409)
    await sql.begin((tx) => restaurarComFuturas(tx, id))
    return c.json(await buscarConta(sql, id))
  })

  return r
}
