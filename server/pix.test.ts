import { describe, it, expect, beforeAll, afterAll } from "vitest"
import { appDeTeste, type AppDeTeste } from "./teste-app.ts"

let t: AppDeTeste
beforeAll(async () => (t = await appDeTeste()))
afterAll(() => t.fim())

const pix = async () => (await (await t.req("/api/catalogo")).json()).pix

describe("chave Pix editável", () => {
  it("começa vazia", async () => expect(await pix()).toEqual({ fernando: null, fernanda: null }))
  it("PUT grava aparada e o catálogo devolve", async () => {
    const r = await t.req("/api/pix/fernanda", { method: "PUT", json: { chave: "  fa@exemplo.com " } })
    expect(r.status).toBe(200)
    expect(await pix()).toEqual({ fernando: null, fernanda: "fa@exemplo.com" })
  })
  it("vazio apaga", async () => {
    await t.req("/api/pix/fernanda", { method: "PUT", json: { chave: "" } })
    expect((await pix()).fernanda).toBeNull()
  })
  it("pessoa inválida → 404; chave longa → 422", async () => {
    expect((await t.req("/api/pix/joao", { method: "PUT", json: { chave: "x" } })).status).toBe(404)
    const r = await t.req("/api/pix/fernando", { method: "PUT", json: { chave: "x".repeat(141) } })
    expect(r.status).toBe(422)
    expect((await r.json()).campo).toBe("chave")
  })
  it("sem código → 401", async () => expect((await t.req("/api/pix/fernando", { method: "PUT", codigo: "", json: { chave: "x" } })).status).toBe(401))
})
