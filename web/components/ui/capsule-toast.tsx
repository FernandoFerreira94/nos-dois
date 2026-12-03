"use client"

import * as React from "react"
import { CircleCheckIcon, InfoIcon, Loader2Icon, OctagonXIcon, TriangleAlertIcon, XIcon } from "lucide-react"

import { cn } from "@/lib/utils"
import { glass } from "@/lib/glass"
import { createPausableTimer, readingTime, type PausableTimer } from "@/lib/notice-time"

// Novo (o shadcn não tem): toast cápsula que se desdobra, na linha do Sileo e da Dynamic Island. Sem dependência.
// Nasce como pílula curta no topo (ícone + título) e, se tiver descrição ou ação, desdobra um cartão por baixo ligado à
// pílula por um "pescoço" com cantos côncavos, como uma gota; antes de sair, recolhe de volta à pílula. Cor suave do
// status (pares soft do tema, 4,5:1). O próximo aviso troca o conteúdo no lugar (morph), sem empilhar: um por vez.
// `capsule.promise()` vai de "Enviando…" (spinner) a sucesso ou erro na mesma cápsula. Passar o ponteiro ou focar abre
// e pausa; o tempo cresce com o texto (`readingTime`); erro com ação fica até a pessoa agir ou fechar (WCAG 2.2.1).
// `material="glass"`: pílula e cartão em vidro espesso, separados (vidro não funde; o pescoço é só do sólido).
// Movimento reduzido: sem escala nem desfoque, só opacidade. Anuncia em `status` (erro em `alert`), sempre montados.
// `capsule.show({ title, description, tone, action })` + `<CapsuleToastHost />` (um por app).
// RN/Expo: o mesmo desenho com Reanimated (layout animation); no iOS, Live Activity para atividade longa.

type Tone = "neutral" | "success" | "warning" | "danger" | "info" | "loading"
type CapsuleNotice = {
  title: string
  description?: string
  tone?: Tone
  icon?: React.ReactNode
  action?: { label: string; onClick: () => void }
  /** ms; padrão pelo tempo de leitura. Erro com ação: Infinity. */
  duration?: number
}
type Phase = "pill" | "open" | "closing"

let listener: ((n: CapsuleNotice | null) => void) | null = null
const send = (n: CapsuleNotice | null) => listener?.(n)
type Rest = Omit<CapsuleNotice, "title" | "tone">

const capsule = {
  show: (n: CapsuleNotice) => send(n),
  success: (title: string, r?: Rest) => send({ ...r, title, tone: "success" }),
  error: (title: string, r?: Rest) => send({ ...r, title, tone: "danger" }),
  warning: (title: string, r?: Rest) => send({ ...r, title, tone: "warning" }),
  info: (title: string, r?: Rest) => send({ ...r, title, tone: "info" }),
  dismiss: () => send(null),
  /** Uma cápsula do começo ao fim: carregando → sucesso ou erro. */
  promise<T>(
    p: Promise<T>,
    o: { loading: string; success: string | ((v: T) => Omit<CapsuleNotice, "tone">); error: string | ((e: unknown) => Omit<CapsuleNotice, "tone">) }
  ) {
    send({ title: o.loading, tone: "loading", duration: Infinity })
    p.then(
      (v) => send({ ...(typeof o.success === "string" ? { title: o.success } : o.success(v)), tone: "success" }),
      (e) => send({ ...(typeof o.error === "string" ? { title: o.error } : o.error(e)), tone: "danger" })
    )
    return p
  },
}

const ICONS: Record<Tone, React.ReactNode> = {
  neutral: <InfoIcon />,
  info: <InfoIcon />,
  success: <CircleCheckIcon />,
  warning: <TriangleAlertIcon />,
  danger: <OctagonXIcon />,
  loading: <Loader2Icon className="animate-spin" />,
}

// Fundo da cápsula (pílula, cartão e pescoço usam o mesmo).
const BG: Record<Tone, string> = {
  neutral: "[--cap-bg:var(--popover)]",
  loading: "[--cap-bg:var(--popover)]",
  info: "[--cap-bg:var(--wc-accent-soft)]",
  success: "[--cap-bg:var(--wc-success-soft)]",
  warning: "[--cap-bg:var(--wc-warning-soft)]",
  danger: "[--cap-bg:var(--wc-danger-soft)]",
}
const ICON_COLOR: Record<Tone, string> = {
  neutral: "text-muted-foreground",
  loading: "text-brand",
  info: "text-brand",
  success: "text-success",
  warning: "text-warning",
  danger: "text-danger",
}

