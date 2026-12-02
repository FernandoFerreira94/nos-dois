"use client"

import * as React from "react"
import { Dialog as DrawerPrimitive } from "radix-ui"

import { cn } from "@/lib/utils"
import { animateSpring, createVelocityTracker, haptic, project, rubberband } from "@/lib/gesture"
import { glass, type Material } from "@/lib/glass"
import { useKeyboard } from "@/hooks/use-keyboard"

// Mesma API do Drawer do shadcn (vaul), sem a dependência: Radix Dialog + arrastar nativo (Pointer Events).
// WebCode: arrastar para fechar com elástico e velocidade, volta com mola do tema, puxador que também é botão
// "Fechar" (alternativa ao gesto, WCAG 2.5.7), safe-area do iOS e largura máxima no desktop.
// Detents (sheet do iOS, `snapPoints` do vaul) na direção bottom: frações da tela (0.4) ou "320px"; soltar escolhe o
// detent pelo ponto projetado da velocidade e assenta com mola física; o puxador alterna entre eles (teclado);
// o scrim só aparece a partir de `fadeFromIndex`; o corpo só rola no detent maior.
// Teclado (`keyboard="lift"`, padrão na direção bottom): com o teclado virtual aberto o sheet sobe junto e encolhe
// para caber acima dele (iOS esconde o que é fixed atrás do teclado); `ignore` mantém o comportamento antigo.
type Direction = "top" | "right" | "bottom" | "left"
type SnapPoint = number | string

type DrawerCtx = {
  direction: Direction
  setOpen: (open: boolean) => void
  snapPoints?: SnapPoint[]
  snapIndex: number
  setSnapIndex: (i: number) => void
  fadeFromIndex: number
}

const DrawerContext = React.createContext<DrawerCtx>({
  direction: "bottom",
  setOpen: () => {},
  snapIndex: 0,
  setSnapIndex: () => {},
  fadeFromIndex: 0,
})

function Drawer({
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  direction = "bottom",
  snapPoints,
  activeSnapPoint,
  setActiveSnapPoint,
  fadeFromIndex,
  ...props
}: React.ComponentProps<typeof DrawerPrimitive.Root> & {
  direction?: Direction
  /** Detents (só bottom), do menor ao maior: fração da altura da tela (0.4, 1) ou "320px". */
  snapPoints?: SnapPoint[]
  /** Detent atual (controlado), um dos valores de `snapPoints`. */
  activeSnapPoint?: SnapPoint | null
  setActiveSnapPoint?: (snap: SnapPoint) => void
  /** A partir de qual detent o scrim aparece (padrão: o último). Abaixo dele, use `modal={false}` para tocar no fundo. */
  fadeFromIndex?: number
}) {
  const [uncontrolled, setUncontrolled] = React.useState(defaultOpen)
  const open = openProp ?? uncontrolled
  const [innerSnap, setInnerSnap] = React.useState(0)
  const controlledIndex = activeSnapPoint == null ? -1 : (snapPoints?.indexOf(activeSnapPoint) ?? -1)
  const snapIndex = controlledIndex >= 0 ? controlledIndex : innerSnap
  const setOpen = React.useCallback(
    (next: boolean) => {
      if (openProp === undefined) setUncontrolled(next)
      if (next) setInnerSnap(0)
      onOpenChange?.(next)
    },
    [openProp, onOpenChange]
  )
  const setSnapIndex = React.useCallback(
    (i: number) => {
      setInnerSnap(i)
      if (snapPoints?.[i] !== undefined) setActiveSnapPoint?.(snapPoints[i])
    },
    [snapPoints, setActiveSnapPoint]
  )
  const snaps = direction === "bottom" && snapPoints?.length ? snapPoints : undefined
  const ctx = React.useMemo(
    () => ({ direction, setOpen, snapPoints: snaps, snapIndex, setSnapIndex, fadeFromIndex: fadeFromIndex ?? (snaps ? snaps.length - 1 : 0) }),
    [direction, setOpen, snaps, snapIndex, setSnapIndex, fadeFromIndex]
  )
  return (
    <DrawerContext.Provider value={ctx}>
      <DrawerPrimitive.Root data-slot="drawer" open={open} onOpenChange={setOpen} {...props} />
    </DrawerContext.Provider>
  )
}

