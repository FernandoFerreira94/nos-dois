"use client"

import * as React from "react"
import { ChevronLeftIcon } from "lucide-react"

import { cn } from "@/lib/utils"
import { animateSpring, createVelocityTracker, haptic, project, type Spring } from "@/lib/gesture"

// Novo (o shadcn não tem): pilha de navegação do iOS (UINavigationController) para telas dentro de um app web/PWA.
// push: a tela nova entra pela direita com sombra na borda, a anterior recua 30% e escurece. pop: o inverso.
// Gesto de voltar pela borda esquerda acompanha o dedo; ao soltar, a velocidade decide se volta ou fica, e a mola
// termina o movimento sem salto. Telas de baixo ficam montadas (estado e rolagem preservados) e inertes.
// Foco: vai para o título da tela nova e volta ao botão que abriu ao voltar. Esc não volta (como no iOS); use o
// botão `StackBack`, que mostra o título da tela anterior. RN/Expo: @react-navigation/native-stack (gesto nativo).

type Screen = { key: number; title?: string; node: React.ReactNode; opener: HTMLElement | null }

type StackApi = {
  push: (node: React.ReactNode, options?: { title?: string }) => void
  pop: () => void
  depth: number
  /** Título da tela anterior (rótulo do botão Voltar). */
  previousTitle?: string
}

const StackContext = React.createContext<StackApi | null>(null)

export function useStack() {
  const ctx = React.useContext(StackContext)
  if (!ctx) throw new Error("useStack precisa estar dentro de <StackView>")
  return ctx
}

/** Como `useStack`, mas devolve `null` fora de uma `<StackView>` (para componentes que funcionam com ou sem pilha). */
export function useStackOptional() {
  return React.useContext(StackContext)
}

// Sem quique: navegação de tela é deslocamento, não celebração (curva próxima à do UIKit).
const PUSH: Spring = { stiffness: 320, damping: 36, mass: 1 }
const EDGE = 24

