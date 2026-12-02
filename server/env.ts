export type Env = {
  DATABASE_URL: string
  PORT: number
  VAPID_PUBLIC_KEY: string
  VAPID_PRIVATE_KEY: string
  VAPID_SUBJECT: string
  DIR_COMPROVANTES: string
}

const OBRIGATORIAS = ["DATABASE_URL", "VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY", "VAPID_SUBJECT", "DIR_COMPROVANTES"] as const

export function lerEnv(fonte: NodeJS.ProcessEnv = process.env): Env {
  for (const nome of OBRIGATORIAS) {
    if (!fonte[nome]) throw new Error(`Variável de ambiente ausente: ${nome}`)
  }
  return {
    DATABASE_URL: fonte.DATABASE_URL!,
    PORT: Number(fonte.PORT ?? 3000),
    VAPID_PUBLIC_KEY: fonte.VAPID_PUBLIC_KEY!,
    VAPID_PRIVATE_KEY: fonte.VAPID_PRIVATE_KEY!,
    VAPID_SUBJECT: fonte.VAPID_SUBJECT!,
    DIR_COMPROVANTES: fonte.DIR_COMPROVANTES!,
  }
}
