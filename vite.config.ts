import { defineConfig } from "vite"
import react from "@vitejs/plugin-react"
import tailwind from "@tailwindcss/vite"
import { VitePWA } from "vite-plugin-pwa"
import path from "node:path"

const FUNDO = "#0f1013" // bg escuro do tema Grafite e brasa

export default defineConfig({
  root: "web",
  publicDir: "public",
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "web") } },
  plugins: [
    react(),
    tailwind(),
    VitePWA({
      strategies: "injectManifest",
      srcDir: ".",
      filename: "sw.ts",
      registerType: "autoUpdate",
      injectRegister: false,
      injectManifest: { globPatterns: ["**/*.{js,css,html,svg,png,woff2}"] },
      manifest: {
        name: "Nós Dois",
        short_name: "Nós Dois",
        description: "As contas do mês do casal: lançar, pagar, dividir e acertar.",
        lang: "pt-BR",
        display: "standalone",
        orientation: "portrait",
        start_url: "/",
        scope: "/",
        background_color: FUNDO,
        theme_color: FUNDO,
        icons: [
          { src: "/icones/icone-192.png", sizes: "192x192", type: "image/png" },
          { src: "/icones/icone-512.png", sizes: "512x512", type: "image/png" },
          { src: "/icones/icone-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
    }),
  ],
  build: { outDir: "../dist/web", emptyOutDir: true },
  server: { proxy: { "/api": "http://localhost:3000" } },
})
