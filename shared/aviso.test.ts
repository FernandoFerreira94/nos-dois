import { describe, it, expect } from "vitest"
import { textoDoAviso } from "./aviso.ts"

const nbsp = (o: Record<string, string>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v.replace(/ /g, " ")]))

describe("textoDoAviso", () => {
  it("pagamento total", () =>
    expect(nbsp(textoDoAviso({ tipo: "pagamento", quem: "fernando", conta: "Nubank", valor: 6700, restante: 0, mes: "2026-12" }))).toEqual({
      titulo: "Fernando pagou Nubank", corpo: "R$ 67,00 · dezembro", url: "/contas?mes=2026-12", tag: "pagamento-2026-12-Nubank",
    }))
  it("pagamento parcial", () =>
    expect(nbsp(textoDoAviso({ tipo: "pagamento", quem: "fernanda", conta: "Nubank", valor: 3000, restante: 3700, mes: "2026-12" })).corpo).toBe(
      "R$ 30,00 · faltam R$ 37,00",
    ))
  it("acerto", () => {
    const a = nbsp(textoDoAviso({ tipo: "acerto", de: "fernando", para: "fernanda", valor: 5662, mes: "2026-12" }))
    expect(a.titulo).toBe("Fernando acertou com você")
    expect(a.corpo).toBe("R$ 56,62 de dezembro")
    expect(a.url).toBe("/resumo?mes=2026-12")
  })
  it("conta apontada para o outro pagar", () => {
    const a = nbsp(textoDoAviso({ tipo: "apontada", de: "fernando", conta: "Luz", valor: 12000, dividida: false, mes: "2026-12" }))
    expect([a.titulo, a.corpo, a.url]).toEqual(["Fernando pôs Luz para você pagar", "R$ 120,00 · dezembro", "/contas?mes=2026-12"])
  })
  it("parte de conta dividida e conta sem valor", () => {
    expect(nbsp(textoDoAviso({ tipo: "apontada", de: "fernanda", conta: "Mercado", valor: 5000, dividida: true, mes: "2026-12" }))).toMatchObject({
      titulo: "Fernanda dividiu Mercado com você", corpo: "Sua parte: R$ 50,00 · dezembro",
    })
    expect(textoDoAviso({ tipo: "apontada", de: "fernando", conta: "Água", valor: null, dividida: false, mes: "2026-12" }).corpo).toBe("Sem valor ainda · dezembro")
  })
  it("conta do outro editada ou apagada", () => {
    expect(nbsp(textoDoAviso({ tipo: "alterada", de: "fernanda", conta: "Luz", valor: 13000, mes: "2026-12", acao: "editou" }))).toMatchObject({
      titulo: "Fernanda editou Luz", corpo: "R$ 130,00 · dezembro", url: "/contas?mes=2026-12",
    })
    expect(textoDoAviso({ tipo: "alterada", de: "fernando", conta: "Água", valor: 5000, mes: "2026-12", acao: "apagou" })).toMatchObject({
      titulo: "Fernando apagou Água", corpo: "Saiu da sua lista · dezembro",
    })
  })
})
