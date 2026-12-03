import * as React from "react"

import { Button } from "@/components/ui/button"
import { capsule } from "@/components/ui/capsule-toast"
import { Card } from "@/components/ui/card"
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { PESSOAS, type Pessoa } from "../../shared/tipos.ts"
import { api, ErroApi } from "../lib/api.ts"
import { recarregarCatalogo, useCatalogo } from "../lib/use-catalogo.ts"

const ORDEM: Pessoa[] = ["fernando", "fernanda"]

/** Chaves Pix do casal: aparecem no Resumo para quem vai receber o acerto. */
export function ChavesPix() {
  const catalogo = useCatalogo()
  const [valores, setValores] = React.useState<Record<Pessoa, string> | null>(null)
  const [erros, setErros] = React.useState<Partial<Record<Pessoa, string>>>({})
  const [salvando, setSalvando] = React.useState(false)

  React.useEffect(() => {
    if (catalogo && !valores) setValores({ fernando: catalogo.pix.fernando ?? "", fernanda: catalogo.pix.fernanda ?? "" })
  }, [catalogo, valores])

  const mudou = !!valores && !!catalogo && ORDEM.some((p) => valores[p].trim() !== (catalogo.pix[p] ?? ""))

  async function salvar(e: React.FormEvent) {
    e.preventDefault()
    if (!valores || !catalogo) return
    setSalvando(true)
    setErros({})
    const novosErros: Partial<Record<Pessoa, string>> = {}
    for (const p of ORDEM) {
      if (valores[p].trim() === (catalogo.pix[p] ?? "")) continue
      try {
        await api(`/api/pix/${p}`, { method: "PUT", json: { chave: valores[p] } })
      } catch (err) {
        novosErros[p] = (err as ErroApi).mensagem
      }
    }
    setErros(novosErros)
    const novo = await recarregarCatalogo().catch(() => null)
    if (novo) setValores({ fernando: novosErros.fernando ? valores.fernando : (novo.pix.fernando ?? ""), fernanda: novosErros.fernanda ? valores.fernanda : (novo.pix.fernanda ?? "") })
    if (!Object.keys(novosErros).length) capsule.success("Chaves Pix salvas")
    setSalvando(false)
  }

  return (
    <Card variant="elevated" className="rounded-[28px] p-5">
      <form onSubmit={salvar} aria-labelledby="titulo-pix" className="grid gap-4">
        <div>
          <h2 id="titulo-pix" className="font-semibold">Chaves Pix</h2>
          <p className="text-sm text-muted-foreground">Aparecem no Resumo para quem vai pagar o acerto. Deixe em branco se ainda não souber.</p>
        </div>
        {ORDEM.map((p) => (
          <Field key={p} data-invalid={erros[p] ? true : undefined}>
            <FieldLabel htmlFor={`pix-${p}`}>Chave Pix de {PESSOAS[p].nome}</FieldLabel>
            <Input
              id={`pix-${p}`}
              value={valores?.[p] ?? ""}
              disabled={!valores}
              onChange={(e) => setValores((v) => (v ? { ...v, [p]: e.target.value } : v))}
              maxLength={140}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="CPF, celular, e-mail ou chave aleatória"
              aria-invalid={erros[p] ? true : undefined}
              className="h-(--wc-mobile-control-md) rounded-2xl"
            />
            {erros[p] ? <FieldError>{erros[p]}</FieldError> : !valores?.[p] && <FieldDescription>Ainda sem chave.</FieldDescription>}
          </Field>
        ))}
        <Button type="submit" shape="pill" loading={salvando} disabled={!mudou} className="h-(--wc-mobile-control-md) w-full">
          Salvar chaves
        </Button>
      </form>
    </Card>
  )
}
