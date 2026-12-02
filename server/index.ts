import { Hono } from "hono"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import type { Sql } from "postgres"
import type { EnviarPush } from "./tipos-push.ts"
import type { Conta, Pessoa } from "../shared/tipos.ts"
import { exigirCodigo, type Ambiente } from "./auth.ts"
import { rotasCasal } from "./rotas/casal.ts"
import { rotasContas } from "./rotas/contas.ts"
import { rotasMeses } from "./rotas/meses.ts"
import { rotasCatalogo } from "./rotas/catalogo.ts"
import { rotasPagamentos } from "./rotas/pagamentos.ts"

export type Deps = {
  sql: Sql
  enviarPush: EnviarPush
  agora: () => Date
  dirComprovantes: string
  /** Pasta do build do PWA. Padrão: dist/web. */
  dirWeb?: string
  vapidPublica?: string
  /** Chamado depois de gravar um pagamento (a Tarefa 8 liga o aviso aqui). Não deve lançar. */
  aoPagar?: (quem: Pessoa, conta: Conta, valor: number, restante: number | null) => void
  /** Chave Pix de cada um (PIX_FERNANDO / PIX_FERNANDA). */
  pix?: { fernando: string | null; fernanda: string | null }
}

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")

const TIPOS: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
}

export function criarApp(deps: Deps): Hono {
  const app = new Hono()
  const dirWeb = path.resolve(deps.dirWeb ?? path.join(RAIZ, "dist/web"))

  app.get("/api/health", (c) => c.json({ ok: true }))
  app.get("/api/push/chave", (c) => c.json({ chave: deps.vapidPublica ?? "" }))

  const api = new Hono<Ambiente>()
  api.use("*", exigirCodigo(deps.sql, deps.agora))
  api.route("/casal", rotasCasal(deps))
  api.route("/meses", rotasMeses(deps))
  api.route("/contas", rotasContas(deps))
  api.route("/", rotasCatalogo(deps))
  api.route("/", rotasPagamentos(deps))
  api.all("*", (c) => c.json({ mensagem: "não encontrado" }, 404))
  app.route("/api", api)

  // Estáticos do PWA + fallback de SPA.
  app.get("*", (c) => {
    const pedido = decodeURIComponent(new URL(c.req.url).pathname)
    const alvo = path.resolve(dirWeb, "." + pedido)
    const dentro = alvo.startsWith(dirWeb + path.sep)
    const arquivo = dentro && fs.existsSync(alvo) && fs.statSync(alvo).isFile() ? alvo : path.join(dirWeb, "index.html")
    if (!fs.existsSync(arquivo)) return c.text("build do app ausente (rode npm run build)", 503)
    const ext = path.extname(arquivo)
    const imutavel = pedido.startsWith("/assets/")
    return new Response(fs.readFileSync(arquivo), {
      headers: {
        "content-type": TIPOS[ext] ?? "application/octet-stream",
        "cache-control": imutavel ? "public, max-age=31536000, immutable" : "no-cache",
      },
    })
  })

  return app
}

// Só sobe o servidor HTTP quando executado diretamente.
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { serve } = await import("@hono/node-server")
  const { lerEnv } = await import("./env.ts")
  const { criarDeps } = await import("./producao.ts")
  const env = lerEnv()
  const app = criarApp(await criarDeps(env))
  serve({ fetch: app.fetch, port: env.PORT }, (i) => console.log(`Nós Dois em http://localhost:${i.port}`))
}
