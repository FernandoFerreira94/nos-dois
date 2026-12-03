import crypto from "node:crypto"
import fs from "node:fs"
import path from "node:path"

export const LIMITE_BYTES = 5 * 1024 * 1024
const ID = /^[0-9a-f-]{36}\.(jpg|png|webp|heic)$/

export const TIPO_DA_EXT: Record<string, string> = { jpg: "image/jpeg", png: "image/png", webp: "image/webp", heic: "image/heic" }

/** Descobre o formato pelos bytes iniciais (não confia no nome nem no MIME). */
export function formatoDaImagem(b: Uint8Array): "jpg" | "png" | "webp" | "heic" | null {
  const ascii = (i: number, n: number) => String.fromCharCode(...b.subarray(i, i + n))
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpg"
  if (b[0] === 0x89 && ascii(1, 3) === "PNG") return "png"
  if (ascii(0, 4) === "RIFF" && ascii(8, 4) === "WEBP") return "webp"
  if (ascii(4, 4) === "ftyp" && ["heic", "heix", "heim", "heis", "hevc", "hevx", "mif1", "msf1"].includes(ascii(8, 4))) return "heic"
  return null
}

export function gravarComprovante(dir: string, bytes: Uint8Array, ext: string): string {
  fs.mkdirSync(dir, { recursive: true })
  const id = `${crypto.randomUUID()}.${ext}`
  fs.writeFileSync(path.join(dir, id), bytes, { mode: 0o600 })
  return id
}

export function lerComprovante(dir: string, id: string): { bytes: Buffer; tipo: string } | null {
  if (!ID.test(id)) return null
  const arquivo = path.join(dir, id)
  if (!fs.existsSync(arquivo)) return null
  return { bytes: fs.readFileSync(arquivo), tipo: TIPO_DA_EXT[id.split(".").pop()!] }
}

export const idDeComprovanteValido = (id: string) => ID.test(id)
