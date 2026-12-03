"use client"

import * as React from "react"
import { CheckIcon, FileIcon, FileTextIcon, RotateCcwIcon, UploadCloudIcon, XIcon } from "lucide-react"

import { cn } from "@/lib/utils"
import { createEta, formatRemaining } from "@/lib/eta"
import { Button } from "@/components/ui/button"

// Novo (sem equivalente no shadcn): envio de arquivos sem dependência. Arrastar e soltar, colar (Ctrl+V),
// botão real para teclado/leitor de tela, validação de tipo/tamanho/quantidade com mensagem em pt-BR,
// prévia de imagem, progresso por arquivo, cancelar, tentar de novo e anúncio de cada resultado.
// Com `name`, o <input type="file"> fica sincronizado e o formulário nativo envia os arquivos.
type UploadStatus = "ready" | "uploading" | "done" | "error"

type UploadFile = {
  id: string
  file: File
  status: UploadStatus
  /** 0–100 */
  progress: number
  error?: string
  /** URL local para prévia de imagem (revogada ao remover). */
  preview?: string
  /** Erro de validação: não adianta tentar de novo. */
  rejected?: boolean
}

type UploadFn = (file: File, ctx: { onProgress: (pct: number) => void; signal: AbortSignal }) => Promise<void>

type FileUploadProps = Omit<React.ComponentProps<"div">, "onChange"> & {
  /** Igual ao atributo do input: ".pdf,image/*". */
  accept?: string
  /** Bytes. */
  maxSize?: number
  maxFiles?: number
  multiple?: boolean
  disabled?: boolean
  name?: string
  id?: string
  /** Envia cada arquivo assim que entra. Sem ela, os arquivos só ficam selecionados. */
  upload?: UploadFn
  onFilesChange?: (files: UploadFile[]) => void
  /** Texto de ajuda; padrão gerado de accept/maxSize ("PDF ou imagem, até 10 MB"). */
  hint?: React.ReactNode
  /** Resumo do lote ("Enviando 3 de 8" + barra + "Cerca de 20 s restantes"). Padrão: com `multiple` e `upload`. */
  summary?: boolean
  "aria-describedby"?: string
  "aria-invalid"?: boolean
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  const units = ["KB", "MB", "GB"]
  let v = bytes / 1024
  let u = 0
  while (v >= 1024 && u < units.length - 1) {
    v /= 1024
    u++
  }
  return `${v.toLocaleString("pt-BR", { maximumFractionDigits: v < 10 ? 1 : 0 })} ${units[u]}`
}

function matchesAccept(file: File, accept?: string) {
  if (!accept) return true
  const name = file.name.toLowerCase()
  const type = file.type.toLowerCase()
  return accept
    .split(",")
    .map((t) => t.trim().toLowerCase())
    .some((t) => (t.startsWith(".") ? name.endsWith(t) : t.endsWith("/*") ? type.startsWith(t.slice(0, -1)) : type === t))
}

