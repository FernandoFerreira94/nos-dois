// WebCode: formatação e validação brasileiras sem dependência (CPF, CNPJ alfanumérico, CEP, R$, datas).
// Funções puras: rodam no cliente e no servidor. Valide de novo no backend; o front só ajuda a digitar.

// ---------- Dinheiro (sempre em centavos inteiros, nunca float) ----------

const BRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" })
const DECIMAL = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const COMPACT = new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 })

/** 123456 → "R$ 1.234,56" (espaço normal no lugar do NBSP, para comparar e copiar sem surpresa). */
export function formatBRL(cents: number) {
  return BRL.format(cents / 100).replace(/ /g, " ")
}

/** 123456 → "1.234,56" (sem símbolo; o R$ fica fora, como prefixo visual). */
export function formatDecimalBR(cents: number) {
  return DECIMAL.format(cents / 100)
}

/** 4823000 → "48,2 mil" */
export function formatCompactBR(n: number) {
  return COMPACT.format(n)
}

/**
 * Lê valor colado ou digitado em centavos: "1.234,56", "1234.56", "R$ 10" e "10,5" funcionam.
 * O último separador seguido de 1 ou 2 dígitos é o decimal; os outros são milhar.
 */
export function parseBRL(text: string): number | null {
  const t = text.replace(/[^\d.,-]/g, "")
  if (!/\d/.test(t)) return null
  const negative = t.startsWith("-")
  const m = t.match(/^(.*?)[.,](\d{1,2})$/)
  const int = (m ? m[1] : t).replace(/\D/g, "") || "0"
  const dec = m ? m[2].padEnd(2, "0") : "00"
  const cents = Number(int) * 100 + Number(dec)
  return negative ? -cents : cents
}

export type Installment = { count: number; value: number; total: number; interest: boolean }

/**
 * Parcelas como os adquirentes calculam: arredonda para baixo no centavo e a diferença vai na primeira.
 * `interestFrom`: a partir de qual parcela há juros (`monthlyRate` em %, Price/PMT). `minInstallment` em centavos.
 */
export function installments(
  cents: number,
  { max = 12, minInstallment = 1000, interestFrom = Infinity, monthlyRate = 0 }: {
    max?: number
    minInstallment?: number
    interestFrom?: number
    monthlyRate?: number
  } = {}
): Installment[] {
  const out: Installment[] = []
  for (let n = 1; n <= max; n++) {
    const interest = n >= interestFrom && monthlyRate > 0
    let value: number
    if (interest) {
      const i = monthlyRate / 100
      value = Math.round((cents * i) / (1 - Math.pow(1 + i, -n)))
    } else {
      value = Math.floor(cents / n)
    }
    if (n > 1 && value < minInstallment) break
    out.push({ count: n, value, total: interest ? value * n : cents, interest })
  }
  return out
}

// ---------- CPF / CNPJ (inclui CNPJ alfanumérico, IN RFB 2.229/2024) ----------

export type DocumentKind = "cpf" | "cnpj"

/**
 * Normaliza o que foi digitado ou colado: só dígitos e letras maiúsculas, no máximo 14.
 * Letras só nas 12 primeiras posições do CNPJ; os 2 últimos caracteres são sempre dígitos.
 */
export function cleanDocument(text: string, accept: "cpf" | "cnpj" | "both" = "both") {
  let out = ""
  const max = accept === "cpf" ? 11 : 14
  for (const c of text.toUpperCase()) {
    if (out.length >= max) break
    if (/\d/.test(c) || (accept !== "cpf" && /[A-Z]/.test(c) && out.length < 12)) out += c
  }
  return out
}

/** Até 11 dígitos é CPF; com letra ou acima de 11, CNPJ. */
export function documentKind(clean: string, accept: "cpf" | "cnpj" | "both" = "both"): DocumentKind {
  if (accept !== "both") return accept
  return clean.length > 11 || /[A-Z]/.test(clean) ? "cnpj" : "cpf"
}

export function formatCPF(clean: string) {
  return clean
    .replace(/^(\d{3})(\d)/, "$1.$2")
    .replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d{1,2})$/, ".$1-$2")
}

