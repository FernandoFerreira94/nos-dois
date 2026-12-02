import { defineConfig } from "vite"
import react from "@vitejs/plugin-react"
import tailwind from "@tailwindcss/vite"
import path from "node:path"

export default defineConfig({
  root: "web",
  publicDir: "public",
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "web") } },
  plugins: [react(), tailwind()],
  build: { outDir: "../dist/web", emptyOutDir: true },
  server: { proxy: { "/api": "http://localhost:3000" } },
})
