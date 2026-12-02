import { brl, nomeDoMes } from "./dinheiro.ts"
import { PESSOAS, type Pessoa } from "./tipos.ts"

export type EventoAviso =
  | { tipo: "pagamento"; quem: Pessoa; conta: string; valor: number; restante: number | null; mes: string }
  | { tipo: "acerto"; de: Pessoa; para: Pessoa; valor: number; mes: string }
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
  return { titulo: "Avisos ligados", corpo: "É assim que os avisos do Nós Dois vão chegar.", url: "/ajustes", tag: "teste" }
}
