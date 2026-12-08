// Fixas e parceladas: uma linha por mês (o pago/não pago é de cada mês). O mês seguinte nasce da cópia do anterior,
// ao abrir o mês (garantirRecorrentes) ou ao fechar. Editar ou apagar a conta leva junto as cópias futuras ainda sem pagamento.
import { mesAnterior, mesSeguinte } from "../shared/dinheiro.ts"
import type { Exec } from "./repo.ts"

/** Até quantos meses à frente de hoje as cópias são criadas ao navegar. */
export const MESES_A_FRENTE = 24

const proximo = (col: string) => `to_char(to_date(${col}, 'YYYY-MM') + interval '1 month', 'YYYY-MM')`

/** Copia as fixas e as parcelas não terminadas de `mes` para o mês seguinte, sem pagamentos. Idempotente por (origem_conta_id, mes). */
export async function copiarRecorrentes(sql: Exec, mes: string): Promise<number> {
  const seguinte = mesSeguinte(mes)
  const novas = await sql`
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
  return novas.length
}

/**
 * Garante que as fixas e parcelas dos meses anteriores já estejam em `mes`.
 * Parte do mês mais antigo com uma recorrente ainda sem cópia no mês seguinte (normalmente nenhum: uma consulta só).
 * Mês fechado não recebe cópias novas. Não cria nada além de `MESES_A_FRENTE` meses depois de `hoje`.
 */
export async function garantirRecorrentes(sql: Exec, mes: string, hoje: string): Promise<void> {
  let limite = hoje
  for (let i = 0; i < MESES_A_FRENTE; i++) limite = mesSeguinte(limite)
  if (mes > limite) return
  const [r] = await sql.unsafe<{ inicio: string | null }[]>(`
    select min(c.mes) as inicio from conta c
    where c.mes < $1 and c.excluida_em is null
      and (c.tipo = 'fixa' or (c.tipo = 'parcelada' and c.parcela_atual < c.parcelas_total))
      and not exists (select 1 from conta d where d.origem_conta_id = c.id and d.mes = ${proximo("c.mes")})
      and not exists (select 1 from mes_fechado f where f.mes = ${proximo("c.mes")})`, [mes])
  if (!r?.inicio) return
  const fechados = new Set((await sql<{ mes: string }[]>`select mes from mes_fechado where mes > ${r.inicio} and mes <= ${mes}`).map((f) => f.mes))
  for (let m = r.inicio; m <= mesAnterior(mes); m = mesSeguinte(m)) {
    if (!fechados.has(mesSeguinte(m))) await copiarRecorrentes(sql, m)
  }
}

/** Cópias futuras de `id` (mês seguinte, o outro, ...) ainda sem pagamento e em mês aberto, com a distância em meses. */
const FUTURAS = `
  with recursive futura as (
    select id, 1 as n from conta where origem_conta_id = $1
    union all
    select c.id, f.n + 1 from conta c join futura f on c.origem_conta_id = f.id where f.n < 240
  )
  select f.id, f.n from futura f join conta c on c.id = f.id
  where not exists (select 1 from pagamento p where p.conta_id = c.id)
    and not exists (select 1 from mes_fechado m where m.mes = c.mes)`

/** A conta `id` mudou: as cópias futuras sem pagamento seguem a mudança (ou somem, se ela deixou de repetir). */
export async function propagarEdicao(sql: Exec, id: string): Promise<void> {
  await sql.unsafe(`
    with alvo as (${FUTURAS}), base as (select * from conta where id = $1)
    update conta c set
      descricao = b.descricao, pagador_id = b.pagador_id, origem_id = b.origem_id, vencimento_dia = b.vencimento_dia,
      tipo = b.tipo, parcelas_total = b.parcelas_total, parcela_atual = case when b.tipo = 'parcelada' then least(b.parcela_atual + a.n, b.parcelas_total) end,
      valor_centavos = case when c.valor_variavel then null else b.valor_centavos end,
      parte_fernando_centavos = case when c.valor_variavel then 0 else b.parte_fernando_centavos end,
      parte_fernanda_centavos = case when c.valor_variavel then 0 else b.parte_fernanda_centavos end,
      divisao = b.divisao, divisao_param = b.divisao_param, particular = b.particular,
      excluida_em = case when b.tipo = 'avulsa' or (b.tipo = 'parcelada' and b.parcela_atual + a.n > b.parcelas_total) then now() end
    from alvo a, base b
    where c.id = a.id and c.excluida_em is null`, [id])
}

/** Apagar a conta leva as cópias futuras sem pagamento (com a mesma hora, para o Desfazer trazer todas de volta). */
export async function apagarComFuturas(sql: Exec, id: string): Promise<void> {
  await sql`update conta set excluida_em = now() where id = ${id}`
  await sql.unsafe(`update conta set excluida_em = (select excluida_em from conta where id = $1)
    where id in (select id from (${FUTURAS}) f) and excluida_em is null`, [id])
}

/** Desfaz `apagarComFuturas`: restaura a conta e as cópias futuras apagadas junto com ela. */
export async function restaurarComFuturas(sql: Exec, id: string): Promise<void> {
  await sql.unsafe(`update conta set excluida_em = null
    where id in (select id from (${FUTURAS}) f) and excluida_em = (select excluida_em from conta where id = $1)`, [id])
  await sql`update conta set excluida_em = null where id = ${id}`
}
