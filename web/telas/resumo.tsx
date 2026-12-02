import * as React from "react"
import { CheckCheckIcon } from "lucide-react"

import { ActionSheet, ActionSheetAction, ActionSheetContent, ActionSheetTrigger } from "@/components/ui/action-sheet"
import { BarChart } from "@/components/ui/bar-chart"
import { Button } from "@/components/ui/button"
import { capsule, CapsuleToastHost } from "@/components/ui/capsule-toast"
import { Card } from "@/components/ui/card"
import { CopyButton } from "@/components/ui/copy-button"
import { NavigationBar } from "@/components/ui/navigation-bar"
import { NotificationBannerHost } from "@/components/ui/notification-banner"
import { PullToRefresh } from "@/components/ui/pull-to-refresh"
import { brl, mesAnterior, nomeDoMes } from "../../shared/dinheiro.ts"
import { PESSOAS, type ResumoMes } from "../../shared/tipos.ts"
import { api, ErroApi } from "../lib/api.ts"
import { useCatalogo } from "../lib/use-catalogo.ts"
import { esquecerMeses, useMes } from "../lib/use-mes.ts"
import { EsqueletoCartoes, ErroCarregar } from "../ui/estados.tsx"
import { AppTabBar, MonthSwitcher, nomeMes, PersonAvatar, Screen } from "../ui/shell.tsx"

const reais = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })

