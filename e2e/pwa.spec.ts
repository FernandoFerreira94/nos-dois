import { test, expect } from "@playwright/test"

test("manifest instalável", async ({ request }) => {
  const r = await request.get("/manifest.webmanifest")
  expect(r.ok()).toBe(true)
  const m = await r.json()
  expect(m.display).toBe("standalone")
  expect(m.name).toBe("Nós Dois")
  expect(m.lang).toBe("pt-BR")
  expect(m.icons.some((i: { sizes: string }) => i.sizes === "512x512")).toBe(true)
})

test("service worker fica pronto", async ({ page }) => {
  await page.goto("/")
  const escopo = await page.evaluate(async () => (await navigator.serviceWorker.ready).scope)
  expect(escopo).toMatch(/\/$/)
})