function DrawerTrigger({ ...props }: React.ComponentProps<typeof DrawerPrimitive.Trigger>) {
  return <DrawerPrimitive.Trigger data-slot="drawer-trigger" {...props} />
}

function DrawerPortal({ ...props }: React.ComponentProps<typeof DrawerPrimitive.Portal>) {
  return <DrawerPrimitive.Portal data-slot="drawer-portal" {...props} />
}

function DrawerClose({ ...props }: React.ComponentProps<typeof DrawerPrimitive.Close>) {
  return <DrawerPrimitive.Close data-slot="drawer-close" {...props} />
}

function DrawerOverlay({ className, ...props }: React.ComponentProps<typeof DrawerPrimitive.Overlay>) {
  const { snapPoints, snapIndex, fadeFromIndex } = React.useContext(DrawerContext)
  const hidden = !!snapPoints && snapIndex < fadeFromIndex
  return (
    <DrawerPrimitive.Overlay
      data-slot="drawer-overlay"
      data-hidden={hidden || undefined}
      className={cn(
        "fixed inset-0 z-50 bg-scrim duration-(--wc-motion-duration-slow) supports-backdrop-filter:backdrop-blur-[2px] data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0",
        "transition-opacity duration-(--wc-motion-duration-slow) data-hidden:pointer-events-none data-hidden:opacity-0",
        className
      )}
      {...props}
    />
  )
}

const SIDES: Record<Direction, string> = {
  bottom:
    "inset-x-0 bottom-0 mx-auto max-h-[85dvh] w-full max-w-2xl rounded-t-2xl border-t pb-[env(safe-area-inset-bottom)] data-[state=open]:slide-in-from-bottom data-[state=closed]:slide-out-to-bottom sm:border-x",
  top: "inset-x-0 top-0 mx-auto max-h-[85dvh] w-full max-w-2xl rounded-b-2xl border-b pt-[env(safe-area-inset-top)] data-[state=open]:slide-in-from-top data-[state=closed]:slide-out-to-top sm:border-x",
  right:
    "inset-y-0 right-0 w-3/4 border-l pr-[env(safe-area-inset-right)] data-[state=open]:slide-in-from-right data-[state=closed]:slide-out-to-right sm:max-w-sm",
  left: "inset-y-0 left-0 w-3/4 border-r pl-[env(safe-area-inset-left)] data-[state=open]:slide-in-from-left data-[state=closed]:slide-out-to-left sm:max-w-sm",
}

const IGNORE_DRAG = "input, textarea, select, [contenteditable], [data-drawer-no-drag]"

