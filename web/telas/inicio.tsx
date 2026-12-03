import * as React from "react"
import { ArrowRightLeftIcon, CalendarCheckIcon, CheckCircle2Icon, ChevronRightIcon, LockIcon, PlusIcon } from "lucide-react"

import { cn } from "@/lib/utils"
import { ActionSheet, ActionSheetAction, ActionSheetContent, ActionSheetTrigger } from "@/components/ui/action-sheet"
import { Button } from "@/components/ui/button"
import { capsule, CapsuleToastHost } from "@/components/ui/capsule-toast"
import { Card } from "@/components/ui/card"
import { NavigationBar } from "@/components/ui/navigation-bar"
import { NotificationBannerHost } from "@/components/ui/notification-banner"
import { NumberTicker } from "@/components/ui/number-ticker"
import { Progress } from "@/components/ui/progress"
import { PullToRefresh } from "@/components/ui/pull-to-refresh"
import { SegmentedBar } from "@/components/ui/segmented-bar"
import { brl, mesAnterior, nomeDoMes } from "../../shared/dinheiro.ts"
import { PESSOAS, type ContaComStatus, type ResumoMes } from "../../shared/tipos.ts"
import { apontadaPor, mesAtual, ordenarAPagar, prazoDe, textoPrazo } from "../lib/agilizar.ts"
import { api, ErroApi } from "../lib/api.ts"
import { pagarRapido, podePagarRapido } from "../lib/pagar-rapido.ts"
import { sessaoAtual } from "../lib/sessao.ts"
import { useCatalogo } from "../lib/use-catalogo.ts"
import { esquecerMeses, useMes } from "../lib/use-mes.ts"
import { EsqueletoCartoes, ErroCarregar } from "../ui/estados.tsx"
import { AppTabBar, BotaoPagar, Link, MonthSwitcher, nomeMes, PersonAvatar, Screen } from "../ui/shell.tsx"
import { PagarSheet } from "./pagar-sheet.tsx"

const BRL = { style: "currency", currency: "BRL" } as const
const MAX_LISTA = 5

/** Mês anterior ainda aberto com fixas/parcelas para levar: um toque para fechar (sem precisar lembrar). */
function LembreteFechar({ mes, onFechado }: { mes: string; onFechado: () => void }) {
  const anterior = mesAnterior(mes)
  const [ant, setAnt] = React.useState<ResumoMes | null>(null)
  React.useEffect(() => {
    if (mes !== mesAtual()) return setAnt(null)
    api<ResumoMes>(`/api/meses/${anterior}`).then(setAnt, () => setAnt(null))
  }, [mes, anterior])
  if (!ant || ant.fechado) return null
  const levar = ant.contas.filter((c) => c.repeticao.tipo === "fixa" || (c.repeticao.tipo === "parcelada" && c.repeticao.atual < c.repeticao.total)).length
  if (!levar) return null

  async function fechar() {
    try {
      const r = await api<{ copiadas: number }>(`/api/meses/${anterior}/fechar`, { method: "POST" })
      esquecerMeses()
      capsule.success(`${nomeMes(anterior)} fechado`, { description: r.copiadas ? `${r.copiadas === 1 ? "1 conta veio" : `${r.copiadas} contas vieram`} para ${nomeDoMes(mes)}.` : undefined })
      setAnt(null)
      onFechado()
    } catch (e) {
      capsule.error((e as ErroApi).mensagem)
    }
  }

  return (
    <Card variant="flat" className="gap-3 rounded-[28px] p-4">
      <div className="flex items-start gap-3">
        <CalendarCheckIcon aria-hidden className="mt-0.5 size-5 shrink-0 text-brand" />
        <p className="text-sm">
          <strong>{nomeMes(anterior)} ainda está aberto.</strong>{" "}
          <span className="text-muted-foreground">Feche para trazer {levar === 1 ? "1 conta fixa ou parcela" : `${levar} contas fixas e parcelas`} para {nomeDoMes(mes)}.</span>
        </p>
      </div>
      <ActionSheet>
        <ActionSheetTrigger asChild>
          <Button variant="soft" shape="pill" className="w-full">Fechar {nomeDoMes(anterior)}</Button>
        </ActionSheetTrigger>
        <ActionSheetContent title={`Fechar ${nomeDoMes(anterior)}?`} description="Copia as contas fixas e avança as parcelas. Depois disso as contas daquele mês ficam só para consulta." cancelLabel="Cancelar">
          <ActionSheetAction onSelect={fechar}>Fechar mês</ActionSheetAction>
        </ActionSheetContent>
      </ActionSheet>
    </Card>
  )
}

