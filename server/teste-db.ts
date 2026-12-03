// Utilitário de teste: um schema descartável por arquivo de teste.
import postgres, { type Sql } from "postgres"
import crypto from "node:crypto"

const URL_TESTE = process.env.DATABASE_URL_TESTE ?? "postgres://postgres:postgres@localhost:5432/nosdois_teste"

export async function bancoDeTeste(): Promise<{ sql: Sql; fim: () => Promise<void> }> {
  const schema = "t_" + crypto.randomBytes(6).toString("hex")
  const admin = postgres(URL_TESTE, { max: 1, onnotice: () => {} })
  await admin.unsafe(`create schema ${schema}`)
  const sql = postgres(URL_TESTE, { max: 4, onnotice: () => {}, connection: { search_path: schema } })
  return {
    sql,
    fim: async () => {
      await sql.end()
      await admin.unsafe(`drop schema ${schema} cascade`)
      await admin.end()
    },
  }
}