/** Arrastar no sentido de saída fecha (30% do tamanho ou gesto rápido); no sentido oposto, elástico. */
function useDragToClose(direction: Direction, close: () => void) {
  const ref = React.useRef<HTMLDivElement>(null)
  const drag = React.useRef<{ id: number; start: number; last: number; t: number; v: number; active: boolean } | null>(null)
  const dragged = React.useRef(false)
  const vertical = direction === "bottom" || direction === "top"
  const sign = direction === "bottom" || direction === "right" ? 1 : -1
  const coord = (e: React.PointerEvent) => (vertical ? e.clientY : e.clientX)

  const setOffset = (px: number | null) => {
    const el = ref.current
    if (!el) return
    el.style.transform = px === null ? "" : vertical ? `translate3d(0, ${px}px, 0)` : `translate3d(${px}px, 0, 0)`
  }

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest(IGNORE_DRAG)) return
    // Lista rolada: o gesto é de rolagem, não de fechar.
    for (let el = e.target as HTMLElement | null; el && el !== ref.current; el = el.parentElement)
      if ((vertical ? el.scrollTop : el.scrollLeft) !== 0) return
    const p = coord(e)
    drag.current = { id: e.pointerId, start: p, last: p, t: e.timeStamp, v: 0, active: false }
    dragged.current = false
  }

  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current
    const el = ref.current
    if (!d || !el || e.pointerId !== d.id) return
    const p = coord(e)
    if (!d.active) {
      if (Math.abs(p - d.start) < 6) return
      d.active = true
      dragged.current = true
      el.setPointerCapture(e.pointerId)
      el.style.transition = "none"
    }
    const dt = e.timeStamp - d.t
    if (dt > 0) d.v = ((p - d.last) * sign) / dt
    d.last = p
    d.t = e.timeStamp
    const delta = (p - d.start) * sign
    setOffset((delta >= 0 ? delta : -Math.sqrt(-delta) * 2) * sign)
  }

  const onPointerEnd = (e: React.PointerEvent) => {
    const d = drag.current
    const el = ref.current
    drag.current = null
    if (!d?.active || !el) return
    const size = vertical ? el.offsetHeight : el.offsetWidth
    const delta = (coord(e) - d.start) * sign
    if (e.type !== "pointercancel" && (delta > size * 0.3 || d.v > 0.5)) {
      el.style.transition = ""
      close() // a animação de saída parte da posição atual do arraste
      return
    }
    el.style.transition = "transform var(--wc-motion-default-spring-duration, 400ms) var(--wc-motion-default-spring, ease-out)"
    setOffset(null)
  }

  // Um arraste que começou em cima de um botão não vira clique.
  const onClickCapture = (e: React.MouseEvent) => {
    if (dragged.current) {
      e.preventDefault()
      e.stopPropagation()
      dragged.current = false
    }
  }

  return { ref, onPointerDown, onPointerMove, onPointerUp: onPointerEnd, onPointerCancel: onPointerEnd, onClickCapture }
}

const toPx = (p: SnapPoint) => (typeof p === "number" ? p * window.innerHeight : parseFloat(p))

