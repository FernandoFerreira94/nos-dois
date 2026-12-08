import * as React from "react"
import { CheckIcon, LockIcon, PencilIcon, PlusIcon, Trash2Icon, Undo2Icon } from "lucide-react"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { capsule, CapsuleToastHost } from "@/components/ui/capsule-toast"
import { Card } from "@/components/ui/card"
import { ListGroup } from "@/components/ui/list-group"
import { NavigationBar } from "@/components/ui/navigation-bar"
import { NotificationBannerHost } from "@/components/ui/notification-banner"
import { PullToRefresh } from "@/components/ui/pull-to-refresh"
import { SwipeActions } from "@/components/ui/swipe-actions"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { brl } from "../../shared/dinheiro.ts"
import { outra, PESSOAS, type ContaComStatus, type Pessoa } from "../../shared/tipos.ts"
import { api, ErroApi } from "../lib/api.ts"
import { navegar, useLocal } from "../lib/navegacao.ts"
import { sessaoAtual } from "../lib/sessao.ts"
import { useCatalogo } from "../lib/use-catalogo.ts"
import { useMes } from "../lib/use-mes.ts"
import { EsqueletoCartoes, ErroCarregar } from "../ui/estados.tsx"
import { AppTabBar, BotaoPagar, Link, MonthSwitcher, PersonDot, Screen, StatusBadges } from "../ui/shell.tsx"
import { apontadaPor, ordenarAPagar, prazoDe, textoPrazo } from "../lib/agilizar.ts"
import { marcarNaoPaga, pagarRapido, podePagarRapido } from "../lib/pagar-rapido.ts"
import { PartesDaConta } from "../ui/partes.tsx"
import { PagarSheet } from "./pagar-sheet.tsx"

function ContaRow({ conta, origem, fechado, minha, eu, totalDaConta, onPagar, onPagarRapido, onNaoPaga, onEditar, onExcluir }: {
  conta: ContaComStatus; origem?: string; fechado: boolean; minha: boolean; eu: Pessoa; totalDaConta?: number; onPagar: () => void; onPagarRapido: () => Promise<unknown>; onNaoPaga: () => void; onEditar: () => void; onExcluir: () => void
}) {
  const r = conta.repeticao
  const sub = [
    origem && origem !== conta.descricao ? origem : null,
    conta.status !== "pago" ? textoPrazo(prazoDe(conta), conta.vencimentoDia)?.replace(/^dia/, "vence dia") : null,
    r.tipo === "parcelada" ? `parcela ${r.atual} de ${r.total}` : r.tipo === "fixa" ? "fixa" : null,
    totalDaConta ? `parte de ${brl(totalDaConta)}` : null,
    apontadaPor(conta, eu),
    !minha ? `só ${PESSOAS[conta.pagador].nome} paga` : null,
  ].filter(Boolean).join(" · ")
  // Contas do casal: os dois editam e apagam (o outro recebe aviso). Pagar, só quem paga.
  const aberta = conta.status !== "pago" && !fechado && minha
  // Paga (ou com parte paga) por engano: quem paga volta para "não paga".
  const desfazivel = conta.pagamentos.length > 0 && !fechado && minha
  return (
    <li className="group/row">
      <SwipeActions
        trailing={fechado ? [] : [
          ...(aberta ? [{ label: "Pagar", icon: <CheckIcon />, tone: "success" as const, onAction: onPagar }] : []),
          ...(desfazivel ? [{ label: "Não paga", icon: <Undo2Icon />, tone: "warning" as const, onAction: onNaoPaga }] : []),
          { label: "Editar", icon: <PencilIcon />, tone: "neutral" as const, onAction: onEditar },
          { label: "Excluir", icon: <Trash2Icon />, tone: "danger" as const, destructive: true, onAction: onExcluir },
        ]}
      >
        <div className="flex items-center bg-card">
        <button
          type="button"
          onClick={aberta ? onPagar : undefined}
          className="flex min-w-0 flex-1 items-center gap-3 pl-4 text-left outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-solid focus-visible:outline-ring active:bg-muted"
        >
          <span className="flex min-h-(--wc-mobile-row) min-w-0 flex-1 items-center gap-3 py-2.5 pr-4 shadow-[inset_0_-0.5px_0_var(--wc-border-strong)] group-last/row:shadow-none">
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate font-medium">{conta.descricao}</span>
              {sub && <span className="truncate text-(length:--wc-mobile-text-subhead) text-muted-foreground">{sub}</span>}
              <PartesDaConta conta={conta} className="text-(length:--wc-mobile-text-subhead) text-muted-foreground" />
            </span>
            <span className="grid shrink-0 justify-items-end gap-1">
              <span className={cn("font-semibold tabular-nums", conta.valorCentavos == null && "font-normal text-muted-foreground")}>
                {conta.valorCentavos != null ? brl(conta.valorCentavos) : "Sem valor"}
              </span>
              <StatusBadges conta={conta} />
            </span>
          </span>
          {aberta && <span className="sr-only">. Toque para marcar como paga</span>}
        </button>
        {aberta && podePagarRapido(conta) && <BotaoPagar conta={conta} onPagar={onPagarRapido} className="mr-3" />}
        </div>
      </SwipeActions>
    </li>
  )
}

