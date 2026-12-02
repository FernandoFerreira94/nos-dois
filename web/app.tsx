import * as React from "react"
import { useLocal } from "./lib/navegacao.ts"
import { sessaoAtual } from "./lib/sessao.ts"
import { navegar } from "./lib/navegacao.ts"
import { QuemEVoce } from "./telas/quem-e-voce.tsx"
import { Inicio } from "./telas/inicio.tsx"
import { Ajustes } from "./telas/ajustes.tsx"

export function App() {
  const { caminho } = useLocal()
  const logado = !!sessaoAtual()

  React.useEffect(() => {
    if (!logado && caminho !== "/entrar") navegar("/entrar", { substituir: true })
  }, [logado, caminho])

  if (!logado || caminho === "/entrar") return <QuemEVoce />
  switch (caminho) {
    case "/ajustes":
      return <Ajustes />
    default:
      return <Inicio />
  }
}
