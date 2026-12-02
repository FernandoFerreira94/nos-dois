import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import "./estilos.css"

createRoot(document.getElementById("raiz")!).render(
  <StrictMode>
    <main className="nd-press bg-background text-foreground">Nós Dois</main>
  </StrictMode>,
)
