import type { Pessoa } from "../../shared/tipos.ts"

export type Sessao = { codigo: string; pessoa: Pessoa }
const CHAVE = "nd-sessao"

export function lerSessao(): Sessao | null {
  try {
    const s = JSON.parse(localStorage.getItem(CHAVE) ?? "null") as Sessao | null
    return s && typeof s.codigo === "string" && (s.pessoa === "fernando" || s.pessoa === "fernanda") ? s : null
  } catch {
    return null
  }
}

export function salvarSessao(s: Sessao) {
  try {
    localStorage.setItem(CHAVE, JSON.stringify(s))
  } catch {
    /* modo privado: a sessão vale só nesta aba */
  }
  memoria = s
}

export function sair() {
  try {
    localStorage.removeItem(CHAVE)
  } catch {
    /* ignorado */
  }
  memoria = null
}

let memoria: Sessao | null = null
/** Sessão atual (localStorage, ou memória quando o armazenamento falha). */
export const sessaoAtual = () => lerSessao() ?? memoria
