export type Pessoa = "fernando" | "fernanda"

export type Divisao =
  | { tipo: "nenhuma" }
  | { tipo: "50_50" }
  | { tipo: "percentual"; fernandoPct: number }
  | { tipo: "valor"; fernandoCentavos: number }

export type Repeticao = { tipo: "avulsa" } | { tipo: "fixa" } | { tipo: "parcelada"; atual: number; total: number }

export type Pagamento = {
  id: string
  contaId: string
  valorCentavos: number
  /** AAAA-MM-DD */
  pagoEm: string
  categoriaId: string | null
  comprovanteId: string | null
  registradoPor: Pessoa
}

export type Conta = {
  id: string
  /** AAAA-MM */
  mes: string
  descricao: string
  valorCentavos: number | null
  pagador: Pessoa
  origemId: string | null
  vencimentoDia: number | null
  repeticao: Repeticao
  divisao: Divisao
  parteFernando: number
  parteFernanda: number
  pagamentos: Pagamento[]
}

export type Acerto = { de: Pessoa; para: Pessoa; valorCentavos: number } | null

export type StatusConta = { status: "pendente" | "parcial" | "pago"; pagoCentavos: number; restanteCentavos: number | null }

export type Totais = { total: number; pago: number; falta: number; fernando: number; fernanda: number }

export const PESSOAS: Record<Pessoa, { nome: string; sigla: string }> = {
  fernando: { nome: "Fernando", sigla: "Fo" },
  fernanda: { nome: "Fernanda", sigla: "Fa" },
}

export const outra = (p: Pessoa): Pessoa => (p === "fernando" ? "fernanda" : "fernando")
