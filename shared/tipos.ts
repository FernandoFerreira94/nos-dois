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
  /** Conta dividida vira uma conta por pessoa; as partes da mesma conta compartilham o grupo. */
  grupoId: string | null
  /** Só o dono (pagador) vê e paga; fora das contas e do total do casal. */
  particular: boolean
  /** Quem criou (null nas contas antigas). Se não for o pagador, a conta foi apontada para ele pagar. */
  criadoPor: Pessoa | null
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

export type ContaComStatus = Conta & StatusConta

export type ResumoMes = {
  mes: string
  fechado: boolean
  contas: ContaComStatus[]
  totais: Totais
  /** O que ainda falta acertar (já descontados os acertos feitos). */
  acerto: Acerto
  /** Houve acerto e não falta nada. */
  acertado: boolean
  /** Soma dos acertos já registrados no mês. */
  acertadoCentavos: number
  parceiroComAvisos: boolean
  porCategoria: { categoria: string; centavos: number }[]
  /** Contas particulares de quem pediu (as do outro não aparecem). */
  particulares: { total: number; pago: number; falta: number }
}

export type NovaConta = Omit<Conta, "id" | "pagamentos" | "parteFernando" | "parteFernanda" | "grupoId" | "criadoPor">

export type Catalogo = {
  origens: { id: string; nome: string }[]
  categorias: { id: string; nome: string }[]
  pix: Record<Pessoa, string | null>
}

export type ErroCampo = { campo: string; mensagem: string }
