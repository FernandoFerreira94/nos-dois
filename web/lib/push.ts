import { api } from "./api.ts"

export type EstadoAvisos = "sem-suporte" | "precisa-instalar" | "perguntar" | "ativo" | "negado"

const ehIos = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent))
const instalado = () => matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true
const temSuporte = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window

/** Em que pé estão os avisos neste aparelho. No iPhone o push só existe com o app na Tela de Início. */
export async function estadoAvisos(): Promise<EstadoAvisos> {
  if (ehIos() && !instalado()) return "precisa-instalar"
  if (!temSuporte()) return "sem-suporte"
  if (Notification.permission === "denied") return "negado"
  if (Notification.permission === "default") return "perguntar"
  const reg = await navigator.serviceWorker.getRegistration()
  const sub = await reg?.pushManager.getSubscription()
  return sub ? "ativo" : "perguntar"
}

function chaveParaBytes(base64: string) {
  const b = atob((base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/"))
  return Uint8Array.from(b, (c) => c.charCodeAt(0))
}

/** Pede a permissão (só depois de um toque da pessoa), inscreve e registra no servidor. */
export async function ativarAvisos(): Promise<EstadoAvisos> {
  const atual = await estadoAvisos()
  if (atual === "sem-suporte" || atual === "precisa-instalar") return atual
  const permissao = await Notification.requestPermission()
  if (permissao !== "granted") return permissao === "denied" ? "negado" : "perguntar"
  const reg = await navigator.serviceWorker.ready
  const { chave } = await (await fetch("/api/push/chave")).json()
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: chaveParaBytes(chave) }))
  await api("/api/push/inscricao", { method: "POST", json: sub.toJSON() })
  return "ativo"
}

export async function desativarAvisos(): Promise<EstadoAvisos> {
  const reg = await navigator.serviceWorker?.getRegistration()
  const sub = await reg?.pushManager.getSubscription()
  if (sub) {
    await api("/api/push/inscricao", { method: "DELETE", json: { endpoint: sub.endpoint } }).catch(() => {})
    await sub.unsubscribe()
  }
  return estadoAvisos()
}

/**
 * Reenvia ao servidor a inscrição que o aparelho já tem (upsert idempotente). Chamado ao abrir o app,
 * ao entrar e depois de gerar um código novo: o servidor apaga as inscrições quando o código muda.
 */
export async function sincronizarAvisos(): Promise<boolean> {
  try {
    if (typeof Notification === "undefined" || Notification.permission !== "granted") return false
    const reg = await navigator.serviceWorker?.getRegistration()
    const sub = await reg?.pushManager.getSubscription()
    if (!sub) return false
    await api("/api/push/inscricao", { method: "POST", json: sub.toJSON() })
    return true
  } catch {
    return false
  }
}
