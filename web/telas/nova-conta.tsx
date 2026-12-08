import * as React from "react"
import { HistoryIcon, LockIcon, Undo2Icon, XIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { capsule, CapsuleToastHost } from "@/components/ui/capsule-toast"
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { InputCurrency } from "@/components/ui/input-currency"
import { ListGroup, ListRow } from "@/components/ui/list-group"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { NavigationBar } from "@/components/ui/navigation-bar"
import { QuantityStepper } from "@/components/ui/quantity-stepper"
import { SegmentedBar } from "@/components/ui/segmented-bar"
import { SelectList } from "@/components/ui/select-list"
import { Slider } from "@/components/ui/slider"
import { Switch } from "@/components/ui/switch"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { brl, dividir as dividirValor, diaDe, mesAnterior, mesDe, valorDaParcela } from "../../shared/dinheiro.ts"
import { outra, PESSOAS, type Conta, type ContaComStatus, type Divisao, type NovaConta as Nova, type Pessoa, type Repeticao } from "../../shared/tipos.ts"
import { api, ErroApi } from "../lib/api.ts"
import { navegar, useLocal } from "../lib/navegacao.ts"
import { sessaoAtual } from "../lib/sessao.ts"
import { recarregarCatalogo, useCatalogo } from "../lib/use-catalogo.ts"
import { sugestoesDeContas, type Sugestao } from "../lib/agilizar.ts"
import { marcarNaoPaga } from "../lib/pagar-rapido.ts"
import { ESCOLHA, Link, MonthSwitcher, PersonDot, Screen } from "../ui/shell.tsx"

type TipoDivisao = "50_50" | "percentual" | "valor"
const NOVA_ORIGEM = "__nova__"

export function NovaConta() {
  const { params } = useLocal()
  const mesQ = params.get("mes")
  const editarId = params.get("editar")
  const catalogo = useCatalogo()

  const [mes, setMes] = React.useState(mesQ ?? mesDe(new Date()))
  const [valor, setValor] = React.useState<number | null>(null)
  const [descricao, setDescricao] = React.useState("")
  const [quem, setQuem] = React.useState<Pessoa>(sessaoAtual()?.pessoa ?? "fernando")
  const [origem, setOrigem] = React.useState<string>("")
  const [novaOrigem, setNovaOrigem] = React.useState("")
  const [vencimento, setVencimento] = React.useState("")
  const [repetir, setRepetir] = React.useState<Repeticao["tipo"]>("avulsa")
  const [parcela, setParcela] = React.useState(1)
  const [parcelas, setParcelas] = React.useState(10)
  // Dividir é opt-in: por padrão a conta é toda de quem paga (eu).
  const [dividirSel, setDividir] = React.useState(false)
  // Particular vem da aba de onde a conta foi criada (Contas → Particular), não de uma chave aqui.
  const [particular, setParticular] = React.useState(params.get("particular") === "1")
  const [tipoDivisao, setTipoDivisao] = React.useState<TipoDivisao>("50_50")
  const [valorEhTotal, setValorEhTotal] = React.useState(true)
  const [jaPaga, setJaPaga] = React.useState(false)
  // Editar: parte de conta dividida não troca de dono nem divide de novo; conta antiga dividida ainda pode ajustar a divisão.
  const [travada, setTravada] = React.useState(false)
  // Conta de quem estava pagando quando abri a edição (para avisar que o outro será notificado).
  const [donoAntes, setDonoAntes] = React.useState<Pessoa | null>(null)
  const [dividirEditavel, setDividirEditavel] = React.useState(!editarId)
  const [pagoEm, setPagoEm] = React.useState(diaDe(new Date()))
  const [pct, setPct] = React.useState(50)
  const [parteFernando, setParteFernando] = React.useState<number | null>(null)
  const [erro, setErro] = React.useState<{ campo?: string; mensagem: string } | null>(null)
  const [salvando, setSalvando] = React.useState(false)
  // Contas recentes (este mês e o anterior) para repetir com um toque.
  const [recentes, setRecentes] = React.useState<{ todas: ContaComStatus[]; doMes: ContaComStatus[] }>({ todas: [], doMes: [] })
  const [modelo, setModelo] = React.useState<string | null>(null)
  // Editar: o que já foi pago nesta conta (para poder voltar a "não paga").
  const [pago, setPago] = React.useState<{ centavos: number; em: string; pagador: Pessoa } | null>(null)
  const [desfazendo, setDesfazendo] = React.useState(false)

  React.useEffect(() => {
    if (editarId) return
    const carregar = (m: string) => api<{ contas: ContaComStatus[] }>(`/api/meses/${m}`).then((r) => r.contas, () => [] as ContaComStatus[])
    Promise.all([carregar(mes), carregar(mesAnterior(mes))]).then(([doMes, ant]) => setRecentes({ todas: [...doMes, ...ant], doMes }))
  }, [editarId, mes])

  // Edição: carrega a conta do mês e preenche.
  React.useEffect(() => {
    if (!editarId || !mesQ) return
    api<{ contas: Conta[] }>(`/api/meses/${mesQ}`).then((r) => {
      const c = r.contas.find((x) => x.id === editarId)
      if (!c) return
      setMes(c.mes)
      setValor(c.valorCentavos)
      setValorEhTotal(false) // o que está salvo é o valor de cada parcela
      setTravada(!!c.grupoId)
      setDividirEditavel(c.divisao.tipo !== "nenhuma")
      setDescricao(c.descricao)
      setPago(c.pagamentos.length ? { centavos: c.pagamentos.reduce((n, p) => n + p.valorCentavos, 0), em: c.pagamentos[c.pagamentos.length - 1].pagoEm, pagador: c.pagador } : null)
      setParticular(c.particular)
      setQuem(c.pagador)
      setDonoAntes(c.pagador)
      setOrigem(c.origemId ?? "")
      setVencimento(c.vencimentoDia ? String(c.vencimentoDia) : "")
      setRepetir(c.repeticao.tipo)
      if (c.repeticao.tipo === "parcelada") {
        setParcela(c.repeticao.atual)
        setParcelas(c.repeticao.total)
      }
      setDividir(c.divisao.tipo !== "nenhuma")
      if (c.divisao.tipo !== "nenhuma") setTipoDivisao(c.divisao.tipo)
      if (c.divisao.tipo === "percentual") setPct(c.divisao.fernandoPct)
      if (c.divisao.tipo === "valor") setParteFernando(c.divisao.fernandoCentavos)
    }, () => {})
  }, [editarId, mesQ])

  const eu: Pessoa = sessaoAtual()?.pessoa ?? "fernando"
  // Particular: só minha, nunca dividida.
  const dividir = dividirSel && !particular
  const divisao: Divisao = !dividir ? { tipo: "nenhuma" }
    : tipoDivisao === "percentual" ? { tipo: "percentual", fernandoPct: pct }
    : tipoDivisao === "valor" ? { tipo: "valor", fernandoCentavos: parteFernando ?? 0 }
    : { tipo: "50_50" }
  const parcelada = repetir === "parcelada"
  // Parcelada: por padrão o valor digitado é o total da compra e o app divide pelas parcelas.
  const valorMes = valor && parcelada && valorEhTotal ? valorDaParcela(valor, parcelas) : valor
  const v = valorMes ?? 0
  const parceiro = PESSOAS[outra(eu)].nome
  // Conta dividida: cada um paga a sua parte, então quem cria fica com o centavo que sobra.
  const pagadorFinal: Pessoa = particular || (dividir && dividirEditavel && !editarId) ? eu : quem
  let partes = { fernando: 0, fernanda: 0 }
  try {
    partes = dividirValor(v, divisao, pagadorFinal)
  } catch {
    partes = { fernando: Math.min(parteFernando ?? 0, v), fernanda: Math.max(0, v - (parteFernando ?? 0)) }
  }

  // O que eu posso marcar como pago agora: só a minha parte (cada um paga no próprio login).
  const meuValor = dividir && dividirEditavel ? (eu === "fernando" ? partes.fernando : partes.fernanda) : pagadorFinal === eu ? v : 0

  const sugestoes = editarId ? [] : sugestoesDeContas(recentes.todas, eu, recentes.doMes, modelo && descricao === modelo ? "" : descricao).filter((s) => s.particular === particular).slice(0, 6)

  function usar(s: Sugestao) {
    setModelo(s.descricao)
    setDescricao(s.descricao)
    setValor(s.valorCentavos)
    setValorEhTotal(true)
    setOrigem(s.origemId ?? "")
    setVencimento(s.vencimentoDia ? String(s.vencimentoDia) : "")
    setRepetir("avulsa")
    const d = s.divisao
    setDividir(d.tipo !== "nenhuma")
    if (d.tipo !== "nenhuma") setTipoDivisao(d.tipo)
    if (d.tipo === "percentual") setPct(d.fernandoPct)
    if (d.tipo === "valor") setParteFernando(d.fernandoCentavos)
    if (d.tipo === "nenhuma") setQuem(eu)
  }

  async function salvar(e: React.FormEvent) {
    e.preventDefault()
    setErro(null)
    setSalvando(true)
    try {
      let origemId: string | null = origem || null
      if (origem === NOVA_ORIGEM) {
        const nome = novaOrigem.trim()
        if (!nome) throw new ErroApi(422, "Dê um nome para a nova origem.", "origemId")
        origemId = (await api<{ id: string }>("/api/origens", { method: "POST", json: { nome } })).id
        void recarregarCatalogo()
      }
      const repeticao: Repeticao = repetir === "parcelada" ? { tipo: "parcelada", atual: parcela, total: parcelas } : { tipo: repetir }
      const corpo: Nova = { mes, descricao: descricao.trim(), valorCentavos: valorMes, pagador: pagadorFinal, particular, origemId, vencimentoDia: vencimento ? Number(vencimento) : null, repeticao, divisao }
      const salva = await api<{ id: string }>(editarId ? `/api/contas/${editarId}` : "/api/contas", { method: editarId ? "PATCH" : "POST", json: corpo })
      if (!editarId && jaPaga && meuValor > 0) {
        try {
          await api(`/api/contas/${salva.id}/pagamentos`, { method: "POST", json: { valorCentavos: meuValor, pagoEm, categoriaId: null, comprovanteId: null } })
          capsule.success("Conta salva e marcada como paga")
        } catch {
          capsule.error("Conta salva, mas o pagamento não foi registrado", { description: "Abra a conta e toque em Pagar." })
        }
      } else {
        capsule.success(editarId ? "Conta atualizada" : "Conta salva")
      }
      navegar(`/contas?mes=${mes}`, { substituir: true })
    } catch (x) {
      const e = x as ErroApi
      setErro({ campo: e.campo, mensagem: e.mensagem })
    } finally {
      setSalvando(false)
    }
  }

  const erroDe = (campo: string) => (erro?.campo === campo ? erro.mensagem : null)

  return (
    <Screen withTabBar={false}>
      <NavigationBar
        title={editarId ? "Editar conta" : "Nova conta"}
        leading={
          <Button asChild variant="ghost" size="sm" className="text-brand">
            <Link to={`/contas?mes=${mes}`}><XIcon aria-hidden /> Cancelar</Link>
          </Button>
        }
      />
      <form className="grid grid-cols-1 gap-6 px-4 pt-4" onSubmit={salvar} noValidate>
        <Field className="justify-items-center text-center" data-invalid={erroDe("valorCentavos") ? true : undefined}>
          <FieldLabel htmlFor="valor" className="text-muted-foreground">Valor</FieldLabel>
          <div className="flex items-baseline justify-center gap-1">
            <span aria-hidden className="text-2xl font-semibold text-muted-foreground">R$</span>
            <InputCurrency id="valor" prefix="" value={valor} onValueChange={setValor} className="[&_input]:h-16 [&_input]:min-w-[3ch] [&_input]:border-0 [&_input]:bg-transparent [&_input]:!px-0 [&_input]:text-5xl [&_input]:font-semibold [&_input]:tracking-tight [&_input]:shadow-none [&_input]:[field-sizing:content] [&>span]:hidden" />
          </div>
          {erroDe("valorCentavos") && <FieldError>{erroDe("valorCentavos")}</FieldError>}
          {!valor && <p className="text-sm text-muted-foreground">Sem valor ainda? Deixe zerado e informe ao pagar.</p>}
          {parcelada && (
            <div className="grid w-full justify-items-center gap-2 pt-2">
              <ToggleGroup type="single" variant="outline" spacing={2} value={valorEhTotal ? "total" : "parcela"} onValueChange={(x) => x && setValorEhTotal(x === "total")} aria-label="O valor digitado é" className="w-full">
                <ToggleGroupItem value="total" className={ESCOLHA}>Total da compra</ToggleGroupItem>
                <ToggleGroupItem value="parcela" className={ESCOLHA}>Valor da parcela</ToggleGroupItem>
              </ToggleGroup>
              {v > 0 && (
                <p aria-live="polite" className="text-sm text-muted-foreground">
                  {parcelas}x de <strong className="text-foreground tabular-nums">{brl(v)}</strong>
                  {!valorEhTotal && ` · compra de ${brl(v * parcelas)}`}
                </p>
              )}
            </div>
          )}
        </Field>

        <Field data-invalid={erroDe("descricao") ? true : undefined}>
          <FieldLabel htmlFor="descricao">Descrição</FieldLabel>
          <Input id="descricao" value={descricao} onChange={(e) => setDescricao(e.target.value)} maxLength={80} placeholder="Ex.: Nubank, gasolina, mercado" aria-invalid={erroDe("descricao") ? true : undefined} className="h-(--wc-mobile-control-md) rounded-2xl" />
          {erroDe("descricao") && <FieldError>{erroDe("descricao")}</FieldError>}
          {sugestoes.length > 0 && descricao !== modelo && (
            <div className="grid gap-2 pt-1">
              <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground"><HistoryIcon aria-hidden className="size-3.5" /> Repetir uma conta recente</p>
              <ul className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
                {sugestoes.map((x) => (
                  <li key={x.descricao} className="shrink-0">
                    <button
                      type="button"
                      onClick={() => usar(x)}
                      className="nd-press flex min-h-11 items-center gap-1.5 rounded-full border border-border bg-card px-3.5 text-sm outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-ring"
                    >
                      <span className="font-medium">{x.descricao}</span>
                      {x.valorCentavos != null && <span className="text-muted-foreground tabular-nums">{brl(x.valorCentavos)}</span>}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Field>

        {particular ? (
          <p className="flex items-start gap-2 rounded-2xl bg-muted p-3 text-sm text-muted-foreground">
            <LockIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
            <span><strong className="font-semibold text-foreground">Conta particular.</strong> Só você vê e paga. {parceiro} não vê e ela fica fora das contas do casal.</span>
          </p>
        ) : travada ? (
          donoAntes && donoAntes !== eu && (
            <p className="rounded-2xl bg-muted p-3 text-sm text-muted-foreground">
              Parte de {parceiro} numa conta dividida. Você pode ajustar; {parceiro} recebe um aviso e continua sendo quem paga.
            </p>
          )
        ) : (
          <div className="grid gap-3">
            {!dividir && <Field>
              <FieldLabel id="quem-label">Quem paga</FieldLabel>
              <ToggleGroup type="single" variant="outline" spacing={2} value={quem} onValueChange={(x) => x && setQuem(x as Pessoa)} aria-labelledby="quem-label" className="w-full">
                <ToggleGroupItem value={eu} className={ESCOLHA}><PersonDot pessoa={eu} /> {PESSOAS[eu].nome}</ToggleGroupItem>
                <ToggleGroupItem value={outra(eu)} className={ESCOLHA}><PersonDot pessoa={outra(eu)} /> {parceiro}</ToggleGroupItem>
              </ToggleGroup>
              {quem !== eu && <FieldDescription>{editarId ? `Fica na lista de ${parceiro}. ${parceiro} recebe um aviso do que você mudar.` : `Vai para a lista de ${parceiro}, com o seu nome.`}</FieldDescription>}
            </Field>}
            {dividirEditavel && !particular && <ListGroup className="[&_ul]:shadow-wc" footer={erroDe("divisao") ?? (dividir ? (editarId ? "Entra no acerto do mês." : `Cada um paga a sua parte, no próprio celular. A parte de ${parceiro} vai para a lista de ${parceiro}.`) : `Fica toda com ${quem === eu ? "você" : parceiro}.`)}>
              <ListRow title={<label htmlFor="dividir">Dividir com {parceiro}</label>} accessory={<Switch id="dividir" size="lg" icons checked={dividir} onCheckedChange={setDividir} />} />
              {dividir && (
                <li className="grid gap-4 px-4 py-4">
                  <ToggleGroup type="single" variant="segmented" value={tipoDivisao} onValueChange={(x) => x && setTipoDivisao(x as TipoDivisao)} aria-label="Como dividir" className="w-full">
                    <ToggleGroupItem value="50_50" className="flex-1">50/50</ToggleGroupItem>
                    <ToggleGroupItem value="percentual" className="flex-1">Proporcional</ToggleGroupItem>
                    <ToggleGroupItem value="valor" className="flex-1">Valor</ToggleGroupItem>
                  </ToggleGroup>
                  {tipoDivisao === "percentual" && (
                    <Slider aria-label="Parte do Fernando em %" value={[pct]} onValueChange={([x]) => setPct(x)} min={0} max={100} step={5} showValue formatValue={(x) => `Fernando ${x}%`} />
                  )}
                  {tipoDivisao === "valor" && (
                    <Field>
                      <FieldLabel htmlFor="parte-f">Parte do Fernando</FieldLabel>
                      <InputCurrency id="parte-f" value={parteFernando} onValueChange={setParteFernando} max={v} className="h-(--wc-mobile-control-md) rounded-2xl" />
                    </Field>
                  )}
                  {v > 0 && <SegmentedBar
                    label="Parte de cada um"
                    segments={[
                      { label: "Fernando", value: partes.fernando, color: 1 },
                      { label: "Fernanda", value: partes.fernanda, color: 2 },
                    ]}
                    valueFormatter={(x) => brl(x)}
                    showValue
                  />}
                </li>
              )}
            </ListGroup>}
          </div>
        )}

        <ListGroup title="Detalhes" className="[&_ul]:shadow-wc">
          <SelectList
            title="Onde"
            mode="menu"
            placeholder="Nenhum"
            value={origem}
            onValueChange={setOrigem}
            options={[{ value: "", label: "Nenhum" }, ...(catalogo?.origens ?? []).map((o) => ({ value: o.id, label: o.nome })), { value: NOVA_ORIGEM, label: "+ Nova" }]}
          />
          {origem === NOVA_ORIGEM && (
            <li className="px-4 py-3">
              <Input aria-label="Nome da nova origem" autoFocus value={novaOrigem} onChange={(e) => setNovaOrigem(e.target.value)} maxLength={40} placeholder="Ex.: Inter" className="h-(--wc-mobile-control-md) rounded-2xl" />
            </li>
          )}
          <ListRow title="Mês" accessory={<MonthSwitcher mes={mes} onChange={setMes} className="gap-0" />} />
          <ListRow
            title={<label htmlFor="venc">Vence no dia</label>}
            accessory={
              <NativeSelect id="venc" value={vencimento} onChange={(e) => setVencimento(e.target.value)} className="w-32">
                <NativeSelectOption value="">Sem dia</NativeSelectOption>
                {Array.from({ length: 31 }, (_, d) => (
                  <NativeSelectOption key={d} value={d + 1}>Dia {d + 1}</NativeSelectOption>
                ))}
              </NativeSelect>
            }
          />
          <SelectList
            title="Repetir"
            mode="inline"
            value={repetir}
            onValueChange={(x) => setRepetir(x as Repeticao["tipo"])}
            options={[
              { value: "avulsa", label: "Só este mês" },
              { value: "fixa", label: "Fixa mensal" },
              { value: "parcelada", label: "Parcelada", description: "Avança a parcela ao fechar o mês" },
            ]}
          />
          {repetir === "parcelada" && (
            <>
              <ListRow title="Parcela atual" accessory={<QuantityStepper label="Parcela atual" value={parcela} onValueChange={setParcela} min={1} max={parcelas} size="sm" />} />
              <ListRow title="Total de parcelas" accessory={<QuantityStepper label="Total de parcelas" value={parcelas} onValueChange={setParcelas} min={parcela} max={99} size="sm" />} />
            </>
          )}
        </ListGroup>

        {!editarId && (
          <ListGroup
            title="Pagamento"
            className="[&_ul]:shadow-wc"
            footer={
              meuValor > 0
                ? jaPaga
                  ? particular ? `Registra o pagamento de ${brl(meuValor)}.` : `Registra o pagamento de ${brl(meuValor)}${dividir ? " da sua parte" : ""} e avisa ${parceiro} quando os avisos estiverem ligados.`
                  : dividir ? "Já pagou a sua parte? Marque aqui." : "Já pagou? Marque aqui e a conta já nasce como paga."
                : v <= 0 ? "Informe o valor para poder marcar como paga."
                : dividir ? "Você não tem parte nesta conta."
                : `Só ${PESSOAS[quem].nome} pode marcar esta conta como paga.`
            }
          >
            <ListRow title={<label htmlFor="ja-paga">{dividir ? "Já paguei a minha parte" : "Já está paga"}</label>} accessory={<Switch id="ja-paga" size="lg" icons checked={jaPaga && meuValor > 0} onCheckedChange={setJaPaga} disabled={meuValor <= 0} />} />
            {jaPaga && meuValor > 0 && (
              <ListRow
                title={<label htmlFor="pago-em">Pago em</label>}
                accessory={<Input id="pago-em" type="date" value={pagoEm} onChange={(e) => setPagoEm(e.target.value)} className="h-(--wc-mobile-control-md) w-44 rounded-2xl" />}
              />
            )}
          </ListGroup>
        )}

        {editarId && pago && (
          <ListGroup
            title="Pagamento"
            className="[&_ul]:shadow-wc"
            footer={pago.pagador === eu ? "Pagou por engano? Volte a conta para não paga." : `Só ${PESSOAS[pago.pagador].nome} pode desfazer o pagamento.`}
          >
            <ListRow
              title={`Paga · ${brl(pago.centavos)}`}
              subtitle={`em ${pago.em.split("-").reverse().join("/")}`}
              accessory={pago.pagador === eu ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  shape="pill"
                  loading={desfazendo}
                  className="h-(--wc-mobile-control-md)"
                  aria-label="Marcar como não paga"
                  onClick={async () => {
                    setDesfazendo(true)
                    if (await marcarNaoPaga({ id: editarId, descricao }, () => {})) setPago(null)
                    setDesfazendo(false)
                  }}
                >
                  <Undo2Icon aria-hidden /> Desfazer
                </Button>
              ) : undefined}
            />
          </ListGroup>
        )}

        {erro && !["valorCentavos", "descricao", "divisao"].includes(erro.campo ?? "") && (
          <p role="alert" className="text-sm text-destructive">{erro.mensagem}</p>
        )}

        <Button type="submit" size="lg" shape="pill" loading={salvando} className="h-(--wc-mobile-control-lg) w-full text-base" disabled={!descricao.trim()}>
          Salvar conta
        </Button>
      </form>
      <CapsuleToastHost />
    </Screen>
  )
}