export function formatCNPJ(clean: string) {
  return clean
    .replace(/^(\w{2})(\w)/, "$1.$2")
    .replace(/^(\w{2})\.(\w{3})(\w)/, "$1.$2.$3")
    .replace(/^(\w{2})\.(\w{3})\.(\w{3})(\w)/, "$1.$2.$3/$4")
    .replace(/\/(\w{4})(\w{1,2})$/, "/$1-$2")
}

export function formatDocument(clean: string, accept: "cpf" | "cnpj" | "both" = "both") {
  return documentKind(clean, accept) === "cpf" ? formatCPF(clean) : formatCNPJ(clean)
}

export function isValidCPF(text: string) {
  const d = text.replace(/\D/g, "")
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false
  for (const n of [9, 10]) {
    let s = 0
    for (let i = 0; i < n; i++) s += Number(d[i]) * (n + 1 - i)
    if (((s * 10) % 11) % 10 !== Number(d[n])) return false
  }
  return true
}

/** Valor do caractere = código ASCII − 48 (dígitos não mudam; A = 17). Pesos 2–9 da direita para a esquerda. */
export function isValidCNPJ(text: string) {
  const d = text.toUpperCase().replace(/[^0-9A-Z]/g, "")
  if (!/^[0-9A-Z]{12}\d{2}$/.test(d) || /^(\w)\1{13}$/.test(d)) return false
  for (const n of [12, 13]) {
    let s = 0
    let w = n - 7
    for (let i = 0; i < n; i++) {
      s += (d.charCodeAt(i) - 48) * w
      w = w === 2 ? 9 : w - 1
    }
    const dv = s % 11 < 2 ? 0 : 11 - (s % 11)
    if (dv !== Number(d[n])) return false
  }
  return true
}

/** Mensagem de erro pronta em pt-BR, ou null quando está tudo certo. */
export function documentError(clean: string, accept: "cpf" | "cnpj" | "both" = "both"): string | null {
  const kind = documentKind(clean, accept)
  if (!clean) return accept === "both" ? "Digite o CPF ou o CNPJ." : `Digite o ${kind.toUpperCase()}.`
  if (kind === "cpf" && clean.length < 11)
    return accept === "both" ? "Faltam caracteres: o CPF tem 11 e o CNPJ tem 14." : "Faltam números: o CPF tem 11."
  if (kind === "cnpj" && clean.length < 14) return "Faltam caracteres: o CNPJ tem 14."
  if (kind === "cpf" && !isValidCPF(clean)) return "Esse CPF não existe. Confira os números."
  if (kind === "cnpj" && !isValidCNPJ(clean)) return "Esse CNPJ não existe. Confira os caracteres."
  return null
}

export type DocumentInfo = {
  kind: DocumentKind
  /** Quantidade certa de caracteres (11 ou 14). */
  complete: boolean
  /** Completo e com dígitos verificadores corretos. */
  valid: boolean
  /** Mensagem pronta em pt-BR para o FieldError, ou null. */
  error: string | null
}

export function documentInfo(clean: string, accept: "cpf" | "cnpj" | "both" = "both"): DocumentInfo {
  const kind = documentKind(clean, accept)
  const error = documentError(clean, accept)
  return { kind, complete: clean.length === (kind === "cpf" ? 11 : 14), valid: !error, error }
}

// ---------- CEP ----------

export function formatCEP(digits: string) {
  return digits.slice(0, 8).replace(/^(\d{5})(\d)/, "$1-$2")
}

export type Address = {
  cep: string
  street: string
  neighborhood: string
  city: string
  state: string
}

const cepCache = new Map<string, Address | null>()

/**
 * Busca no ViaCEP (CORS liberado) com cache em memória. Em produção prefira o seu backend
 * (ViaCEP, BrasilAPI ou base própria) e passe `lookup` para o InputCep.
 * Devolve null quando o CEP não existe; lança erro quando a rede falha.
 */