export function Contas() {
  const { mes, resumo, erro, irPara, recarregar } = useMes()
  const catalogo = useCatalogo()
  const { params } = useLocal()
  const eu: Pessoa = sessaoAtual()?.pessoa ?? "fernando"
  const [filtro, setFiltro] = React.useState<"todos" | "particular" | Pessoa>(params.get("ver") === "particular" ? "particular" : eu)
  const [aPagar, setAPagar] = React.useState<ContaComStatus | null>(null)
  const [aberto, setAberto] = React.useState(false)

  // Link "Vence logo" do Início abre direto o pagamento (?pagar=<id>).
  const pagarId = params.get("pagar")
  React.useEffect(() => {
    const c = pagarId && resumo?.contas.find((x) => x.id === pagarId && x.pagador === eu)
    if (c) {
      setAPagar(c)
      setAberto(true)
      const u = new URL(location.href)
      u.searchParams.delete("pagar")
      history.replaceState(null, "", u.pathname + u.search)
    }
  }, [pagarId, resumo, eu])

  const origens = new Map((catalogo?.origens ?? []).map((o) => [o.id, o.nome]))
  const contas = resumo?.contas ?? []
  // Particulares ficam numa aba própria, sem misturar com as contas do casal.
  const visiveis = filtro === "particular" ? contas.filter((c) => c.particular) : contas.filter((c) => !c.particular && (filtro === "todos" || c.pagador === filtro))
  const pendentes = visiveis.filter((c) => c.status !== "pago")
  const somaRestante = pendentes.reduce((n, c) => n + (c.restanteCentavos ?? 0), 0)
  const somaPaga = visiveis.reduce((n, c) => n + c.pagoCentavos, 0)
  const pessoas = ([eu, outra(eu)] as const).filter((p) => filtro === "todos" || filtro === p || (filtro === "particular" && p === eu))
  // Conta dividida: o total é a soma das partes do mesmo grupo (cada parte é de uma pessoa).
  const grupos = new Map<string, { total: number; n: number }>()
  for (const c of contas) {
    if (!c.grupoId || c.valorCentavos == null) continue
    const g = grupos.get(c.grupoId) ?? { total: 0, n: 0 }
    grupos.set(c.grupoId, { total: g.total + c.valorCentavos, n: g.n + 1 })
  }
  const totalDaConta = (c: ContaComStatus) => {
    const g = c.grupoId ? grupos.get(c.grupoId) : undefined
    return g && g.n > 1 ? g.total : undefined
  }
  const fechado = !!resumo?.fechado

  async function excluir(c: ContaComStatus) {
    try {
      await api(`/api/contas/${c.id}`, { method: "DELETE" })
      await recarregar()
      capsule.show({
        title: `${c.descricao} excluída`,
        action: {
          label: "Desfazer",
          onClick: async () => {
            await api(`/api/contas/${c.id}/restaurar`, { method: "POST" }).catch((e) => capsule.error((e as ErroApi).mensagem))
            await recarregar()
          },
        },
        duration: 6000,
      })
    } catch (e) {
      capsule.error((e as ErroApi).mensagem)
    }
  }

  return (
    <Screen>
      <NavigationBar title="Contas" large>
        <MonthSwitcher mes={mes} onChange={irPara} className="-mx-2" />
        <ToggleGroup type="single" variant="segmented" value={filtro} onValueChange={(v) => v && setFiltro(v as typeof filtro)} className="w-full [&_button]:gap-1 [&_button]:px-1.5" aria-label="Filtrar contas">
          <ToggleGroupItem value={eu} className="flex-1"><PersonDot pessoa={eu} /> Minhas</ToggleGroupItem>
          <ToggleGroupItem value={outra(eu)} className="flex-1"><PersonDot pessoa={outra(eu)} /> {PESSOAS[outra(eu)].nome}</ToggleGroupItem>
          <ToggleGroupItem value="todos" className="flex-1">Todas</ToggleGroupItem>
          <ToggleGroupItem value="particular" className="flex-1">Particular</ToggleGroupItem>
        </ToggleGroup>
      </NavigationBar>

      <PullToRefresh onRefresh={recarregar}>
        <div className="grid grid-cols-1 gap-5 px-4">
          {erro && !resumo && <ErroCarregar erro={erro} onTentar={recarregar} />}
          {!resumo ? (
            !erro && <EsqueletoCartoes />
          ) : contas.length === 0 ? (
            <Card variant="flat" className="items-center gap-3 rounded-[28px] p-8 text-center">
              <p className="font-semibold">Nenhuma conta neste mês</p>
              <p className="text-sm text-muted-foreground">Lance a primeira conta para começar a dividir.</p>
              <Button asChild shape="pill">
                <Link to={`/nova?mes=${mes}`}><PlusIcon aria-hidden /> Adicionar conta</Link>
              </Button>
            </Card>
          ) : (
            <>
              {fechado && <p className="rounded-2xl bg-muted p-3 text-sm text-muted-foreground">Mês fechado: as contas ficam só para consulta.</p>}
              {visiveis.length > 0 && (
                <p className="flex items-baseline justify-between gap-3 px-1 text-sm text-muted-foreground tabular-nums">
                  <span>
                    {pendentes.length ? <>A pagar <strong className="text-base text-foreground">{brl(somaRestante)}</strong> · {pendentes.length === 1 ? "1 conta" : `${pendentes.length} contas`}</> : "Tudo pago"}
                  </span>
                  <span>Pago {brl(somaPaga)}</span>
                </p>
              )}
              {pessoas.map((p) => {
                const daPessoa = visiveis.filter((c) => c.pagador === p)
                // A pagar primeiro (vencidas e mais próximas no topo); pagas no fim.
                const lista = [...ordenarAPagar(daPessoa.filter((c) => c.status !== "pago")), ...daPessoa.filter((c) => c.status === "pago")]
                if (!lista.length) return null
                return (
                  <ListGroup
                    key={p}
                    className="[&_ul]:shadow-wc"
                    // O tipo do title cruza com o atributo HTML `title` (string): ver DESIGN-NOTAS.md.
                    title={(filtro === "particular"
                      ? <span className="inline-flex items-center gap-2"><LockIcon aria-hidden className="size-4" /> Particulares · só você vê</span>
                      : <span className="inline-flex items-center gap-2"><PersonDot pessoa={p} /> {PESSOAS[p].nome}</span>) as unknown as string}
                    footer={`Total ${brl(lista.reduce((n, c) => n + (c.valorCentavos ?? 0), 0))}${fechado ? "" : " · deslize para mais opções"}`}
                  >
                    {lista.map((c) => (
                      <ContaRow
                        key={c.id}
                        conta={c}
                        origem={c.origemId ? origens.get(c.origemId) : undefined}
                        fechado={fechado}
                        minha={c.pagador === eu}
                        eu={eu}
                        totalDaConta={totalDaConta(c)}
                        onPagar={() => { setAPagar(c); setAberto(true) }}
                        onPagarRapido={() => pagarRapido(c, catalogo, recarregar)}
                        onNaoPaga={() => void marcarNaoPaga(c, recarregar)}
                        onEditar={() => navegar(`/nova?mes=${mes}&editar=${c.id}`)}
                        onExcluir={() => void excluir(c)}
                      />
                    ))}
                  </ListGroup>
                )
              })}
              {visiveis.length === 0 && (
                <Card variant="flat" className="items-center gap-1 rounded-[28px] p-8 text-center">
                  {filtro === "particular" ? (
                    <>
                      <p className="font-semibold">Nenhuma conta particular neste mês</p>
                      <p className="text-sm text-muted-foreground">Só você vê e elas ficam fora das contas do casal.</p>
                      <Button asChild shape="pill" className="mt-3">
                        <Link to={`/nova?mes=${mes}&particular=1`}><PlusIcon aria-hidden /> Adicionar particular</Link>
                      </Button>
                    </>
                  ) : (
                    <>
                      <p className="font-semibold">{filtro === eu ? "Você não tem contas neste mês" : `${PESSOAS[filtro === "todos" ? outra(eu) : filtro].nome} não tem contas neste mês`}</p>
                      <p className="text-sm text-muted-foreground">As contas divididas aparecem uma para cada um, com a parte de cada um.</p>
                    </>
                  )}
                </Card>
              )}
            </>
          )}
        </div>
      </PullToRefresh>
      <PagarSheet conta={aPagar} totalDaConta={aPagar ? totalDaConta(aPagar) : undefined} open={aberto} onOpenChange={setAberto} parceiroComAvisos={!!resumo?.parceiroComAvisos} onPago={recarregar} />
      <CapsuleToastHost />
      <NotificationBannerHost />
      <AppTabBar ativa="contas" mes={mes} particular={filtro === "particular"} />
    </Screen>
  )
}

