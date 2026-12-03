import crypto from "node:crypto"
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

const MARCA_SEPARAR = "dados_004_separar_contas"

/**
 * Conta dividida antiga (uma só) e sem pagamento vira uma conta por pessoa, ligadas por grupo_id: cada um vê e paga a sua parte.
 * Com pagamento fica como estava (não dá para saber de quem é o que já foi pago). Roda uma vez só. Devolve quantas separou.
 */
export async function separarContasAntigas(sql: Sql): Promise<number> {
  const [feita] = await sql`select 1 from _migracoes where nome = ${MARCA_SEPARAR}`
  if (feita) return 0
  return sql.begin(async (tx) => {
    const antigas = await tx<{ id: string; pagador_id: "fernando" | "fernanda"; pf: number; pa: number }[]>`
      select id, pagador_id, parte_fernando_centavos as pf, parte_fernanda_centavos as pa from conta c
      where divisao <> 'nenhuma' and grupo_id is null and excluida_em is null and valor_centavos is not null
        and not exists (select 1 from pagamento p where p.conta_id = c.id)`
    for (const a of antigas) {
      const grupo = crypto.randomUUID()
      const outro: "fernando" | "fernanda" = a.pagador_id === "fernando" ? "fernanda" : "fernando"
      const parte = (p: "fernando" | "fernanda") => (p === "fernando" ? a.pf : a.pa)
      const donos = [a.pagador_id, outro].filter((p) => parte(p) > 0)
      for (const [i, dono] of donos.entries()) {
        const valor = parte(dono)
        const pf = dono === "fernando" ? valor : 0
        const pa = dono === "fernanda" ? valor : 0
        if (i === 0) {
          await tx`update conta set valor_centavos = ${valor}, pagador_id = ${dono}, divisao = 'nenhuma', divisao_param = null,
            parte_fernando_centavos = ${pf}, parte_fernanda_centavos = ${pa}, grupo_id = ${grupo} where id = ${a.id}`
        } else {
          await tx`insert into conta (mes, descricao, valor_centavos, pagador_id, origem_id, vencimento_dia, tipo, parcela_atual, parcelas_total,
              divisao, divisao_param, parte_fernando_centavos, parte_fernanda_centavos, origem_conta_id, valor_variavel, grupo_id)
            select mes, descricao, ${valor}, ${dono}, origem_id, vencimento_dia, tipo, parcela_atual, parcelas_total,
              'nenhuma', null, ${pf}, ${pa}, null, valor_variavel, ${grupo}
            from conta where id = ${a.id}`
        }
      }
    }
    await tx`insert into _migracoes (nome) values (${MARCA_SEPARAR})`
    return antigas.length
  })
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
  const separadas = await separarContasAntigas(sql)
  if (separadas) console.log(`contas divididas separadas por pessoa: ${separadas}`)
  const hash = process.env.CODIGO_HASH_INICIAL?.trim()
  if (hash && (await codigoInicial(sql, hash))) console.log("código inicial do casal gravado")
  await sql.end()
}
