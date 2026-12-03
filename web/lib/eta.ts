// @webcode/eta: tempo restante de uma espera longa (envio, importação, processamento). Função pura, sem DOM.
// Espera acima de ~10 s pede progresso + tempo restante, não spinner (NN/g, "Show how long"). A taxa vem das
// amostras dos últimos segundos (janela) e é suavizada para o número não pular; o texto arredonda para o que a
// pessoa consegue ler ("Cerca de 20 s", não "17,4 s").

export type EtaSample = { /** ms */ t: number; /** unidades concluídas (bytes, itens) */ done: number }

/** Segundos restantes pela taxa entre a primeira e a última amostra da janela. `null` = ainda não dá para saber. */
export function estimateRemaining(samples: readonly EtaSample[], total: number, windowMs = 5000): number | null {
  if (samples.length < 2 || total <= 0) return null
  const last = samples[samples.length - 1]
  if (last.done >= total) return 0
  let first = samples[0]
  for (const s of samples) {
    if (last.t - s.t <= windowMs) {
      first = s
      break
    }
  }
  const dt = (last.t - first.t) / 1000
  const rate = dt > 0 ? (last.done - first.done) / dt : 0
  if (dt < 0.5 || rate <= 0) return null
  return (total - last.done) / rate
}

/** Estimador com estado: guarda as amostras e suaviza (média móvel exponencial) a estimativa. */
export function createEta(total: number, { windowMs = 5000, smoothing = 0.3 } = {}) {
  const samples: EtaSample[] = []
  let smooth: number | null = null
  return {
    add(done: number, t = Date.now()) {
      samples.push({ t, done })
      while (samples.length > 2 && t - samples[0].t > windowMs * 2) samples.shift()
      const raw = estimateRemaining(samples, total, windowMs)
      if (raw === null) return smooth
      smooth = raw === 0 || smooth === null ? raw : smooth + smoothing * (raw - smooth)
      return smooth
    },
    get remaining() {
      return smooth
    },
  }
}

/** "Calculando o tempo…", "Quase lá", "Cerca de 20 s restantes", "Cerca de 3 min restantes", "Cerca de 1 h 10 min restantes". */
export function formatRemaining(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds)) return "Calculando o tempo…"
  if (seconds < 5) return "Quase lá"
  if (seconds < 60) return `Cerca de ${Math.max(5, Math.round(seconds / 5) * 5)} s restantes`
  if (seconds < 3600) return `Cerca de ${Math.round(seconds / 60)} min restantes`
  const h = Math.floor(seconds / 3600)
  const m = Math.round((seconds % 3600) / 600) * 10
  return m && m < 60 ? `Cerca de ${h} h ${m} min restantes` : `Cerca de ${m === 60 ? h + 1 : h} h restantes`
}
