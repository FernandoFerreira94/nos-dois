"use client"

import * as React from "react"
import { TableIcon, ChartColumnIcon } from "lucide-react"

import { cn } from "@/lib/utils"

// WebCode: peças comuns dos gráficos em SVG puro (BarChart, LineChart, DonutChart), sem Recharts.
// Regras do skill dataviz + ADR 0007: cor da série em ordem fixa (chart-1..5, nunca cicla), texto
// sempre em token de texto (nunca na cor da série), legenda com 2+ séries, tabela sempre no DOM
// (o SVG é aria-hidden) e leitura por teclado com setas anunciando o ponto ativo.

export type ChartRow = Record<string, string | number | null | undefined>

export type ChartSeries = {
  key: string
  label: string
  /** Posição na paleta (1 a 5) ou qualquer cor CSS. Padrão: a ordem da lista. */
  color?: 1 | 2 | 3 | 4 | 5 | (string & {})
}

export type ValueFormatter = (value: number) => string

export const FULL = new Intl.NumberFormat("pt-BR", {
  maximumFractionDigits: 2,
})
export const COMPACT = new Intl.NumberFormat("pt-BR", {
  notation: "compact",
  maximumFractionDigits: 2,
})
export const PERCENT = new Intl.NumberFormat("pt-BR", {
  style: "percent",
  maximumFractionDigits: 1,
})
export const fmtFull: ValueFormatter = (v) => FULL.format(v)
export const fmtCompact: ValueFormatter = (v) => COMPACT.format(v)
export const fmtPercent: ValueFormatter = (v) => PERCENT.format(v)

/** Cor neutra para o que não é a história (itens fora do destaque, "Outros", totais). */
export const NEUTRAL = "color-mix(in oklab, var(--muted-foreground) 45%, transparent)"

export function chartColor(s: Pick<ChartSeries, "color"> | undefined, i: number) {
  const c = s?.color ?? Math.min(i + 1, 5)
  return typeof c === "number" ? `var(--chart-${c})` : c
}

export function num(v: unknown) {
  return typeof v === "number" && Number.isFinite(v) ? v : 0
}

/** Escala "redonda" (1, 2, 2,5, 5 × 10ⁿ) cobrindo [min, max]; inclui o zero salvo `includeZero=false` (dispersão). */
export function niceScale(min: number, max: number, count = 5, includeZero = true) {
  const lo = includeZero ? Math.min(0, min) : min
  const hi = includeZero ? Math.max(0, max) : max
  const span = hi - lo || 1
  const raw = span / count
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = ([1, 2, 2.5, 5, 10].find((m) => m * mag >= raw) ?? 10) * mag
  const start = Math.floor(lo / step) * step
  const end = Math.ceil(hi / step) * step
  const ticks: number[] = []
  for (let t = start; t <= end + step / 2; t += step) ticks.push(Math.round(t / step) * step)
  return { min: start, max: end, ticks }
}

/** Largura do contêiner (ResizeObserver). Começa com `fallback` para o HTML estático não ficar vazio. */
export function useChartWidth<T extends HTMLElement>(fallback = 600) {
  const ref = React.useRef<T>(null)
  const [width, setWidth] = React.useState(fallback)
  React.useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    setWidth(el.clientWidth || fallback)
    const ro = new ResizeObserver(([e]) => setWidth(Math.round(e.contentRect.width) || fallback))
    ro.observe(el)
    return () => ro.disconnect()
  }, [fallback])
  return [ref, width] as const
}

/** true depois do primeiro frame: as marcas crescem da linha de base uma vez (CSS, some com movimento reduzido). */
export function useMounted() {
  const [m, setM] = React.useState(false)
  React.useEffect(() => {
    const id = requestAnimationFrame(() => setM(true))
    return () => cancelAnimationFrame(id)
  }, [])
  return m
}

/** Retângulo com 4px de raio só na ponta do dado; a base fica reta. */
export function barPath(x: number, y: number, w: number, h: number, end: "top" | "bottom" | "right" | "left" | "none", radius = 4) {
  if (w <= 0 || h <= 0) return ""
  const r =
    end === "none" ? 0 : Math.min(radius, (end === "top" || end === "bottom" ? w : h) / 2, end === "top" || end === "bottom" ? h : w)
  const [tl, tr, br, bl] =
    end === "top"
      ? [r, r, 0, 0]
      : end === "bottom"
        ? [0, 0, r, r]
        : end === "right"
          ? [0, r, r, 0]
          : end === "left"
            ? [r, 0, 0, r]
            : [0, 0, 0, 0]
  return [
    `M${x + tl},${y}`,
    `H${x + w - tr}`,
    tr ? `Q${x + w},${y} ${x + w},${y + tr}` : "",
    `V${y + h - br}`,
    br ? `Q${x + w},${y + h} ${x + w - br},${y + h}` : "",
    `H${x + bl}`,
    bl ? `Q${x},${y + h} ${x},${y + h - bl}` : "",
    `V${y + tl}`,
    tl ? `Q${x},${y} ${x + tl},${y}` : "",
    "Z",
  ].join("")
}

export function ChartLegend({
  items,
  className,
}: {
  items: { label: string; color: string; shape?: "square" | "line" }[]
  className?: string
}) {
  return (
    <ul data-slot="chart-legend" className={cn("flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground", className)}>
      {items.map((it) => (
        <li key={it.label} className="flex items-center gap-1.5">
          <span
            aria-hidden
            className={cn("shrink-0", it.shape === "line" ? "h-0.5 w-3 rounded-full" : "size-2.5 rounded-[3px]")}
            style={{ background: it.color }}
          />
          {it.label}
        </li>
      ))}
    </ul>
  )
}

