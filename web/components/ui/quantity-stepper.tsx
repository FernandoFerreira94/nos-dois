"use client"

import * as React from "react"
import { MinusIcon, PlusIcon, Trash2Icon } from "lucide-react"

import { cn } from "@/lib/utils"
import { haptic } from "@/lib/gesture"
import { glass, glassInteractive, glassTint, type Material } from "@/lib/glass"

// Novo (o shadcn não tem): stepper de quantidade (UIStepper do iOS, botão de quantidade do iFood/Rappi). Sem dependência.
// − valor + com alvos de 44px; segurar repete e acelera (400ms, depois a cada 80ms); o número rola para cima/baixo na troca.
// `variant="expand"`: só "+" quando está em zero e abre em pílula ao adicionar (carrinho).
// `removable`: no mínimo, o "−" vira lixeira e chama `onRemove` (tirar do carrinho).
// Acessibilidade: grupo nomeado, botões "Diminuir/Aumentar <rótulo>", valor em `output` anunciado; setas e PageUp/Down no grupo.
// RN/Expo: Pressable + onLongPress com intervalo; valor com Reanimated `entering`.
// `material="glass"` (ADR 0022): pílula de vidro sobre a foto do produto (cardápio, vitrine); o "+" recolhido vira
// vidro tingido e a lixeira usa a cor do texto (vermelho sobre vidro não tem contraste garantido).

