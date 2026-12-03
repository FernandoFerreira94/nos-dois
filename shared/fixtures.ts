// Dados reais do Notion "Nós Dois — PWA de Contas do Casal" (seção 4), em centavos.
// `origemId` aqui é o NOME da origem e `categoriaId` o NOME da categoria; o seedDemo troca pelos ids do banco.
// Parcela do Empréstimo (3/10 → 4/10) não consta no Notion: valor só para a demonstração.
import { dividir } from "./dinheiro.ts"
import type { Conta, Divisao, Pessoa, Repeticao } from "./tipos.ts"

type Entrada = {
  id: string
  descricao: string
  valor: number | null
  pagador: Pessoa
  origem?: string
  vencimento?: number
  repeticao?: Repeticao
  divisao?: Divisao
  pago?: { em: string; categoria?: string }
  origemContaId?: string
}

function conta(mes: string, e: Entrada): Conta & { origemContaId?: string } {
  const divisao = e.divisao ?? { tipo: "nenhuma" }
  const partes = dividir(e.valor ?? 0, divisao, e.pagador)
  return {
    id: e.id,
    mes,
    descricao: e.descricao,
    valorCentavos: e.valor,
    pagador: e.pagador,
    origemId: e.origem ?? null,
    vencimentoDia: e.vencimento ?? null,
    repeticao: e.repeticao ?? { tipo: "avulsa" },
    divisao,
    parteFernando: partes.fernando,
    parteFernanda: partes.fernanda,
    grupoId: null, particular: false, criadoPor: null,
    origemContaId: e.origemContaId,
    pagamentos: e.pago
      ? [{ id: e.id.replace(/.$/, "f"), contaId: e.id, valorCentavos: e.valor ?? 0, pagoEm: e.pago.em, categoriaId: e.pago.categoria ?? null, comprovanteId: null, registradoPor: e.pagador }]
      : [],
  }
}

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(11, "0")}0`

export const DEZEMBRO = [
  conta("2026-12", { id: id(1), descricao: "Nubank", valor: 6700, pagador: "fernando", origem: "Nubank", vencimento: 15 }),
  conta("2026-12", { id: id(2), descricao: "Débito", valor: 5700, pagador: "fernando", origem: "Débito", pago: { em: "2026-12-01" } }),
  conta("2026-12", { id: id(3), descricao: "Empréstimo", valor: 30000, pagador: "fernanda", repeticao: { tipo: "parcelada", atual: 3, total: 10 } }),
  conta("2026-12", { id: id(4), descricao: "Máquina e robô", valor: 20000, pagador: "fernanda" }),
  conta("2026-12", { id: id(5), descricao: "Viagem", valor: 11324, pagador: "fernanda", origem: "Débito", divisao: { tipo: "50_50" }, pago: { em: "2026-12-01", categoria: "Viagem" } }),
]

export const JANEIRO = [
  conta("2027-01", { id: id(11), descricao: "Gasolina", valor: 16414, pagador: "fernando", origem: "Mercado Pago", vencimento: 1 }),
  conta("2027-01", { id: id(12), descricao: "Camping", valor: 16055, pagador: "fernando", origem: "Mercado Pago", vencimento: 1 }),
  conta("2027-01", { id: id(13), descricao: "Caixa", valor: null, pagador: "fernando", origem: "Caixa" }),
  conta("2027-01", { id: id(14), descricao: "Nubank", valor: 6844, pagador: "fernando", origem: "Nubank" }),
  conta("2027-01", { id: id(15), descricao: "Empréstimo", valor: 30000, pagador: "fernanda", repeticao: { tipo: "parcelada", atual: 4, total: 10 }, origemContaId: id(3) }),
  conta("2027-01", { id: id(16), descricao: "Máquina e robô", valor: 20400, pagador: "fernanda" }),
]
