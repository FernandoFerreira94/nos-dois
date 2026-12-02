"use client"

import * as React from "react"
import { ChevronRightIcon } from "lucide-react"
import { Slot } from "radix-ui"

import { cn } from "@/lib/utils"
import { glass } from "@/lib/glass"

// Novo (o shadcn não tem): lista agrupada do iOS (Ajustes, Saúde, Contatos). Sem dependência.
// `inset` = cartão arredondado com margem (insetGrouped); `plain` = largura toda com divisórias finas.
// Detalhes do iOS: divisória começa no texto (não sob o ícone), some na última linha; ícone em quadrado colorido;
// valor à direita em cinza; seta só quando a linha navega; destaque ao tocar aparece na hora e some com fade;
// cabeçalho em versalete pequeno e rodapé explicativo fora do cartão. Altura mínima pelo token `mobile.row` (44px).
// `stickyHeader` gruda o cabeçalho no topo ao rolar, em vidro regular (Contatos; texto pequeno pede 4.5:1). `ListRowDisclosure` abre conteúdo na
// própria linha (seta gira, `aria-expanded`), sem empurrar para outra tela.
// Modo edição: `editing` + `selected`/`onSelectedChange` no ListGroup e `value` em cada ListRow. Um círculo de
// seleção desliza da esquerda e a linha inteira vira um checkbox (Espaço marca); a seta some. Ações em lote
// (Apagar, Mover) ficam numa `bottom-toolbar` fora da lista.
// RN/Expo: SectionList com renderSectionHeader + Pressable; no SwiftUI, List { Section } .listStyle(.insetGrouped).

type EditCtx = { editing: boolean; selected: string[]; toggle: (v: string) => void }
const ListEditContext = React.createContext<EditCtx>({ editing: false, selected: [], toggle: () => {} })

function ListGroup({
  variant = "inset",
  title,
  footer,
  stickyHeader = false,
  editing = false,
  selected,
  defaultSelected = [],
  onSelectedChange,
  className,
  children,
  ...props
}: React.ComponentProps<"section"> & {
  variant?: "inset" | "plain"
  /** Cabeçalho da seção (curto, vira o nome acessível da lista). */
  title?: React.ReactNode
  /** Texto explicativo abaixo da seção. */
  footer?: React.ReactNode
  /** Cabeçalho gruda no topo do contêiner que rola (vidro regular). */
  stickyHeader?: boolean
  /** Modo edição: círculos de seleção nas linhas que têm `value`. */
  editing?: boolean
  selected?: string[]
  defaultSelected?: string[]
  onSelectedChange?: (values: string[]) => void
}) {
  const id = React.useId()
  const [inner, setInner] = React.useState(defaultSelected)
  const sel = selected ?? inner
  const toggle = React.useCallback(
    (v: string) => {
      const next = sel.includes(v) ? sel.filter((x) => x !== v) : [...sel, v]
      if (selected === undefined) setInner(next)
      onSelectedChange?.(next)
    },
    [sel, selected, onSelectedChange]
  )
  const ctx = React.useMemo(() => ({ editing, selected: sel, toggle }), [editing, sel, toggle])
  return (
    <ListEditContext.Provider value={ctx}>
    <section data-slot="list-group" data-variant={variant} className={cn("group/list text-(length:--wc-mobile-text-body)", className)} {...props}>
      {title && (
        <h3
          id={`${id}-t`}
          data-sticky={stickyHeader || undefined}
          className={cn(
            "pb-1.5 text-(length:--wc-mobile-text-footnote) font-normal text-muted-foreground uppercase px-4",
            stickyHeader && [glass("regular"), "sticky top-0 z-10 -mx-px pt-1.5 font-medium text-foreground"]
          )}
        >
          {title}
        </h3>
      )}
      <ul
        aria-labelledby={title ? `${id}-t` : undefined}
        className={cn(
          "overflow-hidden bg-card text-card-foreground",
          variant === "inset" ? "rounded-xl shadow-wc-xs" : "border-y"
        )}
      >
        {children}
      </ul>
      {footer && <p className="px-4 pt-1.5 text-(length:--wc-mobile-text-footnote) text-muted-foreground">{footer}</p>}
    </section>
    </ListEditContext.Provider>
  )
}