function QuantityStepper({
  value: valueProp,
  defaultValue = 0,
  onValueChange,
  onRemove,
  min = 0,
  max = Infinity,
  step = 1,
  label,
  format = (n: number) => String(n),
  variant = "default",
  size = "default",
  removable = false,
  disabled = false,
  material = "solid",
  className,
  ...props
}: Omit<React.ComponentProps<"div">, "defaultValue" | "onChange"> & {
  value?: number
  defaultValue?: number
  onValueChange?: (value: number) => void
  /** Com `removable`, tocar na lixeira no valor mínimo. */
  onRemove?: () => void
  min?: number
  max?: number
  step?: number
  /** O que está sendo contado ("Pizza margherita"): entra no nome dos botões. */
  label: string
  /** Texto do valor (ex.: `n => n + " kg"`). */
  format?: (value: number) => string
  /** `default` pílula fixa; `expand` mostra só + no zero e abre ao adicionar; `plain` botões soltos (Ajustes). */
  variant?: "default" | "expand" | "plain"
  size?: "sm" | "default"
  removable?: boolean
  disabled?: boolean
  /** `glass`: pílula (ou botões, no `plain`) de vidro sobre foto. */
  material?: Material
}) {
  const isGlass = material === "glass"
  const [inner, setInner] = React.useState(defaultValue)
  const value = valueProp ?? inner
  const [dir, setDir] = React.useState<1 | -1>(1)
  const latest = React.useRef(value)
  latest.current = value
  const timer = React.useRef<ReturnType<typeof setTimeout>>(undefined)
  const held = React.useRef(false)
  const groupRef = React.useRef<HTMLDivElement>(null)
  const incRef = React.useRef<HTMLButtonElement>(null)
  const refocus = React.useRef(false)

  const clamp = (n: number) => Math.min(max, Math.max(min, n))
  const change = React.useCallback(
    (delta: number) => {
      const cur = latest.current
      const next = clamp(Number((cur + delta).toFixed(6)))
      if (next === cur) {
        haptic("warning")
        return false
      }
      latest.current = next
      // `expand` voltando a zero desmonta o "−" focado: o foco passa para o "+".
      if (variant === "expand" && next <= min && groupRef.current?.contains(document.activeElement)) refocus.current = true
      setDir(delta > 0 ? 1 : -1)
      if (valueProp === undefined) setInner(next)
      onValueChange?.(next)
      haptic("selection")
      return true
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [min, max, valueProp, onValueChange, variant]
  )

  React.useLayoutEffect(() => {
    if (!refocus.current) return
    refocus.current = false
    incRef.current?.focus()
  })

  const stop = () => clearTimeout(timer.current)
  React.useEffect(() => stop, [])

  // Segurar: primeira repetição em 400ms, depois a cada 80ms até o limite.
  const holdProps = (delta: number) => ({
    onPointerDown: (e: React.PointerEvent) => {
      if (e.button !== 0) return
      held.current = false
      const repeat = (ms: number) => {
        timer.current = setTimeout(() => {
          held.current = true
          if (change(delta)) repeat(80)
        }, ms)
      }
      repeat(400)
    },
    onPointerUp: stop,
    onPointerLeave: stop,
    onPointerCancel: stop,
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    onClick: () => {
      // Se já repetiu segurando, o clique final não soma mais um.
      if (held.current) {
        held.current = false
        return
      }
      change(delta)
    },
  })

  const atMin = value <= min
  const showRemove = removable && atMin && onRemove !== undefined
  const collapsed = variant === "expand" && value <= min
  // sm é 32px no visual; no toque, a área de clique cresce para 44px sem mexer no layout.
  const btn = size === "sm" ? "relative size-(--wc-density-control-sm) pointer-coarse:after:absolute pointer-coarse:after:-inset-1.5" : "size-(--wc-mobile-control-sm)"

  return (
    <div
      ref={groupRef}
      role="group"
      aria-label={label}
      data-slot="quantity-stepper"
      data-variant={variant}
      data-collapsed={collapsed || undefined}
      data-material={material}
      onKeyDown={(e) => {
        const d = { ArrowUp: step, ArrowRight: step, ArrowDown: -step, ArrowLeft: -step, PageUp: step * 10, PageDown: -step * 10 }[e.key]
        if (d === undefined || disabled) return
        e.preventDefault()
        change(d)
      }}
      className={cn(
        "inline-flex items-center select-none",
        variant !== "plain" && (isGlass ? cn(glass("regular"), "rounded-full shadow-wc-md") : "rounded-full bg-foreground/8"),
        variant === "expand" && "transition-[background-color] duration-(--wc-motion-duration-fast)",
        collapsed && "border-transparent bg-transparent bg-none shadow-none inset-shadow-none backdrop-blur-none",
        disabled && "pointer-events-none opacity-50",
        className
      )}
      {...props}
    >
      {!collapsed && (
        <button
          type="button"
          disabled={disabled || (atMin && !showRemove)}
          aria-label={showRemove ? `Remover ${label}` : `Diminuir ${label}`}
          data-slot="quantity-stepper-decrement"
          {...(showRemove ? { onClick: () => onRemove?.() } : holdProps(-step))}
          className={cn(
            btn,
            "grid shrink-0 touch-manipulation place-items-center rounded-full outline-none",
            "transition-[transform,color] duration-(--wc-motion-duration-fast) ease-wc-out active:scale-90 disabled:text-muted-foreground disabled:opacity-60",
            "focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-ring",
            variant === "plain" && (isGlass ? cn(glass("regular"), glassInteractive, "shadow-wc-md") : "bg-foreground/8"),
            isGlass && variant !== "plain" && "hover:bg-foreground/8",
            showRemove && !isGlass ? "text-danger" : "text-foreground",
            variant === "expand" && "motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-75"
          )}
        >
          {showRemove ? <Trash2Icon aria-hidden className="size-4.5" /> : <MinusIcon aria-hidden className="size-4.5" strokeWidth={2.5} />}
        </button>
      )}
      {!collapsed && (
        <output
          aria-live="polite"
          data-slot="quantity-stepper-value"
          className={cn("relative grid min-w-8 overflow-hidden px-1 text-center font-semibold tabular-nums", size === "sm" ? "text-sm" : "text-base")}
        >
          <span
            key={value}
            className={cn(
              "col-start-1 row-start-1 motion-safe:animate-in motion-safe:fade-in motion-safe:duration-(--wc-motion-duration-fast)",
              dir > 0 ? "motion-safe:slide-in-from-bottom-3" : "motion-safe:slide-in-from-top-3"
            )}
          >
            {format(value)}
          </span>
        </output>
      )}
      <button
        ref={incRef}
        type="button"
        disabled={disabled || value >= max}
        aria-label={collapsed ? `Adicionar ${label}` : `Aumentar ${label}`}
        data-slot="quantity-stepper-increment"
        {...holdProps(step)}
        className={cn(
          btn,
          "grid shrink-0 touch-manipulation place-items-center rounded-full outline-none",
          "transition-[transform,color,background-color] duration-(--wc-motion-duration-fast) ease-wc-out active:scale-90 disabled:text-muted-foreground disabled:opacity-60",
          "focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-ring",
          variant === "plain" && (isGlass ? cn(glass("regular"), glassInteractive, "shadow-wc-md") : "bg-foreground/8"),
          isGlass && variant !== "plain" && !collapsed && "hover:bg-foreground/8",
          collapsed ? (isGlass ? cn(glassTint("accent"), "shadow-wc-md") : "bg-primary text-primary-foreground shadow-wc") : "text-foreground"
        )}
      >
        <PlusIcon aria-hidden className="size-4.5" strokeWidth={2.5} />
      </button>
    </div>
  )
}

export { QuantityStepper }
