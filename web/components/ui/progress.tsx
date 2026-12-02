"use client"

import * as React from "react"
import { Progress as ProgressPrimitive } from "radix-ui"

import { cn } from "@/lib/utils"

// Base shadcn/ui (MIT). WebCode: barra com transição da curva do tema, estado indeterminado (value null)
// com faixa que corre (parada com movimento reduzido), tons success/warning/danger e tamanhos sm/default/lg,
// `segments` (etapas discretas: onboarding, força de senha) e ProgressCircle (anel SVG com rótulo no centro).
const TONES = { default: "bg-primary", success: "bg-success", warning: "bg-warning", danger: "bg-danger" } as const
const SIZES = { sm: "h-1", default: "h-2", lg: "h-3" } as const

function Progress({
  className,
  value,
  tone = "default",
  size = "default",
  segments,
  ...props
}: React.ComponentProps<typeof ProgressPrimitive.Root> & {
  tone?: keyof typeof TONES
  size?: keyof typeof SIZES
  /** Barra em N etapas separadas (preenche as proporcionais ao valor). */
  segments?: number
}) {
  const indeterminate = value === null || value === undefined
  if (segments && segments > 1 && !indeterminate) {
    const filled = Math.round(((value || 0) / 100) * segments)
    return (
      <ProgressPrimitive.Root
        data-slot="progress"
        data-segments={segments}
        value={value}
        className={cn("flex w-full gap-1", className)}
        {...props}
      >
        {Array.from({ length: segments }, (_, i) => (
          <span
            key={i}
            data-slot="progress-segment"
            data-filled={i < filled || undefined}
            className={cn(
              "flex-1 rounded-full bg-border transition-colors duration-(--wc-motion-duration-base) ease-wc-out",
              SIZES[size],
              i < filled && TONES[tone]
            )}
            style={{ transitionDelay: i < filled ? `${i * 40}ms` : undefined }}
          />
        ))}
      </ProgressPrimitive.Root>
    )
  }
  return (
    <ProgressPrimitive.Root
      data-slot="progress"
      value={value}
      className={cn("relative w-full overflow-hidden rounded-full bg-border", SIZES[size], className)}
      {...props}
    >
      <ProgressPrimitive.Indicator
        data-slot="progress-indicator"
        className={cn(
          "h-full rounded-full",
          TONES[tone],
          indeterminate
            ? "w-2/5 animate-[wc-progress_1.4s_var(--wc-motion-ease-in-out)_infinite] motion-reduce:w-full motion-reduce:animate-none motion-reduce:opacity-60"
            : "w-full transition-transform duration-(--wc-motion-duration-slow) ease-wc-out"
        )}
        style={indeterminate ? undefined : { transform: `translateX(-${100 - (value || 0)}%)` }}
      />
      {indeterminate && <style>{"@keyframes wc-progress{from{transform:translateX(-100%)}to{transform:translateX(250%)}}"}</style>}
    </ProgressPrimitive.Root>
  )
}

const RING = { sm: { size: 32, stroke: 3 }, default: { size: 48, stroke: 4 }, lg: { size: 72, stroke: 6 } } as const
const RING_TONES = { default: "stroke-primary", success: "stroke-success", warning: "stroke-warning", danger: "stroke-danger" } as const

/** Anel de progresso (SVG, só stroke-dashoffset animado). O conteúdo filho fica no centro (ex.: "72%"). */
function ProgressCircle({
  value,
  tone = "default",
  size = "default",
  className,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  value: number
  tone?: keyof typeof TONES
  size?: keyof typeof RING
}) {
  const { size: px, stroke } = RING[size]
  const r = (px - stroke) / 2
  const c = 2 * Math.PI * r
  const v = Math.max(0, Math.min(100, value))
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={v}
      data-slot="progress-circle"
      data-size={size}
      className={cn("relative inline-grid shrink-0 place-items-center", className)}
      style={{ width: px, height: px }}
      {...props}
    >
      <svg aria-hidden viewBox={`0 0 ${px} ${px}`} className="absolute inset-0 -rotate-90">
        <circle cx={px / 2} cy={px / 2} r={r} fill="none" strokeWidth={stroke} className="stroke-border" />
        <circle
          cx={px / 2}
          cy={px / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - v / 100)}
          className={cn("transition-[stroke-dashoffset] duration-(--wc-motion-duration-slow) ease-wc-out", RING_TONES[tone])}
        />
      </svg>
      {children && <span className={cn("relative font-medium tabular-nums", size === "sm" ? "text-[0.625rem]" : size === "lg" ? "text-base" : "text-xs")}>{children}</span>}
    </div>
  )
}

export { Progress, ProgressCircle }
