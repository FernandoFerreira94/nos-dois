import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import type { Sql } from "postgres"

const PASTA = path.join(path.dirname(fileURLToPath(import.meta.url)), "migracoes")

/** Aplica server/migracoes/*.sql em ordem, uma transação por migração. Devolve as aplicadas agora. */
export async function migrar(sql: Sql): Promise<string[]> {
  await sql`create table if not exists _migracoes (nome text primary key, aplicada_em timestamptz not null default now())`
  const feitas = new Set((await sql<{ nome: string }[]>`select nome from _migracoes`).map((r) => r.nome))
  const arquivos = fs.readdirSync(PASTA).filter((f) => f.endsWith(".sql")).sort()
  const aplicadas: string[] = []
  for (const arquivo of arquivos) {
    const nome = arquivo.replace(/\.sql$/, "")
    if (feitas.has(nome)) continue
    const conteudo = fs.readFileSync(path.join(PASTA, arquivo), "utf8")
    await sql.begin(async (tx) => {
      await tx.unsafe(conteudo)
      await tx`insert into _migracoes (nome) values (${nome})`
    })
    aplicadas.push(nome)
  }
  return aplicadas
}

/**
 * Primeiro código do casal sem acesso direto ao banco: recebe só o SHA-256 (hex) do código,
 * vindo de CODIGO_HASH_INICIAL. Não sobrescreve um casal que já existe. Devolve se gravou.
 */
export async function codigoInicial(sql: Sql, hash: string): Promise<boolean> {
  if (!/^[0-9a-f]{64}$/.test(hash)) throw new Error("CODIGO_HASH_INICIAL precisa ser SHA-256 em hex (64 caracteres)")
  const r = await sql`insert into casal (id, codigo_hash) values (1, ${hash}) on conflict (id) do nothing`
  return r.count === 1
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { conectar } = await import("./db.ts")
  const url = process.env.DATABASE_URL
  if (!url) throw new Error("Variável de ambiente ausente: DATABASE_URL")
  const sql = conectar(url)
  const feitas = await migrar(sql)
  console.log(feitas.length ? `migrações aplicadas: ${feitas.join(", ")}` : "banco em dia")
  const hash = process.env.CODIGO_HASH_INICIAL?.trim()
  if (hash && (await codigoInicial(sql, hash))) console.log("código inicial do casal gravado")
  await sql.end()
}
