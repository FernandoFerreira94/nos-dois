"use client"

import * as React from "react"
import { ChevronsUpDownIcon } from "lucide-react"

import { cn } from "@/lib/utils"
import { haptic } from "@/lib/gesture"
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { ListGroup, ListRow } from "@/components/ui/list-group"
import { SearchBar } from "@/components/ui/search-bar"
import { StackBack, useStackOptional } from "@/components/ui/stack-view"

// Novo (o shadcn não tem): seleção do iOS dentro de lista agrupada (Ajustes, formulário de app). Sem dependência.
// Uma linha mostra o nome e o valor atual; o jeito de escolher muda com `mode`:
// - `push` (padrão): a lista de opções entra como tela nova na <StackView> (Voltar com o título), check na escolhida
//   e volta sozinha ao escolher. Fora de uma pilha vira `inline`.
// - `inline`: as opções abrem logo abaixo da linha, na mesma lista (poucas opções, ex.: aparência).
// - `menu`: botão pop-up com ⌃⌄ que abre um menu ancorado na linha (iOS 14+), para 2 a 7 opções curtas.
// Opções com `description` ganham uma segunda linha; `searchable` põe busca no topo da tela (listas longas: país, banco).
// Leitor de tela: cada opção é `role="radio"` com `aria-checked`, numa lista com o nome da linha. RN/Expo: Picker do @expo/ui ou tela própria na pilha.

export type SelectListOption = { value: string; label: string; description?: string; disabled?: boolean }

type Props = {
  /** Nome da linha ("Banco", "Aparência"). */
  title: string
  icon?: React.ReactNode
  options: SelectListOption[]
  value?: string
  defaultValue?: string
  onValueChange?: (value: string) => void
  mode?: "push" | "inline" | "menu"
  /** Texto quando nada foi escolhido. */
  placeholder?: string
  /** Busca no topo da tela (modo `push`). */
  searchable?: boolean
  /** Explicação abaixo das opções (modo `push`). */
  footer?: React.ReactNode
  /** No `push`, volta ao escolher. Desligue em escolhas que o usuário compara (ex.: toque). */
  closeOnSelect?: boolean
}

