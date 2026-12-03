import { Hono } from "hono"
import type { Catalogo, Pessoa } from "../../shared/tipos.ts"
import type { Ambiente } from "../auth.ts"
import { erroCampo, lerJson } from "../http.ts"
import type { Deps } from "../index.ts"

export function rotasCatalogo(deps: Deps) {
  const { sql } = deps
  const r = new Hono<Ambiente>()

  r.get("/catalogo", async (c) => {
    const [origens, categorias, pessoas] = await Promise.all([
      sql<{ id: string; nome: string }[]>`select id, nome from origem order by nome`,
      sql<{ id: string; nome: string }[]>`select id, nome from categoria order by nome`,
      sql<{ id: Pessoa; chave_pix: string | null }[]>`select id, chave_pix from pessoa`,
    ])
    // Banco primeiro (editado no app); variável de ambiente fica como reserva.
    const doBanco = (p: Pessoa) => pessoas.find((x) => x.id === p)?.chave_pix ?? deps.pix?.[p] ?? null
    const corpo: Catalogo = { origens: [...origens], categorias: [...categorias], pix: { fernando: doBanco("fernando"), fernanda: doBanco("fernanda") } }
    return c.json(corpo)
  })

  r.put("/pix/:pessoa", async (c) => {
    const pessoa = c.req.param("pessoa")
    if (pessoa !== "fernando" && pessoa !== "fernanda") return c.json({ mensagem: "Pessoa não encontrada." }, 404)
    const b = await lerJson(c)
    if (typeof b?.chave !== "string") return erroCampo(c, "chave", "Informe a chave Pix.")
    const chave = b.chave.trim()
    if (chave.length > 140) return erroCampo(c, "chave", "A chave Pix tem no máximo 140 caracteres.")
    await sql`update pessoa set chave_pix = ${chave || null} where id = ${pessoa}`
    return c.json({ pessoa, chave: chave || null })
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
