"use client"

import * as React from "react"

import { cn } from "@/lib/utils"

// WebCode (inspirado no NumberTicker da Magic UI, sem Motion): conta do valor anterior até o novo quando
// entra na tela, com a curva de saída do tema; formata em pt-BR (número, R$, %). Leitor de tela ouve só o
// valor final; com movimento reduzido mostra o valor direto. Use em KPI, não em dado que muda a cada segundo.
function NumberTicker({
  value,
  from = 0,
  duration = 1200,
  format,
  decimals = 0,
  className,
  ...props
}: Omit<React.ComponentProps<"span">, "children"> & {
  value: number
  /** Valor inicial da primeira contagem. */
  from?: number
  duration?: number
  /** Intl.NumberFormatOptions (ex.: { style: "currency", currency: "BRL" }). */
  format?: Intl.NumberFormatOptions
  decimals?: number
}) {
  const ref = React.useRef<HTMLSpanElement>(null)
  const fmt = React.useMemo(
    () => new Intl.NumberFormat("pt-BR", { minimumFractionDigits: decimals, maximumFractionDigits: decimals, ...format }),
    [format, decimals]
  )
  const shown = React.useRef(from)
  const [text, setText] = React.useState(() => fmt.format(from))

  React.useEffect(() => {
    const el = ref.current
    if (!el) return
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    let raf = 0
    const run = () => {
      const start = shown.current
      if (reduce || start === value) {
        shown.current = value
        setText(fmt.format(value))
        return
      }
      const t0 = performance.now()
      const tick = (t: number) => {
        const k = Math.min(1, (t - t0) / duration)
        const eased = 1 - Math.pow(1 - k, 4)
        shown.current = start + (value - start) * eased
        setText(fmt.format(shown.current))
        if (k < 1) raf = requestAnimationFrame(tick)
        else shown.current = value
      }
      raf = requestAnimationFrame(tick)
    }
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return
      io.disconnect()
      run()
    })
    io.observe(el)
    return () => {
      io.disconnect()
      cancelAnimationFrame(raf)
    }
  }, [value, duration, fmt])

  return (
    <span ref={ref} data-slot="number-ticker" className={cn("inline-block tabular-nums", className)} {...props}>
      <span aria-hidden>{text}</span>
      <span className="sr-only">{fmt.format(value)}</span>
    </span>
  )
}

export { NumberTicker }
