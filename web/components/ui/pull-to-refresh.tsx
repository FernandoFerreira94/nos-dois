"use client"

import * as React from "react"

import { cn } from "@/lib/utils"
import { animateSpring, haptic, prefersReducedMotion, rubberband } from "@/lib/gesture"

// Novo (o shadcn não tem): puxar para atualizar do iOS, sem dependência. A lista rola com a página (a barra e a
// tab bar observam essa rolagem). O puxão só sequestra o gesto no topo: sem altura limitada, o miolo cresce com
// o conteúdo e o scrollTop dele fica em 0 — tratar isso como "topo" engole o dedo que volta para cima.
// Puxar no topo estica com o elástico do UIScrollView; os 8 raios do spinner do iOS acendem conforme a distância,
// e ao passar do limite há resposta tátil e o spinner gira. Soltar segura a lista na altura do spinner até
// `onRefresh` resolver, depois volta com a mola do tema. Variante `arc` (Material). Anuncia "Atualizando…" e
// "Atualizado" (aria-live). Alternativa ao gesto (WCAG 2.5.7): `controlRef.current.refresh()` num botão Atualizar.
// RN/Expo: <RefreshControl refreshing onRefresh /> em ScrollView/FlatList.

const SCROLLPORT = /(auto|scroll|overlay)/

/** Distância do topo na rolagem que o dedo move. Só conta um elemento se ele for
 *  um scrollport de verdade: `scrollHeight` maior que a caixa, com overflow visível,
 *  não rola — e tratar isso como topo engole o gesto de voltar para cima. */
function rolagemAtual(el: HTMLElement): number {
  const sobra = (node: HTMLElement) => SCROLLPORT.test(getComputedStyle(node).overflowY) && node.scrollHeight - node.clientHeight > 1
  let topo = 0
  if (sobra(el)) topo = el.scrollTop
  for (let p = el.parentElement; p && topo <= 0; p = p.parentElement) {
    if (sobra(p)) topo = p.scrollTop
  }
  return Math.max(topo, window.scrollY || 0, document.scrollingElement?.scrollTop || 0)
}

export type PullToRefreshHandle = { refresh: () => Promise<void> }

const THRESHOLD = 72
const HOLD = 52

