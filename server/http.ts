import type { Context } from "hono"
import type { Exec } from "./repo.ts"

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export const erroCampo = (c: Context, campo: string, mensagem: string) => c.json({ campo, mensagem }, 422)

export async function lerJson(c: Context): Promise<Record<string, unknown> | null> {
  try {
    const b = await c.req.json()
    return b && typeof b === "object" && !Array.isArray(b) ? b : null
  } catch {
    return null
  }
}

export async function mesFechado(sql: Exec, mes: string): Promise<boolean> {
  const [r] = await sql`select 1 from mes_fechado where mes = ${mes}`
  return !!r
}
