"use client"

import * as React from "react"

import { cn } from "@/lib/utils"
import { animateSpring, createVelocityTracker, haptic, prefersReducedMotion, project, rubberband } from "@/lib/gesture"

// Novo (o shadcn não tem): ações ao deslizar a linha, como no Mail do iOS. Sem dependência.
// Deslizar revela as ações; soltar usa a velocidade do dedo e assenta com mola física do tema. Deslizar até o fim
// (full swipe) dispara a ação da ponta, que cresce e ocupa a faixa, com resposta tátil ao cruzar o limite.
// Uma linha aberta por vez; toque fora ou Esc fecha. Teclado/leitor de tela: as ações são botões reais e
// abrem a faixa ao receber foco (alternativa ao gesto, WCAG 2.5.7). Ação destrutiva recolhe a linha antes de avisar.
// RN/Expo: ReanimatedSwipeable (react-native-gesture-handler) com renderLeftActions/renderRightActions.

export type SwipeAction = {
  /** Texto do botão (e nome acessível). */
  label: string
  icon?: React.ReactNode
  tone?: "accent" | "danger" | "neutral" | "warning" | "success"
  /** Recolhe a altura da linha antes de chamar `onAction` (apagar, arquivar). */
  destructive?: boolean
  onAction?: () => void
}

type Side = "leading" | "trailing"

const ACTION_WIDTH = 76
const TONES: Record<NonNullable<SwipeAction["tone"]>, string> = {
  accent: "bg-accent-solid text-accent-solid-fg",
  danger: "bg-danger-solid text-danger-solid-fg",
  neutral: "bg-foreground text-background",
  warning: "bg-warning-soft text-warning",
  success: "bg-success-soft text-success",
}

let closeOpenRow: (() => void) | null = null