export function Resumo() {
  const { mes, resumo, erro, irPara, recarregar } = useMes()
  const catalogo = useCatalogo()
  const anterior = mesAnterior(mes)
  const [resumoAnterior, setResumoAnterior] = React.useState<ResumoMes>()

  const carregarAnterior = React.useCallback(async () => {
    setResumoAnterior(await api<ResumoMes>(`/api/meses/${anterior}`).catch(() => undefined))
  }, [anterior])
  React.useEffect(() => void carregarAnterior(), [carregarAnterior])

  React.useEffect(() => {
    if (resumo && location.hash === "#acerto") document.getElementById("acerto")?.scrollIntoView({ block: "start" })
  }, [resumo])

  const atualizar = () => Promise.all([recarregar(), carregarAnterior()])

  async function marcarAcertado() {
    try {
      const a = await api<{ valorCentavos: number; de: "fernando" | "fernanda"; para: "fernando" | "fernanda" }>(`/api/meses/${mes}/acerto`, { method: "POST" })
      capsule.success("Acerto marcado", { description: `${brl(a.valorCentavos)} de ${PESSOAS[a.de].nome} para ${PESSOAS[a.para].nome}.` })
      await recarregar()
    } catch (e) {
      capsule.error((e as ErroApi).mensagem)
    }
  }

  async function fecharMes() {
    try {
      const r = await api<{ copiadas: number; mesSeguinte: string }>(`/api/meses/${mes}/fechar`, { method: "POST" })
      esquecerMeses()
      capsule.success(`${nomeMes(mes)} fechado`, {
        description: r.copiadas ? `${r.copiadas === 1 ? "1 conta foi" : `${r.copiadas} contas foram`} para ${nomeDoMes(r.mesSeguinte)}.` : "Nenhuma conta fixa ou parcela para levar.",
      })
      await recarregar()
    } catch (e) {
      capsule.error((e as ErroApi).mensagem)
    }
  }

  const t = resumo?.totais
  const tAnt = resumoAnterior?.totais.total ? resumoAnterior.totais : undefined
  const delta = t && tAnt && tAnt.total ? t.total / tAnt.total - 1 : null
  const comparacao = [
    ...(tAnt ? [{ mes: nomeMes(anterior).slice(0, 3), fernando: tAnt.fernando / 100, fernanda: tAnt.fernanda / 100 }] : []),
    ...(t ? [{ mes: nomeMes(mes).slice(0, 3), fernando: t.fernando / 100, fernanda: t.fernanda / 100 }] : []),
  ]
  const acerto = resumo?.acerto
  const pixDeQuemRecebe = acerto ? catalogo?.pix[acerto.para] : null
  const divididas = (resumo?.contas ?? []).filter((c) => c.divisao.tipo !== "nenhuma" && c.pagoCentavos > 0)

  return (
    <Screen>
      <NavigationBar title="Resumo" large>
        <MonthSwitcher mes={mes} onChange={irPara} className="-mx-2" />
      </NavigationBar>
      <PullToRefresh onRefresh={atualizar}>
        <div className="grid grid-cols-1 gap-4 px-4">
          {erro && !resumo && <ErroCarregar erro={erro} onTentar={recarregar} />}
          {!resumo || !t ? (
            !erro && <EsqueletoCartoes />
          ) : (
            <>
              <Card variant="elevated" className="gap-3 rounded-[28px] p-5">
                <h2 className="font-semibold">Pago por categoria</h2>
                {resumo.porCategoria.length ? (
                  <BarChart
                    data={resumo.porCategoria.map((c) => ({ categoria: c.categoria, valor: c.centavos / 100 }))}
                    index="categoria"
                    series={[{ key: "valor", label: "Valor", color: 3 }]}
                    orientation="horizontal"
                    valueFormatter={reais}
                    showValues
                    legend={false}
                    height={Math.max(120, resumo.porCategoria.length * 40)}
                    aria-label={`Pagamentos por categoria em ${nomeDoMes(mes)}`}
                  />
                ) : (
                  <p className="text-sm text-muted-foreground">Nenhum pagamento registrado neste mês.</p>
                )}
              </Card>

              <Card variant="elevated" className="gap-3 rounded-[28px] p-5">
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="font-semibold">{tAnt ? `${nomeMes(anterior)} × ${nomeMes(mes)}` : `Por pessoa em ${nomeDoMes(mes)}`}</h2>
                  {delta !== null && (
                    <p className="text-sm font-medium tabular-nums">
                      {delta >= 0 ? "+" : ""}{(delta * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}% em {nomeDoMes(mes)}
                    </p>
                  )}
                </div>
                <BarChart
                  data={comparacao}
                  index="mes"
                  series={[{ key: "fernando", label: "Fernando", color: 1 }, { key: "fernanda", label: "Fernanda", color: 2 }]}
                  type="stacked"
                  valueFormatter={reais}
                  totals={["fernando", "fernanda"]}
                  height={200}
                  aria-label={tAnt ? `Total por pessoa em ${nomeDoMes(anterior)} e ${nomeDoMes(mes)}` : `Total por pessoa em ${nomeDoMes(mes)}`}
                />
                <p className="text-sm text-muted-foreground">
                  Total {tAnt ? `${brl(tAnt.total)} em ${nomeDoMes(anterior)} e ` : ""}{brl(t.total)} em {nomeDoMes(mes)}.
                </p>
              </Card>

              <Card id="acerto" variant="elevated" className="scroll-mt-24 gap-4 rounded-[28px] p-5">
                <h2 className="font-semibold">Acerto de {nomeDoMes(mes)}</h2>
                {acerto ? (
                  <>
                    <div className="flex items-center gap-3">
                      <span className="flex -space-x-2">
                        <PersonAvatar pessoa={acerto.de} />
                        <PersonAvatar pessoa={acerto.para} />
                      </span>
                      <p className="min-w-0 flex-1 text-sm">
                        <strong>{PESSOAS[acerto.de].nome}</strong> deve para <strong>{PESSOAS[acerto.para].nome}</strong>
                      </p>
                      <p className="text-2xl font-semibold tabular-nums">{brl(acerto.valorCentavos)}</p>
                    </div>
                    {resumo.acertadoCentavos > 0 && (
                      <p className="text-sm text-muted-foreground">Já acertado neste mês: {brl(resumo.acertadoCentavos)}. O valor acima é só a diferença que surgiu depois.</p>
                    )}
                    <ul className="grid gap-1 text-sm text-muted-foreground">
                      {divididas.map((c) => (
                        <li key={c.id}>
                          {c.descricao} ({brl(c.pagoCentavos)} pagos por {PESSOAS[c.pagador].nome}): parte de {c.pagador === "fernando" ? "Fernanda" : "Fernando"} {brl(c.pagador === "fernando" ? c.parteFernanda : c.parteFernando)}.
                        </li>
                      ))}
                    </ul>
                    <div className="grid grid-cols-2 gap-2">
                      {pixDeQuemRecebe ? (
                        <CopyButton value={pixDeQuemRecebe} label="Copiar Pix" copiedLabel="Pix copiado" showLabel variant="outline" shape="pill" />
                      ) : (
                        <p className="self-center text-xs text-muted-foreground">Chave Pix de {PESSOAS[acerto.para].nome} não cadastrada.</p>
                      )}
                      <Button variant="soft" shape="pill" onClick={marcarAcertado}>
                        <CheckCheckIcon aria-hidden /> Marcar acertado
                      </Button>
                    </div>
                  </>
                ) : resumo.acertado ? (
                  <p className="text-sm text-muted-foreground">Acerto feito: {brl(resumo.acertadoCentavos)}. Nada pendente.</p>
                ) : (
                  <p className="text-sm text-muted-foreground">Nenhuma conta dividida paga neste mês.</p>
                )}
              </Card>

              {resumo.fechado ? (
                <p className="text-center text-sm text-muted-foreground">{nomeMes(mes)} está fechado.</p>
              ) : (
                <>
                  <ActionSheet>
                    <ActionSheetTrigger asChild>
                      <Button size="lg" shape="pill" className="h-(--wc-mobile-control-lg) w-full text-base">Fechar {nomeDoMes(mes)}</Button>
                    </ActionSheetTrigger>
                    <ActionSheetContent title={`Fechar ${nomeDoMes(mes)}?`} description="Copia as contas fixas e avança as parcelas para o próximo mês. Depois disso as contas deste mês ficam só para consulta." cancelLabel="Cancelar">
                      <ActionSheetAction onSelect={fecharMes}>Fechar mês</ActionSheetAction>
                    </ActionSheetContent>
                  </ActionSheet>
                  <p className="-mt-2 text-center text-sm text-muted-foreground">Contas fixas e parcelas vão para o próximo mês.</p>
                </>
              )}
            </>
          )}
        </div>
      </PullToRefresh>
      <CapsuleToastHost />
      <NotificationBannerHost />
      <AppTabBar ativa="resumo" mes={mes} />
    </Screen>
  )
}