function PullToRefresh({
  onRefresh,
  variant = "ios",
  disabled = false,
  controlRef,
  labels = { refreshing: "Atualizando…", done: "Atualizado" },
  className,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  onRefresh: () => Promise<unknown> | void
  /** `ios`: spinner de raios. `arc`: arco que cresce e gira (Material). */
  variant?: "ios" | "arc"
  disabled?: boolean
  /** Dispara a atualização sem gesto (botão Atualizar, atalho). */
  controlRef?: React.Ref<PullToRefreshHandle>
  /** Textos anunciados ao leitor de tela. */
  labels?: { refreshing: string; done: string }
}) {
  const scrollRef = React.useRef<HTMLDivElement>(null)
  const contentRef = React.useRef<HTMLDivElement>(null)
  const indicatorRef = React.useRef<HTMLDivElement>(null)
  const y = React.useRef(0)
  const stop = React.useRef<() => void>(() => {})
  const pull = React.useRef<{ sy: number; id: number | "touch"; armed: boolean } | null>(null)
  const [state, setState] = React.useState<"idle" | "pulling" | "armed" | "refreshing" | "done">("idle")
  const busy = React.useRef(false)
  // O anúncio fica até o próximo puxão (sumir logo depois corta a fala do leitor de tela).
  const [said, setSaid] = React.useState("")

  const render = (value: number) => {
    y.current = value
    if (contentRef.current) contentRef.current.style.transform = value ? `translate3d(0,${value}px,0)` : ""
    const ind = indicatorRef.current
    if (ind) {
      const p = Math.min(value / THRESHOLD, 1)
      ind.style.setProperty("--p", String(p))
      ind.style.opacity = String(busy.current ? 1 : Math.min(value / 24, 1))
      ind.style.transform = `translate3d(0,${Math.min(value, HOLD + 20) / 2 - 18}px,0)`
    }
  }

  const settle = (to: number, velocity = 0, done?: () => void) => {
    stop.current()
    stop.current = animateSpring({ from: y.current, to, velocity, onUpdate: render, onComplete: done })
  }

  const refresh = React.useCallback(async () => {
    if (busy.current) return
    busy.current = true
    setState("refreshing")
    setSaid(labels.refreshing)
    settle(HOLD)
    try {
      await onRefresh()
    } finally {
      busy.current = false
      setState("done")
      setSaid(labels.done)
      haptic("success")
      settle(0, 0, () => setState((s) => (s === "done" ? "idle" : s)))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onRefresh, labels.refreshing, labels.done])

  React.useImperativeHandle(controlRef, () => ({ refresh }), [refresh])
  React.useEffect(() => () => stop.current(), [])

  const start = (clientY: number, id: number | "touch") => {
    const el = scrollRef.current
    if (!el || disabled || busy.current || rolagemAtual(el) > 0) return
    stop.current()
    pull.current = { sy: clientY - (y.current > 0 ? y.current : 0), id, armed: false }
  }

  /** Devolve true quando o gesto é de puxar (impede a rolagem nativa). */
  const move = (clientY: number) => {
    const p = pull.current
    const el = scrollRef.current
    if (!p || !el) return false
    const dy = clientY - p.sy
    // Dedo para cima, ou a página já rolou: solta o gesto para a rolagem nativa (inclusive voltar para cima).
    if (dy <= 0 || rolagemAtual(el) > 0) {
      if (y.current) render(0)
      if (dy < -4) pull.current = null
      return false
    }
    const next = rubberband(dy, el.clientHeight || 600, 0.7)
    render(next)
    const armed = next >= THRESHOLD
    if (armed !== p.armed) {
      p.armed = armed
      if (armed) haptic("light")
      setState(armed ? "armed" : "pulling")
    } else if (state === "idle") setState("pulling")
    return true
  }

  const end = () => {
    const p = pull.current
    pull.current = null
    if (!p) return
    if (p.armed) void refresh()
    else {
      setState("idle")
      settle(0)
    }
  }

  // Toque: listeners nativos com passive:false para segurar a rolagem enquanto puxa.
  React.useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const onStart = (e: TouchEvent) => start(e.touches[0].clientY, "touch")
    const onMove = (e: TouchEvent) => {
      if (move(e.touches[0].clientY) && e.cancelable) e.preventDefault()
    }
    el.addEventListener("touchstart", onStart, { passive: true })
    el.addEventListener("touchmove", onMove, { passive: false })
    el.addEventListener("touchend", end)
    el.addEventListener("touchcancel", end)
    return () => {
      el.removeEventListener("touchstart", onStart)
      el.removeEventListener("touchmove", onMove)
      el.removeEventListener("touchend", end)
      el.removeEventListener("touchcancel", end)
    }
  })

  const spinning = state === "refreshing" || (state === "armed" && !prefersReducedMotion())

  return (
    <div data-slot="pull-to-refresh" data-state={state} className={cn("relative isolate overflow-clip", className)} {...props}>
      <div
        ref={indicatorRef}
        aria-hidden
        data-slot="pull-to-refresh-indicator"
        className="pointer-events-none absolute inset-x-0 top-0 z-0 flex h-9 justify-center opacity-0 [--p:0]"
      >
        {variant === "ios" ? <SpokeSpinner spinning={spinning} /> : <ArcSpinner spinning={state === "refreshing"} />}
      </div>
      <div
        ref={scrollRef}
        data-slot="pull-to-refresh-scroll"
        tabIndex={0}
        role="region"
        aria-label={props["aria-label"] ?? "Lista"}
        aria-busy={state === "refreshing"}
        // Mouse (desktop e testes): arrastar com o botão pressionado no topo também puxa.
        onPointerDown={(e) => {
          if (e.pointerType === "mouse" && e.button === 0) start(e.clientY, e.pointerId)
        }}
        onPointerMove={(e) => {
          if (pull.current?.id === e.pointerId && move(e.clientY)) e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerUp={(e) => pull.current?.id === e.pointerId && end()}
        onPointerCancel={(e) => pull.current?.id === e.pointerId && end()}
        className="relative z-10 outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-solid focus-visible:outline-ring"
      >
        <div ref={contentRef} data-slot="pull-to-refresh-content" className="min-h-full bg-background will-change-transform">
          {children}
        </div>
      </div>
      <span role="status" aria-live="polite" className="sr-only">
        {said}
      </span>
    </div>
  )
}

/** Spinner de 8 raios do iOS: cada raio acende com o puxão (--p) e todos giram ao armar/atualizar. */
function SpokeSpinner({ spinning }: { spinning: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={cn("size-7 text-muted-foreground", spinning && "animate-[spin_0.8s_steps(8)_infinite] motion-reduce:animate-none")}
    >
      {Array.from({ length: 8 }, (_, i) => (
        <line
          key={i}
          x1="12"
          y1="3"
          x2="12"
          y2="7.5"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          transform={`rotate(${i * 45} 12 12)`}
          style={{ opacity: `clamp(0, calc(var(--p) * 8 - ${i}), 1)`, strokeOpacity: spinning ? 1 - i * 0.1 : 1 }}
        />
      ))}
    </svg>
  )
}

/** Arco do Material: cresce com o puxão e gira enquanto atualiza. */
function ArcSpinner({ spinning }: { spinning: boolean }) {
  return (
    <span className="flex size-9 items-center justify-center rounded-full bg-card shadow-wc-md">
      <svg
        viewBox="0 0 24 24"
        className={cn("size-5 text-brand", spinning ? "animate-spin motion-reduce:animate-none" : "rotate-[calc(var(--p)*270deg)]")}
      >
        <circle
          cx="12"
          cy="12"
          r="9"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          pathLength={100}
          strokeDasharray="100"
          style={{ strokeDashoffset: spinning ? 30 : "calc(100 - var(--p) * 75)" }}
        />
      </svg>
    </span>
  )
}

export { PullToRefresh }