function StackView({
  root,
  rootTitle,
  className,
  ...props
}: Omit<React.ComponentProps<"div">, "children"> & { root: React.ReactNode; rootTitle?: string }) {
  const [screens, setScreens] = React.useState<Screen[]>(() => [{ key: 0, title: rootTitle, node: root, opener: null }])
  const containerRef = React.useRef<HTMLDivElement>(null)
  const layers = React.useRef(new Map<number, HTMLDivElement>())
  const offset = React.useRef(0)
  const stop = React.useRef<() => void>(() => {})
  const animating = React.useRef(false)
  const pending = React.useRef<"push" | null>(null)
  const drag = React.useRef<{ id: number; sx: number; sy: number; active: boolean } | null>(null)
  const tracker = React.useRef(createVelocityTracker())
  const nextKey = React.useRef(1)

  const top = screens[screens.length - 1]
  const below = screens[screens.length - 2]

  const render = React.useCallback(
    (px: number) => {
      offset.current = px
      const width = containerRef.current?.offsetWidth || 1
      const t = layers.current.get(top.key)
      const b = below && layers.current.get(below.key)
      if (t) t.style.transform = px ? `translate3d(${px}px,0,0)` : ""
      if (b) {
        b.style.transform = `translate3d(${-(width - px) * 0.3}px,0,0)`
        b.style.setProperty("--dim", String((1 - px / width) * 0.5))
      }
    },
    [top.key, below]
  )

  const animate = (to: number, velocity: number, done?: () => void) => {
    stop.current()
    animating.current = true
    stop.current = animateSpring({
      from: offset.current,
      to,
      velocity,
      spring: PUSH,
      onUpdate: render,
      onComplete: () => {
        animating.current = false
        done?.()
      },
    })
  }

  const focusTop = (key: number) => {
    const layer = layers.current.get(key)
    const heading = layer?.querySelector<HTMLElement>("h1, h2, [data-stack-focus]")
    const target = heading ?? layer
    if (target) {
      if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1")
      target.focus({ preventScroll: true })
    }
  }

  const push = React.useCallback((node: React.ReactNode, options?: { title?: string }) => {
    if (animating.current) return
    const key = nextKey.current++
    pending.current = "push"
    setScreens((s) => [...s, { key, title: options?.title, node, opener: document.activeElement as HTMLElement | null }])
  }, [])

  // Foco volta ao botão que abriu depois do commit (antes disso a tela de baixo ainda está inerte).
  const restore = React.useRef<HTMLElement | null>(null)
  const finishPop = React.useCallback(() => {
    restore.current = top.opener
    setScreens((s) => s.slice(0, -1))
    offset.current = 0
  }, [top.opener])

  const pop = React.useCallback(
    (velocity = 0) => {
      if (screens.length < 2) return
      animate(containerRef.current?.offsetWidth ?? 0, velocity, finishPop)
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [screens.length, finishPop, render]
  )

  // Depois de montar a tela nova: começa fora da tela e entra.
  React.useLayoutEffect(() => {
    if (pending.current === "push") {
      pending.current = null
      render(containerRef.current?.offsetWidth ?? 0)
      animate(0, 0, () => focusTop(top.key))
    } else {
      render(0)
      restore.current?.focus({ preventScroll: true })
      restore.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [top.key])

  React.useEffect(() => () => stop.current(), [])

  const onPointerDown = (e: React.PointerEvent) => {
    const box = containerRef.current?.getBoundingClientRect()
    if (!box || screens.length < 2 || animating.current || e.button !== 0 || e.clientX - box.left > EDGE) return
    drag.current = { id: e.pointerId, sx: e.clientX, sy: e.clientY, active: false }
    tracker.current.reset()
    tracker.current.add(e.clientX, e.timeStamp)
  }

  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    const dx = e.clientX - d.sx
    if (!d.active) {
      if (Math.abs(e.clientY - d.sy) > Math.abs(dx) && Math.abs(e.clientY - d.sy) > 8) {
        drag.current = null
        return
      }
      if (dx < 8) return
      d.active = true
      e.currentTarget.setPointerCapture(e.pointerId)
    }
    tracker.current.add(e.clientX, e.timeStamp)
    render(Math.max(0, Math.min(dx, containerRef.current?.offsetWidth ?? dx)))
  }

  const onPointerUp = (e: React.PointerEvent) => {
    const d = drag.current
    drag.current = null
    if (!d?.active) return
    const v = e.type === "pointercancel" ? 0 : tracker.current.get()
    const width = containerRef.current?.offsetWidth ?? 0
    if (project(offset.current, v, 0.99) > width / 2 && v > -200) {
      haptic("light")
      pop(Math.max(v, 0))
    } else animate(0, v)
  }

  const api = React.useMemo<StackApi>(
    () => ({ push, pop: () => pop(), depth: screens.length, previousTitle: below?.title }),
    [push, pop, screens.length, below?.title]
  )

  return (
    <StackContext.Provider value={api}>
      <div
        ref={containerRef}
        data-slot="stack-view"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        className={cn("relative isolate overflow-hidden bg-background", className)}
        {...props}
      >
        {screens.map((s, i) => {
          const isTop = i === screens.length - 1
          const isBelow = i === screens.length - 2
          return (
            <div
              key={s.key}
              ref={(el) => {
                if (el) layers.current.set(s.key, el)
                else layers.current.delete(s.key)
              }}
              data-slot="stack-screen"
              data-state={isTop ? "active" : "behind"}
              aria-hidden={!isTop || undefined}
              inert={!isTop}
              hidden={!isTop && !isBelow}
              className={cn(
                "absolute inset-0 overflow-y-auto overscroll-contain bg-background will-change-transform",
                isTop && i > 0 && "shadow-[-8px_0_24px_-12px_rgb(0_0_0/0.35)]",
                // Escurece a tela de baixo conforme a de cima cobre.
                isBelow && "after:pointer-events-none after:absolute after:inset-0 after:bg-scrim after:opacity-[var(--dim,0.5)]"
              )}
            >
              {s.node}
            </div>
          )
        })}
      </div>
    </StackContext.Provider>
  )
}

/** Botão Voltar do iOS: seta + título da tela anterior ("Voltar" sem título). Some na tela raiz. */
function StackBack({ className, label, ...props }: React.ComponentProps<"button"> & { label?: string }) {
  const { pop, depth, previousTitle } = useStack()
  if (depth < 2) return null
  const text = label ?? previousTitle ?? "Voltar"
  return (
    <button
      type="button"
      data-slot="stack-back"
      onClick={pop}
      className={cn(
        "-ml-2 inline-flex h-(--wc-mobile-control-sm) max-w-[50%] items-center gap-0.5 rounded-md pr-2 text-(length:--wc-mobile-text-body) text-brand outline-none",
        "transition-opacity duration-(--wc-motion-duration-fast) active:opacity-50",
        "focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-ring",
        className
      )}
      {...props}
    >
      <ChevronLeftIcon aria-hidden className="size-6 shrink-0" strokeWidth={2.4} />
      <span className="truncate">{text}</span>
    </button>
  )
}

export { StackView, StackBack }
