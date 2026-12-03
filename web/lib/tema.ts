export type PreferenciaTema = "sistema" | "claro" | "escuro"

const CHAVE = "nd-tema"
const VALIDAS: PreferenciaTema[] = ["sistema", "claro", "escuro"]

export function lerPreferencia(): PreferenciaTema {
  try {
    const v = localStorage.getItem(CHAVE) as PreferenciaTema | null
    return v && VALIDAS.includes(v) ? v : "sistema"
  } catch {
    return "sistema"
  }
}

export function salvarPreferencia(p: PreferenciaTema) {
  try {
    localStorage.setItem(CHAVE, p)
  } catch {
    // sem armazenamento (aba privada): vale só nesta visita
  }
}

const sistemaClaro = () => typeof matchMedia === "function" && matchMedia("(prefers-color-scheme: light)").matches

/** Aplica o tema: "sistema" abre no escuro e só vai ao claro se o aparelho pedir claro. */
export function aplicarTema(p: PreferenciaTema) {
  const claro = p === "claro" || (p === "sistema" && sistemaClaro())
  const raiz = document.documentElement
  raiz.classList.toggle("dark", !claro)
  raiz.style.colorScheme = claro ? "light" : "dark"
  const fundo = getComputedStyle(raiz).getPropertyValue("--wc-bg").trim()
  if (fundo) document.querySelector('meta[name="theme-color"]')?.setAttribute("content", fundo)
}

/** Aplica a escolha guardada e acompanha o aparelho enquanto a escolha for "sistema". */
export function iniciarTema() {
  aplicarTema(lerPreferencia())
  if (typeof matchMedia === "function") {
    matchMedia("(prefers-color-scheme: light)").addEventListener("change", () => {
      if (lerPreferencia() === "sistema") aplicarTema("sistema")
    })
  }
}

export function escolherTema(p: PreferenciaTema) {
  salvarPreferencia(p)
  aplicarTema(p)
}
