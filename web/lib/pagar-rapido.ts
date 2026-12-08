import { capsule } from "@/components/ui/capsule-toast"
import { brl, diaDe } from "../../shared/dinheiro.ts"
import type { Catalogo, ContaComStatus } from "../../shared/tipos.ts"
import { api, ErroApi } from "./api.ts"
import { categoriaLembrada } from "./agilizar.ts"

/** Pode pagar com um toque: tem valor e falta algo. Sem valor, abre a folha para informar. */
export const podePagarRapido = (c: ContaComStatus) => c.status !== "pago" && (c.restanteCentavos ?? 0) > 0

/**
 * Paga o que falta, com a data de hoje e a categoria usada da última vez nesta conta.
 * Mostra "Desfazer" por alguns segundos.
 */
export async function pagarRapido(conta: ContaComStatus, catalogo: Catalogo | undefined, aoMudar: () => unknown) {
  const valor = conta.restanteCentavos ?? 0
  if (valor <= 0) return
  try {
    const r = await api<{ pagamento: { id: string } }>(`/api/contas/${conta.id}/pagamentos`, {
      method: "POST",
      json: { valorCentavos: valor, pagoEm: diaDe(new Date()), categoriaId: categoriaLembrada(conta.descricao, catalogo?.categorias ?? []) || null, comprovanteId: null },
    })
    await aoMudar()
    capsule.show({
      title: `${conta.descricao} paga · ${brl(valor)}`,
      tone: "success",
      duration: 6000,
      action: {
        label: "Desfazer",
        onClick: async () => {
          await api(`/api/pagamentos/${r.pagamento.id}`, { method: "DELETE" }).catch((e) => capsule.error((e as ErroApi).mensagem))
          await aoMudar()
        },
      },
    })
  } catch (e) {
    capsule.error((e as ErroApi).mensagem)
  }
}

/** Volta a conta para "não paga" (apaga os pagamentos dela). Só quem paga, com o mês aberto. */
export async function marcarNaoPaga(conta: Pick<ContaComStatus, "id" | "descricao">, aoMudar: () => unknown): Promise<boolean> {
  try {
    await api(`/api/contas/${conta.id}/pagamentos`, { method: "DELETE" })
    await aoMudar()
    capsule.show({ title: `${conta.descricao} voltou para não paga`, duration: 4000 })
    return true
  } catch (e) {
    capsule.error((e as ErroApi).mensagem)
    return false
  }
}
