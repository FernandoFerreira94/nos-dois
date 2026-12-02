import * as React from "react"
import { navegar, useLocal } from "./lib/navegacao.ts"
import { sessaoAtual } from "./lib/sessao.ts"
import { sincronizarAvisos } from "./lib/push.ts"
import { Ajustes } from "./telas/ajustes.tsx"
import { Contas } from "./telas/contas.tsx"
import { Inicio } from "./telas/inicio.tsx"
import { NovaConta } from "./telas/nova-conta.tsx"
import { QuemEVoce } from "./telas/quem-e-voce.tsx"
import { Resumo } from "./telas/resumo.tsx"

export function App() {
  const { caminho, params } = useLocal()
  const logado = !!sessaoAtual()

  // Ao abrir o app: garante que a inscrição deste aparelho está no servidor.
  React.useEffect(() => {
    if (logado) void sincronizarAvisos()
  }, [logado])

  React.useEffect(() => {
    if (!logado && caminho !== "/entrar") navegar("/entrar", { substituir: true })
  }, [logado, caminho])

  if (!logado || caminho === "/entrar") return <QuemEVoce />
  switch (caminho) {
    case "/contas":
      return <Contas />
    case "/nova":
      return <NovaConta key={params.get("editar") ?? "nova"} />
    case "/resumo":
      return <Resumo />
    case "/ajustes":
      return <Ajustes />
    default:
      return <Inicio />
  }
}
