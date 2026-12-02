"use client"

import * as React from "react"

import { cn } from "@/lib/utils"
import {
  ChartFrame,
  ChartLegend,
  ChartTooltip,
  NEUTRAL,
  barPath,
  chartColor,
  fmtCompact,
  fmtFull,
  fmtPercent,
  niceScale,
  num,
  useChartWidth,
  useMounted,
  type ChartRow,
  type ChartSeries,
  type TooltipRow,
  type ValueFormatter,
} from "@/components/ui/chart-core"

export type BarChartType = "grouped" | "stacked" | "percent" | "waterfall"

type Bar = {
  key: string
  x: number
  y: number
  w: number
  h: number
  end: "top" | "bottom" | "right" | "left" | "none"
  fill: string
}

/** Quebra em até 2 linhas por palavra; devolve [texto] se não couber em 2. */
function wrap(text: string, max: number) {
  const lines: string[] = []
  for (const w of text.split(" ")) {
    const last = lines[lines.length - 1]
    if (last != null && (last + " " + w).length <= max) lines[lines.length - 1] = last + " " + w
    else lines.push(w)
  }
  return lines.length <= 2 && lines.every((l) => l.length <= max) ? lines : [text]
}

const GAP = 2 // espaço na cor da superfície entre marcas que se tocam
const CHAR = 6.4 // largura média de um caractere a 11px, para estimar rótulos sem medir o DOM