export async function lookupCEP(cep: string, signal?: AbortSignal): Promise<Address | null> {
  const d = cep.replace(/\D/g, "")
  if (cepCache.has(d)) return cepCache.get(d)!
  const res = await fetch(`https://viacep.com.br/ws/${d}/json/`, { signal })
  if (!res.ok) throw new Error(`CEP ${res.status}`)
  const j = await res.json()
  const addr: Address | null = j.erro
    ? null
    : { cep: d, street: j.logradouro ?? "", neighborhood: j.bairro ?? "", city: j.localidade ?? "", state: j.uf ?? "" }
  cepCache.set(d, addr)
  return addr
}

// ---------- Datas (dd/mm/aaaa na tela, ISO aaaa-mm-dd no estado) ----------

export function formatDateMask(digits: string) {
  return digits
    .slice(0, 8)
    .replace(/^(\d{2})(\d)/, "$1/$2")
    .replace(/^(\d{2})\/(\d{2})(\d)/, "$1/$2/$3")
}

/** "31/12/2026" → "2026-12-31"; null se incompleta ou inexistente (31/02). */
export function parseDateBR(text: string): string | null {
  const m = text.match(/^(\d{2})\/?(\d{2})\/?(\d{4})$/)
  if (!m) return null
  const [, dd, mm, yyyy] = m
  const d = new Date(Date.UTC(+yyyy, +mm - 1, +dd))
  if (d.getUTCFullYear() !== +yyyy || d.getUTCMonth() !== +mm - 1 || d.getUTCDate() !== +dd) return null
  return `${yyyy}-${mm}-${dd}`
}

/** "2026-12-31" → "31/12/2026" */
export function formatDateBR(iso: string) {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/)
  return m ? `${m[3]}/${m[2]}/${m[1]}` : ""
}

// ---------- Telefone ((11) 91234-5678 na tela, só dígitos com DDD no estado) ----------

export type PhoneKind = "mobile" | "landline"

// DDDs em uso no Brasil (Anatel).
const DDD = new Set(
  "11 12 13 14 15 16 17 18 19 21 22 24 27 28 31 32 33 34 35 37 38 41 42 43 44 45 46 47 48 49 51 53 54 55 61 62 63 64 65 66 67 68 69 71 73 74 75 77 79 81 82 83 84 85 86 87 88 89 91 92 93 94 95 96 97 98 99".split(" ")
)

/** Texto colado ou digitado → até 11 dígitos (DDD + número). Tira +55 e o 0 de operadora. */
export function cleanPhoneBR(text: string) {
  let d = text.replace(/\D/g, "")
  if (d.length >= 12 && d.startsWith("55")) d = d.slice(2)
  if (d.length >= 11 && d.startsWith("0")) d = d.slice(1)
  return d.slice(0, 11)
}

/** "11912345678" → "(11) 91234-5678"; com 10 dígitos, fixo "(11) 3456-7890". */
export function formatPhoneBR(digits: string) {
  const d = digits.slice(0, 11)
  if (!d) return ""
  if (d.length <= 2) return `(${d}`
  const ddd = `(${d.slice(0, 2)}) `
  const n = d.slice(2)
  if (n.length <= 4) return ddd + n
  const head = n.length === 9 ? 5 : 4
  return `${ddd}${n.slice(0, head)}-${n.slice(head)}`
}

export function phoneError(digits: string, accept: "both" | "mobile" = "both"): string | null {
  if (!digits) return null
  if (digits.length < 10) return "Telefone incompleto: inclua o DDD."
  if (!DDD.has(digits.slice(0, 2))) return "DDD inválido."
  if (digits.length === 11 && digits[2] !== "9") return "Celular começa com 9 depois do DDD."
  if (digits.length === 10 && accept === "mobile") return "Celular tem 9 dígitos depois do DDD."
  if (digits.length === 10 && !/[2-5]/.test(digits[2])) return "Fixo começa com 2 a 5 depois do DDD. Celular tem 9 dígitos."
  return null
}

export type PhoneInfo = { kind: PhoneKind | null; valid: boolean; error: string | null; /** +5511912345678 quando válido */ e164: string | null }

export function phoneInfo(digits: string, accept: "both" | "mobile" = "both"): PhoneInfo {
  const error = phoneError(digits, accept)
  const valid = !!digits && !error
  return { kind: digits.length === 11 ? "mobile" : digits.length === 10 ? "landline" : null, valid, error, e164: valid ? `+55${digits}` : null }
}
