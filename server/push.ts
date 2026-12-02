import type { Sql } from "postgres"
import { textoDoAviso, type EventoAviso } from "../shared/aviso.ts"
import { outra, type Pessoa } from "../shared/tipos.ts"
import type { EnviarPush } from "./tipos-push.ts"

export type { EnviarPush } from "./tipos-push.ts"

async function enviarPara(sql: Sql, enviar: EnviarPush, pessoa: Pessoa, e: EventoAviso) {
  let enviados = 0, removidos = 0
  try {
    const subs = await sql<{ id: string; endpoint: string; p256dh: string; auth: string }[]>`
      select id, endpoint, p256dh, auth from push_subscription where pessoa_id = ${pessoa}`
    const payload = JSON.stringify(textoDoAviso(e))
    await Promise.all(
      subs.map(async (s) => {
        try {
          const r = await enviar({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload)
          if (r.statusCode === 404 || r.statusCode === 410) {
            await sql`delete from push_subscription where id = ${s.id}`
            removidos++
          } else if (r.statusCode < 300) enviados++
          else console.warn(`[push] ${r.statusCode} para ${new URL(s.endpoint).host}`)
        } catch (err) {
          console.warn("[push] falhou:", (err as Error).message)
        }
      }),
    )
  } catch (err) {
    console.warn("[push] falhou:", (err as Error).message)
  }
  return { enviados, removidos }
}

/** Avisa todas as inscrições da OUTRA pessoa. Nunca rejeita. */
export const avisarParceiro = (sql: Sql, enviar: EnviarPush, quem: Pessoa, e: EventoAviso) => enviarPara(sql, enviar, outra(quem), e)

/** Aviso de teste para a própria pessoa. */
export const avisarASi = (sql: Sql, enviar: EnviarPush, quem: Pessoa) => enviarPara(sql, enviar, quem, { tipo: "teste" })
