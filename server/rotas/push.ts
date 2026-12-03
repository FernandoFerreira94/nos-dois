import { Hono } from "hono"
import type { Ambiente } from "../auth.ts"
import { erroCampo, lerJson } from "../http.ts"
import type { Deps } from "../index.ts"
import { avisarASi } from "../push.ts"

const texto = (v: unknown, max = 512) => typeof v === "string" && v.length > 0 && v.length <= max

export function rotasPush(deps: Deps) {
  const { sql } = deps
  const r = new Hono<Ambiente>()

  r.post("/inscricao", async (c) => {
    const b = await lerJson(c)
    const keys = b?.keys as Record<string, unknown> | undefined
    const endpoint = b?.endpoint
    if (!texto(endpoint, 2048) || !(endpoint as string).startsWith("https://")) return erroCampo(c, "endpoint", "Inscrição inválida.")
    if (!texto(keys?.p256dh) || !texto(keys?.auth)) return erroCampo(c, "keys", "Inscrição inválida.")
    await sql`insert into push_subscription (pessoa_id, endpoint, p256dh, auth)
      values (${c.get("pessoa")}, ${endpoint as string}, ${keys!.p256dh as string}, ${keys!.auth as string})
      on conflict (endpoint) do update set pessoa_id = excluded.pessoa_id, p256dh = excluded.p256dh, auth = excluded.auth`
    return c.json({ ok: true }, 201)
  })

  r.delete("/inscricao", async (c) => {
    const b = await lerJson(c)
    if (!texto(b?.endpoint, 2048)) return erroCampo(c, "endpoint", "Inscrição inválida.")
    await sql`delete from push_subscription where endpoint = ${b!.endpoint as string}`
    return c.body(null, 204)
  })

  r.post("/teste", async (c) => c.json(await avisarASi(sql, deps.enviarPush, c.get("pessoa"))))

  return r
}
