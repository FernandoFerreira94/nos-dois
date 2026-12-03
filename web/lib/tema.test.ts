// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, vi } from "vitest"
import { aplicarTema, lerPreferencia, salvarPreferencia } from "./tema.ts"

beforeEach(() => {
  localStorage.clear()
  document.documentElement.className = ""
  document.head.innerHTML = '<meta name="theme-color" content="#0f1013">'
})

describe("tema", () => {
  it("sem escolha vale 'sistema'", () => expect(lerPreferencia()).toBe("sistema"))
  it("guarda e lê a escolha; valor estranho vira 'sistema'", () => {
    salvarPreferencia("claro")
    expect(lerPreferencia()).toBe("claro")
    localStorage.setItem("nd-tema", "roxo")
    expect(lerPreferencia()).toBe("sistema")
  })
  it("claro tira a classe dark; escuro põe", () => {
    aplicarTema("claro")
    expect(document.documentElement.classList.contains("dark")).toBe(false)
    expect(document.documentElement.style.colorScheme).toBe("light")
    aplicarTema("escuro")
    expect(document.documentElement.classList.contains("dark")).toBe(true)
    expect(document.documentElement.style.colorScheme).toBe("dark")
  })
  it("sistema abre no escuro quando o aparelho não pede claro e vai ao claro quando pede", () => {
    const aparelho = (claro: boolean) => vi.stubGlobal("matchMedia", () => ({ matches: claro, addEventListener() {} }))
    aparelho(false)
    aplicarTema("sistema")
    expect(document.documentElement.classList.contains("dark")).toBe(true)
    aparelho(true)
    aplicarTema("sistema")
    expect(document.documentElement.classList.contains("dark")).toBe(false)
    vi.unstubAllGlobals()
  })
})
