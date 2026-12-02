/** Registra o service worker em produção. Também recebe pedidos de navegação vindos do clique no aviso. */
export function registrarSw(navegar: (url: string) => void) {
  if (!("serviceWorker" in navigator) || import.meta.env.DEV) return
  navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {})
  navigator.serviceWorker.addEventListener("message", (e) => {
    if (e.data?.tipo === "navegar" && typeof e.data.url === "string") navegar(e.data.url)
  })
}
