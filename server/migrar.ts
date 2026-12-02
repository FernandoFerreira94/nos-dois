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

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { conectar } = await import("./db.ts")
  const url = process.env.DATABASE_URL
  if (!url) throw new Error("Variável de ambiente ausente: DATABASE_URL")
  const sql = conectar(url)
  const feitas = await migrar(sql)
  console.log(feitas.length ? `migrações aplicadas: ${feitas.join(", ")}` : "banco em dia")
  await sql.end()
}
