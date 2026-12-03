// Utilitário de teste: app com banco descartável, push falso e relógio fixo.
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import type { Sql } from "postgres"
import { criarApp } from "./index.ts"
import { migrar } from "./migrar.ts"
import { seedDemo } from "./seed-demo.ts"
import { hashCodigo } from "./codigo.ts"
import { bancoDeTeste } from "./teste-db.ts"
import type { InscricaoPush } from "./tipos-push.ts"

export const CODIGO = "codigo-de-teste-com-22c"

export async function appDeTeste(opcoes: { seed?: boolean; push?: (s: InscricaoPush, p: string) => Promise<{ statusCode: number }> } = {}) {
  const { sql, fim } = await bancoDeTeste()
  await migrar(sql)
  await sql`insert into casal (id, codigo_hash) values (1, ${hashCodigo(CODIGO)})`
  if (opcoes.seed) await seedDemo(sql)
  const enviados: { endpoint: string; payload: string }[] = []
  const dirComprovantes = fs.mkdtempSync(path.join(os.tmpdir(), "nd-comp-"))
  const app = criarApp({
    sql,
    agora: () => new Date("2026-12-10T15:00:00Z"),
    dirComprovantes,
    vapidPublica: "chave-publica-teste",
    enviarPush: async (s, p) => {
      enviados.push({ endpoint: s.endpoint, payload: p })
      return opcoes.push ? opcoes.push(s, p) : { statusCode: 201 }
    },
  })
  const req = (caminho: string, init: RequestInit & { pessoa?: string; codigo?: string; json?: unknown; ip?: string } = {}) => {
    const headers = new Headers(init.headers)
    if (init.codigo !== "") headers.set("authorization", `Bearer ${init.codigo ?? CODIGO}`)
    if (init.pessoa !== "") headers.set("x-pessoa", init.pessoa ?? "fernando")
    headers.set("x-forwarded-for", init.ip ?? "10.0.0.1")
    let body = init.body
    if (init.json !== undefined) {
      headers.set("content-type", "application/json")
      body = JSON.stringify(init.json)
    }
    return app.request(caminho, { ...init, headers, body })
  }
  return {
    app, sql, req, enviados, dirComprovantes,
    fim: async () => {
      await fim()
      fs.rmSync(dirComprovantes, { recursive: true, force: true })
    },
  }
}

export type AppDeTeste = Awaited<ReturnType<typeof appDeTeste>>
export type { Sql }
