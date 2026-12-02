export type InscricaoPush = { endpoint: string; keys: { p256dh: string; auth: string } }
export type EnviarPush = (sub: InscricaoPush, payload: string) => Promise<{ statusCode: number }>
