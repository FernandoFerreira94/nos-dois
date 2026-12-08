import { Hono } from "hono"
import { bodyLimit } from "hono/body-limit"
import { dividir, statusConta } from "../../shared/dinheiro.ts"
import { PESSOAS } from "../../shared/tipos.ts"
import type { Ambiente } from "../auth.ts"
import { formatoDaImagem, gravarComprovante, idDeComprovanteValido, LIMITE_BYTES, lerComprovante } from "../comprovantes.ts"
import { UUID, erroCampo, lerJson, mesFechado } from "../http.ts"
import type { Deps } from "../index.ts"
import { buscarConta } from "../repo.ts"
import { avisarParceiro } from "../push.ts"

const DATA = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/

class Recusa extends Error {
  constructor(public status: 403 | 404 | 409 | 422, public corpo: Record<string, string>) {
    super(corpo.mensagem)
  }
}

export function rotasPagamentos(deps: Deps) {
  const { sql } = deps
  const r = new Hono<Ambiente>()

  r.post("/contas/:id/pagamentos", async (c) => {
    const contaId = c.req.param("id")
    if (!UUID.test(contaId)) return c.json({ mensagem: "conta não encontrada" }, 404)
    const b = await lerJson(c)
    if (!b) return erroCampo(c, "corpo", "Corpo inválido.")
    const valor = b.valorCentavos
    if (typeof valor !== "number" || !Number.isInteger(valor) || valor <= 0 || valor > 1e9) return erroCampo(c, "valorCentavos", "Informe um valor maior que zero.")
    if (typeof b.pagoEm !== "string" || !DATA.test(b.pagoEm)) return erroCampo(c, "pagoEm", "Data inválida.")
    if (b.categoriaId != null && (typeof b.categoriaId !== "string" || !UUID.test(b.categoriaId))) return erroCampo(c, "categoriaId", "Categoria inválida.")
    if (b.comprovanteId != null && (typeof b.comprovanteId !== "string" || !idDeComprovanteValido(b.comprovanteId))) return erroCampo(c, "comprovanteId", "Comprovante inválido.")
    const pessoa = c.get("pessoa")

    try {
      const resultado = await sql.begin(async (tx) => {
        await tx`select 1 from conta where id = ${contaId} for update`
        const conta = await buscarConta(tx, contaId, pessoa)
        if (!conta || conta.excluida) throw new Recusa(404, { mensagem: "conta não encontrada" })
        if (await mesFechado(tx, conta.mes)) throw new Recusa(409, { mensagem: "mês fechado" })
        // Cada um paga o que é seu, no próprio login.
        if (conta.pagador !== pessoa) throw new Recusa(403, { mensagem: `Só ${PESSOAS[conta.pagador].nome} pode marcar esta conta como paga.` })
        if (conta.valorCentavos === null) {
          // Conta sem valor: o primeiro pagamento define o valor e recalcula as partes.
          const p = dividir(valor, conta.divisao.tipo === "valor" ? { tipo: "nenhuma" } : conta.divisao, conta.pagador)
          await tx`update conta set valor_centavos = ${valor}, parte_fernando_centavos = ${p.fernando}, parte_fernanda_centavos = ${p.fernanda},
            divisao = case when divisao = 'valor' then 'nenhuma' else divisao end where id = ${contaId}`
        } else {
          const { restanteCentavos } = statusConta(conta)
          if (valor > (restanteCentavos ?? 0)) throw new Recusa(422, { campo: "valorCentavos", mensagem: "maior que o que falta" })
        }
        const [{ id }] = await tx<{ id: string }[]>`insert into pagamento (conta_id, valor_centavos, pago_em, categoria_id, comprovante_id, registrado_por)
          values (${contaId}, ${valor}, ${b.pagoEm as string}, ${(b.categoriaId as string) ?? null}, ${(b.comprovanteId as string) ?? null}, ${pessoa})
          returning id`
        const depois = (await buscarConta(tx, contaId))!
        return { conta: depois, pagamento: depois.pagamentos.find((p) => p.id === id)! }
      })
      const status = statusConta(resultado.conta)
      // Sem await: o aviso nunca atrasa nem derruba a resposta.
      if (!resultado.conta.particular) void avisarParceiro(sql, deps.enviarPush, pessoa, {
        tipo: "pagamento", quem: pessoa, conta: resultado.conta.descricao, valor: resultado.pagamento.valorCentavos,
        restante: status.restanteCentavos, mes: resultado.conta.mes,
      }).catch(() => {})
      return c.json({ pagamento: resultado.pagamento, status }, 201)
    } catch (e) {
      if (e instanceof Recusa) return c.json(e.corpo, e.status)
      if ((e as { code?: string }).code === "23503") return erroCampo(c, "categoriaId", "Categoria inválida.")
      throw e
    }
  })

  // Voltar a conta para "não paga": apaga os pagamentos dela (só quem paga, mês aberto).
  r.delete("/contas/:id/pagamentos", async (c) => {
    const contaId = c.req.param("id")
    const conta = UUID.test(contaId) ? await buscarConta(sql, contaId, c.get("pessoa")) : null
    if (!conta || conta.excluida) return c.json({ mensagem: "conta não encontrada" }, 404)
    if (conta.pagador !== c.get("pessoa")) return c.json({ mensagem: `Só ${PESSOAS[conta.pagador].nome} pode desfazer este pagamento.` }, 403)
    if (await mesFechado(sql, conta.mes)) return c.json({ mensagem: "mês fechado" }, 409)
    await sql`delete from pagamento where conta_id = ${contaId}`
    return c.body(null, 204)
  })

  r.delete("/pagamentos/:id", async (c) => {
    const id = c.req.param("id")
    if (!UUID.test(id)) return c.json({ mensagem: "pagamento não encontrado" }, 404)
    const [p] = await sql<{ mes: string; pagador_id: "fernando" | "fernanda" }[]>`select c.mes, c.pagador_id from pagamento p join conta c on c.id = p.conta_id where p.id = ${id}`
    if (!p) return c.json({ mensagem: "pagamento não encontrado" }, 404)
    if (p.pagador_id !== c.get("pessoa")) return c.json({ mensagem: `Só ${PESSOAS[p.pagador_id].nome} pode desfazer este pagamento.` }, 403)
    if (await mesFechado(sql, p.mes)) return c.json({ mensagem: "mês fechado" }, 409)
    await sql`delete from pagamento where id = ${id}`
    return c.body(null, 204)
  })

  r.post(
    "/comprovantes",
    bodyLimit({ maxSize: LIMITE_BYTES + 64 * 1024, onError: (c) => c.json({ mensagem: "A imagem passa de 5 MB." }, 413) }),
    async (c) => {
      const form = await c.req.formData().catch(() => null)
      const arquivo = form?.get("arquivo")
      if (!(arquivo instanceof File)) return erroCampo(c, "arquivo", "Envie uma imagem.")
      if (arquivo.size > LIMITE_BYTES) return c.json({ mensagem: "A imagem passa de 5 MB." }, 413)
      const bytes = new Uint8Array(await arquivo.arrayBuffer())
      const ext = formatoDaImagem(bytes)
      if (!ext) return c.json({ mensagem: "Envie uma foto (JPEG, PNG, WebP ou HEIC)." }, 415)
      return c.json({ id: gravarComprovante(deps.dirComprovantes, bytes, ext) }, 201)
    },
  )

  r.get("/comprovantes/:id", (c) => {
    const f = lerComprovante(deps.dirComprovantes, c.req.param("id"))
    if (!f) return c.json({ mensagem: "comprovante não encontrado" }, 404)
    return new Response(new Uint8Array(f.bytes), { headers: { "content-type": f.tipo, "cache-control": "private, max-age=86400", "x-content-type-options": "nosniff" } })
  })

  return r
}
