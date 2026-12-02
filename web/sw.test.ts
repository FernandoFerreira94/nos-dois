import { describe, it, expect } from "vitest"
import { lerAviso } from "./ler-aviso.ts"

describe("lerAviso", () => {
  it("JSON inválido → aviso genérico", () =>
    expect(lerAviso("{x")).toEqual({ titulo: "Nós Dois", corpo: "Nova atualização nas contas", url: "/", tag: "geral" }))
  it("nulo → aviso genérico", () => expect(lerAviso(null).tag).toBe("geral"))
  it("JSON válido passa adiante", () =>
    expect(lerAviso(JSON.stringify({ titulo: "Fernando pagou Nubank", corpo: "R$ 67,00", url: "/contas?mes=2026-12", tag: "t" }))).toEqual({
      titulo: "Fernando pagou Nubank", corpo: "R$ 67,00", url: "/contas?mes=2026-12", tag: "t",
    }))
  it("url externa vira /", () => expect(lerAviso(JSON.stringify({ titulo: "a", corpo: "b", url: "https://mal.com", tag: "t" })).url).toBe("/"))
})
