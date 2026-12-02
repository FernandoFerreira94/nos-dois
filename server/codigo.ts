import crypto from "node:crypto"
import path from "node:path"
import { fileURLToPath } from "node:url"
import type { Sql } from "postgres"

/** 16 bytes aleatórios (128 bits) em base64url: 22 caracteres. */
export const gerarCodigo = () => crypto.randomBytes(16).toString("base64url")

export const hashCodigo = (c: string) => crypto.createHash("sha256").update(c, "utf8").digest("hex")

/** Grava o hash de um código novo e devolve o código (mostrado uma vez). */
export async function trocarCodigo(sql: Sql): Promise<string> {
  const codigo = gerarCodigo()
  await sql.begin(async (tx) => {
    await tx`insert into casal (id, codigo_hash) values (1, ${hashCodigo(codigo)})
      on conflict (id) do update set codigo_hash = excluded.codigo_hash, criado_em = now()`
    await tx`delete from push_subscription`
  })
  return codigo
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { conectar } = await import("./db.ts")
  const { migrar } = await import("./migrar.ts")
  const sql = conectar(process.env.DATABASE_URL!)
  await migrar(sql)
  const codigo = await trocarCodigo(sql)
  console.log(`\nCódigo do casal (guarde agora, ele não aparece de novo):\n\n  ${codigo}\n`)
  await sql.end()
}
