import { Hono } from "hono"
import type { Ambiente } from "../auth.ts"
import { trocarCodigo } from "../codigo.ts"
import type { Deps } from "../index.ts"

export function rotasCasal(deps: Deps) {
  const r = new Hono<Ambiente>()
  r.post("/entrar", (c) => c.json({ ok: true }))
  r.post("/novo-codigo", async (c) => c.json({ codigo: await trocarCodigo(deps.sql) }))
  return r
}