// WebCode (sem equivalente no shadcn, que usa Recharts): colunas e barras em SVG puro.
// Agrupadas, empilhadas, 100% empilhadas e cascata (DRE), na vertical (colunas) ou horizontal (barras),
// com valores negativos, linha de meta, destaque de um item, rótulo de valor no topo, tooltip,
// teclado (setas) e tabela com os mesmos dados.
function BarChart({
  data,
  index,
  series,
  type = "grouped",
  orientation = "vertical",
  valueFormatter = fmtFull,
  axisFormatter,
  showValues = false,
  goal,
  highlight,
  totals = [],
  lines: lineSeries = [],
  height = 260,
  maxBarSize = 24,
  grid = true,
  legend,
  title,
  description,
  tableToggle,
  className,
  ...props
}: Omit<React.ComponentProps<"figure">, "title"> & {
  data: ChartRow[]
  /** Chave da categoria em cada linha (mês, produto, loja). */
  index: string
  series: ChartSeries[]
  /** `waterfall` usa só a primeira série: cada valor é a variação; `totals` marca as linhas de subtotal. */
  type?: BarChartType
  /** `vertical` = colunas; `horizontal` = barras (melhor para nomes longos e rankings). */
  orientation?: "vertical" | "horizontal"
  /** Valor completo: tooltip, tabela e rótulos. Padrão: número pt-BR. */
  valueFormatter?: ValueFormatter
  /** Ticks do eixo. Padrão: compacto ("12 mil"); em `percent`, %. */
  axisFormatter?: ValueFormatter
  /** Valor no topo da coluna (na ponta da barra). Empilhado mostra o total; agrupado só quando cabe. */
  showValues?: boolean
  goal?: { value: number; label?: string }
  /**
   * Combinado: séries desenhadas como linha sobre as colunas, na MESMA escala (nunca um segundo eixo).
   * Ex.: média móvel, ano anterior, previsto. Só em colunas (vertical), fora do 100% e da cascata.
   */
  lines?: ChartSeries[]
  /** Categoria em foco: ela fica na cor da série e as outras em neutro (uma série só). */
  highlight?: string
  totals?: string[]
  height?: number
  maxBarSize?: number
  grid?: boolean
  /** Padrão: legenda com 2+ séries (e na cascata). */
  legend?: boolean
  title?: React.ReactNode
  description?: React.ReactNode
  tableToggle?: boolean
}) {
  const [ref, width] = useChartWidth<HTMLDivElement>()
  const mounted = useMounted()
  const [active, setActive] = React.useState<number | null>(null)
  const horizontal = orientation === "horizontal"
  const waterfall = type === "waterfall"
  const percent = type === "percent"
  const stacked = type === "stacked" || percent
  const list = waterfall ? series.slice(0, 1) : series
  const cats = data.map((d) => String(d[index] ?? ""))
  const n = data.length
  const k = list.length
  const combo = horizontal || percent || waterfall ? [] : lineSeries
  const lineColor = (s: ChartSeries, j: number) => chartColor(s, k + j)
  const axisFmt = axisFormatter ?? (percent ? fmtPercent : fmtCompact)
  const showLegend = legend ?? (k > 1 || waterfall || combo.length > 0 || (!!goal && !percent))
  const WF = {
    up: "var(--chart-1)",
    down: "var(--chart-2)",
    total: "var(--muted-foreground)",
  }

  // Valores por linha (no 100%, a fração do total da linha).
  const rowTotal = data.map((d) => list.reduce((a, s) => a + Math.abs(num(d[s.key])), 0))
  const val = (r: number, s: ChartSeries) => {
    const v = num(data[r][s.key])
    return percent ? (rowTotal[r] ? v / rowTotal[r] : 0) : v
  }

  // Cascata: início e fim de cada degrau.
  const steps: { from: number; to: number; kind: "up" | "down" | "total" }[] = []
  if (waterfall) {
    let run = 0
    data.forEach((d, i) => {
      if (totals.includes(cats[i])) steps.push({ from: 0, to: run, kind: "total" })
      else {
        const v = num(d[list[0]?.key])
        steps.push({ from: run, to: run + v, kind: v >= 0 ? "up" : "down" })
        run += v
      }
    })
  }

  // Domínio.
  let lo = 0
  let hi = 0
  data.forEach((_, r) => {
    if (waterfall) {
      lo = Math.min(lo, steps[r].from, steps[r].to)
      hi = Math.max(hi, steps[r].from, steps[r].to)
    } else if (stacked) {
      let pos = 0
      let neg = 0
      list.forEach((s) => {
        const v = val(r, s)
        if (v >= 0) pos += v
        else neg += v
      })
      lo = Math.min(lo, neg)
      hi = Math.max(hi, pos)
    } else list.forEach((s) => ((lo = Math.min(lo, val(r, s))), (hi = Math.max(hi, val(r, s)))))
  })
  if (goal && !percent) hi = Math.max(hi, goal.value)
  data.forEach((d) => combo.forEach((s) => ((lo = Math.min(lo, num(d[s.key]))), (hi = Math.max(hi, num(d[s.key]))))))
  const scale = percent ? { min: 0, max: 1, ticks: [0, 0.25, 0.5, 0.75, 1] } : niceScale(lo, hi, horizontal ? 4 : 5)

  // Geometria.
  const labelLen = Math.max(...cats.map((c) => c.length), 1)
  const valueLen = Math.max(...scale.ticks.map((t) => axisFmt(t).length), 1)
  const tipLen = showValues
    ? Math.max(...data.map((_, r) => valueFormatter(stacked ? rowTotal[r] : Math.max(...list.map((s) => val(r, s)))).length))
    : 0
  const band = horizontal ? Math.max(32, k * (12 + GAP) + 16) * (stacked ? 0.8 : 1) : 0
  const H = horizontal ? n * band + 28 : height
  const m = horizontal
    ? {
        top: 4,
        right: showValues ? tipLen * CHAR + 10 : 12,
        bottom: 24,
        left: Math.min(width * 0.42, labelLen * CHAR + 12),
      }
    : {
        top: showValues || goal ? 22 : 10,
        right: goal ? 8 : 4,
        bottom: 26,
        left: valueLen * CHAR + 10,
      }
  const plotW = Math.max(width - m.left - m.right, 10)
  const bandW = horizontal ? band : plotW / Math.max(n, 1)
  // Colunas: rótulo longo quebra em até 2 linhas quando a palavra cabe na faixa; se não couber, pula rótulos.
  const fitChars = Math.max(Math.floor((bandW - 4) / (CHAR * 0.92)), 1)
  const catLines = cats.map((c) => (horizontal || c.length <= fitChars ? [c] : wrap(c, fitChars)))
  const wrapped = catLines.some((l) => l.length > 1)
  if (wrapped) m.bottom = 40
  const plotH = Math.max(H - m.top - m.bottom, 10)
  const pos = (v: number) =>
    horizontal
      ? m.left + ((v - scale.min) / (scale.max - scale.min)) * plotW
      : m.top + plotH - ((v - scale.min) / (scale.max - scale.min)) * plotH
  const zero = pos(0)
  const groupW = bandW * (k > 1 && !stacked ? 0.78 : 0.62)
  const barW =
    stacked || waterfall ? Math.min(maxBarSize * (horizontal ? 0.8 : 1.25), groupW) : Math.min(maxBarSize, (groupW - GAP * (k - 1)) / k)

  const bars: Bar[][] = data.map((_, r) => {
    const c0 = horizontal ? m.top + r * bandW + bandW / 2 : m.left + r * bandW + bandW / 2
    const rect = (a: number, b: number, offset: number, w: number, end: "data" | "none", fill: string, key: string): Bar => {
      const p1 = pos(a)
      const p2 = pos(b)
      const neg = b < a
      const dir = horizontal ? (neg ? "left" : "right") : neg ? "bottom" : "top"
      const lo = Math.min(p1, p2)
      const len = Math.abs(p2 - p1)
      return horizontal
        ? {
            key,
            x: lo,
            y: c0 + offset - w / 2,
            w: len,
            h: w,
            end: end === "data" ? dir : "none",
            fill,
          }
        : {
            key,
            x: c0 + offset - w / 2,
            y: lo,
            w,
            h: len,
            end: end === "data" ? dir : "none",
            fill,
          }
    }
    if (waterfall) {
      const s = steps[r]
      return [rect(s.from, s.to, 0, barW, "data", WF[s.kind], "wf")]
    }
    if (stacked) {
      let posAcc = 0
      let negAcc = 0
      const vals = list.map((s) => val(r, s))
      const lastPos = vals.findLastIndex((v) => v > 0)
      const lastNeg = vals.findLastIndex((v) => v < 0)
      return list.map((s, i) => {
        const v = vals[i]
        const from = v >= 0 ? posAcc : negAcc
        const to = from + v
        if (v >= 0) posAcc = to
        else negAcc = to
        const b = rect(from, to, 0, barW, i === lastPos || i === lastNeg ? "data" : "none", chartColor(s, i), s.key)
        // Espaço de 2px entre os segmentos (encolhe a ponta de cada um).
        if (horizontal) b.w = Math.max(b.w - GAP, 0)
        else if (v >= 0) ((b.y += GAP), (b.h = Math.max(b.h - GAP, 0)))
        else b.h = Math.max(b.h - GAP, 0)
        return b
      })
    }
    const span = k * barW + (k - 1) * GAP
    return list.map((s, i) => {
      const fill = highlight != null && k === 1 && cats[r] !== highlight ? NEUTRAL : chartColor(s, i)
      return rect(0, val(r, s), -span / 2 + barW / 2 + i * (barW + GAP), barW, "data", fill, s.key)
    })
  })

  // Rótulos do eixo de categoria: pula alguns quando não cabem (colunas).
  const lineLen = Math.max(...catLines.map((l) => Math.max(...l.map((x) => x.length))), 1)
  const every = horizontal ? 1 : Math.max(1, Math.ceil((lineLen * CHAR * 0.92 + 4) / bandW))

  // Valores diretos com uma etiqueta por categoria: todos se couberem; senão só o destaque (ou o último),
  // o maior e o menor, para nunca sobrepor (o resto fica no tooltip e na tabela).
  const oneLabel = stacked || waterfall || k === 1
  const labelValue = (r: number) =>
    waterfall
      ? steps[r].kind === "total"
        ? steps[r].to
        : steps[r].to - steps[r].from
      : stacked
        ? list.reduce((a, s) => a + num(data[r][s.key]), 0)
        : num(data[r][list[0]?.key])
  const labelText = (r: number, v: number) => (waterfall && steps[r].kind !== "total" && v > 0 ? "+" : "") + valueFormatter(v)
  const labeled = new Set<number>()
  if (showValues && oneLabel) {
    const lens = data.map((_, r) => labelText(r, labelValue(r)).length * CHAR)
    const room = horizontal ? Infinity : bandW - 4
    if (lens.every((l) => l <= room)) data.forEach((_, r) => labeled.add(r))
    else {
      const vals = data.map((_, r) => labelValue(r))
      const hi = cats.indexOf(highlight ?? "")
      labeled.add(hi >= 0 ? hi : n - 1)
      labeled.add(vals.indexOf(Math.max(...vals)))
      if (Math.min(...vals) < 0) labeled.add(vals.indexOf(Math.min(...vals)))
      if (waterfall) cats.forEach((c, r) => totals.includes(c) && labeled.add(r))
      // Duas etiquetas vizinhas ainda podem colidir: fica a de maior valor absoluto.
      const sorted = [...labeled].sort((a, b) => a - b)
      for (let i = 1; i < sorted.length; i++)
        if ((sorted[i] - sorted[i - 1]) * bandW < (lens[sorted[i]] + lens[sorted[i - 1]]) / 2 + 4)
          labeled.delete(Math.abs(vals[sorted[i]]) >= Math.abs(vals[sorted[i - 1]]) ? sorted[i - 1] : sorted[i])
    }
  }

  // Texto por ponto (tooltip, anúncio, tabela).
  const rowsFor = (r: number): TooltipRow[] => {
    if (waterfall) {
      const s = steps[r]
      return s.kind === "total"
        ? [{ label: "Total", value: valueFormatter(s.to), color: WF.total }]
        : [
            {
              label: "Variação",
              value: (s.to - s.from > 0 ? "+" : "") + valueFormatter(s.to - s.from),
              color: WF[s.kind],
            },
            { label: "Acumulado", value: valueFormatter(s.to) },
          ]
    }
    const rows: TooltipRow[] = list.map((s, i) => ({
      label: s.label,
      value: percent ? fmtPercent(val(r, s)) : valueFormatter(num(data[r][s.key])),
      detail: percent ? valueFormatter(num(data[r][s.key])) : undefined,
      color: chartColor(s, i),
    }))
    if (stacked && k > 1)
      rows.push({
        label: "Total",
        value: valueFormatter(list.reduce((a, s) => a + num(data[r][s.key]), 0)),
      })
    combo.forEach((s, j) => rows.push({ label: s.label, value: valueFormatter(num(data[r][s.key])), color: lineColor(s, j) }))
    return rows
  }
  const announce = (r: number) =>
    `${cats[r]}: ${rowsFor(r)
      .map((t) => `${t.label} ${t.value}${t.detail ? ` (${t.detail})` : ""}`)
      .join(", ")}`

  const table = {
    caption: typeof title === "string" ? title : "Dados do gráfico",
    head: waterfall ? [index, "Variação", "Acumulado"] : [index, ...list.map((s) => s.label), ...(stacked && k > 1 ? ["Total"] : []), ...combo.map((s) => s.label)],
    rows: data.map((d, r) =>
      waterfall
        ? [cats[r], steps[r].kind === "total" ? "—" : valueFormatter(steps[r].to - steps[r].from), valueFormatter(steps[r].to)]
        : [
            cats[r],
            ...list.map((s) => valueFormatter(num(d[s.key])) + (percent ? ` (${fmtPercent(val(r, s))})` : "")),
            ...(stacked && k > 1 ? [valueFormatter(list.reduce((a, s) => a + num(d[s.key]), 0))] : []),
            ...combo.map((s) => valueFormatter(num(d[s.key]))),
          ],
    ),
  }

  const legendItems: {
    label: string
    color: string
    shape?: "square" | "line"
  }[] = waterfall
    ? [
        { label: "Aumento", color: WF.up },
        { label: "Redução", color: WF.down },
        ...(totals.length ? [{ label: "Total", color: WF.total }] : []),
      ]
    : k > 1 || !goal || combo.length
      ? list.map((s, i) => ({ label: s.label, color: chartColor(s, i) }))
      : []
  combo.forEach((s, j) => legendItems.push({ label: s.label, color: lineColor(s, j), shape: "line" }))
  // A meta entra na legenda (nunca disputa espaço com os valores dentro do gráfico).
  if (goal && !percent)
    legendItems.push({
      label: `${goal.label ?? "Meta"} · ${valueFormatter(goal.value)}`,
      color: "var(--foreground)",
      shape: "line",
    })

  // Ponto de ancoragem do tooltip: centro da categoria, na altura da ponta mais alta.
  const tip = (() => {
    if (active == null || !bars[active]) return null
    const bs = bars[active]
    if (horizontal) {
      const end = Math.max(...bs.map((b) => b.x + b.w))
      return {
        x: Math.min(end, m.left + plotW),
        y: m.top + active * bandW + bandW / 2,
      }
    }
    return {
      x: m.left + active * bandW + bandW / 2,
      y: Math.max(m.top + 24, Math.min(...bs.map((b) => b.y)) + 12),
    }
  })()

  const gridTicks = scale.ticks
  const tickEvery = horizontal ? Math.max(1, Math.ceil((valueLen * CHAR + 10) / (plotW / Math.max(gridTicks.length - 1, 1)))) : 1
  const growStyle: React.CSSProperties = {
    transformBox: "view-box",
    transformOrigin: horizontal ? `${zero}px 0` : `0 ${zero}px`,
    transform: mounted ? "none" : horizontal ? "scaleX(0)" : "scaleY(0)",
    transition: "transform var(--wc-motion-duration-slow) var(--wc-motion-ease-out)",
  }

  return (
    <ChartFrame
      data-slot="bar-chart"
      data-type={type}
      data-orientation={orientation}
      title={title}
      description={description}
      legend={showLegend ? <ChartLegend items={legendItems} /> : undefined}
      table={table}
      count={n}
      active={active}
      onActiveChange={setActive}
      announce={announce}
      tableToggle={tableToggle}
      className={className}
      {...props}
    >
      <div ref={ref} className="relative w-full" onPointerLeave={() => setActive(null)}>
        <svg aria-hidden viewBox={`0 0 ${width} ${H}`} width="100%" height={H} className="block overflow-visible">
          {/* Grade e eixo de valor */}
          {gridTicks.map((t, ti) => {
            const p = pos(t)
            return horizontal ? (
              <g key={t}>
                {grid && <line x1={p} x2={p} y1={m.top} y2={m.top + plotH} className="stroke-border" strokeWidth={1} />}
                {ti % tickEvery === 0 && (
                  <text x={p} y={H - 8} textAnchor="middle" className="fill-muted-foreground text-[11px] tabular-nums">
                    {axisFmt(t)}
                  </text>
                )}
              </g>
            ) : (
              <g key={t}>
                {grid && <line x1={m.left} x2={m.left + plotW} y1={p} y2={p} className="stroke-border" strokeWidth={1} />}
                <text x={m.left - 8} y={p} dy="0.32em" textAnchor="end" className="fill-muted-foreground text-[11px] tabular-nums">
                  {axisFmt(t)}
                </text>
              </g>
            )
          })}

          {/* Faixa da categoria ativa */}
          {active != null &&
            (horizontal ? (
              <rect x={0} y={m.top + active * bandW} width={width} height={bandW} rx={4} className="fill-muted opacity-60" />
            ) : (
              <rect x={m.left + active * bandW} y={m.top} width={bandW} height={plotH} rx={4} className="fill-muted opacity-60" />
            ))}

          {/* Conectores da cascata */}
          {waterfall &&
            steps.slice(0, -1).map((s, r) => {
              const p = pos(s.to)
              const a = bars[r][0]
              const b = bars[r + 1][0]
              return horizontal ? (
                <line key={r} x1={p} x2={p} y1={a.y + a.h} y2={b.y} className="stroke-(--wc-border-strong)" strokeWidth={1} />
              ) : (
                <line key={r} x1={a.x + a.w} x2={b.x} y1={p} y2={p} className="stroke-(--wc-border-strong)" strokeWidth={1} />
              )
            })}

          {/* Marcas */}
          <g style={growStyle} className="motion-reduce:transition-none!">
            {bars.flat().map((b, i) => (
              <path key={i} d={barPath(b.x, b.y, b.w, b.h, b.end)} style={{ fill: b.fill }} />
            ))}
          </g>

          {/* Linha de base (zero) */}
          {horizontal ? (
            <line x1={zero} x2={zero} y1={m.top} y2={m.top + plotH} className="stroke-(--wc-border-strong)" strokeWidth={1} />
          ) : (
            <line x1={m.left} x2={m.left + plotW} y1={zero} y2={zero} className="stroke-(--wc-border-strong)" strokeWidth={1} />
          )}

          {/* Meta */}
          {goal && !percent && (
            <g data-slot="bar-chart-goal">
              {horizontal ? (
                <line
                  x1={pos(goal.value)}
                  x2={pos(goal.value)}
                  y1={m.top - 2}
                  y2={m.top + plotH}
                  className="stroke-foreground"
                  strokeWidth={1.5}
                />
              ) : (
                <line
                  x1={m.left - 2}
                  x2={m.left + plotW}
                  y1={pos(goal.value)}
                  y2={pos(goal.value)}
                  className="stroke-foreground"
                  strokeWidth={1.5}
                />
              )}
            </g>
          )}

          {/* Rótulos de categoria */}
          {cats.map((c, r) =>
            horizontal ? (
              <text
                key={r}
                x={m.left - 8}
                y={m.top + r * bandW + bandW / 2}
                dy="0.32em"
                textAnchor="end"
                className={cn("fill-foreground text-xs", c === highlight && "font-semibold")}
              >
                {c.length * CHAR > m.left - 12 ? c.slice(0, Math.floor((m.left - 12) / CHAR) - 1) + "…" : c}
              </text>
            ) : (
              r % every === 0 && (
                <text
                  key={r}
                  x={m.left + r * bandW + bandW / 2}
                  y={H - (wrapped ? 21 : 8)}
                  textAnchor="middle"
                  className={cn("text-[11px]", c === highlight ? "fill-foreground font-semibold" : "fill-muted-foreground")}
                >
                  {catLines[r].length > 1
                    ? catLines[r].map((l, j) => (
                        <tspan key={j} x={m.left + r * bandW + bandW / 2} dy={j ? 13 : 0}>
                          {l}
                        </tspan>
                      ))
                    : c}
                </text>
              )
            ),
          )}

          {/* Valores diretos */}
          {showValues &&
            !percent &&
            bars.map((bs, r) => {
              const items =
                stacked || waterfall
                  ? [
                      {
                        v: waterfall ? steps[r].to - steps[r].from : list.reduce((a, s) => a + num(data[r][s.key]), 0),
                        bs,
                      },
                    ]
                  : list.map((s, i) => ({
                      v: num(data[r][s.key]),
                      bs: [bs[i]],
                    }))
              const fits = oneLabel ? labeled.has(r) : items.every((it) => valueFormatter(it.v).length * CHAR <= barW + GAP + 2)
              if (!fits) return null
              return items.map((it, j) => {
                const label = oneLabel ? labelText(r, labelValue(r)) : valueFormatter(it.v)
                const neg = it.v < 0 && steps[r]?.kind !== "total"
                if (horizontal) {
                  const end = neg ? Math.min(...it.bs.map((b) => b.x)) : Math.max(...it.bs.map((b) => b.x + b.w))
                  const cy = it.bs.length > 1 ? m.top + r * bandW + bandW / 2 : it.bs[0].y + it.bs[0].h / 2
                  return (
                    <text
                      key={`${r}-${j}`}
                      x={end + (neg ? -6 : 6)}
                      y={cy}
                      dy="0.32em"
                      textAnchor={neg ? "end" : "start"}
                      className="fill-foreground text-[11px] font-medium tabular-nums"
                    >
                      {label}
                    </text>
                  )
                }
                const b = it.bs[0]
                const top = Math.min(...it.bs.map((x) => x.y))
                const bottom = Math.max(...it.bs.map((x) => x.y + x.h))
                return (
                  <text
                    key={`${r}-${j}`}
                    x={stacked || waterfall ? m.left + r * bandW + bandW / 2 : b.x + b.w / 2}
                    y={neg ? bottom + 14 : top - 6}
                    textAnchor="middle"
                    className={cn("fill-foreground text-[11px] font-medium tabular-nums", cats[r] === highlight && "font-semibold")}
                  >
                    {label}
                  </text>
                )
              })
            })}

          {/* Combinado: linhas na mesma escala das colunas, ponto com anel na cor da superfície */}
          {combo.map((s, j) => {
            const pts = data.map((d, r) => [m.left + r * bandW + bandW / 2, pos(num(d[s.key]))] as const)
            return (
              <g
                key={s.key}
                data-slot="bar-chart-line"
                style={{ opacity: mounted ? 1 : 0, transition: "opacity var(--wc-motion-duration-slow) var(--wc-motion-ease-out)" }}
                className="motion-reduce:transition-none!"
              >
                <polyline
                  points={pts.map((p) => p.join(",")).join(" ")}
                  fill="none"
                  style={{ stroke: lineColor(s, j) }}
                  strokeWidth={2}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
                {pts.map(([x, y], r) => (
                  <circle key={r} cx={x} cy={y} r={active === r ? 5 : 4} strokeWidth={2} className="stroke-card" style={{ fill: lineColor(s, j) }} />
                ))}
              </g>
            )
          })}

          {/* Alvos de hover (a faixa inteira, maior que a marca) */}
          {cats.map((_, r) =>
            horizontal ? (
              <rect
                key={r}
                x={0}
                y={m.top + r * bandW}
                width={width}
                height={bandW}
                fill="transparent"
                onPointerEnter={() => setActive(r)}
              />
            ) : (
              <rect
                key={r}
                x={m.left + r * bandW}
                y={m.top}
                width={bandW}
                height={plotH}
                fill="transparent"
                onPointerEnter={() => setActive(r)}
              />
            ),
          )}
        </svg>
        {tip && active != null && <ChartTooltip title={cats[active]} rows={rowsFor(active)} x={tip.x} y={tip.y} width={width} />}
      </div>
    </ChartFrame>
  )
}

export { BarChart }