function LinhaAPagar({ conta, fechado, onAbrir, onPagar }: { conta: ContaComStatus; fechado: boolean; onAbrir: () => void; onPagar: () => Promise<unknown> }) {
  const prazo = prazoDe(conta)
  const quando = textoPrazo(prazo, conta.vencimentoDia)
  const urgente = prazo?.tipo === "vencida" || prazo?.tipo === "hoje"
  return (
    <li className="flex items-center gap-2 pr-3 shadow-[inset_0_-0.5px_0_var(--wc-border-strong)] last:shadow-none">
      <button
        type="button"
        onClick={onAbrir}
        disabled={fechado}
        className="flex min-h-(--wc-mobile-row) min-w-0 flex-1 items-center gap-3 py-2.5 pl-4 text-left outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-solid focus-visible:outline-ring active:bg-muted"
      >
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="flex items-center gap-1.5 truncate font-medium">
            {conta.particular && <LockIcon aria-label="Particular" className="size-3.5 shrink-0 text-muted-foreground" />}
            <span className="truncate">{conta.descricao}</span>
          </span>
          {(quando || conta.status === "parcial" || apontadaPor(conta, conta.pagador)) && (
            <span className={cn("truncate text-(length:--wc-mobile-text-subhead)", urgente ? "font-medium text-danger" : "text-muted-foreground")}>
              {[quando, conta.status === "parcial" ? "pago em parte" : null, apontadaPor(conta, conta.pagador)].filter(Boolean).join(" · ")}
            </span>
          )}
        </span>
        <span className={cn("shrink-0 tabular-nums", conta.restanteCentavos == null ? "text-muted-foreground" : "font-semibold")}>
          {conta.restanteCentavos == null ? "Sem valor" : brl(conta.restanteCentavos)}
        </span>
      </button>
      {fechado ? null : podePagarRapido(conta) ? (
        <BotaoPagar conta={conta} onPagar={onPagar} />
      ) : (
        <button type="button" onClick={onAbrir} aria-label={`Informar valor de ${conta.descricao}`} className="grid size-11 shrink-0 place-items-center rounded-full text-muted-foreground outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-ring">
          <ChevronRightIcon aria-hidden className="size-5" />
        </button>
      )}
    </li>
  )
}

