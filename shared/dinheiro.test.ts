import { describe, it, expect } from "vitest"
import { dividir, statusConta, totaisDoMes, acertoDoMes, acertoPendente, mesSeguinte, mesAnterior, mesDe, brl, valorDaParcela } from "./dinheiro.ts"
import { DEZEMBRO, JANEIRO } from "./fixtures.ts"
import type { Conta } from "./tipos.ts"

const nbsp = (s: string) => s.replace(/ /g, " ")

describe("dividir", () => {
  it("50/50 par", () => expect(dividir(11324, { tipo: "50_50" }, "fernanda")).toEqual({ fernando: 5662, fernanda: 5662 }))
  it("50/50 com centavo ímpar: o extra fica com quem pagou", () => {
    expect(dividir(11325, { tipo: "50_50" }, "fernanda")).toEqual({ fernando: 5662, fernanda: 5663 })
    expect(dividir(11325, { tipo: "50_50" }, "fernando")).toEqual({ fernando: 5663, fernanda: 5662 })
  })
  it("percentual", () => expect(dividir(10000, { tipo: "percentual", fernandoPct: 30 }, "fernando")).toEqual({ fernando: 3000, fernanda: 7000 }))
  it("nenhuma: tudo com quem pagou", () => expect(dividir(6700, { tipo: "nenhuma" }, "fernando")).toEqual({ fernando: 6700, fernanda: 0 }))
  it("valor fixo", () => expect(dividir(5000, { tipo: "valor", fernandoCentavos: 2000 }, "fernanda")).toEqual({ fernando: 2000, fernanda: 3000 }))
  it("valor maior que a conta lança erro", () =>
    expect(() => dividir(5000, { tipo: "valor", fernandoCentavos: 9000 }, "fernanda")).toThrow("parte maior que o valor"))
  it("a soma das partes é sempre o valor", () => {
    for (const v of [1, 3, 99, 11325, 33333]) for (const pct of [0, 1, 33, 50, 67, 100]) {
      const p = dividir(v, { tipo: "percentual", fernandoPct: pct }, "fernanda")
      expect(p.fernando + p.fernanda).toBe(v)
    }
  })
})

describe("totais e acerto com os dados reais", () => {
  it("dezembro", () => expect(totaisDoMes(DEZEMBRO)).toEqual({ total: 73724, pago: 17024, falta: 56700, fernando: 12400, fernanda: 61324 }))
  it("janeiro: Caixa sem valor conta como 0", () => expect(totaisDoMes(JANEIRO).total).toBe(89713))
  it("acerto de dezembro", () => expect(acertoDoMes(DEZEMBRO)).toEqual({ de: "fernando", para: "fernanda", valorCentavos: 5662 }))
  it("janeiro sem acerto", () => expect(acertoDoMes(JANEIRO)).toBeNull())
})

describe("statusConta", () => {
  const base: Conta = {
    id: "c", mes: "2026-12", descricao: "Nubank", valorCentavos: 6700, pagador: "fernando", origemId: null, vencimentoDia: 15,
    repeticao: { tipo: "avulsa" }, divisao: { tipo: "nenhuma" }, parteFernando: 6700, parteFernanda: 0, grupoId: null, particular: false, criadoPor: null, pagamentos: [],
  }
  const pag = (v: number) => ({ id: "p" + v, contaId: "c", valorCentavos: v, pagoEm: "2026-12-10", categoriaId: null, comprovanteId: null, registradoPor: "fernando" as const })
  it("pendente", () => expect(statusConta(base)).toEqual({ status: "pendente", pagoCentavos: 0, restanteCentavos: 6700 }))
  it("parcial", () => expect(statusConta({ ...base, pagamentos: [pag(3000)] })).toEqual({ status: "parcial", pagoCentavos: 3000, restanteCentavos: 3700 }))
  it("pago", () => expect(statusConta({ ...base, pagamentos: [pag(3000), pag(3700)] }).status).toBe("pago"))
  it("sem valor e sem pagamento: pendente com restante desconhecido", () =>
    expect(statusConta({ ...base, valorCentavos: null })).toEqual({ status: "pendente", pagoCentavos: 0, restanteCentavos: null }))
})

describe("meses e moeda", () => {
  it("mesSeguinte vira o ano", () => expect(mesSeguinte("2026-12")).toBe("2027-01"))
  it("mesSeguinte comum", () => expect(mesSeguinte("2027-01")).toBe("2027-02"))
  it("mesAnterior vira o ano", () => expect(mesAnterior("2027-01")).toBe("2026-12"))
  it("mesDe usa America/Sao_Paulo", () => expect(mesDe(new Date("2027-01-01T02:00:00Z"))).toBe("2026-12"))
  it("brl", () => expect(nbsp(brl(73724))).toBe("R$ 737,24"))
})

describe("acerto com pagamento em partes (revisão I1)", () => {
  it("3 pagamentos de 3775 em 11325 50/50 → o outro deve exatamente a parte dele", () => {
    const partes = dividir(11325, { tipo: "50_50" }, "fernanda")
    const pag = (n: number) => ({ id: "p" + n, contaId: "c", valorCentavos: 3775, pagoEm: "2026-12-10", categoriaId: null, comprovanteId: null, registradoPor: "fernanda" as const })
    const c: Conta = { id: "c", mes: "2026-12", descricao: "Viagem", valorCentavos: 11325, pagador: "fernanda", origemId: null, vencimentoDia: null,
      repeticao: { tipo: "avulsa" }, divisao: { tipo: "50_50" }, parteFernando: partes.fernando, parteFernanda: partes.fernanda, grupoId: null, particular: false, criadoPor: null, pagamentos: [pag(1), pag(2), pag(3)] }
    expect(acertoDoMes([c])).toEqual({ de: "fernando", para: "fernanda", valorCentavos: 5662 })
  })
})

describe("acertoPendente (revisão I4)", () => {
  const devido = { de: "fernando" as const, para: "fernanda" as const, valorCentavos: 17662 }
  it("desconta o que já foi acertado", () =>
    expect(acertoPendente(devido, [{ de: "fernando", para: "fernanda", valorCentavos: 5662 }])).toEqual({ de: "fernando", para: "fernanda", valorCentavos: 12000 }))
  it("tudo acertado → null", () => expect(acertoPendente(devido, [{ de: "fernando", para: "fernanda", valorCentavos: 17662 }])).toBeNull())
  it("acertou a mais → inverte", () =>
    expect(acertoPendente({ ...devido, valorCentavos: 5000 }, [{ de: "fernando", para: "fernanda", valorCentavos: 5662 }])).toEqual({ de: "fernanda", para: "fernando", valorCentavos: 662 }))
  it("sem nada devido e sem acerto → null", () => expect(acertoPendente(null, [])).toBeNull())
})

describe("valorDaParcela", () => {
  it("R$ 4.000 em 10x → R$ 400 por parcela", () => expect(valorDaParcela(400000, 10)).toBe(40000))
  it("arredonda ao centavo", () => expect(valorDaParcela(400000, 3)).toBe(133333))
  it("1 parcela é o total; sem parcelas ou sem total não quebra", () => {
    expect(valorDaParcela(5000, 1)).toBe(5000)
    expect(valorDaParcela(5000, 0)).toBe(5000)
    expect(valorDaParcela(0, 10)).toBe(0)
  })
})
