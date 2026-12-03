export type AvisoPush = { titulo: string; corpo: string; url: string; tag: string }

const PADRAO: AvisoPush = { titulo: "Nós Dois", corpo: "Nova atualização nas contas", url: "/", tag: "geral" }

/** Lê o payload do push. Qualquer coisa estranha vira o aviso genérico; só aceita URL do próprio app. */
export function lerAviso(data: string | null): AvisoPush {
  if (!data) return PADRAO
  try {
    const o = JSON.parse(data) as Partial<AvisoPush>
    if (typeof o.titulo !== "string" || typeof o.corpo !== "string") return PADRAO
    const url = typeof o.url === "string" && o.url.startsWith("/") && !o.url.startsWith("//") ? o.url : "/"
    return { titulo: o.titulo, corpo: o.corpo, url, tag: typeof o.tag === "string" ? o.tag : "geral" }
  } catch {
    return PADRAO
  }
}
