import { diaDe, mesDe } from "../../shared/dinheiro.ts"
import { PESSOAS, type Conta, type ContaComStatus, type Divisao, type Pessoa } from "../../shared/tipos.ts"

/** Situação do vencimento de uma conta em aberto, olhando a data de hoje (São Paulo). */
export type Prazo = { tipo: "vencida"; dias: number } | { tipo: "hoje" } | { tipo: "breve"; dias: number } | { tipo: "depois"; dias: number } | null

export function prazoDe(conta: Pick<ContaComStatus, "mes" | "vencimentoDia" | "status">, hoje = new Date()): Prazo {
  if (conta.status === "pago" || !conta.vencimentoDia) return null
  const [a, m] = conta.mes.split("-").map(Number)
  // Dia 31 em mês de 30 dias vence no último dia.
  const ultimo = new Date(Date.UTC(a, m, 0)).getUTCDate()
  const venc = Date.UTC(a, m - 1, Math.min(conta.vencimentoDia, ultimo))
  const [ha, hm, hd] = diaDe(hoje).split("-").map(Number)
  const dias = Math.round((venc - Date.UTC(ha, hm - 1, hd)) / 86_400_000)
  if (dias < 0) return { tipo: "vencida", dias: -dias }
  if (dias === 0) return { tipo: "hoje" }
  if (dias <= 3) return { tipo: "breve", dias }
  return { tipo: "depois", dias }
}

export function textoPrazo(p: Prazo, dia: number | null): string | null {
  if (!p) return dia ? `dia ${dia}` : null
  if (p.tipo === "vencida") return p.dias === 1 ? "venceu ontem" : `venceu há ${p.dias} dias`
  if (p.tipo === "hoje") return "vence hoje"
  if (p.tipo === "breve") return p.dias === 1 ? "vence amanhã" : `vence em ${p.dias} dias`
  return `dia ${dia}`
}

/** Ordem do "a pagar": vencidas primeiro, depois por dia; sem dia no fim. */
export function ordenarAPagar<T extends Pick<ContaComStatus, "vencimentoDia" | "descricao">>(contas: T[]): T[] {
  return [...contas].sort((a, b) => (a.vencimentoDia ?? 99) - (b.vencimentoDia ?? 99) || a.descricao.localeCompare(b.descricao, "pt-BR"))
}

const chave = (descricao: string) => descricao.trim().toLocaleLowerCase("pt-BR")
const LS = "nd-categoria-por-conta"

function ler(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(LS) ?? "{}") ?? {}
  } catch {
    return {}
  }
}

/** Categoria usada da última vez nesta conta (pelo nome), para já vir marcada. */
export function categoriaLembrada(descricao: string, existentes: { id: string }[]): string {
  const id = ler()[chave(descricao)]
  return id && existentes.some((c) => c.id === id) ? id : ""
}

export function lembrarCategoria(descricao: string, categoriaId: string | null) {
  if (!categoriaId) return
  try {
    localStorage.setItem(LS, JSON.stringify({ ...ler(), [chave(descricao)]: categoriaId }))
  } catch {
    /* sem armazenamento: só não lembra */
  }
}

/** Modelo para "Nova conta": o que dá para repetir de uma conta já lançada. */
export type Sugestao = {
  descricao: string
  /** Valor total (soma das partes, se dividida). null = valor variável. */
  valorCentavos: number | null
  origemId: string | null
  vencimentoDia: number | null
  divisao: Divisao
  particular: boolean
}

/**
 * Contas recentes que eu lancei ou pago, sem repetir nome e sem as que já existem no mês de destino.
 * `contas` vem do mais recente para o mais antigo.
 */
export function sugestoesDeContas(contas: ContaComStatus[], eu: Pessoa, jaNoMes: ContaComStatus[], busca = ""): Sugestao[] {
  const totalGrupo = new Map<string, number>()
  for (const c of contas) if (c.grupoId && c.valorCentavos != null) totalGrupo.set(`${c.mes}:${c.grupoId}`, (totalGrupo.get(`${c.mes}:${c.grupoId}`) ?? 0) + c.valorCentavos)
  const existe = new Set(jaNoMes.filter((c) => c.pagador === eu).map((c) => chave(c.descricao)))
  const q = chave(busca)
  const vistas = new Set<string>()
  const out: Sugestao[] = []
  for (const c of contas) {
    const k = chave(c.descricao)
    if (c.pagador !== eu || vistas.has(k) || existe.has(k)) continue
    if (q && !k.includes(q)) continue
    if (q && k === q) continue
    vistas.add(k)
    const dividida = c.divisao.tipo !== "nenhuma"
    out.push({
      descricao: c.descricao,
      valorCentavos: c.valorCentavos == null ? null : dividida && c.grupoId ? (totalGrupo.get(`${c.mes}:${c.grupoId}`) ?? c.valorCentavos) : c.valorCentavos,
      origemId: c.origemId,
      vencimentoDia: c.vencimentoDia,
      divisao: c.divisao,
      particular: c.particular,
    })
  }
  return out
}

/** Mês corrente (São Paulo). */
export const mesAtual = () => mesDe(new Date())

/** Conta apontada por um para o outro pagar: texto curto de quem criou (null se quem criou é quem paga). */
export function apontadaPor(c: Pick<Conta, "criadoPor" | "pagador">, eu: Pessoa): string | null {
  if (!c.criadoPor || c.criadoPor === c.pagador) return null
  return c.criadoPor === eu ? "você criou" : `criada por ${PESSOAS[c.criadoPor].nome}`
}
