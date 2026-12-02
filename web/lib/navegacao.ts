import { useSyncExternalStore } from "react"
import { flushSync } from "react-dom"

export const ROTAS = ["/entrar", "/", "/contas", "/nova", "/resumo", "/ajustes"] as const
export type Rota = (typeof ROTAS)[number]

const ouvintes = new Set<() => void>()
const avisar = () => ouvintes.forEach((f) => f())
if (typeof window !== "undefined") window.addEventListener("popstate", () => transicao(avisar, "voltar"))

const reduzido = () => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches

function transicao(mudar: () => void, sentido: "ir" | "voltar") {
  const doc = document as Document & { startViewTransition?: (f: () => void) => { finished: Promise<void> } }
  if (!doc.startViewTransition) return mudar()
  document.documentElement.dataset.nav = reduzido() ? "fade" : sentido
  doc.startViewTransition(() => flushSync(mudar)).finished.finally(() => delete document.documentElement.dataset.nav)
}

/** Navega dentro do app (History API) com push lateral quando o navegador tem View Transitions. */
export function navegar(rota: string, opcoes: { substituir?: boolean; voltar?: boolean } = {}) {
  if (rota === location.pathname + location.search) return
  transicao(() => {
    if (opcoes.substituir) history.replaceState(null, "", rota)
    else history.pushState(null, "", rota)
    avisar()
  }, opcoes.voltar ? "voltar" : "ir")
}

/** Troca só a query (ex.: ?mes=) sem animação. */
export function trocarQuery(params: Record<string, string>) {
  const u = new URL(location.href)
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v)
  history.replaceState(null, "", u.pathname + u.search)
  avisar()
}

const assinar = (f: () => void) => (ouvintes.add(f), () => void ouvintes.delete(f))
const local = () => location.pathname + location.search

export function useLocal(): { caminho: string; params: URLSearchParams } {
  const atual = useSyncExternalStore(assinar, local, () => "/")
  const u = new URL(atual, "http://x")
  return { caminho: u.pathname, params: u.searchParams }
}