/** Quadrado colorido com ícone (glifo branco sobre a cor sólida do tema). */
function ListRowIcon({
  tone = "accent",
  className,
  ...props
}: React.ComponentProps<"span"> & { tone?: "accent" | "danger" | "neutral" | "success" | "warning" }) {
  return (
    <span
      data-slot="list-row-icon"
      aria-hidden
      className={cn(
        "flex size-7 shrink-0 items-center justify-center rounded-[7px] [&_svg]:size-4",
        tone === "accent" && "bg-accent-solid text-accent-solid-fg",
        tone === "danger" && "bg-danger-solid text-danger-solid-fg",
        tone === "neutral" && "bg-foreground/80 text-background",
        tone === "success" && "bg-success-soft text-success",
        tone === "warning" && "bg-warning-soft text-warning",
        className
      )}
      {...props}
    />
  )
}

function ListRow({
  icon,
  title,
  subtitle,
  detail,
  accessory,
  asChild = false,
  destructive = false,
  value,
  className,
  children,
  ...props
}: Omit<React.ComponentProps<"div">, "title"> & {
  icon?: React.ReactNode
  title?: React.ReactNode
  subtitle?: React.ReactNode
  /** Valor atual à direita (ex.: "Wi-Fi da casa", "Ativado"). */
  detail?: React.ReactNode
  /** `chevron` (navega), `check` (selecionado), um nó (Switch, Badge) ou nada. */
  accessory?: "chevron" | "check" | React.ReactNode
  /** `asChild`: a linha vira o link/botão filho (área inteira tocável, destaque ao tocar). */
  asChild?: boolean
  destructive?: boolean
  /** Identificador da linha no modo edição. */
  value?: string
}) {
  const edit = React.useContext(ListEditContext)
  const editable = edit.editing && value !== undefined
  const checked = editable && edit.selected.includes(value!)
  const interactive = asChild
  const Comp = asChild ? Slot.Root : "div"
  const body = (
    <>
      {icon}
      <span
        data-slot="list-row-body"
        className={cn(
          "flex min-h-(--wc-mobile-row) min-w-0 flex-1 items-center gap-3 py-2.5 pr-4",
          // Divisória fina alinhada ao texto, como no iOS.
          "shadow-[inset_0_-0.5px_0_var(--wc-border-strong)] group-last/row:shadow-none group-data-[variant=plain]/list:group-last/row:shadow-none"
        )}
      >
        <span className="flex min-w-0 flex-1 flex-col">
          <span className={cn("truncate", destructive && "text-danger")}>{title}</span>
          {subtitle && <span className="truncate text-(length:--wc-mobile-text-subhead) text-muted-foreground">{subtitle}</span>}
        </span>
        {detail && <span className="max-w-[45%] shrink-0 truncate text-muted-foreground">{detail}</span>}
        {editable ? null : accessory === "chevron" ? (
          <ChevronRightIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
        ) : accessory === "check" ? (
          <svg aria-hidden viewBox="0 0 16 16" className="size-4 shrink-0 text-brand">
            <path d="M3 8.5 6.5 12 13 4.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        ) : (
          accessory
        )}
      </span>
    </>
  )
  if (editable) {
    return (
      <li data-slot="list-row" data-selected={checked || undefined} className="group/row">
        <label
          data-slot="list-row-content"
          className={cn(
            "flex w-full cursor-pointer items-center gap-3 pl-4 text-left select-none",
            "transition-colors duration-(--wc-motion-duration-base) ease-wc-out hover:bg-muted/50 active:bg-muted active:duration-0",
            "has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-solid has-focus-visible:outline-ring",
            "group-first/row:rounded-t-[inherit] group-last/row:rounded-b-[inherit]",
            "group-data-selected/row:bg-brand/8",
            className
          )}
        >
          <input type="checkbox" className="peer sr-only" checked={checked} onChange={() => edit.toggle(value!)} />
          <span
            aria-hidden
            data-slot="list-row-check"
            className={cn(
              "grid size-5.5 shrink-0 place-items-center rounded-full border border-control-border transition-[background-color,border-color,scale] duration-(--wc-motion-duration-fast)",
              "motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-left-4",
              checked && "scale-105 border-primary bg-primary text-primary-foreground"
            )}
          >
            {checked && (
              <svg viewBox="0 0 16 16" className="size-3">
                <path d="M3 8.5 6.5 12 13 4.5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            )}
          </span>
          {body}
        </label>
      </li>
    )
  }
  return (
    <li data-slot="list-row" className="group/row">
      <Comp
        data-slot="list-row-content"
        className={cn(
          "flex w-full items-center gap-3 pl-4 text-left outline-none",
          interactive && [
            "cursor-pointer transition-colors duration-(--wc-motion-duration-base) ease-wc-out select-none",
            "hover:bg-muted/50 active:bg-muted active:duration-0",
            "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-solid focus-visible:outline-ring",
            "group-first/row:rounded-t-[inherit] group-last/row:rounded-b-[inherit]",
          ],
          className
        )}
        {...props}
      >
        {asChild && React.isValidElement(children)
          ? React.cloneElement(children as React.ReactElement<{ children?: React.ReactNode }>, undefined, body)
          : children ?? body}
      </Comp>
    </li>
  )
}

/** Linha que abre conteúdo logo abaixo (disclosure do iOS): seta gira, `aria-expanded`, altura animada. */
function ListRowDisclosure({
  icon,
  title,
  subtitle,
  detail,
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  children,
  className,
}: {
  icon?: React.ReactNode
  title: React.ReactNode
  subtitle?: React.ReactNode
  detail?: React.ReactNode
  open?: boolean
  defaultOpen?: boolean
  onOpenChange?: (open: boolean) => void
  /** Conteúdo revelado (texto, outra lista, controles). */
  children: React.ReactNode
  className?: string
}) {
  const [inner, setInner] = React.useState(defaultOpen)
  const open = openProp ?? inner
  const id = React.useId()
  const toggle = () => {
    if (openProp === undefined) setInner(!open)
    onOpenChange?.(!open)
  }
  return (
    <li data-slot="list-row" data-state={open ? "open" : "closed"} className={cn("group/row", className)}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={toggle}
        data-slot="list-row-content"
        className={cn(
          "flex w-full cursor-pointer items-center gap-3 pl-4 text-left outline-none select-none",
          "transition-colors duration-(--wc-motion-duration-base) ease-wc-out hover:bg-muted/50 active:bg-muted active:duration-0",
          "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-solid focus-visible:outline-ring",
          "group-first/row:rounded-t-[inherit] group-last/row:not-data-[state=open]:rounded-b-[inherit]"
        )}
      >
        {icon}
        <span
          className={cn(
            "flex min-h-(--wc-mobile-row) min-w-0 flex-1 items-center gap-3 py-2.5 pr-4",
            "shadow-[inset_0_-0.5px_0_var(--wc-border-strong)] group-last/row:group-data-[state=closed]/row:shadow-none"
          )}
        >
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate">{title}</span>
            {subtitle && <span className="truncate text-(length:--wc-mobile-text-subhead) text-muted-foreground">{subtitle}</span>}
          </span>
          {detail && <span className="max-w-[45%] shrink-0 truncate text-muted-foreground">{detail}</span>}
          <ChevronRightIcon
            aria-hidden
            className={cn(
              "size-4 shrink-0 text-muted-foreground transition-transform duration-(--wc-motion-spring-smooth-duration) ease-(--wc-motion-spring-smooth) motion-reduce:transition-none",
              open && "rotate-90 text-brand"
            )}
          />
        </span>
      </button>
      <div
        id={id}
        role="region"
        aria-label={typeof title === "string" ? title : undefined}
        inert={!open}
        className={cn(
          "grid transition-[grid-template-rows,opacity] duration-(--wc-motion-spring-smooth-duration) ease-(--wc-motion-spring-smooth) motion-reduce:transition-none",
          open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
        )}
      >
        <div className="overflow-hidden">
          <div className="py-3 pr-4 pl-4 text-(length:--wc-mobile-text-subhead) text-muted-foreground shadow-[inset_0_-0.5px_0_var(--wc-border-strong)] group-last/row:shadow-none">
            {children}
          </div>
        </div>
      </div>
    </li>
  )
}

export { ListGroup, ListRow, ListRowDisclosure, ListRowIcon }