/** Detents: arrasta entre alturas; o ponto projetado pela velocidade escolhe o detent (ou fecha abaixo do menor). */
function useSnapDrag(enabled: boolean) {
  const { snapPoints = [], snapIndex, setSnapIndex, setOpen } = React.useContext(DrawerContext)
  const ref = React.useRef<HTMLDivElement>(null)
  const offset = React.useRef<number | null>(null)
  const velocity = React.useRef(0)
  const stop = React.useRef<() => void>(() => {})
  const drag = React.useRef<{ id: number; start: number; from: number; active: boolean } | null>(null)
  const tracker = React.useRef(createVelocityTracker())
  const dragged = React.useRef(false)
  const [height, setHeight] = React.useState<number | null>(null)

  const heights = () => snapPoints.map(toPx)
  const offsets = () => {
    const h = heights()
    const max = Math.max(...h)
    return h.map((x) => max - x)
  }
  const render = (px: number) => {
    offset.current = px
    if (ref.current) ref.current.style.transform = `translate3d(0,${px}px,0)`
  }

  React.useLayoutEffect(() => {
    if (!enabled) return
    const measure = () => setHeight(Math.max(...heights()))
    measure()
    window.addEventListener("resize", measure)
    return () => window.removeEventListener("resize", measure)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, snapPoints.join()])

  // Detent mudou (gesto, puxador ou controlado): assenta com mola. Na abertura, posiciona direto (a entrada é do CSS).
  React.useLayoutEffect(() => {
    if (!enabled || height === null) return
    const to = offsets()[snapIndex] ?? 0
    if (offset.current === null) return render(to)
    stop.current()
    stop.current = animateSpring({ from: offset.current, to, velocity: velocity.current, onUpdate: render })
    velocity.current = 0
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, snapIndex, height])

  // O conteúdo do Radix monta a cada abertura: começa no detent atual, sem animar de onde parou.
  const target = React.useRef(() => (height === null ? null : (offsets()[snapIndex] ?? 0)))
  target.current = () => (height === null ? null : (offsets()[snapIndex] ?? 0))
  const setRef = React.useCallback((el: HTMLDivElement | null) => {
    ref.current = el
    stop.current()
    offset.current = null
    const to = el && target.current()
    if (to !== null && to !== undefined && el) render(to)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  React.useEffect(() => () => stop.current(), [])

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest(IGNORE_DRAG)) return
    for (let el = e.target as HTMLElement | null; el && el !== ref.current; el = el.parentElement) if (el.scrollTop !== 0) return
    stop.current()
    drag.current = { id: e.pointerId, start: e.clientY, from: offset.current ?? 0, active: false }
    dragged.current = false
    tracker.current.reset()
    tracker.current.add(e.clientY, e.timeStamp)
  }
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d || e.pointerId !== d.id) return
    const dy = e.clientY - d.start
    if (!d.active) {
      if (Math.abs(dy) < 6) return
      // No detent maior, puxar para cima é rolar o corpo, não arrastar.
      if (dy < 0 && d.from <= 0) {
        drag.current = null
        return
      }
      d.active = true
      dragged.current = true
      e.currentTarget.setPointerCapture(e.pointerId)
    }
    tracker.current.add(e.clientY, e.timeStamp)
    const next = d.from + dy
    render(next < 0 ? rubberband(next, window.innerHeight) : next)
  }
  const onPointerEnd = (e: React.PointerEvent) => {
    const d = drag.current
    drag.current = null
    if (!d?.active || offset.current === null) return
    const v = e.type === "pointercancel" ? 0 : tracker.current.get()
    const target = project(offset.current, v, 0.99)
    const o = offsets()
    const closeAt = Math.max(...o) + Math.min(...heights())
    let best = 0
    o.forEach((x, i) => {
      if (Math.abs(x - target) < Math.abs(o[best] - target)) best = i
    })
    // Fecha a partir da posição atual (a animação de saída do CSS parte dela).
    if (Math.abs(closeAt - target) < Math.abs(o[best] - target)) return setOpen(false)
    velocity.current = v
    if (best !== snapIndex) {
      haptic("selection")
      setSnapIndex(best)
    } else {
      stop.current()
      stop.current = animateSpring({ from: offset.current, to: o[best], velocity: v, onUpdate: render })
    }
  }
  const onClickCapture = (e: React.MouseEvent) => {
    if (dragged.current) {
      e.preventDefault()
      e.stopPropagation()
      dragged.current = false
    }
  }
  return {
    ref: setRef,
    height,
    handlers: { onPointerDown, onPointerMove, onPointerUp: onPointerEnd, onPointerCancel: onPointerEnd, onClickCapture },
  }
}

