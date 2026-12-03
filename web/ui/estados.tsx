import * as React from "react"
import { RotateCwIcon, WifiOffIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { notify } from "@/components/ui/notification-banner"
import { Skeleton } from "@/components/ui/skeleton"
import type { ErroApi } from "../lib/api.ts"

/** Erro de carregamento com "Tentar de novo". Sem internet também avisa pelo banner. */
export function ErroCarregar({ erro, onTentar }: { erro: ErroApi; onTentar: () => void }) {
  const semRede = erro.status === 0
  React.useEffect(() => {
    if (semRede) notify({ title: "Sem internet", body: "Mostrando o que já estava no aparelho.", app: "Nós Dois", icon: <WifiOffIcon /> })
  }, [semRede])
  return (
    <Card variant="flat" role="alert" className="items-start gap-3 rounded-[28px] p-5">
      <p className="font-semibold">{semRede ? "Sem conexão" : "Não deu para carregar"}</p>
      <p className="text-sm text-muted-foreground">{erro.mensagem}</p>
      <Button type="button" variant="soft" shape="pill" onClick={onTentar}>
        <RotateCwIcon aria-hidden /> Tentar de novo
      </Button>
    </Card>
  )
}

/** Esqueleto com o mesmo desenho dos cartões da tela. */
export function EsqueletoCartoes({ n = 3 }: { n?: number }) {
  return (
    <div className="grid grid-cols-1 gap-4" aria-busy="true" aria-label="Carregando">
      {Array.from({ length: n }, (_, i) => (
        <Skeleton key={i} delay={i * 80} className="h-36 rounded-[28px]" />
      ))}
    </div>
  )
}
