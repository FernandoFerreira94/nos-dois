import { Hono } from "hono"
import type { Catalogo } from "../../shared/tipos.ts"
import type { Ambiente } from "../auth.ts"
import { erroCampo, lerJson } from "../http.ts"
import type { Deps } from "../index.ts"

export function rotasCatalogo(deps: Deps) {
  const { sql } = deps
  const r = new Hono<Ambiente>()

  r.get("/catalogo", async (c) => {
    const [origens, categorias] = await Promise.all([
      sql<{ id: string; nome: string }[]>`select id, nome from origem order by nome`,
      sql<{ id: string; nome: string }[]>`select id, nome from categoria order by nome`,
    ])
    const corpo: Catalogo = { origens: [...origens], categorias: [...categorias], pix: { fernando: deps.pix?.fernando ?? null, fernanda: deps.pix?.fernanda ?? null } }
    return c.json(corpo)
  })

  for (const tabela of ["origens", "categorias"] as const) {
    r.post(`/${tabela}`, async (c) => {
      const b = await lerJson(c)
      const nome = typeof b?.nome === "string" ? b.nome.trim() : ""
      if (!nome || nome.length > 40) return erroCampo(c, "nome", "Dê um nome (até 40 letras).")
      const t = sql(tabela === "origens" ? "origem" : "categoria")
      const [existe] = await sql`select 1 from ${t} where lower(nome) = lower(${nome})`
      if (existe) return c.json({ campo: "nome", mensagem: "Esse nome já existe." }, 409)
      const [novo] = await sql`insert into ${t} (nome) values (${nome}) returning id, nome`
      return c.json(novo, 201)
    })
  }

  return r
}
