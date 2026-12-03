import { brl, nomeDoMes } from "./dinheiro.ts"
import { PESSOAS, type Pessoa } from "./tipos.ts"

export type EventoAviso =
  | { tipo: "pagamento"; quem: Pessoa; conta: string; valor: number; restante: number | null; mes: string }
  | { tipo: "acerto"; de: Pessoa; para: Pessoa; valor: number; mes: string }
  | { tipo: "apontada"; de: Pessoa; conta: string; valor: number | null; dividida: boolean; mes: string }
  | { tipo: "alterada"; de: Pessoa; conta: string; valor: number | null; mes: string; acao: "editou" | "apagou" }
  | { tipo: "teste" }

export type Aviso = { titulo: string; corpo: string; url: string; tag: string }

export function textoDoAviso(e: EventoAviso): Aviso {
  if (e.tipo === "pagamento") {
    return {
      titulo: `${PESSOAS[e.quem].nome} pagou ${e.conta}`,
      corpo: e.restante ? `${brl(e.valor)} · faltam ${brl(e.restante)}` : `${brl(e.valor)} · ${nomeDoMes(e.mes)}`,
      url: `/contas?mes=${e.mes}`,
      tag: `pagamento-${e.mes}-${e.conta}`,
    }
  }
  if (e.tipo === "acerto") {
    return {
      titulo: `${PESSOAS[e.de].nome} acertou com você`,
      corpo: `${brl(e.valor)} de ${nomeDoMes(e.mes)}`,
      url: `/resumo?mes=${e.mes}`,
      tag: `acerto-${e.mes}`,
    }
  }
  if (e.tipo === "apontada") {
    return {
      titulo: e.dividida ? `${PESSOAS[e.de].nome} dividiu ${e.conta} com você` : `${PESSOAS[e.de].nome} pôs ${e.conta} para você pagar`,
      corpo: [e.valor ? (e.dividida ? `Sua parte: ${brl(e.valor)}` : brl(e.valor)) : "Sem valor ainda", nomeDoMes(e.mes)].join(" · "),
      url: `/contas?mes=${e.mes}`,
      tag: `apontada-${e.mes}-${e.conta}`,
    }
  }
  if (e.tipo === "alterada") {
    return {
      titulo: `${PESSOAS[e.de].nome} ${e.acao} ${e.conta}`,
      corpo: [e.acao === "apagou" ? "Saiu da sua lista" : e.valor ? brl(e.valor) : "Sem valor ainda", nomeDoMes(e.mes)].join(" · "),
      url: `/contas?mes=${e.mes}`,
      tag: `alterada-${e.mes}-${e.conta}`,
    }
  }
  return { titulo: "Avisos ligados", corpo: "É assim que os avisos do Nós Dois vão chegar.", url: "/ajustes", tag: "teste" }
}
