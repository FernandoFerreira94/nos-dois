import { Hono } from "hono"
import { acertoDoMes, acertoPendente, mesSeguinte, mesValido, statusConta, totaisDoMes } from "../../shared/dinheiro.ts"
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
    const eu = c.get("pessoa")
    const visiveis = await contasDoMes(sql, mes, eu)
    // Particulares ficam fora das contas do casal: total, divisão, categorias e acerto.
    const contas = visiveis.filter((k) => !k.particular)
    const minhas = totaisDoMes(visiveis.filter((k) => k.particular))
    const [[fechado], feitos, [avisos], categorias] = await Promise.all([
      sql`select 1 from mes_fechado where mes = ${mes}`,
      sql<{ de: "fernando" | "fernanda"; para: "fernando" | "fernanda"; valorCentavos: number }[]>`
        select de_id as de, para_id as para, valor_centavos as "valorCentavos" from acerto where mes = ${mes}`,
      sql`select 1 from push_subscription where pessoa_id = ${outra(c.get("pessoa"))} limit 1`,
      sql<{ id: string; nome: string }[]>`select id, nome from categoria`,
    ])
    const nomes = new Map(categorias.map((k) => [k.id, k.nome]))
    const porCat = new Map<string, number>()
    for (const conta of contas) for (const p of conta.pagamentos) {
      const nome = (p.categoriaId && nomes.get(p.categoriaId)) || "Sem categoria"
      porCat.set(nome, (porCat.get(nome) ?? 0) + p.valorCentavos)
    }
    const pendente = acertoPendente(acertoDoMes(contas), [...feitos])
    const resumo: ResumoMes = {
      mes,
      fechado: !!fechado,
      contas: visiveis.map((k) => ({ ...k, ...statusConta(k) })),
      totais: totaisDoMes(contas),
      acerto: pendente,
      acertado: feitos.length > 0 && pendente === null,
      acertadoCentavos: feitos.reduce((n, a) => n + a.valorCentavos, 0),
      parceiroComAvisos: !!avisos,
      porCategoria: [...porCat].map(([categoria, centavos]) => ({ categoria, centavos })).sort((a, b) => b.centavos - a.centavos),
      particulares: { total: minhas.total, pago: minhas.pago, falta: minhas.falta },
    }
    return c.json(resumo)
  })

  r.post("/:mes/fechar", async (c) => {
    const mes = c.req.param("mes")
    if (!mesValido(mes)) return erroCampo(c, "mes", "Mês inválido.")
    const seguinte = mesSeguinte(mes)
    const copiadas = await sql.begin(async (tx) => {
      // Fixas e parcelas não terminadas vão para o mês seguinte, sem pagamentos. Idempotente por (origem_conta_id, mes).
      const novas = await tx`
        insert into conta (mes, descricao, valor_centavos, pagador_id, origem_id, vencimento_dia, tipo, parcela_atual, parcelas_total,
          divisao, divisao_param, parte_fernando_centavos, parte_fernanda_centavos, origem_conta_id, valor_variavel, grupo_id, particular, criado_por)
        select ${seguinte}, descricao, case when valor_variavel then null else valor_centavos end, pagador_id, origem_id, vencimento_dia, tipo,
          case when tipo = 'parcelada' then parcela_atual + 1 end, parcelas_total,
          divisao, divisao_param,
          case when valor_variavel then 0 else parte_fernando_centavos end, case when valor_variavel then 0 else parte_fernanda_centavos end,
          id, valor_variavel, grupo_id, particular, criado_por
        from conta
        where mes = ${mes} and excluida_em is null
          and (tipo = 'fixa' or (tipo = 'parcelada' and parcela_atual < parcelas_total))
        on conflict (origem_conta_id, mes) do nothing
        returning id`
      await tx`insert into mes_fechado (mes) values (${mes}) on conflict (mes) do nothing`
      return novas.length
    })
    return c.json({ copiadas, mesSeguinte: seguinte })
  })

  return r
}
