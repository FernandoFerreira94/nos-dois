import postgres from "postgres"
import * as webpush from "web-push"
import type { Env } from "./env.ts"
import type { Deps } from "./index.ts"

export async function criarDeps(env: Env): Promise<Deps> {
  webpush.setVapidDetails(env.VAPID_SUBJECT, env.VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY)
  const sql = postgres(env.DATABASE_URL, { max: 5 })
  return {
    sql,
    agora: () => new Date(),
    dirComprovantes: env.DIR_COMPROVANTES,
    vapidPublica: env.VAPID_PUBLIC_KEY,
    pix: { fernando: process.env.PIX_FERNANDO || null, fernanda: process.env.PIX_FERNANDA || null },
    enviarPush: async (sub, payload) => {
      if (process.env.PUSH_FAKE === "1") {
        console.log("[push fake]", sub.endpoint, payload)
        return { statusCode: 201 }
      }
      try {
        const r = await webpush.sendNotification(sub, payload, { TTL: 60 * 60 * 24, urgency: "normal" })
        return { statusCode: r.statusCode }
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode
        if (status) return { statusCode: status }
        throw e
      }
    },
  }
}
