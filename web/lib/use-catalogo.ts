import * as React from "react"
import type { Catalogo } from "../../shared/tipos.ts"
import { api } from "./api.ts"

let cache: Catalogo | undefined
const ouvintes = new Set<(c: Catalogo) => void>()

export async function recarregarCatalogo() {
  cache = await api<Catalogo>("/api/catalogo")
  ouvintes.forEach((f) => f(cache!))
  return cache
}

export function useCatalogo(): Catalogo | undefined {
  const [c, setC] = React.useState(cache)
  React.useEffect(() => {
    ouvintes.add(setC)
    if (!cache) void recarregarCatalogo().catch(() => {})
    return () => void ouvintes.delete(setC)
  }, [])
  return c
}
