#!/usr/bin/env node
// Instala itens do registry @webcode quando o `npx shadcn add` não alcança a rede
// (ex.: proxy que bloqueia ui.shadcn.com). Faz o mesmo que o CLI para itens registry:ui/lib/hook
// e para temas: resolve registryDependencies, reescreve imports e grava o CSS do tema.
// Uso: node scripts/instalar-webcode.mjs <base: URL ou pasta com <nome>.json> [--tema arquivo.json] item...
import fs from "node:fs"
import path from "node:path"

const args = process.argv.slice(2)
const base = args.shift()
const iTema = args.indexOf("--tema")
const tema = iTema >= 0 ? args.splice(iTema, 2)[1] : null
const RAIZ = process.cwd()
const DEST = { "registry:ui": "web/components/ui", "registry:lib": "web/lib", "registry:hook": "web/hooks" }

async function ler(nome) {
  const n = nome.replace(/^@webcode\//, "")
  if (/^https?:/.test(base)) return (await fetch(base.replace("{name}", n))).json()
  return JSON.parse(fs.readFileSync(path.join(base, `${n}.json`), "utf8"))
}

const vistos = new Map()
async function resolver(nome) {
  const n = nome.replace(/^@webcode\//, "")
  if (vistos.has(n)) return
  vistos.set(n, null)
  const item = await ler(n)
  vistos.set(n, item)
  for (const d of item.registryDependencies ?? []) {
    if (!d.startsWith("@webcode/")) throw new Error(`dependência fora do @webcode: ${d} (em ${n})`)
    await resolver(d)
  }
}
for (const a of args) await resolver(a)

const reescrever = (s) =>
  s
    .replaceAll("@/registry/webcode/ui/", "@/components/ui/")
    .replaceAll("@/registry/webcode/lib/", "@/lib/")
    .replaceAll("@/registry/webcode/hooks/", "@/hooks/")

const deps = new Set()
const cssExtra = []
for (const [n, item] of vistos) {
  for (const d of item.dependencies ?? []) deps.add(d)
  for (const f of item.files ?? []) {
    const pasta = DEST[f.type]
    if (!pasta) throw new Error(`tipo de arquivo não suportado: ${f.type} (${n})`)
    const alvo = path.join(RAIZ, pasta, path.basename(f.path))
    fs.mkdirSync(path.dirname(alvo), { recursive: true })
    fs.writeFileSync(alvo, reescrever(f.content))
  }
  if (item.cssVars || item.css) cssExtra.push(`/* @webcode/${n} */\n` + cssDoItem(item))
}

function cssDeObjeto(obj, recuo = "") {
  return Object.entries(obj)
    .map(([k, v]) => (typeof v === "object" ? `${recuo}${k} {\n${cssDeObjeto(v, recuo + "  ")}\n${recuo}}` : `${recuo}${k}: ${v};`))
    .join("\n")
}
function cssDoItem(item) {
  const partes = []
  const cv = item.cssVars ?? {}
  if (cv.theme) partes.push(`@theme inline {\n${Object.entries(cv.theme).map(([k, v]) => `  --${k}: ${v};`).join("\n")}\n}`)
  if (cv.light) partes.push(`:root {\n${Object.entries(cv.light).map(([k, v]) => `  --${k}: ${v};`).join("\n")}\n}`)
  if (cv.dark) partes.push(`.dark {\n${Object.entries(cv.dark).map(([k, v]) => `  --${k}: ${v};`).join("\n")}\n}`)
  if (item.css) partes.push(cssDeObjeto(item.css))
  return partes.join("\n\n")
}

if (tema) {
  const t = JSON.parse(fs.readFileSync(tema, "utf8"))
  for (const d of t.dependencies ?? []) deps.add(d)
  fs.writeFileSync(path.join(RAIZ, "web/tema.css"), `/* Gerado de ${path.basename(tema)} por scripts/instalar-webcode.mjs. Não edite à mão. */\n` + cssDoItem(t) + "\n")
}
if (cssExtra.length) fs.writeFileSync(path.join(RAIZ, "web/registry.css"), `/* CSS dos itens @webcode. Gerado; não edite à mão. */\n` + cssExtra.join("\n\n") + "\n")
console.log(`itens: ${[...vistos.keys()].join(", ")}`)
console.log(`dependências npm: ${[...deps].join(" ")}`)
