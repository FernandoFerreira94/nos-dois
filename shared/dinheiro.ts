import type { Acerto, Conta, Divisao, Pessoa, StatusConta, Totais } from "./tipos.ts"
import { outra } from "./tipos.ts"

/** Divide `valor` (centavos) entre os dois. A soma das partes é sempre `valor`; o centavo que sobrar fica com quem pagou. */
export function dividir(valor: number, divisao: Divisao, pagador: Pessoa): { fernando: number; fernanda: number } {
  if (!Number.isInteger(valor) || valor < 0) throw new Error("valor inválido")
  const comPagador = (parteDoOutro: number) => {
    const p = { fernando: 0, fernanda: 0 }
    p[outra(pagador)] = parteDoOutro
    p[pagador] = valor - parteDoOutro
    return p
  }
  switch (divisao.tipo) {
    case "nenhuma":
      return comPagador(0)
    case "50_50":
      return comPagador(Math.floor(valor / 2))
    case "percentual": {
      const pct = divisao.fernandoPct
      if (!(pct >= 0 && pct <= 100)) throw new Error("percentual inválido")
      const exatoOutro = (valor * (pagador === "fernando" ? 100 - pct : pct)) / 100
      return comPagador(Math.floor(exatoOutro))
    }
    case "valor": {
      const f = divisao.fernandoCentavos
      if (!Number.isInteger(f) || f < 0) throw new Error("parte inválida")
      if (f > valor) throw new Error("parte maior que o valor")
      return { fernando: f, fernanda: valor - f }
    }
  }
}

export function statusConta(c: Conta): StatusConta {
  const pago = c.pagamentos.reduce((n, p) => n + p.valorCentavos, 0)
  if (c.valorCentavos === null) return { status: pago > 0 ? "pago" : "pendente", pagoCentavos: pago, restanteCentavos: pago > 0 ? 0 : null }
  const restante = Math.max(0, c.valorCentavos - pago)
  const status = pago === 0 ? "pendente" : restante === 0 ? "pago" : "parcial"
  return { status, pagoCentavos: pago, restanteCentavos: restante }
}

export function totaisDoMes(contas: Conta[]): Totais {
  let total = 0, pago = 0, fernando = 0, fernanda = 0
  for (const c of contas) {
    const v = c.valorCentavos ?? 0
    total += v
    pago += statusConta(c).pagoCentavos
    if (c.pagador === "fernando") fernando += v
    else fernanda += v
  }
  return { total, pago, falta: Math.max(0, total - pago), fernando, fernanda }
}

/** Quanto um deve ao outro pelo que já foi pago das contas divididas. */
export function acertoDoMes(contas: Conta[]): Acerto {
  let fernandoDeve = 0 // positivo: Fernando deve à Fernanda
  for (const c of contas) {
    if (!c.valorCentavos) continue
    const parteDoOutro = c.pagador === "fernando" ? c.parteFernanda : c.parteFernando
    if (parteDoOutro === 0) continue
    // Arredonda por conta (não por pagamento): paga por inteiro, o outro deve exatamente a parte dele.
    const pago = Math.min(c.valorCentavos, c.pagamentos.reduce((n, p) => n + p.valorCentavos, 0))
    const deve = Math.round((pago * parteDoOutro) / c.valorCentavos)
    fernandoDeve += c.pagador === "fernanda" ? deve : -deve
  }
  if (fernandoDeve === 0) return null
  return fernandoDeve > 0
    ? { de: "fernando", para: "fernanda", valorCentavos: fernandoDeve }
    : { de: "fernanda", para: "fernando", valorCentavos: -fernandoDeve }
}

/** O que ainda falta acertar depois dos acertos já feitos no mês. */
export function acertoPendente(devido: Acerto, feitos: { de: Pessoa; para: Pessoa; valorCentavos: number }[]): Acerto {
  let fernandoDeve = devido ? (devido.de === "fernando" ? devido.valorCentavos : -devido.valorCentavos) : 0
  for (const a of feitos) fernandoDeve -= a.de === "fernando" ? a.valorCentavos : -a.valorCentavos
  if (fernandoDeve === 0) return null
  return fernandoDeve > 0
    ? { de: "fernando", para: "fernanda", valorCentavos: fernandoDeve }
    : { de: "fernanda", para: "fernando", valorCentavos: -fernandoDeve }
}

const MES = /^(\d{4})-(0[1-9]|1[0-2])$/
export const mesValido = (m: string) => MES.test(m)

function deslocar(mes: string, n: number) {
  const [, a, m] = mes.match(MES) ?? []
  if (!a) throw new Error("mês inválido")
  const i = Number(a) * 12 + (Number(m) - 1) + n
  return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`
}
export const mesSeguinte = (mes: string) => deslocar(mes, 1)
export const mesAnterior = (mes: string) => deslocar(mes, -1)

/** AAAA-MM de `data` no fuso de São Paulo. */
export function mesDe(data: Date): string {
  const partes = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit" }).formatToParts(data)
  const v = (t: string) => partes.find((p) => p.type === t)!.value
  return `${v("year")}-${v("month")}`
}

/** AAAA-MM-DD de `data` no fuso de São Paulo. */
export function diaDe(data: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(data)
}

/** Valor de cada parcela quando se informa o total da compra (arredonda ao centavo). */
export function valorDaParcela(totalCentavos: number, parcelas: number): number {
  return parcelas > 1 ? Math.round(totalCentavos / parcelas) : totalCentavos
}

const fmt = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" })
export const brl = (centavos: number) => fmt.format(centavos / 100)

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"]
/** "2026-12" → "dezembro" */
export const nomeDoMes = (mes: string) => MESES[Number(mes.slice(5, 7)) - 1]
