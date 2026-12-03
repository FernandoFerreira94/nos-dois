import * as React from "react"
import { CalendarIcon, ChevronDownIcon, CircleHelpIcon, FuelIcon, HomeIcon, LandmarkIcon, PartyPopperIcon, PlaneIcon, PlusIcon, RepeatIcon, ShoppingCartIcon, TentIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { capsule } from "@/components/ui/capsule-toast"
import { Drawer, DrawerBody, DrawerContent, DrawerDescription, DrawerFooter, DrawerHeader, DrawerTitle } from "@/components/ui/drawer"
import { Field, FieldDescription, FieldError, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field"
import { FileUpload } from "@/components/ui/file-upload"
import { Input } from "@/components/ui/input"
import { InputCurrency } from "@/components/ui/input-currency"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { brl, diaDe } from "../../shared/dinheiro.ts"
import { outra, PESSOAS, type ContaComStatus } from "../../shared/tipos.ts"
import { api, ErroApi } from "../lib/api.ts"
import { sessaoAtual } from "../lib/sessao.ts"
import { recarregarCatalogo, useCatalogo } from "../lib/use-catalogo.ts"
import { PartesDaConta } from "../ui/partes.tsx"
import { categoriaLembrada, lembrarCategoria } from "../lib/agilizar.ts"

const ICONES: Record<string, React.ReactNode> = {
  Mercado: <ShoppingCartIcon />,
  Gasolina: <FuelIcon />,
  Viagem: <PlaneIcon />,
  Casa: <HomeIcon />,
  Lazer: <PartyPopperIcon />,
  Camping: <TentIcon />,
  Empréstimo: <LandmarkIcon />,
  Assinaturas: <RepeatIcon />,
}

/** Bottom sheet "Marcar como paga": valor (pode ser parcial), categoria, data e comprovante opcional. */
export function PagarSheet({
  conta,
  totalDaConta,
  open,
  onOpenChange,
  parceiroComAvisos,
  onPago,
}: {
  conta: ContaComStatus | null
  /** Conta dividida: o total das partes, para mostrar "sua parte de R$ X". */
  totalDaConta?: number
  open: boolean
  onOpenChange: (o: boolean) => void
  parceiroComAvisos: boolean
  onPago: () => void
}) {
  const catalogo = useCatalogo()
  const restante = conta?.restanteCentavos ?? null
  const [valor, setValor] = React.useState<number | null>(restante)
  const [cat, setCat] = React.useState("")
  const [data, setData] = React.useState(diaDe(new Date()))
  const [comprovante, setComprovante] = React.useState<string | null>(null)
  const [novaCat, setNovaCat] = React.useState<string | null>(null)
  const [mais, setMais] = React.useState(false)
  const [erro, setErro] = React.useState<string | null>(null)
  const [enviando, setEnviando] = React.useState(false)

  React.useEffect(() => {
    if (!open) return
    setValor(conta?.restanteCentavos ?? null)
    // A categoria usada da última vez nesta conta já vem marcada.
    setCat(conta ? categoriaLembrada(conta.descricao, catalogo?.categorias ?? []) : "")
    setData(diaDe(new Date()))
    setComprovante(null)
    setMais(false)
    setNovaCat(null)
    setErro(null)
  }, [conta, open])

  if (!conta) return null
  const sobra = restante != null && valor != null ? restante - valor : 0
  const quem = sessaoAtual()?.pessoa ?? "fernando"

  async function adicionarCategoria() {
    const nome = novaCat?.trim()
    if (!nome) return
    try {
      const c = await api<{ id: string }>("/api/categorias", { method: "POST", json: { nome } })
      await recarregarCatalogo()
      setCat(c.id)
      setNovaCat(null)
    } catch (e) {
      capsule.error((e as ErroApi).mensagem)
    }
  }

  async function confirmar() {
    if (!conta || !valor) return
    setEnviando(true)
    setErro(null)
    try {
      await api(`/api/contas/${conta.id}/pagamentos`, { method: "POST", json: { valorCentavos: valor, pagoEm: data, categoriaId: cat || null, comprovanteId: comprovante } })
      lembrarCategoria(conta.descricao, cat || null)
      onOpenChange(false)
      const parcial = restante != null && valor < restante
      capsule.success(parcial ? `${brl(valor)} pagos de ${conta.descricao}` : `${conta.descricao} marcada como paga`, {
        description: parceiroComAvisos ? `${PESSOAS[outra(quem)].nome} recebe um aviso.` : undefined,
      })
      onPago()
    } catch (e) {
      const x = e as ErroApi
      setErro(x.mensagem === "maior que o que falta" ? `O valor passa do que falta (${brl(restante ?? 0)}).` : x.mensagem)
    } finally {
      setEnviando(false)
    }
  }

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="rounded-t-[28px]">
        <DrawerHeader className="text-left">
          <DrawerTitle>Marcar como paga</DrawerTitle>
          <DrawerDescription>
            {conta.descricao} · {PESSOAS[conta.pagador].nome}
            {conta.valorCentavos != null && ` · ${brl(conta.valorCentavos)}`}
            {conta.status === "parcial" && ` · falta ${brl(restante ?? 0)}`}
          </DrawerDescription>
        </DrawerHeader>
        <DrawerBody className="grid gap-6">
          {(conta.repeticao.tipo === "parcelada" || conta.divisao.tipo !== "nenhuma" || totalDaConta) && conta.valorCentavos != null && (
            <div className="grid gap-1.5 rounded-2xl bg-muted p-3 text-sm">
              {totalDaConta && (
                <p>
                  Sua parte: <strong className="tabular-nums">{brl(conta.valorCentavos)}</strong>
                  <span className="text-muted-foreground"> · conta de {brl(totalDaConta)}</span>
                </p>
              )}
              {conta.repeticao.tipo === "parcelada" && (
                <p>
                  Parcela {conta.repeticao.atual} de {conta.repeticao.total}: <strong className="tabular-nums">{brl(conta.valorCentavos)}</strong>
                  <span className="text-muted-foreground"> · compra de {brl(conta.valorCentavos * conta.repeticao.total)}</span>
                </p>
              )}
              <PartesDaConta conta={conta} />
            </div>
          )}
          <Field data-invalid={erro ? true : undefined}>
            <FieldLabel htmlFor="valor-pago">Valor pago</FieldLabel>
            <InputCurrency
              id="valor-pago"
              value={valor}
              onValueChange={setValor}
              max={restante ?? undefined}
              aria-invalid={erro ? true : undefined}
              className="[&_input]:h-(--wc-mobile-control-lg) [&_input]:rounded-2xl [&_input]:text-2xl [&_input]:font-semibold [&>span]:text-xl [&>span]:font-semibold"
            />
            {erro ? (
              <FieldError>{erro}</FieldError>
            ) : (
              <FieldDescription aria-live="polite">
                {conta.valorCentavos == null
                  ? "Esta conta ainda não tem valor: o que você pagar vira o valor dela."
                  : sobra > 0
                    ? `Pagamento parcial: ${brl(sobra)} continua pendente.`
                    : "Pagou só uma parte? Mude o valor."}
              </FieldDescription>
            )}
          </Field>

          <FieldSet>
            <FieldLegend variant="label">Categoria <span className="font-normal text-muted-foreground">(opcional)</span></FieldLegend>
            <ToggleGroup type="single" value={cat} onValueChange={setCat} variant="outline" spacing={2} className="grid w-full grid-cols-4 gap-2" aria-label="Categoria do gasto">
              {(catalogo?.categorias ?? []).map((c) => (
                <ToggleGroupItem key={c.id} value={c.id} className="nd-press flex h-auto min-h-16 flex-col gap-1 rounded-2xl px-1 py-2 text-xs data-[state=on]:border-primary">
                  {ICONES[c.nome] ?? <CircleHelpIcon />}
                  <span className="max-w-full truncate">{c.nome}</span>
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            {novaCat === null ? (
              <Button type="button" variant="ghost" size="sm" className="justify-self-start text-brand" onClick={() => setNovaCat("")}>
                <PlusIcon aria-hidden /> Nova categoria
              </Button>
            ) : (
              <div className="flex gap-2">
                <Input aria-label="Nome da nova categoria" autoFocus value={novaCat} onChange={(e) => setNovaCat(e.target.value)} maxLength={40} className="h-(--wc-mobile-control-md) flex-1 rounded-2xl" />
                <Button type="button" variant="soft" shape="pill" className="h-(--wc-mobile-control-md)" onClick={adicionarCategoria}>Adicionar</Button>
              </div>
            )}
          </FieldSet>

          {/* Data e comprovante quase nunca mudam: ficam recolhidos com o resumo à vista. */}
          {!mais ? (
            <button
              type="button"
              onClick={() => setMais(true)}
              aria-expanded={false}
              className="flex min-h-11 items-center gap-2 rounded-2xl text-left text-sm text-muted-foreground outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-ring"
            >
              <CalendarIcon aria-hidden className="size-4" />
              <span className="flex-1">{data === diaDe(new Date()) ? "Pago hoje" : `Pago em ${data.split("-").reverse().join("/")}`} · sem comprovante</span>
              <span className="font-medium text-brand">Mudar</span>
              <ChevronDownIcon aria-hidden className="size-4 text-brand" />
            </button>
          ) : (
            <>
              <Field>
                <FieldLabel htmlFor="data-pago">Data do pagamento</FieldLabel>
                <Input id="data-pago" type="date" value={data} onChange={(e) => setData(e.target.value)} className="h-(--wc-mobile-control-md) rounded-2xl" />
              </Field>

              <Field>
                <FieldLabel optional="opcional">Comprovante</FieldLabel>
                <FileUpload
                  accept="image/jpeg,image/png,image/webp,image/heic"
                  maxSize={5 * 1024 * 1024}
                  maxFiles={1}
                  multiple={false}
                  hint="Foto do comprovante, até 5 MB."
                  upload={async (file) => {
                    const f = new FormData()
                    f.append("arquivo", file)
                    const { id } = await api<{ id: string }>("/api/comprovantes", { method: "POST", body: f })
                    setComprovante(id)
                  }}
                  onFilesChange={(fs) => fs.length === 0 && setComprovante(null)}
                />
              </Field>
            </>
          )}
        </DrawerBody>
        <DrawerFooter>
          <Button size="lg" shape="pill" loading={enviando} className="h-(--wc-mobile-control-lg) w-full text-base" disabled={!valor} onClick={confirmar}>
            Confirmar pagamento{valor ? ` de ${brl(valor)}` : ""}
          </Button>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  )
}