function SwipeActions({
  leading = [],
  trailing = [],
  fullSwipe = true,
  variant = "list",
  className,
  children,
  ...props
}: Omit<React.ComponentProps<"div">, "children"> & {
  /** Ações à esquerda (deslizar para a direita). A primeira fica na ponta e é a do full swipe. */
  leading?: SwipeAction[]
  /** Ações à direita (deslizar para a esquerda). A primeira fica na ponta e é a do full swipe. */
  trailing?: SwipeAction[]
  /** Deslizar até o fim dispara a ação da ponta. */
  fullSwipe?: boolean
  /** `list`: faixas coladas (Mail). `pill`: botões redondos só com ícone (rótulo para leitor de tela), para listas em cartão. */
  variant?: "list" | "pill"
  children: React.ReactNode
}) {
  const rootRef = React.useRef<HTMLDivElement>(null)
  const contentRef = React.useRef<HTMLDivElement>(null)
  const sideRefs = { leading: React.useRef<HTMLDivElement>(null), trailing: React.useRef<HTMLDivElement>(null) }
  const x = React.useRef(0)
  const full = React.useRef<Side | null>(null)
  const stop = React.useRef<() => void>(() => {})
  const drag = React.useRef<{ id: number; sx: number; sy: number; from: number; axis?: "x" | "y" } | null>(null)
  const dragged = React.useRef(false)
  const tracker = React.useRef(createVelocityTracker())
  const [open, setOpenSide] = React.useState<Side | null>(null)

  const widthOf = (side: Side) => (side === "leading" ? leading : trailing).length * ACTION_WIDTH

  const render = (value: number) => {
    x.current = value
    if (contentRef.current) contentRef.current.style.transform = value ? `translate3d(${value}px,0,0)` : ""
    if (sideRefs.leading.current) sideRefs.leading.current.style.width = `${Math.max(value, 0)}px`
    if (sideRefs.trailing.current) sideRefs.trailing.current.style.width = `${Math.max(-value, 0)}px`
  }

  const setFull = (side: Side | null) => {
    if (full.current === side) return
    full.current = side
    for (const s of ["leading", "trailing"] as Side[]) sideRefs[s].current?.toggleAttribute("data-full", s === side)
    if (side) haptic("medium")
  }

  const settle = (to: number, velocity = 0, done?: () => void) => {
    stop.current()
    stop.current = animateSpring({ from: x.current, to, velocity, onUpdate: render, onComplete: done })
    const side: Side | null = to > 0 ? "leading" : to < 0 ? "trailing" : null
    setOpenSide(side)
    if (side) {
      if (closeOpenRow && closeOpenRow !== close) closeOpenRow()
      closeOpenRow = close
    } else if (closeOpenRow === close) closeOpenRow = null
  }

  function close() {
    setFull(null)
    settle(0)
  }

  const run = (action: SwipeAction, side: Side, velocity = 0) => {
    const root = rootRef.current
    if (!action.destructive || !root) {
      settle(0, velocity)
      setFull(null)
      action.onAction?.()
      return
    }
    // Sai pela borda e recolhe a altura; só então avisa (quem usa remove o item da lista).
    const edge = (side === "leading" ? 1 : -1) * root.offsetWidth
    setFull(side)
    settle(edge, velocity, () => {
      if (prefersReducedMotion()) return action.onAction?.()
      root.style.height = `${root.offsetHeight}px`
      root.getBoundingClientRect()
      root.style.transition = "height var(--wc-motion-duration-base, 200ms) var(--wc-motion-ease-out, ease-out)"
      root.style.height = "0px"
      const end = () => action.onAction?.()
      root.addEventListener("transitionend", end, { once: true })
      setTimeout(() => root.removeEventListener("transitionend", end), 400)
    })
  }

  // Toque fora fecha (a linha aberta não deve atrapalhar a rolagem nem outra linha).
  React.useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) close()
    }
    document.addEventListener("pointerdown", onDown)
    return () => document.removeEventListener("pointerdown", onDown)
  })

  React.useEffect(
    () => () => {
      stop.current()
      if (closeOpenRow === close) closeOpenRow = null
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  )

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return
    stop.current()
    drag.current = { id: e.pointerId, sx: e.clientX, sy: e.clientY, from: x.current }
    dragged.current = false
    tracker.current.reset()
    tracker.current.add(e.clientX, e.timeStamp)
  }

  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current
    const root = rootRef.current
    if (!d || !root || e.pointerId !== d.id) return
    const dx = e.clientX - d.sx
    const dy = e.clientY - d.sy
    if (!d.axis) {
      if (Math.abs(dy) > 8 && Math.abs(dy) > Math.abs(dx)) d.axis = "y"
      else if (Math.abs(dx) > 8) {
        d.axis = "x"
        dragged.current = true
        e.currentTarget.setPointerCapture(e.pointerId)
        if (closeOpenRow && closeOpenRow !== close) closeOpenRow()
      }
      if (d.axis !== "x") return
    }
    if (d.axis !== "x") return
    tracker.current.add(e.clientX, e.timeStamp)
    const width = root.offsetWidth
    let next = d.from + dx
    const side: Side = next > 0 ? "leading" : "trailing"
    const max = widthOf(side)
    if (!max) next = rubberband(next, width, 0.25)
    else if (Math.abs(next) > max && !fullSwipe) next = Math.sign(next) * (max + rubberband(Math.abs(next) - max, width))
    render(next)
    setFull(fullSwipe && max && Math.abs(next) > Math.max(max + 48, width * 0.6) ? side : null)
  }

  const onPointerUp = (e: React.PointerEvent) => {
    const d = drag.current
    drag.current = null
    if (!d || d.axis !== "x") {
      // Toque simples numa linha aberta: fecha em vez de abrir o item.
      if (d && x.current !== 0 && !d.axis) {
        dragged.current = true
        close()
      }
      return
    }
    const v = e.type === "pointercancel" ? 0 : tracker.current.get()
    if (full.current) {
      const side = full.current
      return run((side === "leading" ? leading : trailing)[0], side, v)
    }
    const end = project(x.current, v, 0.99)
    const target = end > widthOf("leading") / 2 && leading.length ? widthOf("leading") : end < -widthOf("trailing") / 2 && trailing.length ? -widthOf("trailing") : 0
    if (Math.abs(target) > 0) haptic("selection")
    settle(target, v)
  }

  const onClickCapture = (e: React.MouseEvent) => {
    if (dragged.current) {
      e.preventDefault()
      e.stopPropagation()
      dragged.current = false
    }
  }

  const renderSide = (side: Side, actions: SwipeAction[]) =>
    actions.length > 0 && (
      <div
        ref={sideRefs[side]}
        data-slot="swipe-actions-side"
        data-side={side}
        className={cn(
          "group/side absolute inset-y-0 flex w-0 overflow-hidden",
          side === "leading" ? "left-0 flex-row" : "right-0 flex-row-reverse",
          variant === "pill" && "items-center gap-1 px-1"
        )}
      >
        {actions.map((a, i) => (
          <button
            key={a.label}
            type="button"
            data-slot="swipe-action"
            data-edge={i === 0 ? "" : undefined}
            onFocus={() => {
              if (!dragged.current && x.current === 0) settle(side === "leading" ? widthOf(side) : -widthOf(side))
            }}
            onClick={() => run(a, side)}
            className={cn(
              "flex min-w-0 flex-[1_1_0px] items-center overflow-hidden text-xs font-medium outline-none select-none",
              "transition-[flex-grow,flex-basis,opacity] duration-(--wc-motion-duration-fast) ease-wc-out",
              "focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-solid focus-visible:outline-current",
              "not-data-edge:group-data-full/side:flex-[0_0_0px] not-data-edge:group-data-full/side:opacity-0",
              variant === "list" && [
                TONES[a.tone ?? "neutral"],
                "flex-col justify-center gap-1 px-2 [&_svg]:size-5",
                side === "leading" ? "group-data-full/side:justify-center" : "",
              ],
              variant === "pill" && "flex-col justify-center gap-1 text-foreground"
            )}
          >
            {variant === "pill" ? (
              <span
                className={cn(
                  "flex size-(--wc-mobile-control-sm) shrink-0 items-center justify-center rounded-full transition-[width] duration-(--wc-motion-duration-fast) ease-wc-out [&_svg]:size-5",
                  TONES[a.tone ?? "neutral"],
                  "group-data-full/side:in-data-edge:w-full"
                )}
              >
                {a.icon}
              </span>
            ) : (
              a.icon
            )}
            <span className={cn("max-w-full truncate", variant === "pill" && "sr-only")}>{a.label}</span>
          </button>
        ))}
      </div>
    )

  return (
    <div
      ref={rootRef}
      data-slot="swipe-actions"
      data-variant={variant}
      data-open={open ?? undefined}
      onKeyDown={(e) => {
        if (e.key === "Escape" && x.current !== 0) {
          e.stopPropagation()
          close()
        }
      }}
      className={cn("relative isolate overflow-hidden", variant === "pill" && "rounded-xl", className)}
      {...props}
    >
      {renderSide("leading", leading)}
      {renderSide("trailing", trailing)}
      <div
        ref={contentRef}
        data-slot="swipe-actions-content"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onClickCapture={onClickCapture}
        className={cn("relative z-10 touch-pan-y bg-card will-change-transform", variant === "pill" && "rounded-xl")}
      >
        {children}
      </div>
    </div>
  )
}

export { SwipeActions }
