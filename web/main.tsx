import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import "./estilos.css"
import { App } from "./app.tsx"
import { navegar } from "./lib/navegacao.ts"
import { registrarSw } from "./registrar-sw.ts"

registrarSw((url) => navegar(url))

createRoot(document.getElementById("raiz")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