function DrawerContent({
  className,
  children,
  material = "solid",
  keyboard = "lift",
  style,
  ...props
}: React.ComponentProps<typeof DrawerPrimitive.Content> & {
  /** `glass`: vidro espesso do tema (ADR 0014), o conteúdo de trás aparece desfocado. */
  material?: Material
  /** Na direção bottom: `lift` sobe acima do teclado virtual e encolhe para caber; `ignore` fica parado. */
  keyboard?: "lift" | "ignore"
}) {
  const { direction, setOpen, snapPoints, snapIndex, setSnapIndex } = React.useContext(DrawerContext)
  const kb = useKeyboard()
  const lift = keyboard === "lift" && direction === "bottom" && kb.open ? kb.height : 0
  const close = useDragToClose(direction, () => setOpen(false))
  const snap = useSnapDrag(!!snapPoints)
  const { ref, ...handlers } = snapPoints ? { ref: snap.ref, ...snap.handlers } : close
  const vertical = direction === "bottom" || direction === "top"
  const last = (snapPoints?.length ?? 1) - 1
  return (
    <DrawerPortal>
      <DrawerOverlay />
      <DrawerPrimitive.Content
        ref={ref}
        data-slot="drawer-content"
        data-vaul-drawer-direction={direction}
        data-material={material}
        data-snap={snapPoints ? (snapIndex === last ? "full" : "partial") : undefined}
        data-keyboard={lift ? "open" : undefined}
        style={{
          ...(snapPoints && snap.height ? { height: snap.height, maxHeight: "none" } : null),
          // Teclado aberto: base acima dele, altura limitada ao que sobra (o detent cede ao teclado).
          ...(lift ? { bottom: lift, maxHeight: `calc(100dvh - ${lift}px - 1rem)`, paddingBottom: 0 } : null),
          ...style,
        }}
        className={cn(
          "group/drawer-content fixed z-50 flex flex-col bg-popover text-popover-foreground shadow-wc-lg outline-none select-none",
          "data-[state=open]:animate-in data-[state=open]:duration-(--wc-motion-default-spring-duration) data-[state=open]:ease-wc-spring",
          "data-[state=closed]:animate-out data-[state=closed]:duration-(--wc-motion-duration-base) data-[state=closed]:ease-wc-in-soft",
          SIDES[direction],
          direction === "bottom" && "transition-[bottom,max-height] duration-(--wc-motion-duration-base) ease-wc-out motion-reduce:transition-none",
          material === "glass" && glass("thick"),
          className
        )}
        {...handlers}
        {...props}
      >
        {snapPoints ? (
          <button
            type="button"
            data-slot="drawer-handle"
            aria-label={snapIndex === last ? "Recolher" : "Expandir"}
            onClick={() => setSnapIndex(snapIndex === last ? 0 : snapIndex + 1)}
            className="group/handle mx-auto flex h-6 w-16 shrink-0 cursor-grab touch-none items-center justify-center rounded-full outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-ring active:cursor-grabbing"
          >
            <span className="h-1.5 w-10 rounded-full bg-border-strong transition-colors duration-(--wc-motion-duration-fast) group-hover/handle:bg-muted-foreground" />
          </button>
        ) : vertical && (
          <DrawerPrimitive.Close
            data-slot="drawer-handle"
            className={cn(
              "group/handle mx-auto flex h-6 w-16 shrink-0 cursor-grab touch-none items-center justify-center rounded-full outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-ring active:cursor-grabbing",
              direction === "top" && "order-last"
            )}
          >
            <span className="h-1.5 w-10 rounded-full bg-border-strong transition-colors duration-(--wc-motion-duration-fast) group-hover/handle:bg-muted-foreground" />
            <span className="sr-only">Fechar</span>
          </DrawerPrimitive.Close>
        )}
        {children}
      </DrawerPrimitive.Content>
    </DrawerPortal>
  )
}

function DrawerHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="drawer-header"
      className={cn(
        "flex touch-none flex-col gap-1 p-4 group-data-[vaul-drawer-direction=bottom]/drawer-content:text-center group-data-[vaul-drawer-direction=top]/drawer-content:text-center md:gap-1.5 md:text-left",
        className
      )}
      {...props}
    />
  )
}

/** Área rolável entre cabeçalho e rodapé (texto selecionável; rolar não fecha). */
function DrawerBody({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="drawer-body"
      className={cn(
        "min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 select-text group-data-[snap=partial]/drawer-content:overflow-hidden",
        className
      )}
      {...props}
    />
  )
}

function DrawerFooter({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="drawer-footer" className={cn("mt-auto flex flex-col gap-2 p-4", className)} {...props} />
}

function DrawerTitle({ className, ...props }: React.ComponentProps<typeof DrawerPrimitive.Title>) {
  return (
    <DrawerPrimitive.Title
      data-slot="drawer-title"
      className={cn("text-lg leading-tight font-semibold tracking-tight", className)}
      {...props}
    />
  )
}

function DrawerDescription({ className, ...props }: React.ComponentProps<typeof DrawerPrimitive.Description>) {
  return (
    <DrawerPrimitive.Description
      data-slot="drawer-description"
      className={cn("text-sm text-muted-foreground", className)}
      {...props}
    />
  )
}

export {
  Drawer,
  DrawerBody,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerOverlay,
  DrawerPortal,
  DrawerTitle,
  DrawerTrigger,
}
