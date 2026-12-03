import path from "node:path"
import { fileURLToPath } from "node:url"
import type { Sql } from "postgres"
import { DEZEMBRO, JANEIRO } from "../shared/fixtures.ts"
import { inserirConta } from "./repo.ts"

/** Insere os dados reais de dez/2026 e jan/2027 (idempotente pelo id fixo das contas). */
export async function seedDemo(sql: Sql): Promise<void> {
  await sql.begin(async (tx) => {
    const origens = new Map((await tx<{ id: string; nome: string }[]>`select id, nome from origem`).map((o) => [o.nome, o.id]))
    const categorias = new Map((await tx<{ id: string; nome: string }[]>`select id, nome from categoria`).map((o) => [o.nome, o.id]))
    for (const c of [...DEZEMBRO, ...JANEIRO]) {
      const [existe] = await tx`select 1 from conta where id = ${c.id}`
      if (existe) continue
      await inserirConta(tx, { ...c, origemId: c.origemId ? origens.get(c.origemId) ?? null : null })
      for (const p of c.pagamentos) {
        await tx`insert into pagamento (id, conta_id, valor_centavos, pago_em, categoria_id, registrado_por)
          values (${p.id}, ${c.id}, ${p.valorCentavos}, ${p.pagoEm}, ${p.categoriaId ? categorias.get(p.categoriaId) ?? null : null}, ${p.registradoPor})`
      }
    }
  })
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { conectar } = await import("./db.ts")
  const { migrar } = await import("./migrar.ts")
  const sql = conectar(process.env.DATABASE_URL!)
  await migrar(sql)
  await seedDemo(sql)
  console.log("dados de dezembro e janeiro inseridos")
  await sql.end()
}