export function Inicio() {
  const { mes, resumo, erro, irPara, recarregar } = useMes()
  const catalogo = useCatalogo()
  const eu = sessaoAtual()?.pessoa ?? "fernando"
  const [aPagar, setAPagar] = React.useState<ContaComStatus | null>(null)
  const [aberto, setAberto] = React.useState(false)
  const [verTodas, setVerTodas] = React.useState(false)
  const t = resumo?.totais
  const minhas = (resumo?.contas ?? []).filter((c) => c.pagador === eu)
  const pendentes = ordenarAPagar(minhas.filter((c) => c.status !== "pago"))
  const falta = pendentes.reduce((n, c) => n + (c.restanteCentavos ?? 0), 0)
  const vencidas = pendentes.filter((c) => prazoDe(c)?.tipo === "vencida").length
  const mostrar = verTodas ? pendentes : pendentes.slice(0, MAX_LISTA)
  const mesNome = nomeDoMes(mes)
  const fechado = !!resumo?.fechado

  return (
    <Screen>
      <NavigationBar
        title="Início"
        large
        trailing={
          <Link to="/ajustes" aria-label={`${PESSOAS[eu].sigla}: ajustes de ${PESSOAS[eu].nome}`} className="nd-press grid size-11 place-items-center rounded-full">
            <PersonAvatar pessoa={eu} size="sm" />
          </Link>
        }
      >
        <MonthSwitcher mes={mes} onChange={irPara} className="-mx-2" />
      </NavigationBar>

      <PullToRefresh onRefresh={recarregar}>
        <div className="grid grid-cols-1 gap-4 px-4">
          {erro && !resumo && <ErroCarregar erro={erro} onTentar={recarregar} />}
          {!resumo || !t ? (
            !erro && <EsqueletoCartoes />
          ) : (
            <>
              <LembreteFechar mes={mes} onFechado={recarregar} />

              {/* O que importa primeiro: o que EU ainda tenho para pagar, com pagar em um toque. */}
              <section aria-labelledby="pra-pagar" className="overflow-hidden rounded-[28px] bg-card shadow-wc">
                <div className="flex items-end justify-between gap-3 px-5 pt-5 pb-3">
                  <div className="grid gap-0.5">
                    <h2 id="pra-pagar" className="text-sm font-medium text-muted-foreground">
                      {pendentes.length ? `Falta você pagar em ${mesNome}` : `Suas contas de ${mesNome}`}
                    </h2>
                    {pendentes.length ? (
                      <NumberTicker value={falta / 100} decimals={2} format={BRL} duration={500} className="text-3xl font-semibold tracking-tight" />
                    ) : (
                      <p className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
                        {minhas.length ? <><CheckCircle2Icon aria-hidden className="size-6 text-success" /> Tudo pago</> : "Nada lançado"}
                      </p>
                    )}
                  </div>
                  {vencidas > 0 && <p className="shrink-0 rounded-full bg-danger-soft px-2.5 py-1 text-xs font-semibold text-danger">{vencidas === 1 ? "1 vencida" : `${vencidas} vencidas`}</p>}
                </div>
                {pendentes.length > 0 ? (
                  <ul className="border-t border-border/60">
                    {mostrar.map((c) => (
                      <LinhaAPagar
                        key={c.id}
                        conta={c}
                        fechado={fechado}
                        onAbrir={() => { setAPagar(c); setAberto(true) }}
                        onPagar={() => pagarRapido(c, catalogo, recarregar)}
                      />
                    ))}
                  </ul>
                ) : (
                  !minhas.length && !fechado && (
                    <div className="px-5 pb-5">
                      <Button asChild shape="pill" className="w-full">
                        <Link to={`/nova?mes=${mes}`}><PlusIcon aria-hidden /> Lançar uma conta</Link>
                      </Button>
                    </div>
                  )
                )}
                {pendentes.length > MAX_LISTA && (
                  <button type="button" onClick={() => setVerTodas(!verTodas)} className="min-h-11 w-full border-t border-border/60 text-sm font-medium text-brand outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-solid focus-visible:outline-ring">
                    {verTodas ? "Mostrar menos" : `Ver todas (${pendentes.length})`}
                  </button>
                )}
              </section>

              {/* Casal: um cartão só com total, progresso e divisão. */}
              <Card variant="elevated" className="gap-3 rounded-[28px] p-5">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="text-sm font-medium text-muted-foreground">Casal em {mesNome}</p>
                  <NumberTicker data-testid="total" value={t.total / 100} decimals={2} format={BRL} duration={700} className="text-xl font-semibold tabular-nums" />
                </div>
                <Progress value={t.total ? (t.pago / t.total) * 100 : 0} tone="success" aria-label={`Pago ${brl(t.pago)} de ${brl(t.total)}`} />
                <p className="text-sm text-muted-foreground tabular-nums">Pago {brl(t.pago)} · falta {brl(t.falta)}</p>
                {t.total > 0 && (
                  <SegmentedBar
                    label="Divisão do total entre Fernando e Fernanda"
                    segments={[
                      { label: "Fernando", value: t.fernando, color: 1 },
                      { label: "Fernanda", value: t.fernanda, color: 2 },
                    ]}
                    valueFormatter={(v) => brl(v)}
                    showValue
                  />
                )}
              </Card>

              {resumo.acerto && (
                <Card variant="elevated" className="gap-3 rounded-[28px] p-5">
                  <div className="flex items-center gap-3">
                    <span className="flex -space-x-2">
                      <PersonAvatar pessoa={resumo.acerto.de} size="sm" />
                      <PersonAvatar pessoa={resumo.acerto.para} size="sm" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <h2 className="font-semibold">Acerto do mês{resumo.acertadoCentavos > 0 ? " · diferença" : ""}</h2>
                      <p className="text-sm text-muted-foreground">
                        {PESSOAS[resumo.acerto.de].nome} deve para {PESSOAS[resumo.acerto.para].nome} <span className="sr-only">{brl(resumo.acerto.valorCentavos)}</span>
                      </p>
                    </div>
                    <p aria-hidden className="text-xl font-semibold tabular-nums">{brl(resumo.acerto.valorCentavos)}</p>
                  </div>
                  <Button asChild variant="soft" shape="pill" className="w-full">
                    <Link to={`/resumo?mes=${mes}#acerto`}>
                      <ArrowRightLeftIcon aria-hidden /> Ver acerto
                    </Link>
                  </Button>
                </Card>
              )}

              {resumo.particulares.total > 0 && (
                <Link to={`/contas?mes=${mes}&ver=particular`} className="nd-press flex min-h-(--wc-mobile-row) items-center gap-3 rounded-[28px] bg-card px-5 py-3 shadow-wc outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-ring">
                  <LockIcon aria-hidden className="size-5 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 flex-1">
                    <h2 className="font-semibold">Suas particulares</h2>
                    <span className="block text-sm text-muted-foreground tabular-nums">Pago {brl(resumo.particulares.pago)} · falta {brl(resumo.particulares.falta)}</span>
                  </span>
                  <span className="font-semibold tabular-nums">{brl(resumo.particulares.total)}</span>
                  <ChevronRightIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                </Link>
              )}
            </>
          )}
        </div>
      </PullToRefresh>
      <PagarSheet conta={aPagar} open={aberto} onOpenChange={setAberto} parceiroComAvisos={!!resumo?.parceiroComAvisos} onPago={recarregar} />
      <CapsuleToastHost />
      <NotificationBannerHost />
      <AppTabBar ativa="inicio" mes={mes} />
    </Screen>
  )
}
