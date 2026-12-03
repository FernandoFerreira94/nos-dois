import { navegar } from "./navegacao.ts"
import { sair, sessaoAtual } from "./sessao.ts"

export class ErroApi extends Error {
  constructor(public status: number, public mensagem: string, public campo?: string) {
    super(mensagem)
  }
}

/** Chama a API com o código do casal e a pessoa. 401 limpa a sessão e volta para /entrar. */
export async function api<T>(caminho: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const s = sessaoAtual()
  const headers = new Headers(init.headers)
  if (s) {
    headers.set("authorization", `Bearer ${s.codigo}`)
    headers.set("x-pessoa", s.pessoa)
  }
  let body = init.body
  if (init.json !== undefined) {
    headers.set("content-type", "application/json")
    body = JSON.stringify(init.json)
  }
  let r: Response
  try {
    r = await fetch(caminho, { ...init, headers, body })
  } catch {
    throw new ErroApi(0, "Sem conexão. Confira a internet e tente de novo.")
  }
  if (r.status === 401) {
    sair()
    if (location.pathname !== "/entrar") navegar("/entrar", { substituir: true })
    throw new ErroApi(401, "Código não confere.")
  }
  if (r.status === 204) return undefined as T
  const dados = await r.json().catch(() => ({}))
  if (!r.ok) throw new ErroApi(r.status, dados.mensagem ?? "Algo deu errado. Tente de novo.", dados.campo)
  return dados as T
}
