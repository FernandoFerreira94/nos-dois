import { describe, it, expect, beforeAll } from "vitest"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { build } from "vite"

let css = ""

beforeAll(async () => {
  const saida = fs.mkdtempSync(path.join(os.tmpdir(), "nd-css-"))
  await build({
    configFile: path.resolve(import.meta.dirname, "../vite.config.ts"),
    logLevel: "silent",
    build: { outDir: saida, emptyOutDir: true },
  })
  const assets = path.join(saida, "assets")
  css = fs.readdirSync(assets).filter((f) => f.endsWith(".css")).map((f) => fs.readFileSync(path.join(assets, f), "utf8")).join("\n")
}, 60_000)

const bloco = (seletor: RegExp) => css.match(seletor)?.[0] ?? ""

describe("estilos do tema Grafite e brasa", () => {
  it("define as cores de pessoa no claro", () => {
    const claro = bloco(/:root\s*\{[^}]*--chart-1[^}]*\}/)
    expect(claro).toContain("--chart-1")
    expect(claro).toContain("--chart-2")
  })
  it("define as cores de pessoa no escuro", () => {
    // No escuro o tema troca as primitivas; --chart-* apontam para elas no :root.
    const escuro = bloco(/\.dark\s*\{[^}]*--wc-chart-1[^}]*\}/)
    expect(escuro).toMatch(/--wc-chart-1:\s*#/)
    expect(escuro).toMatch(/--wc-chart-2:\s*#/)
  })
  it("usa a fonte do sistema da Apple", () => {
    expect(css).toContain("-apple-system")
  })
  it("tem o toque com escala (.nd-press)", () => {
    expect(css).toMatch(/\.nd-press/)
  })
})
