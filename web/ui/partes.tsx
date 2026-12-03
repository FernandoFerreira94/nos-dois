import { cn } from "@/lib/utils"
import { brl } from "../../shared/dinheiro.ts"
import { PESSOAS, type Conta } from "../../shared/tipos.ts"
import { PersonDot } from "./shell.tsx"

/** "Fernando R$ 2.000,00 · Fernanda R$ 2.000,00": só para conta dividida e com valor. */
export function PartesDaConta({ conta, className }: { conta: Pick<Conta, "divisao" | "valorCentavos" | "parteFernando" | "parteFernanda">; className?: string }) {
  if (conta.divisao.tipo === "nenhuma" || conta.valorCentavos == null) return null
  return (
    <span className={cn("flex flex-wrap items-center gap-x-3", className)}>
      {(["fernando", "fernanda"] as const).map((p) => (
        <span key={p} className="inline-flex items-center gap-1.5 tabular-nums">
          <PersonDot pessoa={p} />
          {PESSOAS[p].nome} {brl(p === "fernando" ? conta.parteFernando : conta.parteFernanda)}
        </span>
      ))}
    </span>
  )
}