export type TooltipRow = {
  label: string
  value: string
  color?: string
  detail?: string
}

/** Caixa do tooltip posicionada em px dentro do plot; vira para o outro lado perto da borda. */
export function ChartTooltip({ title, rows, x, y, width }: { title: string; rows: TooltipRow[]; x: number; y: number; width: number }) {
  const flip = x > width * 0.6
  return (
    <div
      aria-hidden
      data-slot="chart-tooltip"
      className="pointer-events-none absolute z-10 min-w-36 rounded-md border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-wc-md"
      style={{
        left: x,
        top: y,
        transform: `translate(${flip ? "calc(-100% - 12px)" : "12px"}, -50%)`,
      }}
    >
      <p className="mb-1 font-medium">{title}</p>
      <ul className="space-y-0.5">
        {rows.map((r) => (
          <li key={r.label} className="flex items-center gap-2">
            {r.color && <span aria-hidden className="size-2 shrink-0 rounded-[2px]" style={{ background: r.color }} />}
            <span className="text-muted-foreground">{r.label}</span>
            <span className="ms-auto ps-3 font-medium tabular-nums">
              {r.value}
              {r.detail && <span className="ms-1 font-normal text-muted-foreground">{r.detail}</span>}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/**
 * Moldura comum: cabeçalho (título, descrição, legenda, botão Ver tabela), região focável que
 * percorre os pontos com as setas e anuncia cada um, e a tabela com os mesmos dados.
 * A tabela fica sempre no DOM: escondida visualmente até o usuário pedir.
 */
export function ChartFrame({
  title,
  description,
  legend,
  table,
  count,
  active,
  onActiveChange,
  announce,
  tableToggle = true,
  gridColumns,
  className,
  children,
  ...props
}: Omit<React.ComponentProps<"figure">, "title"> & {
  title?: React.ReactNode
  description?: React.ReactNode
  legend?: React.ReactNode
  table: { head: string[]; rows: (string | number)[][]; caption: string }
  /** Número de pontos navegáveis pelo teclado. */
  count: number
  active: number | null
  onActiveChange: (i: number | null) => void
  /** Texto do ponto ativo (anunciado e usado no nome da região). */
  announce: (i: number) => string
  tableToggle?: boolean
  /** Grade (mapa de calor): ↑/↓ andam uma linha inteira. */
  gridColumns?: number
}) {
  const [showTable, setShowTable] = React.useState(false)
  const id = React.useId()
  const label = typeof title === "string" ? title : table.caption

  function onKeyDown(e: React.KeyboardEvent) {
    const next = { ArrowRight: 1, ArrowDown: gridColumns ?? 1, ArrowLeft: -1, ArrowUp: -(gridColumns ?? 1) }[e.key]
    if (next != null) {
      e.preventDefault()
      onActiveChange(active == null ? (next > 0 ? 0 : count - 1) : (active + next + count) % count)
    } else if (e.key === "Home" || e.key === "End") {
      e.preventDefault()
      onActiveChange(e.key === "Home" ? 0 : count - 1)
    } else if (e.key === "Escape") onActiveChange(null)
  }

  return (
    <figure
      data-slot="chart"
      aria-labelledby={title ? `${id}-title` : undefined}
      className={cn("flex w-full min-w-0 flex-col gap-3", className)}
      {...props}
    >
      {(title || description || legend || tableToggle) && (
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 flex-1 space-y-1">
            {title && (
              <p id={`${id}-title`} className="text-sm font-semibold">
                {title}
              </p>
            )}
            {description && <p className="text-xs text-muted-foreground">{description}</p>}
            {legend}
          </div>
          {tableToggle && (
            <button
              type="button"
              aria-pressed={showTable}
              onClick={() => setShowTable((v) => !v)}
              className="inline-flex h-(--wc-density-control-sm) shrink-0 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-muted-foreground transition-colors duration-(--wc-motion-duration-fast) hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-solid"
            >
              {showTable ? <ChartColumnIcon aria-hidden className="size-3.5" /> : <TableIcon aria-hidden className="size-3.5" />}
              {showTable ? "Ver gráfico" : "Ver tabela"}
            </button>
          )}
        </div>
      )}
      <div
        role="group"
        aria-roledescription="gráfico"
        aria-label={`${label}. Use as setas para percorrer os pontos.`}
        aria-describedby={`${id}-live`}
        tabIndex={showTable ? -1 : 0}
        hidden={showTable}
        onKeyDown={onKeyDown}
        onBlur={() => onActiveChange(null)}
        className="relative rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-solid"
      >
        {children}
      </div>
      <p id={`${id}-live`} aria-live="polite" className="sr-only">
        {active != null ? announce(active) : ""}
      </p>
      <div
        {...(showTable
          ? {
              role: "region",
              "aria-label": `Tabela: ${label}`,
              tabIndex: 0,
              className: "overflow-x-auto rounded-md focus-visible:outline-2 focus-visible:outline-solid",
            }
          : { className: "sr-only" })}
      >
        <table data-slot="chart-table" className="w-full text-sm">
          <caption className="sr-only">{table.caption}</caption>
          <thead>
            <tr className="border-b">
              {table.head.map((h, i) => (
                <th key={h + i} scope="col" className={cn("h-(--wc-density-row) px-2 font-medium text-muted-foreground", i ? "text-right" : "text-left")}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {table.rows.map((r, ri) => (
              <tr key={ri} className="border-b last:border-0">
                {r.map((c, ci) =>
                  ci === 0 ? (
                    <th key={ci} scope="row" className="h-(--wc-density-row) px-2 text-left font-normal">
                      {c}
                    </th>
                  ) : (
                    <td key={ci} className="h-(--wc-density-row) px-2 text-right tabular-nums">
                      {c}
                    </td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  )
}
