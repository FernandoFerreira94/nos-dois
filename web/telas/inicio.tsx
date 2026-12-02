import { NavigationBar } from "@/components/ui/navigation-bar"
import { AppTabBar, Screen } from "../ui/shell.tsx"

export function Inicio() {
  return (
    <Screen>
      <NavigationBar title="Início" large />
      <AppTabBar ativa="inicio" />
    </Screen>
  )
}
