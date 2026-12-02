"use client"

import * as React from "react"

import { formatDecimalBR, parseBRL } from "@/lib/br"
import { cn } from "@/lib/utils"
import { Input } from "@/components/ui/input"

// WebCode: valor em reais digitado da direita para a esquerda (centavos primeiro: 1 → 0,01 → 0,12 → 1,23),
// R$ fixo como prefixo visual, colar "1.234,56" ou "1234.56" funciona. O estado é em CENTAVOS inteiros:
// nunca float para dinheiro. Nada de type="number" (aceita "e", setas mudam o valor).
function InputCurrency({
  value,
  defaultValue,
  onValueChange,
  max,
  prefix = "R$",
  className,
  onPaste,
  onKeyDown,
  ...props
}: Omit<React.ComponentProps<typeof Input>, "value" | "defaultValue" | "type" | "max" | "prefix"> & {
  /** Centavos (123456 = R$ 1.234,56). null = vazio. */
  value?: number | null
  defaultValue?: number | null
  onValueChange?: (cents: number | null) => void
  /** Teto em centavos: o que passar disso é ignorado. Mostre a regra na descrição do campo. */
  max?: number
  prefix?: string
}) {
  const [inner, setInner] = React.useState<number | null>(defaultValue ?? null)
  const cents = value !== undefined ? value : inner
  const set = (next: number | null) => {
    if (next != null && max != null && next > max) return
    if (value === undefined) setInner(next)
    onValueChange?.(next)
  }
  const toEnd = (el: HTMLInputElement) => requestAnimationFrame(() => el.setSelectionRange(el.value.length, el.value.length))

  return (
    <div data-slot="input-currency" className={cn("relative", className)}>
      <span
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-base text-muted-foreground md:text-sm"
      >
        {prefix}
      </span>
      <Input
        type="text"
        inputMode="numeric"
        autoComplete="off"
        placeholder="0,00"
        value={cents == null ? "" : formatDecimalBR(cents)}
        onChange={(e) => {
          const digits = e.target.value.replace(/\D/g, "").replace(/^0+/, "").slice(0, 15)
          set(digits ? Number(digits) : null)
          toEnd(e.target)
        }}
        onPaste={(e) => {
          onPaste?.(e)
          if (e.defaultPrevented) return
          const parsed = parseBRL(e.clipboardData.getData("text"))
          if (parsed == null) return
          e.preventDefault()
          set(Math.abs(parsed))
        }}
        onKeyDown={(e) => {
          onKeyDown?.(e)
          // Setas não mudam o valor por acidente; Home/End seguem normais.
          if (e.key === "ArrowUp" || e.key === "ArrowDown") e.preventDefault()
        }}
        className="tabular-nums"
        style={{ paddingLeft: `calc(0.75rem + ${prefix.length + 1}ch)` }}
        {...props}
      />
    </div>
  )
}

export { InputCurrency }
