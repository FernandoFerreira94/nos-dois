// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest"
import type { ContaComStatus } from "../../shared/tipos.ts"
import { apontadaPor, categoriaLembrada, lembrarCategoria, ordenarAPagar, prazoDe, sugestoesDeContas, textoPrazo } from "./agilizar.ts"

const HOJE = new Date("2026-12-10T15:00:00Z") // 10/12 em São Paulo

function conta(p: Partial<ContaComStatus>): ContaComStatus {
  return {
    id: crypto.randomUUID(), mes: "2026-12", descricao: "Luz", valorCentavos: 10000, pagador: "fernando", origemId: null, vencimentoDia: null,
    repeticao: { tipo: "avulsa" }, divisao: { tipo: "nenhuma" }, parteFernando: 10000, parteFernanda: 0, grupoId: null, particular: false, criadoPor: null,
    pagamentos: [], status: "pendente", pagoCentavos: 0, restanteCentavos: 10000, ...p,
  }
}

describe("prazoDe", () => {
  it("vencida, hoje, breve e depois", () => {
    expect(prazoDe(conta({ vencimentoDia: 5 }), HOJE)).toEqual({ tipo: "vencida", dias: 5 })
    expect(prazoDe(conta({ vencimentoDia: 10 }), HOJE)).toEqual({ tipo: "hoje" })
    expect(prazoDe(conta({ vencimentoDia: 12 }), HOJE)).toEqual({ tipo: "breve", dias: 2 })
    expect(prazoDe(conta({ vencimentoDia: 20 }), HOJE)).toEqual({ tipo: "depois", dias: 10 })
  })
  it("paga ou sem dia não tem prazo", () => {
    expect(prazoDe(conta({ vencimentoDia: 5, status: "pago" }), HOJE)).toBeNull()
    expect(prazoDe(conta({}), HOJE)).toBeNull()
  })
  it("dia 31 em mês de 30 dias vence no dia 30; mês anterior conta como vencida", () => {
    expect(prazoDe(conta({ mes: "2026-11", vencimentoDia: 31 }), HOJE)).toEqual({ tipo: "vencida", dias: 10 })
  })
  it("texto", () => {
    expect(textoPrazo({ tipo: "vencida", dias: 1 }, 9)).toBe("venceu ontem")
    expect(textoPrazo({ tipo: "breve", dias: 1 }, 11)).toBe("vence amanhã")
    expect(textoPrazo(null, 15)).toBe("dia 15")
    expect(textoPrazo(null, null)).toBeNull()
  })
})

it("ordena por dia, sem dia no fim", () => {
  const r = ordenarAPagar([conta({ descricao: "B" }), conta({ descricao: "C", vencimentoDia: 20 }), conta({ descricao: "A", vencimentoDia: 3 })])
  expect(r.map((c) => c.descricao)).toEqual(["A", "C", "B"])
})

describe("categoria lembrada", () => {
  beforeEach(() => localStorage.clear())
  it("lembra pelo nome, sem caixa", () => {
    lembrarCategoria("Mercado ", "cat-1")
    expect(categoriaLembrada("mercado", [{ id: "cat-1" }])).toBe("cat-1")
  })
  it("ignora categoria que não existe mais", () => {
    lembrarCategoria("Mercado", "cat-1")
    expect(categoriaLembrada("Mercado", [{ id: "cat-2" }])).toBe("")
  })
})

describe("sugestoesDeContas", () => {
  it("minhas, sem repetir nome e sem as que já estão no mês", () => {
    const ja = conta({ descricao: "Luz" })
    const todas = [ja, conta({ mes: "2026-11", descricao: "Luz" }), conta({ mes: "2026-11", descricao: "Água" }), conta({ mes: "2026-11", descricao: "água" }), conta({ mes: "2026-11", descricao: "Dela", pagador: "fernanda" })]
    expect(sugestoesDeContas(todas, "fernando", [ja]).map((s) => s.descricao)).toEqual(["Água"])
  })
  it("conta dividida sugere o total das partes", () => {
    const g = "g1"
    const todas = [
      conta({ mes: "2026-11", descricao: "Internet", valorCentavos: 5000, grupoId: g, divisao: { tipo: "50_50" } }),
      conta({ mes: "2026-11", descricao: "Internet", valorCentavos: 5000, grupoId: g, divisao: { tipo: "50_50" }, pagador: "fernanda" }),
    ]
    const [s] = sugestoesDeContas(todas, "fernando", [])
    expect(s).toMatchObject({ descricao: "Internet", valorCentavos: 10000, divisao: { tipo: "50_50" } })
  })
  it("filtra pelo que foi digitado", () => {
    const todas = [conta({ descricao: "Mercado" }), conta({ descricao: "Gasolina" })]
    expect(sugestoesDeContas(todas, "fernando", [], "merc").map((s) => s.descricao)).toEqual(["Mercado"])
  })
})

describe("apontadaPor", () => {
  it("só quando quem criou não é quem paga", () => {
    expect(apontadaPor({ criadoPor: "fernando", pagador: "fernanda" }, "fernanda")).toBe("criada por Fernando")
    expect(apontadaPor({ criadoPor: "fernando", pagador: "fernanda" }, "fernando")).toBe("você criou")
    expect(apontadaPor({ criadoPor: "fernanda", pagador: "fernanda" }, "fernando")).toBeNull()
    expect(apontadaPor({ criadoPor: null, pagador: "fernanda" }, "fernando")).toBeNull()
  })
})
