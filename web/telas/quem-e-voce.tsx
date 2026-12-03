import * as React from "react"
import { EyeIcon, EyeOffIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Field, FieldDescription, FieldError, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { RadioGroup, RadioGroupCard, RadioGroupCardContent, RadioGroupCardTitle } from "@/components/ui/radio-group"
import { outra, PESSOAS, type Pessoa } from "../../shared/tipos.ts"
import { api, ErroApi } from "../lib/api.ts"
import { navegar } from "../lib/navegacao.ts"
import { sincronizarAvisos } from "../lib/push.ts"
import { salvarSessao, sair, sessaoAtual } from "../lib/sessao.ts"
import { PersonAvatar, Screen } from "../ui/shell.tsx"

export function QuemEVoce() {
  const [pessoa, setPessoa] = React.useState<Pessoa>(sessaoAtual()?.pessoa ?? "fernando")
  const [codigo, setCodigo] = React.useState("")
  const [mostrar, setMostrar] = React.useState(false)
  const [erro, setErro] = React.useState<string | null>(null)
  const [enviando, setEnviando] = React.useState(false)

  async function entrar(e: React.FormEvent) {
    e.preventDefault()
    const limpo = codigo.trim()
    if (!limpo) return setErro("Digite o código do casal.")
    setEnviando(true)
    setErro(null)
    salvarSessao({ codigo: limpo, pessoa })
    try {
      await api("/api/casal/entrar", { method: "POST" })
      void sincronizarAvisos()
      navegar("/", { substituir: true })
    } catch (x) {
      sair()
      const e = x as ErroApi
      setErro(
        e.status === 401 ? `Código não confere. Confira com ${PESSOAS[outra(pessoa)].nome}.`
        : e.status === 429 ? "Muitas tentativas. Espere alguns minutos e tente de novo."
        : e.mensagem,
      )
    } finally {
      setEnviando(false)
    }
  }

  return (
    <Screen withTabBar={false} className="flex flex-col">
      <main className="flex min-h-dvh flex-1 flex-col px-5 pt-[calc(env(safe-area-inset-top)+3.5rem)] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <p className="text-sm font-semibold text-brand">Nós Dois</p>
        <h1 className="mt-1 font-display text-(length:--wc-mobile-text-large-title) leading-tight font-bold tracking-tight">Quem é você?</h1>
        <p className="mt-2 text-muted-foreground">Escolha seu perfil e digite o código do casal. Este aparelho lembra de você.</p>

        <form className="mt-8 grid flex-1 grid-rows-[auto_auto_1fr] gap-8" onSubmit={entrar} noValidate>
          <FieldSet>
            <FieldLegend className="sr-only">Perfil</FieldLegend>
            <RadioGroup value={pessoa} onValueChange={(v) => setPessoa(v as Pessoa)} className="grid grid-cols-2 gap-3" aria-label="Perfil">
              {(["fernando", "fernanda"] as const).map((p) => (
                <RadioGroupCard key={p} value={p} indicator="none" className="nd-press justify-center rounded-3xl p-4 shadow-wc-sm data-[state=checked]:border-brand data-[state=checked]:ring-2 data-[state=checked]:ring-brand">
                  <RadioGroupCardContent className="grid w-full justify-items-center gap-3 py-2 text-center">
                    <PersonAvatar pessoa={p} size="xl" />
                    <RadioGroupCardTitle className="text-base">{PESSOAS[p].nome}</RadioGroupCardTitle>
                  </RadioGroupCardContent>
                </RadioGroupCard>
              ))}
            </RadioGroup>
          </FieldSet>

          <Field data-invalid={erro ? true : undefined}>
            <FieldLabel htmlFor="codigo">Código do casal</FieldLabel>
            <div className="flex gap-2">
              <Input
                id="codigo"
                name="codigo"
                type={mostrar ? "text" : "password"}
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                placeholder="Cole o código aqui"
                value={codigo}
                onChange={(e) => setCodigo(e.target.value)}
                aria-invalid={erro ? true : undefined}
                aria-describedby={erro ? "codigo-erro" : "codigo-ajuda"}
                className="h-(--wc-mobile-control-md) flex-1 rounded-2xl font-mono"
              />
              <Button type="button" variant="outline" size="icon" shape="pill" className="size-(--wc-mobile-control-md)" aria-label={mostrar ? "Ocultar código" : "Mostrar código"} aria-pressed={mostrar} onClick={() => setMostrar((s) => !s)}>
                {mostrar ? <EyeOffIcon /> : <EyeIcon />}
              </Button>
            </div>
            {erro ? <FieldError id="codigo-erro">{erro}</FieldError> : <FieldDescription id="codigo-ajuda">Gerado uma vez e compartilhado entre vocês dois. Fica guardado só neste aparelho.</FieldDescription>}
          </Field>

          <Button type="submit" size="lg" shape="pill" loading={enviando} className="mt-auto h-(--wc-mobile-control-lg) w-full self-end text-base">
            Entrar como {PESSOAS[pessoa].nome}
          </Button>
        </form>
      </main>
    </Screen>
  )
}
