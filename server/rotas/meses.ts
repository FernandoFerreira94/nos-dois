import { Hono } from "hono"
import { acertoDoMes, mesValido, statusConta, totaisDoMes } from "../../shared/dinheiro.ts"
import { outra, type ResumoMes } from "../../shared/tipos.ts"
import type { Ambiente } from "../auth.ts"
import { erroCampo } from "../http.ts"
import type { Deps } from "../index.ts"
import { contasDoMes } from "../repo.ts"

export function rotasMeses(deps: Deps) {
  const { sql } = deps
  const r = new Hono<Ambiente>()

  r.get("/:mes", async (c) => {
    const mes = c.req.param("mes")
    if (!mesValido(mes)) return erroCampo(c, "mes", "Mês inválido.")
    const contas = await contasDoMes(sql, mes)
    const [[fechado], [acertado], [avisos], categorias] = await Promise.all([
      sql`select 1 from mes_fechado where mes = ${mes}`,
      sql`select 1 from acerto where mes = ${mes}`,
      sql`select 1 from push_subscription where pessoa_id = ${outra(c.get("pessoa"))} limit 1`,
      sql<{ id: string; nome: string }[]>`select id, nome from categoria`,
    ])
    const nomes = new Map(categorias.map((k) => [k.id, k.nome]))
    const porCat = new Map<string, number>()
    for (const conta of contas) for (const p of conta.pagamentos) {
      const nome = (p.categoriaId && nomes.get(p.categoriaId)) || "Sem categoria"
      porCat.set(nome, (porCat.get(nome) ?? 0) + p.valorCentavos)
    }
    const resumo: ResumoMes = {
      mes,
      fechado: !!fechado,
      contas: contas.map((k) => ({ ...k, ...statusConta(k) })),
      totais: totaisDoMes(contas),
      acerto: acertoDoMes(contas),
      acertado: !!acertado,
      parceiroComAvisos: !!avisos,
      porCategoria: [...porCat].map(([categoria, centavos]) => ({ categoria, centavos })).sort((a, b) => b.centavos - a.centavos),
    }
    return c.json(resumo)
  })

  return r
}
