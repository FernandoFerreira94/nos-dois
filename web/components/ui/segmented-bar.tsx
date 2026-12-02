"use client"

import * as React from "react"

import { cn } from "@/lib/utils"
import { glass, type Material } from "@/lib/glass"
import { chartColor, fmtFull, useMounted, type ChartSeries, type ValueFormatter } from "@/components/ui/chart-core"

// WebCode (sem equivalente no shadcn; "allocation bar" de carteira, orçamento e armazenamento):
// uma barra dividida em fatias proporcionais com legenda em texto (a cor nunca é o único canal).
// `variant="split"` separa as fatias em pílulas com folga (referência de app de cripto), `stacked` é uma
// barra só com cantos arredondados nas pontas. `max` maior que a soma deixa o trilho do que sobra
// ("128 GB": usado × livre). Passar o ponteiro ou o foco numa linha da legenda destaca a fatia e
// apaga as outras. A barra é `role="img"` com o resumo em texto; a legenda é uma lista lida em ordem.
// Abre da esquerda para a direita ao montar (clip-path, sem JS de animação; desligado com movimento reduzido).
// `material="glass"` traz o próprio painel de vidro espesso (widget sobre foto ou papel de parede, ADR 0014): o trilho
// vira `foreground/10` (o `muted` some no vidro) e a fatia destacada engrossa. Dentro de outro vidro, use `solid`.
export type Segment = {
  label: string
  value: number
  /** Cor: índice da paleta de gráfico (1–5) ou qualquer cor CSS/token (`var(--color-success)`). Padrão: ordem. */
  color?: ChartSeries["color"]
  /** Texto extra na legenda (ex.: "0,8456 BTC"). */
  hint?: React.ReactNode
}

const PCT = new Intl.NumberFormat("pt-BR", { style: "percent", maximumFractionDigits: 1 })

function SegmentedBar({
  segments,
  label,
  max,
  variant = "split",
  size = "default",
  legend = "below",
  valueFormatter = fmtFull,
  showValue = false,
  remainderLabel = "Livre",
  material = "solid",
  className,
  ...props
}: React.ComponentProps<"figure"> & {
  segments: Segment[]
  /** Nome do que a barra mede, lido pelo leitor de tela ("Alocação da carteira"). */
  label: string
  /** Total da escala. Padrão: soma das fatias. Maior que a soma mostra o trilho do que sobra. */
  max?: number
  variant?: "split" | "stacked"
  size?: "sm" | "default" | "lg"
  /** `below` (lista sob a barra), `inline` (percentual sob cada fatia, como na referência) ou `none`. */
  legend?: "below" | "inline" | "none"
  valueFormatter?: ValueFormatter
  /** Mostra o valor (além do percentual) na legenda. */
  showValue?: boolean
  remainderLabel?: string
  /** `solid` (sem painel, herda o fundo) ou `glass` (painel de vidro espesso do tema). */
  material?: Material
}) {
  const mounted = useMounted()
  const [active, setActive] = React.useState<number | null>(null)
  const sum = segments.reduce((s, x) => s + Math.max(0, x.value), 0)
  const total = Math.max(max ?? sum, sum) || 1
  const rest = total - sum
  const share = (v: number) => Math.max(0, v) / total
  const summary = `${label}: ${segments.map((s) => `${s.label} ${PCT.format(share(s.value))}`).join(", ")}${rest > 0 ? `, ${remainderLabel.toLowerCase()} ${PCT.format(rest / total)}` : ""}`
  const h = size === "sm" ? "h-1.5" : size === "lg" ? "h-4" : "h-2.5"
  const split = variant === "split"
  const isGlass = material === "glass"
  const track = isGlass ? "bg-foreground/10" : "bg-muted"

  return (
    <figure
      data-slot="segmented-bar"
      data-variant={variant}
      data-material={material}
      className={cn("flex w-full min-w-0 flex-col gap-2.5", isGlass && [glass("thick"), "rounded-3xl p-4 shadow-wc"], className)}
      {...props}
    >
      <div
        role="img"
        aria-label={summary}
        className={cn(
          "flex w-full transition-[clip-path] duration-(--wc-motion-duration-slow) ease-wc-out motion-reduce:transition-none",
          split ? "gap-1" : ["overflow-hidden rounded-full", track],
          h
        )}
        style={{ clipPath: mounted ? "inset(0 0 0 0)" : "inset(0 100% 0 0)" }}
      >
        {segments.map((s, i) =>
          s.value > 0 ? (
            <span
              key={s.label}
              data-slot="segmented-bar-segment"
              data-dim={active !== null && active !== i ? "" : undefined}
              data-active={active === i ? "" : undefined}
              className={cn(
                "h-full min-w-1 transition-[opacity,scale] duration-(--wc-motion-duration-fast) ease-wc-out data-dim:opacity-30 motion-reduce:transition-none",
                split && "data-active:scale-y-140 motion-reduce:data-active:scale-y-100",
                split && "rounded-full"
              )}
              style={{ flexGrow: share(s.value), flexBasis: 0, background: chartColor(s, i) }}
            />
          ) : null
        )}
        {rest > 0 && (
          <span
            data-slot="segmented-bar-rest"
            className={cn("h-full", split && ["rounded-full", track])}
            style={{ flexGrow: rest / total, flexBasis: 0 }}
          />
        )}
      </div>
      {legend === "inline" && (
        <figcaption className="flex w-full gap-1 text-xs text-muted-foreground tabular-nums">
          {segments.map((s) =>
            s.value > 0 ? (
              <span key={s.label} className="min-w-0 truncate" style={{ flexGrow: share(s.value), flexBasis: 0 }}>
                {PCT.format(share(s.value))} {s.label}
              </span>
            ) : null
          )}
          {rest > 0 && <span aria-hidden style={{ flexGrow: rest / total, flexBasis: 0 }} />}
        </figcaption>
      )}
      {legend === "below" && (
        <figcaption>
          <ul className="grid gap-1.5 text-sm">
            {segments.map((s, i) => (
              <li
                key={s.label}
                tabIndex={0}
                onPointerEnter={() => setActive(i)}
                onPointerLeave={() => setActive(null)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(null)}
                className="flex items-center gap-2 rounded-sm outline-offset-2 focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-ring"
              >
                <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ background: chartColor(s, i) }} />
                <span className="min-w-0 flex-1 truncate">
                  {s.label}
                  {s.hint && <span className="ms-1.5 text-muted-foreground">{s.hint}</span>}
                </span>
                {showValue && <span className="text-muted-foreground tabular-nums">{valueFormatter(s.value)}</span>}
                <span className="w-14 text-end font-medium tabular-nums">{PCT.format(share(s.value))}</span>
              </li>
            ))}
            {rest > 0 && (
              <li className="flex items-center gap-2 text-muted-foreground">
                <span aria-hidden className={cn("size-2.5 shrink-0 rounded-full border border-border", track)} />
                <span className="flex-1">{remainderLabel}</span>
                {showValue && <span className="tabular-nums">{valueFormatter(rest)}</span>}
                <span className="w-14 text-end tabular-nums">{PCT.format(rest / total)}</span>
              </li>
            )}
          </ul>
        </figcaption>
      )}
    </figure>
  )
}

export { SegmentedBar }