function SelectList({
  title,
  icon,
  options,
  value: valueProp,
  defaultValue,
  onValueChange,
  mode = "push",
  placeholder = "Nenhum",
  searchable = false,
  footer,
  closeOnSelect = true,
}: Props) {
  const stack = useStackOptional()
  const [inner, setInner] = React.useState(defaultValue)
  const value = valueProp ?? inner
  const [open, setOpen] = React.useState(false)
  const id = React.useId()
  const trigger = React.useRef<HTMLButtonElement>(null)
  const current = options.find((o) => o.value === value)

  const choose = (v: string) => {
    if (valueProp === undefined) setInner(v)
    haptic("selection")
    onValueChange?.(v)
  }

  const effective = mode === "push" && !stack ? "inline" : mode

  if (effective === "menu") {
    return (
      <ListRow
        icon={icon}
        title={<span id={`${id}-t`}>{title}</span>}
        accessory={
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-labelledby={`${id}-t ${id}-v`}
              data-slot="select-list-menu"
              className="-my-2 inline-flex min-h-(--wc-mobile-control-sm) max-w-[60%] items-center gap-1 rounded-md pl-2 text-muted-foreground outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-ring data-[state=open]:text-foreground"
            >
              <span id={`${id}-v`} className="truncate">{current?.label ?? placeholder}</span>
              <ChevronsUpDownIcon aria-hidden className="size-4 shrink-0" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-48">
              <DropdownMenuRadioGroup value={value} onValueChange={choose}>
                {options.map((o) => (
                  <DropdownMenuRadioItem key={o.value} value={o.value} disabled={o.disabled} className="text-(length:--wc-mobile-text-body)">
                    {o.label}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        }
      />
    )
  }

  if (effective === "inline") {
    // Esc recolhe as opções (teclado na web) e devolve o foco à linha.
    const collapseOnEsc = (e: React.KeyboardEvent) => {
      if (e.key !== "Escape" || !open) return
      e.preventDefault()
      e.stopPropagation()
      setOpen(false)
      trigger.current?.focus()
    }
    return (
      <>
        <ListRow
          asChild
          icon={icon}
          title={title}
          detail={open ? undefined : current?.label ?? placeholder}
          accessory={
            <svg aria-hidden viewBox="0 0 16 16" className={cn("size-4 shrink-0 text-muted-foreground transition-transform duration-(--wc-motion-duration-base) ease-wc-out", open && "rotate-90")}>
              <path d="M6 3.5 10.5 8 6 12.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          }
        >
          <button type="button" ref={trigger} aria-expanded={open} aria-controls={`${id}-o`} onClick={() => setOpen((o) => !o)} onKeyDown={collapseOnEsc} />
        </ListRow>
        <li id={`${id}-o`} hidden={!open} onKeyDown={collapseOnEsc} className="motion-safe:animate-in motion-safe:fade-in motion-safe:duration-(--wc-motion-duration-base)">
          <ul aria-label={title} className="bg-sunken/60">
            {options.map((o) => (
              <Option key={o.value} option={o} checked={o.value === value} onPick={() => choose(o.value)} indent={!!icon} />
            ))}
          </ul>
        </li>
      </>
    )
  }

  return (
    <ListRow asChild icon={icon} title={title} detail={current?.label ?? placeholder} accessory="chevron">
      <button
        type="button"
        data-slot="select-list-trigger"
        onClick={() =>
          stack!.push(
            <SelectListScreen
              title={title}
              options={options}
              initial={value}
              searchable={searchable}
              footer={footer}
              closeOnSelect={closeOnSelect}
              onPick={choose}
            />,
            { title }
          )
        }
      />
    </ListRow>
  )
}

/** Tela de opções (modo `push`). Guarda a escolha própria porque a pilha não re-renderiza telas já empilhadas. */
function SelectListScreen({
  title,
  options,
  initial,
  searchable,
  footer,
  closeOnSelect,
  onPick,
}: {
  title: string
  options: SelectListOption[]
  initial?: string
  searchable: boolean
  footer?: React.ReactNode
  closeOnSelect: boolean
  onPick: (value: string) => void
}) {
  // Pilha lida aqui (e não no gatilho): o `pop` capturado no push ainda acha que só há uma tela.
  const stack = useStackOptional()
  const [value, setValue] = React.useState(initial)
  const [q, setQ] = React.useState("")
  const norm = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase()
  const shown = q ? options.filter((o) => norm(o.label).includes(norm(q))) : options
  return (
    <div data-slot="select-list-screen" className="min-h-full bg-sunken pb-8">
      <div className="flex h-(--wc-mobile-control-sm) items-center px-4">
        <StackBack />
      </div>
      <h2 className="px-4 pb-3 text-(length:--wc-mobile-text-title) leading-tight font-bold">{title}</h2>
      {searchable && <SearchBar className="px-4 pb-3" cancel="never" value={q} onValueChange={setQ} placeholder={`Buscar ${title.toLowerCase()}`} />}
      <ListGroup className="px-4" footer={footer}>
        {shown.length ? (
          shown.map((o) => (
            <Option
              key={o.value}
              option={o}
              checked={o.value === value}
              onPick={() => {
                setValue(o.value)
                onPick(o.value)
                if (closeOnSelect) setTimeout(() => stack?.pop(), 180) // deixa ver o check antes de voltar
              }}
            />
          ))
        ) : (
          <li className="px-4 py-3 text-muted-foreground">Nada encontrado para “{q}”</li>
        )}
      </ListGroup>
    </div>
  )
}

function Option({ option, checked, onPick, indent }: { option: SelectListOption; checked: boolean; onPick: () => void; indent?: boolean }) {
  return (
    <ListRow
      asChild
      className={cn(indent && "pl-15")}
      title={option.label}
      subtitle={option.description}
      accessory={checked ? "check" : <span aria-hidden className="size-4 shrink-0" />}
    >
      <button type="button" role="radio" aria-checked={checked} disabled={option.disabled} onClick={onPick} className="disabled:opacity-50" />
    </ListRow>
  )
}

export { SelectList }
