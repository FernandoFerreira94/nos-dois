/// <reference lib="webworker" />
import { precacheAndRoute, cleanupOutdatedCaches, createHandlerBoundToURL } from "workbox-precaching"
import { NavigationRoute, registerRoute } from "workbox-routing"
import { lerAviso } from "./ler-aviso.ts"

declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: Array<{ url: string; revision: string | null }> }

// Só o shell do app vai para o cache. Nenhuma resposta de /api é guardada.
precacheAndRoute(self.__WB_MANIFEST)
cleanupOutdatedCaches()
registerRoute(new NavigationRoute(createHandlerBoundToURL("/index.html"), { denylist: [/^\/api\//] }))

self.addEventListener("install", () => void self.skipWaiting())
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()))

self.addEventListener("push", (e) => {
  const aviso = lerAviso(e.data?.text() ?? null)
  e.waitUntil(
    self.registration.showNotification(aviso.titulo, {
      body: aviso.corpo,
      tag: aviso.tag,
      data: { url: aviso.url },
      icon: "/icones/icone-192.png",
      badge: "/icones/badge-96.png",
    }),
  )
})

self.addEventListener("notificationclick", (e) => {
  e.notification.close()
  const url = new URL((e.notification.data as { url?: string })?.url ?? "/", self.location.origin).href
  e.waitUntil(
    (async () => {
      const janelas = await self.clients.matchAll({ type: "window", includeUncontrolled: true })
      const aberta = janelas.find((j) => new URL(j.url).origin === self.location.origin) as WindowClient | undefined
      if (aberta) {
        await aberta.focus()
        await aberta.navigate(url).catch(() => aberta.postMessage({ tipo: "navegar", url }))
        return
      }
      await self.clients.openWindow(url)
    })(),
  )
})
