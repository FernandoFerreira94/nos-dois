import * as React from "react"
import { BellRingIcon, KeyRoundIcon, LogOutIcon, MoonIcon, SendIcon, SmartphoneIcon, SunIcon } from "lucide-react"

import { ActionSheet, ActionSheetAction, ActionSheetContent } from "@/components/ui/action-sheet"
import { capsule, CapsuleToastHost } from "@/components/ui/capsule-toast"
import { Card } from "@/components/ui/card"
import { CopyButton } from "@/components/ui/copy-button"
import { InstallButton, InstallSteps } from "@/components/ui/install-prompt"
import { ListGroup, ListRow } from "@/components/ui/list-group"
import { NavigationBar } from "@/components/ui/navigation-bar"
import { Switch } from "@/components/ui/switch"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { outra, PESSOAS } from "../../shared/tipos.ts"
import { api, ErroApi } from "../lib/api.ts"
import { navegar } from "../lib/navegacao.ts"
import { ativarAvisos, desativarAvisos, estadoAvisos, sincronizarAvisos, type EstadoAvisos } from "../lib/push.ts"
import { sair, salvarSessao, sessaoAtual } from "../lib/sessao.ts"
import { escolherTema, lerPreferencia, type PreferenciaTema } from "../lib/tema.ts"
import { AppTabBar, ESCOLHA, PersonAvatar, Screen } from "../ui/shell.tsx"
import { ChavesPix } from "./chaves-pix.tsx"

const RODAPE: Record<EstadoAvisos, string> = {
  "sem-suporte": "Este navegador não recebe avisos. O app funciona normalmente sem eles.",
  "precisa-instalar": "No iPhone, os avisos só chegam com o Nós Dois na Tela de Início.",
  perguntar: "Ao ligar, o celular pergunta se pode mostrar avisos.",
  ativo: "Avisos ligados neste aparelho.",
  negado: "Os avisos foram bloqueados. Libere nas configurações do navegador para este site.",
}

