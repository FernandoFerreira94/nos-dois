"use client"

import * as React from "react"
import { Slider as SliderPrimitive } from "radix-ui"

import { cn } from "@/lib/utils"

// Base shadcn/ui (MIT). WebCode: trilho 6px com contorno 3:1, polegar branco com sombra do iOS que cresce
// ao arrastar, alvo de toque de 44px, rótulo do valor opcional acima do polegar (showValue/formatValue)
// e rótulo acessível em cada polegar (aria-label/aria-labelledby do Slider vão para o polegar; em
// intervalo viram "…: mínimo"/"…: máximo").
// Variações (iOS 26): `marks` põe marcas no trilho (com rótulo opcional; `snapToMarks` prende nelas),
// `neutral` faz a faixa sair de um valor neutro (exposição −2…+2, balanço) e `variant="bar"` é a barra grossa
// sem polegar da Central de Controle (volume, brilho), com ícones nas pontas por `startIcon`/`endIcon`.
// `thumb="lens"` (iOS 26, ADR 0022): ao arrastar, o polegar estica numa cápsula de vidro que deixa o trilho aparecer.
function Slider({
  className,
  defaultValue,
  value,
  min = 0,
  max = 100,
  showValue = false,
  formatValue = (v: number) => String(v),
  marks,
  snapToMarks = false,
  neutral,
  variant = "default",
  startIcon,
  endIcon,
  thumb = "default",
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledby,
  ...props
}: React.ComponentProps<typeof SliderPrimitive.Root> & {
  /** Mostra o valor acima do polegar ao arrastar ou focar. */
  showValue?: boolean
  formatValue?: (value: number) => string
  /** Marcas no trilho. Número ou { value, label }. */
  marks?: (number | { value: number; label?: React.ReactNode })[]
  /** Solta sempre na marca mais próxima. */
  snapToMarks?: boolean
  /** A faixa preenchida sai deste valor (ex.: 0 num intervalo −100…100). */
  neutral?: number
  /** `bar`: barra grossa sem polegar (Central de Controle do iOS). */
  variant?: "default" | "bar"
  startIcon?: React.ReactNode
  endIcon?: React.ReactNode
  /** `lens`: ao arrastar, o polegar vira cápsula de vidro (iOS 26). */
  thumb?: "default" | "lens"
}) {
  const [inner, setInner] = React.useState(() => value ?? defaultValue ?? [min])
  const values = value ?? inner
  const bar = variant === "bar"
  const pct = (v: number) => ((v - min) / (max - min)) * 100
  const markList = (marks ?? []).map((m) => (typeof m === "number" ? { value: m, label: undefined } : m))
  const hasLabels = markList.some((m) => m.label !== undefined)
  const snap = (v: number[]) =>
    snapToMarks && markList.length
      ? v.map((x) => markList.reduce((best, m) => (Math.abs(m.value - x) < Math.abs(best - x) ? m.value : best), markList[0].value))
      : v
  // Faixa a partir do neutro: Radix desenha do mínimo; aqui um elemento próprio vai do neutro até o valor.
  const neutralRange =
    neutral !== undefined && values.length === 1
      ? { left: Math.min(pct(neutral), pct(values[0])), width: Math.abs(pct(values[0]) - pct(neutral)) }
      : null
  const root = (
    <SliderPrimitive.Root
      data-slot="slider"
      defaultValue={defaultValue}
      value={value}
      min={min}
      max={max}
      {...props}
      onValueChange={(v) => {
        const next = snap(v)
        setInner(next)
        props.onValueChange?.(next)
      }}
      className={cn(
        "relative flex w-full touch-none items-center select-none data-[disabled]:opacity-50 data-[orientation=vertical]:h-full data-[orientation=vertical]:min-h-44 data-[orientation=vertical]:w-auto data-[orientation=vertical]:flex-col",
        showValue && !bar && "data-[orientation=horizontal]:mt-7",
        bar && "rounded-2xl has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-solid has-focus-visible:outline-ring",
        !startIcon && !endIcon && className
      )}
    >
      <SliderPrimitive.Track
        data-slot="slider-track"
        className={cn(
          "relative grow overflow-hidden bg-secondary inset-ring inset-ring-input data-[orientation=horizontal]:w-full data-[orientation=vertical]:h-full",
          bar
            ? "rounded-2xl data-[orientation=horizontal]:h-(--wc-density-control-lg) data-[orientation=vertical]:w-(--wc-density-control-lg)"
            : "rounded-full data-[orientation=horizontal]:h-1.5 data-[orientation=vertical]:w-1.5"
        )}
      >
        {neutralRange ? (
          <span data-slot="slider-range" className="absolute h-full bg-primary" style={{ left: `${neutralRange.left}%`, width: `${neutralRange.width}%` }} />
        ) : (
          <SliderPrimitive.Range
            data-slot="slider-range"
            className={cn("absolute data-[orientation=horizontal]:h-full data-[orientation=vertical]:w-full", "bg-primary")}
          />
        )}
      </SliderPrimitive.Track>
      {markList.length > 0 && (
        <span aria-hidden data-slot="slider-marks" className="pointer-events-none absolute inset-x-0 top-1/2">
          {markList.map((m) => {
            const on = values.length === 1 ? (neutral !== undefined ? false : m.value <= values[0]) : m.value >= values[0] && m.value <= values[values.length - 1]
            return (
              <span key={m.value} className="absolute" style={{ left: `${pct(m.value)}%` }}>
                <span className={cn("absolute size-1 -translate-1/2 rounded-full", on ? "bg-primary-foreground/80" : "bg-foreground/35")} />
                {m.label !== undefined && (
                  <span className="absolute top-3 -translate-x-1/2 text-xs whitespace-nowrap text-muted-foreground tabular-nums">{m.label}</span>
                )}
              </span>
            )
          })}
        </span>
      )}
      {values.map((v, i) => (
        <SliderPrimitive.Thumb
          data-slot="slider-thumb"
          key={i}
          aria-label={values.length === 2 ? `${ariaLabel ? `${ariaLabel}: ` : ""}${i === 0 ? "mínimo" : "máximo"}` : ariaLabel}
          aria-labelledby={values.length === 2 ? undefined : ariaLabelledby}
          className={cn(
            bar && "block size-0 opacity-0",
            !bar && "group/thumb relative block size-5 shrink-0 rounded-full bg-(--wc-color-white) shadow-[0_2px_6px_rgb(0_0_0/0.2),0_0_0_0.5px_rgb(0_0_0/0.08)]",
            thumb === "lens" && !bar
              ? "transition-[width,height,background-color,box-shadow] duration-(--wc-motion-spring-snappy-duration) ease-(--wc-motion-spring-snappy) active:w-[2.375rem] active:h-[1.625rem] active:bg-[color-mix(in_oklab,var(--wc-color-white)_28%,transparent)] active:backdrop-blur-[2px] active:backdrop-saturate-150 active:shadow-[0_4px_14px_rgb(0_0_0/0.18),inset_0_0_0_0.5px_rgb(255_255_255/0.7),inset_1px_1px_0_0_rgb(255_255_255/0.9)] motion-reduce:transition-none"
              : "transition-[scale,box-shadow] duration-(--wc-motion-duration-fast) ease-wc-out active:scale-115 motion-reduce:active:scale-100",
            "outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid focus-visible:outline-ring",
            "after:absolute after:top-1/2 after:left-1/2 after:size-11 after:-translate-1/2",
            "data-[disabled]:pointer-events-none"
          )}
        >
          {showValue && (
            <span className="pointer-events-none absolute bottom-full left-1/2 mb-2 -translate-x-1/2 rounded-md bg-foreground px-1.5 py-0.5 text-xs font-medium whitespace-nowrap text-background tabular-nums opacity-0 transition-[opacity,translate] duration-(--wc-motion-duration-fast) group-hover/thumb:opacity-100 group-focus-visible/thumb:opacity-100 group-active/thumb:opacity-100">
              {formatValue(v)}
            </span>
          )}
        </SliderPrimitive.Thumb>
      ))}
    </SliderPrimitive.Root>
  )
  if (!startIcon && !endIcon && !hasLabels) return root
  return (
    <div data-slot="slider-wrapper" className={cn("flex w-full items-center gap-3 [&>svg]:size-5 [&>svg]:shrink-0 [&>svg]:text-muted-foreground", hasLabels && "pb-6", (startIcon || endIcon) && className)}>
      {startIcon}
      {root}
      {endIcon}
    </div>
  )
}

export { Slider }
