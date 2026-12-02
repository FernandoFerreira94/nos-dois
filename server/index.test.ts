import { describe, it, expect, beforeAll, afterAll } from "vitest"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { criarApp } from "./index.ts"

let dirWeb: string

beforeAll(() => {
  dirWeb = fs.mkdtempSync(path.join(os.tmpdir(), "nd-web-"))
  fs.writeFileSync(path.join(dirWeb, "index.html"), "<!doctype html><title>Nós Dois</title>")
})
afterAll(() => fs.rmSync(dirWeb, { recursive: true, force: true }))

const deps = () => ({
  sql: {} as never,
  enviarPush: async () => ({ statusCode: 201 }),
  agora: () => new Date("2026-12-02T12:00:00Z"),
  dirComprovantes: os.tmpdir(),
  dirWeb,
})

describe("servidor", () => {
  it("GET /api/health responde ok", async () => {
    const res = await criarApp(deps()).request("/api/health")
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true })
  })

  it("rota fora de /api devolve o index.html (fallback de SPA)", async () => {
    const res = await criarApp(deps()).request("/qualquer/rota")
    expect(res.status).toBe(200)
    expect(await res.text()).toContain("<title>Nós Dois</title>")
  })

  it("rota /api sem código responde 401 (não cai no fallback)", async () => {
    const res = await criarApp(deps()).request("/api/nada")
    expect(res.status).toBe(401)
  })
})

describe("lerEnv", async () => {
  const { lerEnv } = await import("./env.ts")
  it("lança erro com o nome da variável que faltar", () => {
    expect(() => lerEnv({ DATABASE_URL: "x" })).toThrow("VAPID_PUBLIC_KEY")
  })
  it("lê PORT como número com padrão 3000", () => {
    const env = lerEnv({ DATABASE_URL: "x", VAPID_PUBLIC_KEY: "a", VAPID_PRIVATE_KEY: "b", VAPID_SUBJECT: "mailto:a@b", DIR_COMPROVANTES: "/data" })
    expect(env.PORT).toBe(3000)
  })
})