export function Ajustes() {
  const sessao = sessaoAtual() ?? { codigo: "", pessoa: "fernando" as const }
  const parceiro = PESSOAS[outra(sessao.pessoa)].nome
  const [estado, setEstado] = React.useState<EstadoAvisos | null>(null)
  const [ocupado, setOcupado] = React.useState(false)
  const [confirmarCodigo, setConfirmarCodigo] = React.useState(false)
  const [codigoNovo, setCodigoNovo] = React.useState<string | null>(null)
  const [tema, setTema] = React.useState<PreferenciaTema>(lerPreferencia)

  React.useEffect(() => {
    estadoAvisos().then(setEstado, () => setEstado("sem-suporte"))
  }, [])

  async function alternar(ligar: boolean) {
    setOcupado(true)
    try {
      setEstado(ligar ? await ativarAvisos() : await desativarAvisos())
    } catch {
      capsule.error("Não deu para ligar os avisos", { description: "Tente de novo em instantes." })
    } finally {
      setOcupado(false)
    }
  }

  async function enviarTeste() {
    try {
      const r = await api<{ enviados: number }>("/api/push/teste", { method: "POST" })
      if (r.enviados) capsule.success("Aviso de teste enviado", { description: "Ele chega em alguns segundos." })
      else capsule.warning("Nenhum aparelho com avisos", { description: "Ligue os avisos acima primeiro." })
    } catch (e) {
      capsule.error((e as ErroApi).mensagem)
    }
  }

  async function gerarCodigo() {
    try {
      const { codigo } = await api<{ codigo: string }>("/api/casal/novo-codigo", { method: "POST" })
      salvarSessao({ codigo, pessoa: sessao.pessoa })
      setCodigoNovo(codigo)
      // O servidor apagou as inscrições; este aparelho se inscreve de novo na hora.
      await sincronizarAvisos()
      setEstado(await estadoAvisos().catch(() => "perguntar" as const))
    } catch (e) {
      capsule.error((e as ErroApi).mensagem)
    }
  }

  const podeLigar = estado === "perguntar" || estado === "ativo"

  return (
    <Screen>
      <NavigationBar title="Ajustes" large />
      <div className="grid grid-cols-1 gap-5 px-4">
        <Card variant="elevated" className="flex-row items-center gap-3 rounded-[28px] p-4">
          <PersonAvatar pessoa={sessao.pessoa} size="lg" />
          <div className="min-w-0">
            <p className="font-semibold">{PESSOAS[sessao.pessoa].nome}</p>
            <p className="text-sm text-muted-foreground">Este aparelho entra como {PESSOAS[sessao.pessoa].nome}.</p>
          </div>
        </Card>

        <ListGroup title="Aparência" footer="Aparelho segue o que o celular usar: abre no escuro e vai ao claro quando ele estiver no claro." className="[&_ul]:shadow-wc">
          <li className="px-4 py-3">
            <ToggleGroup
              type="single"
              variant="outline"
              spacing={2}
              value={tema}
              onValueChange={(x) => {
                if (!x) return
                setTema(x as PreferenciaTema)
                escolherTema(x as PreferenciaTema)
              }}
              aria-label="Tema do app"
              className="w-full"
            >
              <ToggleGroupItem value="sistema" className={ESCOLHA}><SmartphoneIcon aria-hidden /> Aparelho</ToggleGroupItem>
              <ToggleGroupItem value="claro" className={ESCOLHA}><SunIcon aria-hidden /> Claro</ToggleGroupItem>
              <ToggleGroupItem value="escuro" className={ESCOLHA}><MoonIcon aria-hidden /> Escuro</ToggleGroupItem>
            </ToggleGroup>
          </li>
        </ListGroup>

        <ListGroup title="Avisos" footer={`Receba um aviso no celular quando ${parceiro} pagar uma conta.${estado ? ` ${RODAPE[estado]}` : ""}`} className="[&_ul]:shadow-wc">
          <ListRow
            icon={<BellRingIcon />}
            title={<label htmlFor="avisos">Avisos de pagamento</label>}
            accessory={
              <Switch
                id="avisos"
                size="lg"
                icons
                checked={estado === "ativo"}
                disabled={!podeLigar || ocupado || estado === null}
                onCheckedChange={alternar}
              />
            }
          />
          {estado === "ativo" && (
            <ListRow asChild icon={<SendIcon />} title="Enviar aviso de teste" accessory="chevron">
              <button type="button" onClick={enviarTeste} />
            </ListRow>
          )}
        </ListGroup>

        {estado === "precisa-instalar" && (
          <Card variant="flat" className="gap-3 rounded-[28px] p-5">
            <h2 className="font-semibold">Instale para receber avisos</h2>
            <InstallSteps platform="ios" />
          </Card>
        )}
        {estado === "sem-suporte" && <InstallButton appName="Nós Dois" variant="soft" shape="pill" className="w-full" />}

        {codigoNovo && (
          <Card variant="elevated" className="gap-3 rounded-[28px] p-5" role="status">
            <h2 className="font-semibold">Código novo do casal</h2>
            <p className="text-sm text-muted-foreground">Ele aparece só agora. Mande para {parceiro} por um canal privado. O código antigo parou de funcionar. Os avisos deste aparelho continuam ligados; no aparelho de {parceiro} eles voltam quando o código novo for digitado.</p>
            <p className="rounded-2xl bg-muted p-3 font-mono text-base break-all">{codigoNovo}</p>
            <CopyButton value={codigoNovo} label="Copiar código" copiedLabel="Código copiado" showLabel variant="outline" shape="pill" />
          </Card>
        )}

        <ChavesPix />

        <ListGroup title="Aparelho" className="[&_ul]:shadow-wc">
          <ListRow asChild icon={<LogOutIcon />} title="Trocar aparelho / sair" accessory="chevron">
            <button
              type="button"
              onClick={() => {
                void desativarAvisos().catch(() => {})
                sair()
                navegar("/entrar", { substituir: true })
              }}
            />
          </ListRow>
          <ListRow asChild destructive icon={<KeyRoundIcon />} title="Gerar novo código">
            <button type="button" onClick={() => setConfirmarCodigo(true)} />
          </ListRow>
        </ListGroup>
      </div>

      <ActionSheet open={confirmarCodigo} onOpenChange={setConfirmarCodigo}>
        <ActionSheetContent title="Gerar novo código?" description={`O código atual para de funcionar nos dois aparelhos. ${parceiro} vai precisar digitar o novo.`} cancelLabel="Cancelar">
          <ActionSheetAction destructive onSelect={gerarCodigo}>Gerar novo código</ActionSheetAction>
        </ActionSheetContent>
      </ActionSheet>
      <CapsuleToastHost />
      <AppTabBar ativa="ajustes" />
    </Screen>
  )
}