function describeAccept(accept?: string) {
  if (!accept) return null
  const names = accept.split(",").map((t) => {
    t = t.trim()
    if (t === "image/*") return "imagem"
    if (t === "video/*") return "vídeo"
    if (t === "audio/*") return "áudio"
    if (t === "application/pdf") return "PDF"
    return t.replace(/^\./, "").replace(/^.*\//, "").toUpperCase()
  })
  const unique = [...new Set(names)]
  return unique.length > 1 ? `${unique.slice(0, -1).join(", ")} ou ${unique.at(-1)}` : unique[0]
}

let seq = 0
const newId = () => `f${Date.now().toString(36)}${(seq++).toString(36)}`

function FileUpload({
  accept,
  maxSize,
  maxFiles,
  multiple = true,
  disabled = false,
  name,
  id,
  upload,
  onFilesChange,
  hint,
  summary,
  className,
  "aria-describedby": describedBy,
  "aria-invalid": invalid,
  ...props
}: FileUploadProps) {
  const autoId = React.useId()
  const inputId = id ?? `${autoId}-input`
  const hintId = `${autoId}-hint`
  const inputRef = React.useRef<HTMLInputElement>(null)
  const [files, setFiles] = React.useState<UploadFile[]>([])
  const [dragging, setDragging] = React.useState(false)
  const [notice, setNotice] = React.useState("")
  const [limitMsg, setLimitMsg] = React.useState("")
  const controllers = React.useRef(new Map<string, AbortController>())
  const filesRef = React.useRef(files)
  filesRef.current = files
  const depth = React.useRef(0)

  const onChange = React.useRef(onFilesChange)
  onChange.current = onFilesChange
  React.useEffect(() => {
    onChange.current?.(files)
    // Mantém o input nativo com os arquivos válidos: o envio do formulário (FormData) já os inclui.
    if (name && inputRef.current && typeof DataTransfer !== "undefined") {
      const dt = new DataTransfer()
      files.filter((f) => !f.rejected).forEach((f) => dt.items.add(f.file))
      inputRef.current.files = dt.files
    }
  }, [files, name])

  // Revoga as prévias ao desmontar.
  React.useEffect(
    () => () => {
      filesRef.current.forEach((f) => f.preview && URL.revokeObjectURL(f.preview))
      controllers.current.forEach((c) => c.abort())
    },
    []
  )

  const patch = (fileId: string, change: Partial<UploadFile>) =>
    setFiles((list) => list.map((f) => (f.id === fileId ? { ...f, ...change } : f)))

  const start = React.useCallback(
    (item: UploadFile) => {
      if (!upload) return
      const ctrl = new AbortController()
      controllers.current.set(item.id, ctrl)
      patch(item.id, { status: "uploading", progress: 0, error: undefined })
      let last = 0
      upload(item.file, {
        signal: ctrl.signal,
        onProgress: (pct) => {
          // Limita a re-renderização a passos de 1%.
          const p = Math.max(0, Math.min(100, Math.round(pct)))
          if (p !== last) patch(item.id, { progress: (last = p) })
        },
      })
        .then(() => {
          if (ctrl.signal.aborted) return
          patch(item.id, { status: "done", progress: 100 })
          setNotice(`${item.file.name} enviado.`)
        })
        .catch((err: unknown) => {
          if (ctrl.signal.aborted) return
          const msg = err instanceof Error && err.message ? err.message : "Falha no envio."
          patch(item.id, { status: "error", error: msg })
          setNotice(`${item.file.name}: ${msg}`)
        })
        .finally(() => controllers.current.delete(item.id))
    },
    [upload]
  )

  const addFiles = (list: FileList | File[]) => {
    if (disabled) return
    let incoming = Array.from(list)
    if (!incoming.length) return
    if (!multiple) incoming = incoming.slice(0, 1)
    const current = multiple ? filesRef.current.filter((f) => !f.rejected) : []
    const room = maxFiles ? maxFiles - current.length : Infinity
    setLimitMsg(incoming.length > room ? `Limite de ${maxFiles} ${maxFiles === 1 ? "arquivo" : "arquivos"}: ${incoming.length - Math.max(room, 0)} ficou de fora.` : "")
    incoming = incoming.slice(0, Math.max(room, 0))

    const items: UploadFile[] = incoming.map((file) => {
      const error = !matchesAccept(file, accept)
        ? `Tipo não aceito. Envie ${describeAccept(accept)}.`
        : maxSize && file.size > maxSize
          ? `Arquivo com ${formatBytes(file.size)}. O máximo é ${formatBytes(maxSize)}.`
          : undefined
      return {
        id: newId(),
        file,
        status: error ? "error" : upload ? "uploading" : "ready",
        progress: 0,
        error,
        rejected: !!error,
        preview: !error && file.type.startsWith("image/") ? URL.createObjectURL(file) : undefined,
      }
    })
    if (!multiple) filesRef.current.forEach((f) => f.preview && URL.revokeObjectURL(f.preview))
    setFiles((prev) => [...(multiple ? prev : []), ...items])
    const bad = items.filter((i) => i.rejected).length
    setNotice(
      `${items.length - bad} ${items.length - bad === 1 ? "arquivo adicionado" : "arquivos adicionados"}` +
        (bad ? `, ${bad} com erro.` : ".")
    )
    // Depois do estado entrar, dispara os envios.
    queueMicrotask(() => items.filter((i) => !i.rejected).forEach(start))
  }

  const remove = (item: UploadFile) => {
    controllers.current.get(item.id)?.abort()
    if (item.preview) URL.revokeObjectURL(item.preview)
    setFiles((list) => list.filter((f) => f.id !== item.id))
    setNotice(item.status === "uploading" ? `Envio de ${item.file.name} cancelado.` : `${item.file.name} removido.`)
  }

  const open = () => inputRef.current?.click()

  const help =
    hint ??
    [describeAccept(accept), maxSize && `até ${formatBytes(maxSize)}`, maxFiles && multiple && `máx. ${maxFiles} arquivos`]
      .filter(Boolean)
      .join(", ")
      .replace(/^./, (c) => c.toUpperCase())

  return (
    <div role="group" data-slot="file-upload" className={cn("grid gap-3", className)} {...props}>
      <div
        data-slot="file-upload-dropzone"
        data-dragging={dragging || undefined}
        data-disabled={disabled || undefined}
        aria-invalid={invalid || undefined}
        onClick={(e) => {
          if (!disabled && !(e.target as HTMLElement).closest("button")) open()
        }}
        onDragEnter={(e) => {
          e.preventDefault()
          depth.current++
          if (!disabled) setDragging(true)
        }}
        onDragOver={(e) => {
          e.preventDefault()
          e.dataTransfer.dropEffect = disabled ? "none" : "copy"
        }}
        onDragLeave={() => {
          if (--depth.current <= 0) {
            depth.current = 0
            setDragging(false)
          }
        }}
        onDrop={(e) => {
          e.preventDefault()
          depth.current = 0
          setDragging(false)
          addFiles(e.dataTransfer.files)
        }}
        onPaste={(e) => {
          if (e.clipboardData.files.length) {
            e.preventDefault()
            addFiles(e.clipboardData.files)
          }
        }}
        className={cn(
          "relative flex cursor-pointer flex-col items-center gap-2 rounded-lg border border-dashed border-input bg-card px-6 py-8 text-center",
          "transition-[border-color,background-color,scale] duration-(--wc-motion-duration-fast) ease-wc-out",
          "hover:border-ring/60 hover:bg-accent/40",
          "data-[dragging]:scale-[1.01] data-[dragging]:border-ring data-[dragging]:bg-accent/70 motion-reduce:data-[dragging]:scale-100",
          "aria-invalid:border-destructive",
          "data-[disabled]:pointer-events-none data-[disabled]:opacity-50"
        )}
      >
        <span
          aria-hidden
          className="grid size-11 place-items-center rounded-full bg-muted text-muted-foreground transition-transform duration-(--wc-motion-duration-base) ease-wc-spring in-data-[dragging]:-translate-y-1 in-data-[dragging]:text-brand motion-reduce:translate-y-0"
        >
          <UploadCloudIcon className="size-5" />
        </span>
        <p className="text-sm">
          <span className="font-medium">{dragging ? "Solte para enviar" : "Arraste e solte aqui"}</span>
          <span className="text-muted-foreground"> ou</span>
        </p>
        <Button type="button" variant="outline" size="sm" onClick={open} disabled={disabled} aria-describedby={[hintId, describedBy].filter(Boolean).join(" ")}>
          {multiple ? "Escolher arquivos" : "Escolher arquivo"}
        </Button>
        {help && (
          <p id={hintId} className="text-xs text-muted-foreground">
            {help}
          </p>
        )}
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          name={name}
          accept={accept}
          multiple={multiple}
          disabled={disabled}
          tabIndex={-1}
          aria-hidden
          className="sr-only"
          onChange={(e) => {
            const picked = Array.from(e.target.files ?? [])
            // Zera para o mesmo arquivo poder ser escolhido de novo; o efeito acima repõe a lista válida.
            if (!name) e.target.value = ""
            addFiles(picked)
          }}
        />
      </div>

      {limitMsg && <p className="text-sm text-destructive">{limitMsg}</p>}

      {(summary ?? (multiple && !!upload)) && <FileUploadSummary files={files} />}

      {files.length > 0 && (
        <ul data-slot="file-upload-list" aria-label="Arquivos" className="grid gap-2">
          {files.map((f) => (
            <FileUploadItem key={f.id} item={f} onRemove={() => remove(f)} onRetry={upload && !f.rejected ? () => start(f) : undefined} />
          ))}
        </ul>
      )}

      <p aria-live="polite" className="sr-only">
        {notice}
      </p>
    </div>
  )
}

/** Resumo do lote em envio: quantos, barra pelos bytes e tempo restante (`@webcode/eta`). Some quando o lote acaba. */
function FileUploadSummary({ files }: { files: UploadFile[] }) {
  const batch = files.filter((f) => !f.rejected && f.status !== "ready")
  const active = batch.some((f) => f.status === "uploading")
  const total = batch.reduce((n, f) => n + f.file.size, 0)
  const sent = batch.reduce((n, f) => n + (f.status === "done" ? f.file.size : f.status === "uploading" ? (f.file.size * f.progress) / 100 : 0), 0)
  const done = batch.filter((f) => f.status === "done").length
  const eta = React.useRef<{ total: number; est: ReturnType<typeof createEta> } | null>(null)
  if (!active) eta.current = null
  else if (!eta.current || eta.current.total !== total) eta.current = { total, est: createEta(total) }
  const remaining = active ? eta.current!.est.add(sent) : null
  if (!active || batch.length < 2) return null
  const pct = total ? Math.round((sent / total) * 100) : 0
  const label = `Enviando ${Math.min(done + 1, batch.length)} de ${batch.length}`
  return (
    <div data-slot="file-upload-summary" className="grid gap-2 rounded-lg border bg-card p-3">
      <p className="text-sm font-medium tabular-nums">{label}</p>
      <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-valuetext={`${pct}%, ${formatRemaining(remaining)}`} className="h-1.5 overflow-hidden rounded-full bg-muted">
        <div className="h-full rounded-full bg-primary transition-[width] duration-(--wc-motion-duration-fast) ease-linear" style={{ width: `${pct}%` }} />
      </div>
      <p className="text-xs text-muted-foreground tabular-nums">{formatRemaining(remaining)}</p>
    </div>
  )
}

function FileUploadItem({ item, onRemove, onRetry }: { item: UploadFile; onRemove: () => void; onRetry?: () => void }) {
  const { file, status, progress, error, preview } = item
  const Icon = file.type === "application/pdf" || file.type.startsWith("text/") ? FileTextIcon : FileIcon
  return (
    <li
      data-slot="file-upload-item"
      data-status={status}
      className={cn(
        "flex items-center gap-3 rounded-lg border bg-card p-2.5 pr-1.5 animate-in fade-in-0 slide-in-from-top-1 duration-(--wc-motion-duration-base)",
        status === "error" && "border-destructive/50"
      )}
    >
      <span className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-md bg-muted text-muted-foreground">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {preview ? <img src={preview} alt="" className="size-full object-cover" /> : <Icon className="size-5" aria-hidden />}
      </span>
      <div className="grid min-w-0 flex-1 gap-1">
        <div className="flex items-baseline gap-2">
          <p className="truncate text-sm font-medium">{file.name}</p>
          <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{formatBytes(file.size)}</span>
        </div>
        {status === "uploading" && (
          <div className="flex items-center gap-2">
            <div
              role="progressbar"
              aria-label={`Enviando ${file.name}`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progress}
              className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted"
            >
              <div
                className="h-full rounded-full bg-primary transition-[width] duration-(--wc-motion-duration-fast) ease-linear"
                style={{ width: `${progress}%` }}
              />
            </div>
            <span className="w-9 text-right text-xs text-muted-foreground tabular-nums">{progress}%</span>
          </div>
        )}
        {status === "done" && (
          <p className="flex items-center gap-1 text-xs text-success">
            <CheckIcon className="size-3.5" aria-hidden /> Enviado
          </p>
        )}
        {status === "error" && <p className="text-xs text-destructive">{error}</p>}
      </div>
      {status === "error" && onRetry && (
        <Button type="button" variant="ghost" size="icon-sm" onClick={onRetry} aria-label={`Tentar enviar ${file.name} de novo`}>
          <RotateCcwIcon />
        </Button>
      )}
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        onClick={onRemove}
        aria-label={status === "uploading" ? `Cancelar envio de ${file.name}` : `Remover ${file.name}`}
      >
        <XIcon />
      </Button>
    </li>
  )
}

export { type UploadFile, type UploadFn, FileUpload, formatBytes }
