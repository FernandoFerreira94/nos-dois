import * as React from "react"
import { mesDe } from "../../shared/dinheiro.ts"
import type { ResumoMes } from "../../shared/tipos.ts"
import { api, ErroApi } from "./api.ts"
import { trocarQuery, useLocal } from "./navegacao.ts"

const cache = new Map<string, ResumoMes>()

/** Resumo do mês da URL (?mes=AAAA-MM, padrão: mês atual em São Paulo). Mostra o último conhecido enquanto recarrega. */
export function useMes(): {
  mes: string
  resumo: ResumoMes | undefined
  carregando: boolean
  erro?: ErroApi
  irPara: (mes: string) => void
  recarregar: () => Promise<void>
} {
  const { params } = useLocal()
  const q = params.get("mes")
  const mes = q && /^\d{4}-(0[1-9]|1[0-2])$/.test(q) ? q : mesDe(new Date())
  const [resumo, setResumo] = React.useState<ResumoMes | undefined>(cache.get(mes))
  const [carregando, setCarregando] = React.useState(!cache.has(mes))
  const [erro, setErro] = React.useState<ErroApi>()

  const recarregar = React.useCallback(async () => {
    setCarregando(true)
    try {
      const r = await api<ResumoMes>(`/api/meses/${mes}`)
      cache.set(mes, r)
      setResumo(r)
      setErro(undefined)
    } catch (e) {
      if (e instanceof ErroApi && e.status !== 401) setErro(e)
    } finally {
      setCarregando(false)
    }
  }, [mes])

  React.useEffect(() => {
    setResumo(cache.get(mes))
    void recarregar()
  }, [mes, recarregar])

  return { mes, resumo, carregando, erro, irPara: (m) => trocarQuery({ mes: m }), recarregar }
}

/** Limpa o cache (depois de gravar algo que muda outro mês, como fechar o mês). */
export const esquecerMeses = () => cache.clear()
