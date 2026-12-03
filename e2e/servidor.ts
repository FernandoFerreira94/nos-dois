// Servidor dos testes e2e: banco nosdois_e2e zerado, dados de dezembro e janeiro, código fixo,
// push falso que guarda os avisos e os expõe em GET /__e2e/avisos.
import { serve } from "@hono/node-server"
import { Hono } from "hono"
import os from "node:os"
import path from "node:path"
import postgres from "postgres"
import { criarApp } from "../server/index.ts"
import { migrar } from "../server/migrar.ts"
import { seedDemo } from "../server/seed-demo.ts"
import { hashCodigo } from "../server/codigo.ts"

export const CODIGO_E2E = "codigo-e2e-nos-dois-xyz"
const url = process.env.DATABASE_URL_E2E ?? "postgres://postgres:postgres@localhost:5432/nosdois_e2e"
const sql = postgres(url, { max: 5, onnotice: () => {} })

async function zerar() {
  await sql.unsafe("drop schema if exists public cascade; create schema public;")
  await migrar(sql)
  await seedDemo(sql)
  await sql`insert into casal (id, codigo_hash) values (1, ${hashCodigo(CODIGO_E2E)})`
  // Uma inscrição de push da Fernanda (o push é falso: só guarda o aviso).
  await sql`insert into push_subscription (pessoa_id, endpoint, p256dh, auth) values ('fernanda', 'https://push.e2e/fernanda', 'p', 'a')`
}
await zerar()

const avisos: { endpoint: string; aviso: unknown }[] = []
const app = new Hono()
app.get("/__e2e/avisos", (c) => c.json(avisos))
app.post("/__e2e/zerar", async (c) => {
  await zerar()
  avisos.length = 0
  return c.json({ ok: true })
})
app.route(
  "/",
  criarApp({
    sql,
    agora: () => new Date("2026-12-10T15:00:00Z"),
    dirComprovantes: path.join(os.tmpdir(), "nd-e2e-comprovantes"),
    vapidPublica: "BElz-chave-publica-e2e",
    pix: { fernando: "fernando@exemplo.com", fernanda: "fernanda@exemplo.com" },
    enviarPush: async (s, payload) => {
      avisos.push({ endpoint: s.endpoint, aviso: JSON.parse(payload) })
      return { statusCode: 201 }
    },
  }),
)
const porta = Number(process.env.PORT ?? 4173)
serve({ fetch: app.fetch, port: porta }, () => console.log(`e2e em http://localhost:${porta}`))
