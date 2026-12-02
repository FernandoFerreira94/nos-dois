import { Hono } from "hono"
import { acertoDoMes, acertoPendente, mesValido } from "../../shared/dinheiro.ts"
import type { Ambiente } from "../auth.ts"
import { erroCampo } from "../http.ts"
import type { Deps } from "../index.ts"
import { avisarParceiro } from "../push.ts"
import { contasDoMes } from "../repo.ts"

export function rotasAcerto(deps: Deps) {
  const { sql } = deps
  const r = new Hono<Ambiente>()

  r.post("/:mes/acerto", async (c) => {
    const mes = c.req.param("mes")
    if (!mesValido(mes)) return erroCampo(c, "mes", "Mês inválido.")
    const r = await sql.begin(async (tx) => {
      await tx`select pg_advisory_xact_lock(hashtext(${"acerto-" + mes}))`
      const feitos = await tx<{ de: "fernando" | "fernanda"; para: "fernando" | "fernanda"; valorCentavos: number }[]>`
        select de_id as de, para_id as para, valor_centavos as "valorCentavos" from acerto where mes = ${mes}`
      const acerto = acertoPendente(acertoDoMes(await contasDoMes(tx, mes)), [...feitos])
      if (!acerto) return { erro: feitos.length ? 409 : 422 } as const
      await tx`insert into acerto (mes, de_id, para_id, valor_centavos) values (${mes}, ${acerto.de}, ${acerto.para}, ${acerto.valorCentavos})`
      return { acerto }
    })
    if ("erro" in r) {
      return r.erro === 409
        ? c.json({ mensagem: "O acerto deste mês já foi feito." }, 409)
        : c.json({ mensagem: "Não há acerto a fazer neste mês." }, 422)
    }
    const { acerto } = r
    // Quem paga o acerto avisa quem recebe. Se quem recebe registrar, não há aviso (ele já sabe).
    if (c.get("pessoa") === acerto.de) {
      void avisarParceiro(sql, deps.enviarPush, acerto.de, { tipo: "acerto", de: acerto.de, para: acerto.para, valor: acerto.valorCentavos, mes }).catch(() => {})
    }
    return c.json(acerto, 201)
  })

  return r
}
