import crypto from "node:crypto"
import type { Context, MiddlewareHandler } from "hono"
import type { Sql } from "postgres"
import type { Pessoa } from "../shared/tipos.ts"
import { hashCodigo } from "./codigo.ts"

export type Ambiente = { Variables: { pessoa: Pessoa } }

const JANELA_MS = 15 * 60 * 1000
const MAX_FALHAS = 10

/** IP do cliente. Na Railway o proxy acrescenta o IP real no fim do X-Forwarded-For. */
export function ipDe(c: Context): string {
  const xff = c.req.header("x-forwarded-for")
  if (xff) return xff.split(",").at(-1)!.trim()
  const env = c.env as { incoming?: { socket?: { remoteAddress?: string } } } | undefined
  return env?.incoming?.socket?.remoteAddress ?? "local"
}

export function exigirCodigo(sql: Sql, agora: () => Date = () => new Date()): MiddlewareHandler<Ambiente> {
  const falhas = new Map<string, { n: number; desde: number }>()

  return async (c, next) => {
    const ip = ipDe(c)
    const t = agora().getTime()
    const f = falhas.get(ip)
    if (f && t - f.desde > JANELA_MS) falhas.delete(ip)
    const atual = falhas.get(ip)
    if (atual && atual.n >= MAX_FALHAS) {
      c.header("Retry-After", String(Math.ceil((atual.desde + JANELA_MS - t) / 1000)))
      return c.json({ mensagem: "Muitas tentativas. Tente de novo mais tarde." }, 429)
    }

    const codigo = c.req.header("authorization")?.match(/^Bearer (.+)$/)?.[1] ?? ""
    const [casal] = codigo ? await sql<{ codigo_hash: string }[]>`select codigo_hash from casal where id = 1` : []
    const ok = !!codigo && !!casal && crypto.timingSafeEqual(Buffer.from(hashCodigo(codigo), "hex"), Buffer.from(casal.codigo_hash, "hex"))
    if (!ok) {
      const r = falhas.get(ip) ?? { n: 0, desde: t }
      r.n++
      falhas.set(ip, r)
      if (falhas.size > 10_000) falhas.clear()
      return c.json({ mensagem: "Código não confere." }, 401)
    }
    falhas.delete(ip)

    const pessoa = c.req.header("x-pessoa")
    if (pessoa !== "fernando" && pessoa !== "fernanda") return c.json({ mensagem: "Escolha quem é você." }, 400)
    c.set("pessoa", pessoa)
    await next()
  }
}
