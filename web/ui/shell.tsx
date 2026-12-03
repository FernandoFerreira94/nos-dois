import * as React from "react"
import { ChevronLeftIcon, ChevronRightIcon, HomeIcon, ListIcon, PieChartIcon, PlusIcon, SettingsIcon } from "lucide-react"

import { cn } from "@/lib/utils"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { TabBar, TabBarItem } from "@/components/ui/tab-bar"
import { mesAnterior, mesSeguinte, nomeDoMes } from "../../shared/dinheiro.ts"
import { PESSOAS, type ContaComStatus, type Pessoa } from "../../shared/tipos.ts"
import { navegar } from "../lib/navegacao.ts"

/** Item de grupo de escolha (outline) com borda laranja da marca quando selecionado: visível no escuro. */
export const ESCOLHA = "h-(--wc-mobile-control-md) flex-1 rounded-2xl border-2 data-[state=on]:border-brand"

export const COR: Record<Pessoa, string> = { fernando: "var(--chart-1)", fernanda: "var(--chart-2)" }

/** Link interno: navega pela History API (push lateral) e mantém o comportamento de link (abrir em nova aba etc.). */
export function Link({ to, onClick, ...props }: React.ComponentProps<"a"> & { to: string }) {
  return (
    <a
      href={to}
      onClick={(e) => {
        onClick?.(e)
        if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return
        e.preventDefault()
        navegar(to)
      }}
      {...props}
    />
  )
}

/** Cor da pessoa (tokens chart-1/chart-2), sempre com a sigla e o nome por perto: a cor nunca é o único canal. */
export function PersonAvatar({ pessoa, size = "default", className }: { pessoa: Pessoa; size?: "sm" | "default" | "lg" | "xl"; className?: string }) {
  return (
    <Avatar size={size} className={cn("ring-2 ring-offset-0", className)} style={{ "--tw-ring-color": COR[pessoa] } as React.CSSProperties}>
      <AvatarFallback className="font-semibold text-foreground" style={{ background: `color-mix(in oklab, ${COR[pessoa]} 22%, var(--card))` }}>
        {PESSOAS[pessoa].sigla}
      </AvatarFallback>
    </Avatar>
  )
}

export function PersonDot({ pessoa, className }: { pessoa: Pessoa; className?: string }) {
  return <span aria-hidden className={cn("inline-block size-2.5 shrink-0 rounded-full", className)} style={{ background: COR[pessoa] }} />
}

export function StatusBadges({ conta }: { conta: ContaComStatus }) {
  return (
    <span className="flex flex-wrap justify-end gap-1">
      {conta.status === "pago" ? (
        <Badge variant="success" size="sm" dot>Pago</Badge>
      ) : conta.status === "parcial" ? (
        <Badge variant="warning" size="sm" dot>Falta {brlCurto(conta.restanteCentavos ?? 0)}</Badge>
      ) : (
        <Badge variant="warning" size="sm" dot>Pendente</Badge>
      )}
      {conta.divisao.tipo !== "nenhuma" && <Badge variant="soft" size="sm">Dividida</Badge>}
    </span>
  )
}

const brlCurto = (c: number) => (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })

const titulo = (s: string) => s[0].toUpperCase() + s.slice(1)
export const nomeMes = (mes: string) => titulo(nomeDoMes(mes))

/** Seletor de mês: ‹ Dezembro 2026 ›. O nome é anunciado ao trocar. */
export function MonthSwitcher({ mes, onChange, className }: { mes: string; onChange: (m: string) => void; className?: string }) {
  return (
    <div className={cn("flex items-center justify-between gap-2", className)}>
      <Button type="button" variant="ghost" size="icon" shape="pill" aria-label="Mês anterior" onClick={() => onChange(mesAnterior(mes))}>
        <ChevronLeftIcon />
      </Button>
      <p aria-live="polite" className="text-base font-semibold">
        {nomeMes(mes)} <span className="font-normal text-muted-foreground">{mes.slice(0, 4)}</span>
      </p>
      <Button type="button" variant="ghost" size="icon" shape="pill" aria-label="Próximo mês" onClick={() => onChange(mesSeguinte(mes))}>
        <ChevronRightIcon />
      </Button>
    </div>
  )
}

export type Aba = "inicio" | "contas" | "resumo" | "ajustes"

export function AppTabBar({ ativa, mes }: { ativa: Aba; mes?: string }) {
  const q = mes ? `?mes=${mes}` : ""
  const item = (to: string, aba: Aba | null, icon: React.ReactNode, label: string, raised = false) => (
    <TabBarItem asChild active={aba !== null && ativa === aba} raised={raised} icon={icon} label={label}>
      <Link to={to} />
    </TabBarItem>
  )
  return (
    <TabBar fixed minimizeOnScroll aria-label="Navegação principal">
      {item(`/${q}`, "inicio", <HomeIcon />, "Início")}
      {item(`/contas${q}`, "contas", <ListIcon />, "Contas")}
      {item(`/nova${q}`, null, <PlusIcon />, "Nova conta", true)}
      {item(`/resumo${q}`, "resumo", <PieChartIcon />, "Resumo")}
      {item("/ajustes", "ajustes", <SettingsIcon />, "Ajustes")}
    </TabBar>
  )
}

/** Tela do app: fundo do tema, safe areas e espaço para a tab bar flutuante. */
export function Screen({ children, withTabBar = true, className }: { children: React.ReactNode; withTabBar?: boolean; className?: string }) {
  return (
    <div
      className={cn(
        "relative min-h-dvh bg-background text-foreground pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)]",
        withTabBar ? "pb-[calc(env(safe-area-inset-bottom)+7rem)]" : "pb-[calc(env(safe-area-inset-bottom)+1.5rem)]",
        className,
      )}
    >
      {children}
    </div>
  )
}
