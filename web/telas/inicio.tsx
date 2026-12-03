import { ArrowRightLeftIcon, LockIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { ListGroup, ListRow } from "@/components/ui/list-group"
import { NavigationBar } from "@/components/ui/navigation-bar"
import { NotificationBannerHost } from "@/components/ui/notification-banner"
import { NumberTicker } from "@/components/ui/number-ticker"
import { Progress } from "@/components/ui/progress"
import { PullToRefresh } from "@/components/ui/pull-to-refresh"
import { SegmentedBar } from "@/components/ui/segmented-bar"
import { brl, nomeDoMes } from "../../shared/dinheiro.ts"
import { PESSOAS } from "../../shared/tipos.ts"
import { sessaoAtual } from "../lib/sessao.ts"
import { useMes } from "../lib/use-mes.ts"
import { EsqueletoCartoes, ErroCarregar } from "../ui/estados.tsx"
import { AppTabBar, Link, MonthSwitcher, PersonAvatar, PersonDot, Screen } from "../ui/shell.tsx"

const BRL = { style: "currency", currency: "BRL" } as const

export function Inicio() {
  const { mes, resumo, erro, irPara, recarregar } = useMes()
  const eu = sessaoAtual()?.pessoa ?? "fernando"
  const t = resumo?.totais
  const vence = (resumo?.contas ?? []).filter((c) => c.pagador === eu && c.status !== "pago" && c.vencimentoDia).sort((a, b) => a.vencimentoDia! - b.vencimentoDia!)
  const mesNome = nomeDoMes(mes)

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
              <Card variant="elevated" className="gap-4 rounded-[28px] p-5">
                <div className="grid gap-1">
                  <p className="text-sm font-medium text-muted-foreground">Total do casal em {mesNome}</p>
                  <NumberTicker data-testid="total" value={t.total / 100} decimals={2} format={BRL} duration={700} className="text-4xl font-semibold tracking-tight" />
                </div>
                <Progress value={t.total ? (t.pago / t.total) * 100 : 0} tone="success" size="lg" aria-label={`Pago ${brl(t.pago)} de ${brl(t.total)}`} />
                <dl className="grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <dt className="text-muted-foreground">Pago</dt>
                    <dd className="text-base font-semibold tabular-nums">
                      <span className="sr-only">Pago {brl(t.pago)}</span>
                      <NumberTicker aria-hidden value={t.pago / 100} decimals={2} format={BRL} duration={700} />
                    </dd>
                  </div>
                  <div className="text-right">
                    <dt className="text-muted-foreground">Falta</dt>
                    <dd className="text-base font-semibold tabular-nums">
                      <NumberTicker value={t.falta / 100} decimals={2} format={BRL} duration={700} />
                    </dd>
                  </div>
                </dl>
              </Card>

              <Card variant="elevated" className="gap-3 rounded-[28px] p-5">
                <h2 className="font-semibold">Fernando × Fernanda</h2>
                <SegmentedBar
                  label="Divisão do total entre Fernando e Fernanda"
                  size="lg"
                  segments={[
                    { label: "Fernando", value: t.fernando, color: 1 },
                    { label: "Fernanda", value: t.fernanda, color: 2 },
                  ]}
                  valueFormatter={(v) => brl(v)}
                  showValue
                />
              </Card>

              {resumo.acerto ? (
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
              ) : (
                <Card variant="flat" className="rounded-[28px] p-5 text-sm text-muted-foreground">
                  {resumo.acertado ? `Acerto de ${mesNome} feito (${brl(resumo.acertadoCentavos)}).` : `Nenhuma conta dividida paga em ${mesNome} ainda. Sem acerto por enquanto.`}
                </Card>
              )}

              {resumo.particulares.total > 0 && (
                <Card variant="elevated" className="gap-2 rounded-[28px] p-5">
                  <div className="flex items-center gap-3">
                    <LockIcon aria-hidden className="size-5 text-muted-foreground" />
                    <div className="min-w-0 flex-1">
                      <h2 className="font-semibold">Suas particulares</h2>
                      <p className="text-sm text-muted-foreground">Só você vê. Fora do total do casal.</p>
                    </div>
                    <p className="text-xl font-semibold tabular-nums">{brl(resumo.particulares.total)}</p>
                  </div>
                  <p className="text-sm text-muted-foreground">Pago {brl(resumo.particulares.pago)} · falta {brl(resumo.particulares.falta)}</p>
                  <Button asChild variant="soft" shape="pill" className="w-full">
                    <Link to={`/contas?mes=${mes}&ver=particular`}>Ver particulares</Link>
                  </Button>
                </Card>
              )}

              <ListGroup title="Vence logo" footer={vence.length ? undefined : "Nada seu com vencimento marcado neste mês."} className="[&_ul]:shadow-wc">
                {vence.map((c) => (
                  <ListRow
                    key={c.id}
                    asChild
                    icon={<PersonDot pessoa={c.pagador} />}
                    title={c.descricao}
                    subtitle={`${c.particular ? "Particular" : PESSOAS[c.pagador].nome} · dia ${c.vencimentoDia}`}
                    detail={<span className="font-medium text-foreground tabular-nums">{brl(c.restanteCentavos ?? c.valorCentavos ?? 0)}</span>}
                    accessory="chevron"
                  >
                    <Link to={`/contas?mes=${mes}&pagar=${c.id}`} />
                  </ListRow>
                ))}
              </ListGroup>
            </>
          )}
        </div>
      </PullToRefresh>
      <NotificationBannerHost />
      <AppTabBar ativa="inicio" mes={mes} />
    </Screen>
  )
}
