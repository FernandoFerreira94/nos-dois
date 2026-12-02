import { Hono } from "hono"
import { acertoDoMes, mesValido } from "../../shared/dinheiro.ts"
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
    const acerto = acertoDoMes(await contasDoMes(sql, mes))
    if (!acerto) return c.json({ mensagem: "Não há acerto a fazer neste mês." }, 422)
    const [novo] = await sql`insert into acerto (mes, de_id, para_id, valor_centavos)
      values (${mes}, ${acerto.de}, ${acerto.para}, ${acerto.valorCentavos})
      on conflict (mes) do nothing returning id`
    if (!novo) return c.json({ mensagem: "O acerto deste mês já foi feito." }, 409)
    // Quem paga o acerto avisa quem recebe. Se quem recebe registrar, não há aviso (ele já sabe).
    if (c.get("pessoa") === acerto.de) {
      void avisarParceiro(sql, deps.enviarPush, acerto.de, { tipo: "acerto", de: acerto.de, para: acerto.para, valor: acerto.valorCentavos, mes }).catch(() => {})
    }
    return c.json(acerto, 201)
  })

  return r
}
