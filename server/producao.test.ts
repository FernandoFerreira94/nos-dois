import { describe, it, expect } from "vitest"
import * as webpush from "web-push"

describe("producao", () => {
  it("criarDeps carrega com o web-push real e o push falso funciona", async () => {
    const { criarDeps } = await import("./producao.ts")
    const k = webpush.generateVAPIDKeys()
    process.env.PUSH_FAKE = "1"
    const deps = await criarDeps({
      DATABASE_URL: "postgres://x:y@127.0.0.1:1/nada", VAPID_PUBLIC_KEY: k.publicKey, VAPID_PRIVATE_KEY: k.privateKey,
      VAPID_SUBJECT: "https://exemplo.com", DIR_COMPROVANTES: "/tmp", PORT: 0,
    } as never)
    expect((await deps.enviarPush({ endpoint: "https://push/x", keys: { p256dh: "a", auth: "b" } } as never, "{}")).statusCode).toBe(201)
    delete process.env.PUSH_FAKE
    await deps.sql.end()
  })
})
