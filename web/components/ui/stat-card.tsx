import * as React from "react"
import { ArrowDownRightIcon, ArrowUpRightIcon, MinusIcon } from "lucide-react"

import { cn } from "@/lib/utils"
import { Skeleton } from "@/components/ui/skeleton"

const PCT = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1, signDisplay: "exceptZero" })

/** Linha de tendência em SVG puro, sem eixos. Decorativa: o resumo vai em texto. */
function Sparkline({
  data,
  className,
  area = true,
  ...props
}: Omit<React.ComponentProps<"svg">, "children"> & { data: number[]; area?: boolean }) {
  if (data.length < 2) return null
  const min = Math.min(...data)
  const span = Math.max(...data) - min || 1
  const pts = data.map((v, i) => `${((i / (data.length - 1)) * 100).toFixed(2)},${(30 - ((v - min) / span) * 28).toFixed(2)}`)
  return (
    <svg
      aria-hidden
      data-slot="sparkline"
      viewBox="0 0 100 32"
      preserveAspectRatio="none"
      className={cn("h-10 w-full overflow-visible text-chart-1", className)}
      {...props}
    >
      {area && <polygon points={`0,32 ${pts.join(" ")} 100,32`} className="fill-current opacity-10" />}
      <polyline
        points={pts.join(" ")}
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  )
}

// WebCode (sem equivalente no shadcn): card de KPI. Valor grande com tabular-nums, variação com seta +
// sinal + cor pelo significado (`goodWhen="down"` para custo, churn, prazo), período de comparação
// sempre visível, sparkline decorativa e o card inteiro como link para a lista que compõe o número.
function StatCard({
  label,
  value,
  exactValue,
  delta,
  goodWhen = "up",
  period = "vs. período anterior",
  trend,
  href,
  loading = false,
  icon,
  variant = "default",
  className,
  ...props
}: Omit<React.ComponentProps<"div">, "children"> & {
  label: string
  /** Valor exibido, já formatado ("R$ 48,2 mil"). */
  value: string
  /** Valor exato quando o exibido é abreviado ("R$ 48.213,90"): vai no title e no texto acessível. */
  exactValue?: string
  /** Variação em % (12.5 = +12,5%). */
  delta?: number
  goodWhen?: "up" | "down"
  period?: string
  trend?: number[]
  /** Torna o card inteiro clicável (link para o detalhe). */
  href?: string
  loading?: boolean
  /** Ícone no canto, em bolha suave da marca (identifica o KPI de longe). */
  icon?: React.ReactNode
  /** `compact`: uma linha (rótulo à esquerda, valor e variação à direita) para grades densas e painéis laterais. */
  variant?: "default" | "compact"
}) {
  const dir = delta == null || delta === 0 ? "flat" : delta > 0 ? "up" : "down"
  const good = dir === "flat" ? null : dir === goodWhen
  const Arrow = dir === "up" ? ArrowUpRightIcon : dir === "down" ? ArrowDownRightIcon : MinusIcon
  const deltaText = delta == null ? "" : `${PCT.format(delta)}%`
  const spoken = [
    `${label}: ${exactValue ?? value}`,
    delta != null && `${dir === "flat" ? "estável" : dir === "up" ? "alta" : "queda"} de ${PCT.format(Math.abs(delta))}% ${period}`,
  ]
    .filter(Boolean)
    .join(", ")

  return (
    <div
      data-slot="stat-card"
      data-good={good == null ? undefined : String(good)}
      data-variant={variant}
      className={cn(
        "relative grid content-start gap-2 rounded-lg border bg-card p-5 text-card-foreground shadow-wc-xs inset-shadow-[0_1px_0_0_var(--wc-glass-highlight)]",
        variant === "compact" && "grid-cols-[1fr_auto] items-center gap-x-4 gap-y-0.5 px-4 py-3",
        icon && variant === "default" && "pr-16",
        href &&
          "transition-[translate,box-shadow,border-color] duration-(--wc-motion-duration-base) ease-wc-out hover:-translate-y-0.5 hover:border-(--wc-border-strong) hover:shadow-wc motion-reduce:hover:translate-y-0 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring has-[:focus-visible]:outline-solid",
        className
      )}
      {...props}
    >
      {icon && (
        <span
          aria-hidden
          data-slot="stat-card-icon"
          className={cn(
            "grid shrink-0 place-items-center rounded-lg bg-accent-soft text-brand [&_svg:not([class*='size-'])]:size-5",
            variant === "compact" ? "col-start-1 row-span-2 size-9 self-center justify-self-start" : "absolute top-4 right-4 size-10"
          )}
        >
          {icon}
        </span>
      )}
      <p className={cn("text-sm font-medium text-muted-foreground", variant === "compact" && icon && "col-start-2")}>
        {href ? (
          <a href={href} aria-label={spoken} className="outline-none after:absolute after:inset-0 after:rounded-lg">
            {label}
          </a>
        ) : (
          label
        )}
      </p>
      {loading ? (
        <>
          <Skeleton className="h-8 w-32" />
          <Skeleton className="h-4 w-40" />
        </>
      ) : (
        <>
          <p
            className={cn(
              "font-semibold tracking-tight tabular-nums",
              variant === "compact" ? "col-start-3 row-span-2 row-start-1 self-center text-xl" : "text-3xl"
            )}
            style={{ fontFamily: "var(--wc-font-display)" }}
            title={exactValue}
            aria-hidden={href ? true : undefined}
          >
            {value}
            {exactValue && !href && <span className="sr-only"> ({exactValue})</span>}
          </p>
          {delta != null && (
            <p className={cn("flex flex-wrap items-center gap-x-1.5 text-sm", variant === "compact" && icon && "col-start-2")} aria-hidden={href ? true : undefined}>
              <span
                className={cn(
                  "inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-xs font-semibold tabular-nums",
                  good === true && "bg-success-soft text-success",
                  good === false && "bg-danger-soft text-danger",
                  good === null && "bg-muted text-muted-foreground"
                )}
              >
                <Arrow aria-hidden className="size-3.5" />
                <span className="sr-only">{dir === "flat" ? "estável" : dir === "up" ? "alta de" : "queda de"} </span>
                {deltaText || "0%"}
              </span>
              <span className={cn("text-muted-foreground", variant === "compact" && "sr-only")}>{period}</span>
            </p>
          )}
          {trend && variant === "default" && <Sparkline data={trend} className="mt-1" />}
        </>
      )}
    </div>
  )
}

export { StatCard, Sparkline }
