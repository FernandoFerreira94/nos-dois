// Leitura e gravação de contas no formato de shared/tipos.ts.
import type { Sql, TransactionSql } from "postgres"
import type { Conta, Divisao, Pagamento, Repeticao } from "../shared/tipos.ts"

export type Exec = Sql | TransactionSql

export function divisaoParaBanco(d: Divisao): { divisao: string; divisao_param: number | null } {
  if (d.tipo === "percentual") return { divisao: d.tipo, divisao_param: d.fernandoPct }
  if (d.tipo === "valor") return { divisao: d.tipo, divisao_param: d.fernandoCentavos }
  return { divisao: d.tipo, divisao_param: null }
}

export function repeticaoParaBanco(r: Repeticao) {
  return r.tipo === "parcelada"
    ? { tipo: r.tipo, parcela_atual: r.atual, parcelas_total: r.total }
    : { tipo: r.tipo, parcela_atual: null, parcelas_total: null }
}

type LinhaConta = {
  id: string; mes: string; descricao: string; valor_centavos: number | null; pagador_id: Conta["pagador"]; origem_id: string | null
  vencimento_dia: number | null; tipo: Repeticao["tipo"]; parcela_atual: number | null; parcelas_total: number | null
  divisao: Divisao["tipo"]; divisao_param: number | null; parte_fernando_centavos: number; parte_fernanda_centavos: number
  grupo_id: string | null
  particular: boolean
  criado_por: Conta["pagador"] | null
}
type LinhaPagamento = {
  id: string; conta_id: string; valor_centavos: number; pago_em: string; categoria_id: string | null; comprovante_id: string | null
  registrado_por: Conta["pagador"]
}

export function contaDaLinha(l: LinhaConta, pagamentos: Pagamento[]): Conta {
  const divisao: Divisao =
    l.divisao === "percentual" ? { tipo: "percentual", fernandoPct: l.divisao_param ?? 50 }
    : l.divisao === "valor" ? { tipo: "valor", fernandoCentavos: l.divisao_param ?? 0 }
    : { tipo: l.divisao }
  const repeticao: Repeticao =
    l.tipo === "parcelada" ? { tipo: "parcelada", atual: l.parcela_atual ?? 1, total: l.parcelas_total ?? 1 } : { tipo: l.tipo }
  return {
    id: l.id, mes: l.mes, descricao: l.descricao, valorCentavos: l.valor_centavos, pagador: l.pagador_id, origemId: l.origem_id,
    vencimentoDia: l.vencimento_dia, repeticao, divisao, parteFernando: l.parte_fernando_centavos, parteFernanda: l.parte_fernanda_centavos,
    grupoId: l.grupo_id, particular: l.particular, criadoPor: l.criado_por ?? null, pagamentos,
  }
}

export const pagamentoDaLinha = (p: LinhaPagamento): Pagamento => ({
  id: p.id, contaId: p.conta_id, valorCentavos: p.valor_centavos, pagoEm: p.pago_em, categoriaId: p.categoria_id,
  comprovanteId: p.comprovante_id, registradoPor: p.registrado_por,
})

const COLS_PAG = "id, conta_id, valor_centavos, to_char(pago_em, 'YYYY-MM-DD') as pago_em, categoria_id, comprovante_id, registrado_por"

/** Contas do mês. Particulares só as de `pessoa` (sem pessoa: nenhuma particular). */
export async function contasDoMes(sql: Exec, mes: string, pessoa: Conta["pagador"] | null = null): Promise<Conta[]> {
  const linhas = await sql<LinhaConta[]>`select * from conta where mes = ${mes} and excluida_em is null
    and (not particular or pagador_id = ${pessoa}) order by vencimento_dia nulls last, criado_em, descricao`
  return comPagamentos(sql, linhas)
}

/** Busca uma conta. Com `pessoa`, a particular do outro não existe (null). */
export async function buscarConta(sql: Exec, id: string, pessoa?: Conta["pagador"]): Promise<(Conta & { excluida: boolean }) | null> {
  const [l] = await sql<(LinhaConta & { excluida_em: Date | null })[]>`select * from conta where id = ${id}`
  if (l && pessoa && l.particular && l.pagador_id !== pessoa) return null
  if (!l) return null
  const [c] = await comPagamentos(sql, [l])
  return { ...c, excluida: l.excluida_em !== null }
}

async function comPagamentos(sql: Exec, linhas: LinhaConta[]): Promise<Conta[]> {
  if (!linhas.length) return []
  const ids = linhas.map((l) => l.id)
  const pags = await sql.unsafe<LinhaPagamento[]>(`select ${COLS_PAG} from pagamento where conta_id = any($1::uuid[]) order by pago_em, criado_em`, [ids])
  return linhas.map((l) => contaDaLinha(l, pags.filter((p) => p.conta_id === l.id).map(pagamentoDaLinha)))
}

export async function inserirConta(sql: Exec, c: Omit<Conta, "id" | "pagamentos" | "particular" | "criadoPor"> & { particular?: boolean; criadoPor?: Conta["pagador"] | null; id?: string; origemContaId?: string | null }): Promise<string> {
  const d = divisaoParaBanco(c.divisao)
  const r = repeticaoParaBanco(c.repeticao)
  const [{ id }] = await sql<{ id: string }[]>`
    insert into conta (id, mes, descricao, valor_centavos, pagador_id, origem_id, vencimento_dia, tipo, parcela_atual, parcelas_total,
      divisao, divisao_param, parte_fernando_centavos, parte_fernanda_centavos, origem_conta_id, valor_variavel, grupo_id, particular, criado_por)
    values (coalesce(${c.id ?? null}::uuid, gen_random_uuid()), ${c.mes}, ${c.descricao}, ${c.valorCentavos}, ${c.pagador}, ${c.origemId},
      ${c.vencimentoDia}, ${r.tipo}, ${r.parcela_atual}, ${r.parcelas_total}, ${d.divisao}, ${d.divisao_param},
      ${c.parteFernando}, ${c.parteFernanda}, ${c.origemContaId ?? null}, ${c.valorCentavos === null}, ${c.grupoId ?? null}, ${c.particular ?? false}, ${c.criadoPor ?? null})
    returning id`
  return id
}
