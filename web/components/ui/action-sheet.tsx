"use client"

import * as React from "react"
import { Dialog as DialogPrimitive } from "radix-ui"

import { cn } from "@/lib/utils"
import { haptic } from "@/lib/gesture"
import { glass } from "@/lib/glass"

// Novo (o shadcn não tem): action sheet do iOS. Sem dependência além do Radix Dialog (já usado no registry).
// Dois blocos que flutuam acima da safe area: título/mensagem + ações (vidro espesso) e o Cancelar separado e em negrito.
// Ação `destructive` em vermelho; tocar numa ação chama `onSelect` e fecha. Sobe com a mola do tema, desce mais rápido.
// Teclado: foco vai à primeira ação, ↑/↓ andam, Esc e toque fora cancelam e o foco volta ao gatilho.
// Em telas largas (≥ sm) vira um cartão de 24rem no rodapé; para menu ancorado ao botão use DropdownMenu.
// RN/Expo: `ActionSheetIOS.showActionSheetWithOptions` ou `@expo/react-native-action-sheet`.

const SheetContext = React.createContext<{ close: () => void }>({ close: () => {} })

function ActionSheet({ open: openProp, defaultOpen = false, onOpenChange, ...props }: React.ComponentProps<typeof DialogPrimitive.Root>) {
  const [inner, setInner] = React.useState(defaultOpen)
  const open = openProp ?? inner
  const setOpen = React.useCallback(
    (o: boolean) => {
      if (openProp === undefined) setInner(o)
      onOpenChange?.(o)
    },
    [openProp, onOpenChange]
  )
  return (
    <SheetContext.Provider value={{ close: () => setOpen(false) }}>
      <DialogPrimitive.Root data-slot="action-sheet" open={open} onOpenChange={setOpen} {...props} />
    </SheetContext.Provider>
  )
}

function ActionSheetTrigger(props: React.ComponentProps<typeof DialogPrimitive.Trigger>) {
  return <DialogPrimitive.Trigger data-slot="action-sheet-trigger" {...props} />
}

function ActionSheetContent({
  title,
  description,
  cancelLabel = "Cancelar",
  className,
  children,
  ...props
}: Omit<React.ComponentProps<typeof DialogPrimitive.Content>, "title"> & {
  /** Título curto (opcional no iOS; sem ele vira só nome acessível "Ações"). */
  title?: React.ReactNode
  description?: React.ReactNode
  cancelLabel?: string
}) {
  const list = React.useRef<HTMLDivElement>(null)

  const onKeyDown = (e: React.KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key]
    if (!step) return
    const items = Array.from(e.currentTarget.querySelectorAll<HTMLElement>("[data-slot=action-sheet-action]:not(:disabled)"))
    const i = items.indexOf(document.activeElement as HTMLElement)
    e.preventDefault()
    items[(i + step + items.length) % items.length]?.focus()
  }

  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay
        data-slot="action-sheet-overlay"
        className="fixed inset-0 z-50 bg-scrim data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:duration-(--wc-motion-duration-base)"
      />
      <DialogPrimitive.Content
        data-slot="action-sheet-content"
        {...(description ? {} : { "aria-describedby": undefined })}
        onKeyDown={onKeyDown}
        onOpenAutoFocus={(e) => {
          e.preventDefault()
          list.current?.querySelector<HTMLElement>("[data-slot=action-sheet-action]:not(:disabled)")?.focus()
        }}
        className={cn(
          "fixed inset-x-0 bottom-0 z-50 mx-auto grid w-full max-w-md grid-cols-[minmax(0,1fr)] gap-2 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] outline-none sm:pb-4",
          "data-[state=open]:animate-in data-[state=open]:slide-in-from-bottom data-[state=open]:duration-(--wc-motion-default-spring-duration) data-[state=open]:ease-wc-spring",
          "data-[state=closed]:animate-out data-[state=closed]:slide-out-to-bottom data-[state=closed]:duration-(--wc-motion-duration-base) data-[state=closed]:ease-wc-in-soft",
          className
        )}
        {...props}
      >
        <div ref={list} className={cn(glass("thick"), "overflow-hidden rounded-2xl text-center")}>
          {title || description ? (
            <div className="grid gap-1 border-b border-glass-border px-4 py-3">
              {title ? (
                <DialogPrimitive.Title className="text-(length:--wc-mobile-text-footnote) font-semibold text-muted-foreground">{title}</DialogPrimitive.Title>
              ) : (
                <DialogPrimitive.Title className="sr-only">Ações</DialogPrimitive.Title>
              )}
              {description && (
                <DialogPrimitive.Description className="text-(length:--wc-mobile-text-footnote) text-muted-foreground">{description}</DialogPrimitive.Description>
              )}
            </div>
          ) : (
            <DialogPrimitive.Title className="sr-only">Ações</DialogPrimitive.Title>
          )}
          <div role="group" className="divide-y divide-glass-border">
            {children}
          </div>
        </div>
        <DialogPrimitive.Close
          data-slot="action-sheet-cancel"
          className={cn(
            "min-h-(--wc-mobile-control-lg) w-full rounded-2xl bg-popover text-(length:--wc-mobile-text-title) font-semibold text-brand shadow-wc outline-none",
            "transition-colors duration-(--wc-motion-duration-fast) active:bg-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-solid focus-visible:outline-ring"
          )}
        >
          {cancelLabel}
        </DialogPrimitive.Close>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  )
}

function ActionSheetAction({
  destructive = false,
  icon,
  onSelect,
  onClick,
  className,
  children,
  ...props
}: React.ComponentProps<"button"> & {
  destructive?: boolean
  /** Ícone à esquerda do texto (o iOS centraliza o texto; com ícone, alinha à esquerda). */
  icon?: React.ReactNode
  onSelect?: () => void
}) {
  const { close } = React.useContext(SheetContext)
  return (
    <button
      type="button"
      data-slot="action-sheet-action"
      data-destructive={destructive || undefined}
      onClick={(e) => {
        onClick?.(e)
        if (e.defaultPrevented) return
        haptic(destructive ? "warning" : "selection")
        onSelect?.()
        close()
      }}
      className={cn(
        "flex min-h-(--wc-mobile-control-lg) w-full items-center justify-center gap-3 px-4 text-(length:--wc-mobile-text-title) text-brand outline-none",
        "transition-colors duration-(--wc-motion-duration-fast) active:bg-foreground/8 disabled:text-muted-foreground",
        "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-solid focus-visible:outline-ring",
        "data-destructive:text-danger [&_svg]:size-5 [&_svg]:shrink-0",
        icon && "justify-start",
        className
      )}
      {...props}
    >
      {icon && <span aria-hidden className="grid size-6 place-items-center">{icon}</span>}
      {children}
    </button>
  )
}

export { ActionSheet, ActionSheetAction, ActionSheetContent, ActionSheetTrigger }
