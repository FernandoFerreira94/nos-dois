// @webcode/notice-time: quanto tempo um aviso fica na tela e um cronômetro que pausa. Sem DOM.
// Aviso que some sozinho precisa dar tempo de ler (WCAG 2.2.1): o tempo cresce com o texto
// (~200 palavras/min + 1,5 s para achar o aviso) e fica entre 5 s e 15 s. O cronômetro pausa com o
// ponteiro ou o foco em cima e com a aba escondida, e volta de onde parou (não recomeça do zero).

/** ms para ler `text`: 1,5 s + 300 ms por palavra, entre `min` e `max`. */
export function readingTime(text: string, { min = 5000, max = 15000, base = 1500, perWord = 300 } = {}): number {
  const words = text.trim() ? text.trim().split(/\s+/).length : 0
  return Math.min(max, Math.max(min, base + words * perWord))
}

export type PausableTimer = {
  pause(): void
  resume(): void
  cancel(): void
  /** ms que faltam (congela enquanto pausado). */
  remaining(): number
  readonly paused: boolean
}

/** Chama `onEnd` depois de `ms`, descontando o tempo pausado. `Infinity` nunca termina. */
export function createPausableTimer(ms: number, onEnd: () => void, now: () => number = () => Date.now()): PausableTimer {
  let left = ms
  let startedAt = now()
  let handle: ReturnType<typeof setTimeout> | undefined
  let paused = false
  let done = false

  const arm = () => {
    if (Number.isFinite(left)) handle = setTimeout(() => ((done = true), onEnd()), Math.max(0, left))
  }
  arm()

  return {
    pause() {
      if (paused || done) return
      paused = true
      clearTimeout(handle)
      left -= now() - startedAt
    },
    resume() {
      if (!paused || done) return
      paused = false
      startedAt = now()
      arm()
    },
    cancel() {
      done = true
      clearTimeout(handle)
    },
    remaining() {
      if (done) return 0
      return Math.max(0, paused ? left : left - (now() - startedAt))
    },
    get paused() {
      return paused
    },
  }
}
