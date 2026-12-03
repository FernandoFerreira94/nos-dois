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
})