const SPRING = "duration-(--wc-motion-spring-smooth-duration) ease-(--wc-motion-spring-smooth)"

function CapsuleToastHost({
  side = "top",
  material = "solid",
  position = "fixed",
  className,
}: {
  /** `top` (padrão, como a ilha do iPhone) ou `bottom` (o cartão abre para cima). */
  side?: "top" | "bottom"
  material?: "solid" | "glass"
  position?: "fixed" | "absolute"
  className?: string
}) {
  const [item, setItem] = React.useState<(CapsuleNotice & { key: number }) | null>(null)
  const [phase, setPhase] = React.useState<Phase>("pill")
  const [status, setStatus] = React.useState("")
  const [alert, setAlert] = React.useState("")
  const timer = React.useRef<PausableTimer | null>(null)
  const steps = React.useRef<number[]>([])
  const holds = React.useRef(new Set<string>())
  const visible = React.useRef(false)
  const glassy = material === "glass"
  const top = side === "top"

  const clearSteps = () => {
    steps.current.forEach(clearTimeout)
    steps.current = []
  }
  const later = (ms: number, f: () => void) => steps.current.push(window.setTimeout(f, ms))

  const leave = React.useCallback(() => {
    timer.current?.cancel()
    clearSteps()
    setPhase("pill")
    later(320, () => setPhase("closing"))
    later(620, () => {
      visible.current = false
      setItem(null)
    })
  }, [])

  React.useEffect(() => {
    let key = 0
    listener = (n) => {
      if (!n) return visible.current && leave()
      timer.current?.cancel()
      clearSteps()
      const tone = n.tone ?? "neutral"
      const hasBody = !!(n.description || n.action)
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
      // Mesmo key enquanto aparece: o conteúdo troca dentro da cápsula em vez de entrar de novo.
      if (!visible.current) key++
      visible.current = true
      setItem({ ...n, tone, key })
      const text = `${n.title}${n.description ? ". " + n.description : ""}`
      if (tone === "danger") setAlert(text)
      else setStatus(text)
      setPhase((p) => (p === "open" && hasBody ? "open" : "pill"))
      if (hasBody) later(reduce ? 0 : 420, () => setPhase("open"))
      else setPhase("pill")
      const duration = n.duration ?? (tone === "danger" && n.action ? Infinity : readingTime(text) * (tone === "danger" ? 1.5 : 1))
      timer.current = createPausableTimer(duration, leave)
      if (holds.current.size) timer.current.pause()
    }
    return () => {
      listener = null
      timer.current?.cancel()
      clearSteps()
    }
  }, [leave])

  const hold = (why: string, on: boolean) => {
    if (on) holds.current.add(why)
    else holds.current.delete(why)
    if (holds.current.size) {
      timer.current?.pause()
      if (item && (item.description || item.action) && phase === "pill") setPhase("open")
    } else timer.current?.resume()
  }

  const tone = item?.tone ?? "neutral"
  const open = phase === "open"
  const hasBody = !!(item?.description || item?.action)

  return (
    <div
      data-slot="capsule-toast-host"
      className={cn(
        "pointer-events-none inset-x-0 z-[66] flex justify-center px-3",
        top ? "top-0 pt-[max(0.75rem,env(safe-area-inset-top))]" : "bottom-0 pb-[max(1rem,env(safe-area-inset-bottom))]",
        position,
        className
      )}
    >
      <p role="status" className="sr-only">
        {status}
      </p>
      <p role="alert" className="sr-only">
        {alert}
      </p>
      {item && (
        <div
          key={item.key}
          data-slot="capsule-toast"
          data-tone={tone}
          data-phase={phase}
          data-material={material}
          aria-busy={tone === "loading" || undefined}
          onPointerEnter={() => hold("ponteiro", true)}
          onPointerLeave={() => hold("ponteiro", false)}
          onFocus={() => hold("foco", true)}
          onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && hold("foco", false)}
          className={cn(
            BG[tone],
            "pointer-events-auto flex w-full max-w-[380px] items-center text-foreground",
            top ? "flex-col" : "flex-col-reverse",
            glassy ? "gap-1.5" : "[filter:drop-shadow(0_0_0.5px_var(--border))_drop-shadow(0_0_0.5px_var(--border))_drop-shadow(0_10px_22px_color-mix(in_oklab,var(--foreground)_12%,transparent))]",
            "transition-[opacity,translate,scale,filter]",
            SPRING,
            top ? "origin-top starting:-translate-y-6" : "origin-bottom starting:translate-y-6",
            "starting:scale-75 starting:opacity-0 motion-reduce:starting:translate-y-0 motion-reduce:starting:scale-100",
            "data-[phase=closing]:scale-75 data-[phase=closing]:opacity-0 data-[phase=closing]:duration-(--wc-motion-duration-base) data-[phase=closing]:ease-(--wc-motion-ease-in-soft) motion-reduce:data-[phase=closing]:scale-100",
            top ? "data-[phase=closing]:-translate-y-3" : "data-[phase=closing]:translate-y-3",
            "motion-reduce:data-[phase=closing]:translate-y-0"
          )}
        >
          {/* Pílula */}
          <div
            data-slot="capsule-toast-pill"
            className={cn(
              "relative z-10 flex min-h-(--wc-density-control-md) max-w-full items-center gap-2 py-1.5 pr-4 pl-3 transition-[border-radius,background-color]",
              SPRING,
              glassy ? cn(glass("thick"), "rounded-full shadow-wc-md") : "rounded-[1.25rem] bg-(--cap-bg)",
              !glassy && open && (top ? "rounded-b-none" : "rounded-t-none")
            )}
          >
            <span key={tone} aria-hidden className={cn("grid shrink-0 place-items-center [&_svg]:size-5", ICON_COLOR[tone], "animate-in fade-in-0 zoom-in-75 motion-reduce:zoom-in-100")}>
              {item.icon ?? ICONS[tone]}
            </span>
            <span key={item.title} className="truncate text-sm font-semibold animate-in fade-in-0">
              {item.title}
            </span>
            {/* Pescoço: cantos côncavos que ligam a pílula ao cartão (só no sólido). */}
            {!glassy &&
              (["left", "right"] as const).map((s) => (
                <span
                  key={s}
                  aria-hidden
                  className={cn(
                    "pointer-events-none absolute size-4 transition-opacity",
                    SPRING,
                    top ? "-bottom-px" : "-top-px",
                    s === "left" ? "-left-4" : "-right-4",
                    open ? "opacity-100" : "opacity-0",
                    top
                      ? s === "left"
                        ? "bg-[radial-gradient(circle_at_0_0,transparent_1rem,var(--cap-bg)_calc(1rem+0.5px))]"
                        : "bg-[radial-gradient(circle_at_100%_0,transparent_1rem,var(--cap-bg)_calc(1rem+0.5px))]"
                      : s === "left"
                        ? "bg-[radial-gradient(circle_at_0_100%,transparent_1rem,var(--cap-bg)_calc(1rem+0.5px))]"
                        : "bg-[radial-gradient(circle_at_100%_100%,transparent_1rem,var(--cap-bg)_calc(1rem+0.5px))]"
                  )}
                />
              ))}
          </div>
          {/* Cartão */}
          {hasBody && (
            <div
              data-slot="capsule-toast-body"
              inert={!open}
              className={cn("grid w-full transition-[grid-template-rows,opacity,scale]", SPRING, open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] scale-x-50 opacity-0 motion-reduce:scale-x-100", top ? "origin-top" : "origin-bottom")}
            >
              <div className="min-h-0 overflow-hidden">
                <div
                  className={cn(
                    "relative flex items-start gap-3 rounded-[1.25rem] p-4 pr-11",
                    glassy ? cn(glass("thick"), "shadow-wc-md") : "bg-(--cap-bg)"
                  )}
                >
                  <div className="grid min-w-0 flex-1 gap-2.5">
                    {item.description && <p className="text-sm leading-snug text-foreground">{item.description}</p>}
                    {item.action && (
                      <button
                        type="button"
                        data-slot="capsule-toast-action"
                        onClick={() => {
                          item.action?.onClick()
                          leave()
                        }}
                        className="h-(--wc-density-control-sm) w-fit rounded-full bg-foreground px-3.5 text-sm font-semibold text-background outline-none transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid focus-visible:outline-ring pointer-coarse:min-h-(--wc-mobile-control-sm)"
                      >
                        {item.action.label}
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    data-slot="capsule-toast-close"
                    aria-label="Fechar aviso"
                    onClick={leave}
                    className="absolute top-2.5 right-2.5 grid size-(--wc-density-control-xs) place-items-center rounded-full text-foreground outline-none hover:bg-foreground/10 focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-ring"
                  >
                    <XIcon aria-hidden className="size-3.5" />
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export { CapsuleToastHost, capsule }
export type { CapsuleNotice }
