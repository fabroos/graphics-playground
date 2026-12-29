/**
 * Explicaciones narradas ("▶ Explicación"): el formato de los guiones y la matemática del
 * reproductor, sin React ni DOM.
 *
 * Un guion es una lista de pasos. Cada paso tiene la narración (lo que dice la voz, que también
 * es el subtítulo) y las acciones visuales sobre la demo de la lección: animar valores del estado,
 * marcar un punto del dibujo o resaltar una parte del panel. Cada acción arranca en un "cue": un
 * segundo desde el inicio del paso, o una palabra de la narración (arranca cuando la voz la dice).
 *
 * Este archivo no importa nada en runtime: lo usan la app, los tests y `scripts/gen-voice.mjs`
 * (Node lo carga directo, sin compilar).
 */

/* ---------------- Formato del guion ---------------- */

/** Segundos desde que empieza el paso, o una palabra/frase de la narración. */
export type Cue = number | string

type Shape = Record<string, unknown>

/** Animar parte del estado de la demo (números y arrays se interpolan; el resto cambia de golpe). */
export interface SetAction<S extends Shape = Shape> {
  set: Partial<S>
  at?: Cue
  /** Segundos de la transición (default 0.8; 0 = de golpe). */
  over?: number
}
/** Un anillo que late sobre un punto del dibujo: coordenadas del mundo, una clave del estado o una función del estado. */
export interface SpotAction<S extends Shape = Shape> {
  spot: number[] | (keyof S & string) | ((s: S) => number[])
  label?: string
  at?: Cue
  until?: Cue
}
/** Resaltar una zona: 'demo', 'panel' o el título de una sección del panel. */
export interface FocusAction {
  focus: string
  at?: Cue
  until?: Cue
}
export type WalkAction<S extends Shape = Shape> = SetAction<S> | SpotAction<S> | FocusAction

export interface WalkStep<S extends Shape = Shape> {
  /** Narración en español: lo que dice la voz y el subtítulo. */
  say: string
  do?: WalkAction<S>[]
  /** Pausa al final del paso, en segundos (default 0.5). */
  hold?: number
}

export interface WalkthroughScript<S extends Shape = Shape> {
  lesson: string
  steps: WalkStep<S>[]
}

/** El tipo de estado de una lección (`defineLesson<S>` lo deja en `__state`). */
export type LessonState<L> = L extends { __state?: infer S } ? (S extends Shape ? S : Shape) : Shape

/* ---------------- Voz generada (manifest) ---------------- */

/** [inicio, fin) en caracteres de `say`, y [t0, t1] en segundos. */
export type WordTiming = [number, number, number, number]

export interface VoiceStep {
  /** voiceHash(texto, voz) */
  hash: string
  /** Ruta pública del audio, por ejemplo /voice/m01.01/0-ab12cd.mp3 */
  file: string
  /** Duración del audio en segundos. */
  duration: number
  words: WordTiming[]
  /** De dónde salen los tiempos de las palabras: del proveedor (exactos) o estimados. */
  timing: 'aligned' | 'estimated'
}

export interface VoiceInfo {
  provider: 'elevenlabs' | 'openai'
  voice: string
  model: string
  format: string
}

export interface VoiceManifest {
  version: 1
  voice: VoiceInfo | null
  lessons: Record<string, VoiceStep[]>
}

/** Clave de una voz (proveedor + voz + modelo + formato): si cambia algo, se regenera todo. */
export const voiceKey = (v: VoiceInfo) => `${v.provider}/${v.voice}/${v.model}/${v.format}`

/** Hash corto y estable (cyrb53) del texto + la voz: decide si un audio guardado sigue sirviendo. */
export function voiceHash(text: string, key: string): string {
  const s = `${key}\n${text}`
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i)
    h1 = Math.imul(h1 ^ c, 2654435761)
    h2 = Math.imul(h2 ^ c, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36)
}

/* ---------------- Tiempos de la narración ---------------- */

/** Caracteres por segundo de una voz en español a velocidad 1× (para estimar sin audio). */
export const CHARS_PER_SECOND = 14.5

/** Palabras de un texto con su rango de caracteres. */
export function splitWords(text: string): Array<[number, number]> {
  const out: Array<[number, number]> = []
  for (const m of text.matchAll(/\S+/g)) out.push([m.index, m.index + m[0].length])
  return out
}

/** Peso de pausa después de una palabra (comas, puntos, dos puntos). */
const pauseAfter = (w: string) => (/[.?!…]$/.test(w) ? 6 : /[,;:—]$/.test(w) ? 3 : 0)

/** Duración estimada de una narración (segundos, a 1×). */
export function estimateDuration(text: string): number {
  const words = splitWords(text)
  const pauses = words.reduce((acc, [a, b]) => acc + pauseAfter(text.slice(a, b)), 0)
  return (text.length + pauses) / CHARS_PER_SECOND + 0.2
}

/**
 * Tiempos de palabra estimados repartiendo `duration` según el largo de cada palabra y las pausas.
 * Se usan sin audio (voz del navegador o silencio) y con proveedores que no devuelven tiempos.
 */
export function estimateWords(text: string, duration = estimateDuration(text)): WordTiming[] {
  const words = splitWords(text)
  const weights = words.map(([a, b]) => b - a + 1 + pauseAfter(text.slice(a, b)))
  const total = weights.reduce((x, y) => x + y, 0) || 1
  let t = 0
  return words.map(([a, b], i) => {
    const d = (weights[i] / total) * duration
    const pause = (pauseAfter(text.slice(a, b)) / total) * duration
    const w: WordTiming = [a, b, round3(t), round3(t + d - pause)]
    t += d
    return w
  })
}

/**
 * Tiempos de palabra a partir de la alineación por carácter de un proveedor (ElevenLabs):
 * cada palabra empieza con el inicio de su primer carácter y termina con el fin del último.
 */
export function wordsFromAlignment(text: string, chars: string[], starts: number[], ends: number[]): WordTiming[] | null {
  if (chars.join('') !== text || starts.length !== chars.length || ends.length !== chars.length) return null
  return splitWords(text).map(([a, b]) => [a, b, round3(starts[a]), round3(ends[b - 1])])
}

const round3 = (x: number) => Math.round(x * 1000) / 1000

/** Segundo en que la voz llega al carácter `i` (el inicio de la palabra que lo contiene). */
export function timeAtChar(words: WordTiming[], i: number): number {
  for (const w of words) if (i < w[1]) return w[2]
  return words.length ? words[words.length - 1][3] : 0
}

/** Índice de la palabra que suena en el instante t (−1 antes de la primera). */
export function wordAt(words: WordTiming[], t: number): number {
  let k = -1
  for (let i = 0; i < words.length; i++) if (words[i][2] <= t + 1e-6) k = i
  return k
}

/** Dónde está una frase dentro de la narración (sin distinguir mayúsculas), o −1. */
export const findCue = (say: string, phrase: string) => say.toLocaleLowerCase('es').indexOf(phrase.toLocaleLowerCase('es'))

/** Segundo de un cue dentro del paso. */
export function cueTime(cue: Cue | undefined, say: string, words: WordTiming[]): number {
  if (cue === undefined) return 0
  if (typeof cue === 'number') return cue
  const i = findCue(say, cue)
  return i < 0 ? 0 : timeAtChar(words, i)
}

/* ---------------- Timeline del reproductor ---------------- */

export const DEFAULT_OVER = 0.8
export const DEFAULT_HOLD = 0.5

export interface StepTiming {
  /** Duración de la narración a 1×. */
  narration: number
  words: WordTiming[]
  /** Audio generado (si existe y está al día). */
  audio: string | null
}

export interface ResolvedAction {
  kind: 'set' | 'spot' | 'focus'
  at: number
  /** Fin de la transición (set) o hasta cuándo se ve (spot, focus). */
  end: number
  action: WalkAction
}

export interface ResolvedStep {
  actions: ResolvedAction[]
  /** Duración total del paso a 1×: narración o última transición, lo que termine después, más la pausa. */
  duration: number
}

const kindOf = (a: WalkAction): ResolvedAction['kind'] => ('set' in a ? 'set' : 'spot' in a ? 'spot' : 'focus')

export function resolveStep(step: WalkStep, timing: StepTiming): ResolvedStep {
  const actions = (step.do ?? []).map((action): ResolvedAction => {
    const kind = kindOf(action)
    const at = cueTime(action.at, step.say, timing.words)
    const end = kind === 'set' ? at + ((action as SetAction).over ?? DEFAULT_OVER) : 'until' in action && action.until !== undefined ? cueTime(action.until, step.say, timing.words) : Infinity
    return { kind, at, end, action }
  })
  const lastSet = actions.reduce((m, a) => (a.kind === 'set' ? Math.max(m, a.end) : m), 0)
  return { actions, duration: Math.max(timing.narration, lastSet) + (step.hold ?? DEFAULT_HOLD) }
}

export const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)

function mixValue(a: unknown, b: unknown, t: number): unknown {
  if (typeof a === 'number' && typeof b === 'number') return a + (b - a) * t
  if (Array.isArray(a) && Array.isArray(b) && a.length === b.length) return a.map((v, i) => mixValue(v, b[i], t))
  return t > 0 ? b : a
}

/** Aplica las acciones `set` de un paso en el instante t (reduced: sin transiciones). */
export function applyStep<S extends Shape>(base: S, step: ResolvedStep, t: number, reduced = false): S {
  let out: Shape = { ...base }
  for (const a of step.actions) {
    if (a.kind !== 'set' || t < a.at) continue
    const over = a.end - a.at
    const p = reduced || over <= 0 ? 1 : Math.min(1, (t - a.at) / over)
    const next: Shape = { ...out }
    for (const [k, v] of Object.entries((a.action as SetAction).set)) next[k] = mixValue(out[k], v, easeInOut(p))
    out = next
  }
  return out as S
}

/** Estado al empezar el paso i: el inicial con todos los pasos anteriores completos. */
export function baseState<S extends Shape>(initial: S, steps: ResolvedStep[], i: number): S {
  let s = initial
  for (let k = 0; k < i; k++) s = applyStep(s, steps[k], Infinity, true)
  return s
}

export interface Highlight {
  spots: Array<{ at: number[]; label?: string }>
  focus: string[]
}

/** Qué se resalta en el instante t del paso. */
export function highlightsAt(step: ResolvedStep, state: Shape, t: number): Highlight {
  const out: Highlight = { spots: [], focus: [] }
  for (const a of step.actions) {
    if (a.kind === 'set' || t < a.at || t >= a.end) continue
    if (a.kind === 'focus') out.focus.push((a.action as FocusAction).focus)
    else {
      const sp = a.action as SpotAction
      const at = typeof sp.spot === 'function' ? sp.spot(state) : typeof sp.spot === 'string' ? (state[sp.spot] as number[]) : sp.spot
      if (Array.isArray(at) && at.every((x) => typeof x === 'number' && Number.isFinite(x))) out.spots.push({ at, label: sp.label })
    }
  }
  return out
}

/* ---------------- Subtítulos ---------------- */

/** Parte la narración en renglones de subtítulo (por oración; las largas, por comas). [inicio, fin) en caracteres. */
export function subtitleChunks(text: string, max = 96): Array<[number, number]> {
  const out: Array<[number, number]> = []
  const sentences = [...text.matchAll(/[^.?!…:]+(?:[.?!…:]+|$)\s*/g)].map((m) => [m.index, m.index + m[0].length] as [number, number])
  for (const [a, b] of sentences) {
    if (b - a <= max) {
      out.push([a, b])
      continue
    }
    // oración larga: cortar en una coma (o, si no hay, en un espacio) cerca de la mitad, sin pasarse de max
    let start = a
    while (b - start > max) {
      const seg = text.slice(start, b)
      const half = Math.min(max, seg.length / 2)
      const at = (re: RegExp) => [...seg.matchAll(re)].map((m) => m.index + m[0].length).filter((i) => i > 12 && i <= max && i < seg.length - 8)
      const cands = at(/[,;—]\s/g)
      const pool = cands.length ? cands : at(/\s/g)
      if (!pool.length) break
      const cut = pool.reduce((best, i) => (Math.abs(i - half) < Math.abs(best - half) ? i : best))
      out.push([start, start + cut])
      start += cut
    }
    out.push([start, b])
  }
  return out.filter(([a, b]) => text.slice(a, b).trim())
}

/* ---------------- Validación del guion ---------------- */

const isNumArr = (x: unknown): x is number[] => Array.isArray(x) && x.every((v) => typeof v === 'number' && Number.isFinite(v))

function sameShape(a: unknown, b: unknown): boolean {
  if (typeof a === 'number') return typeof b === 'number' && Number.isFinite(b)
  if (typeof a === 'string' || typeof a === 'boolean') return typeof b === typeof a
  if (Array.isArray(a)) return Array.isArray(b) && b.length === a.length && b.every((x, i) => sameShape(a[i], x))
  return a === b
}

/**
 * Revisa un guion contra el estado inicial de su lección. Devuelve los problemas (vacío = válido).
 * `sections`: títulos de las secciones del panel, para validar los `focus`.
 */
export function validateWalkthrough(script: unknown, initial?: Shape, sections?: string[]): string[] {
  const errs: string[] = []
  const w = script as WalkthroughScript
  if (!w || typeof w !== 'object') return ['el guion no es un objeto']
  if (typeof w.lesson !== 'string' || !/^m\d\d\.\d\d$/.test(w.lesson)) errs.push(`lesson inválido: ${String(w.lesson)}`)
  if (!Array.isArray(w.steps) || w.steps.length === 0) return [...errs, 'steps tiene que ser una lista no vacía']
  w.steps.forEach((step, i) => {
    const at = `paso ${i + 1}`
    if (typeof step.say !== 'string' || !step.say.trim()) errs.push(`${at}: falta la narración (say)`)
    else {
      if (step.say.length > 420) errs.push(`${at}: narración demasiado larga (${step.say.length} > 420 caracteres)`)
      if (step.say !== step.say.trim() || /\s{2,}/.test(step.say)) errs.push(`${at}: espacios de más en la narración`)
      if (/[<>{}`*_]/.test(step.say)) errs.push(`${at}: la narración es texto plano (sin marcado ni código)`)
    }
    if (step.hold !== undefined && !(typeof step.hold === 'number' && step.hold >= 0 && step.hold <= 5)) errs.push(`${at}: hold fuera de rango`)
    if (step.do !== undefined && !Array.isArray(step.do)) errs.push(`${at}: do tiene que ser una lista`)
    const checkCue = (c: unknown, what: string) => {
      if (c === undefined) return
      if (typeof c === 'number') {
        if (!(Number.isFinite(c) && c >= 0 && c <= 30)) errs.push(`${at}: ${what} fuera de rango (${c})`)
      } else if (typeof c === 'string') {
        if (typeof step.say === 'string' && findCue(step.say, c) < 0) errs.push(`${at}: ${what} "${c}" no aparece en la narración`)
      } else errs.push(`${at}: ${what} tiene que ser un número o una frase de la narración`)
    }
    for (const [k, a] of (step.do ?? []).entries()) {
      const where = `acción ${k + 1}`
      if (!a || typeof a !== 'object') {
        errs.push(`${at}: ${where} no es un objeto`)
        continue
      }
      const kinds = ['set', 'spot', 'focus'].filter((x) => x in a)
      if (kinds.length !== 1) {
        errs.push(`${at}: ${where} tiene que ser exactamente una de set, spot o focus`)
        continue
      }
      checkCue(a.at, `${where}.at`)
      const allowed = { set: ['set', 'at', 'over'], spot: ['spot', 'at', 'until', 'label'], focus: ['focus', 'at', 'until'] }[kinds[0]]!
      for (const key of Object.keys(a)) if (!allowed.includes(key)) errs.push(`${at}: ${where} tiene una clave desconocida "${key}"`)
      if ('set' in a) {
        if (!a.set || typeof a.set !== 'object' || Array.isArray(a.set)) errs.push(`${at}: ${where}.set tiene que ser un objeto`)
        else if (initial)
          for (const [key, v] of Object.entries(a.set)) {
            if (!(key in initial)) errs.push(`${at}: ${where}.set.${key} no existe en el estado de la lección`)
            else if (!sameShape(initial[key], v)) errs.push(`${at}: ${where}.set.${key} no tiene la forma del estado inicial`)
          }
        if (a.over !== undefined && !(typeof a.over === 'number' && a.over >= 0 && a.over <= 10)) errs.push(`${at}: ${where}.over fuera de rango`)
      } else {
        checkCue(a.until, `${where}.until`)
        if ('spot' in a) {
          const s = a.spot
          if (typeof s === 'string') {
            if (initial && !isNumArr(initial[s])) errs.push(`${at}: ${where}.spot "${s}" no es un punto del estado`)
          } else if (typeof s !== 'function' && !(isNumArr(s) && (s.length === 2 || s.length === 3))) errs.push(`${at}: ${where}.spot tiene que ser [x, y], [x, y, z], una clave o una función`)
          if (a.label !== undefined && typeof a.label !== 'string') errs.push(`${at}: ${where}.label tiene que ser texto`)
        } else {
          const f = a.focus
          if (typeof f !== 'string' || !f) errs.push(`${at}: ${where}.focus vacío`)
          else if (sections && f !== 'demo' && f !== 'panel' && !sections.includes(f)) errs.push(`${at}: ${where}.focus "${f}" no es 'demo', 'panel' ni una sección del panel`)
        }
      }
    }
  })
  return errs
}

/* ---------------- Audio de cada paso ---------------- */

/** El audio generado de un paso, solo si está al día con la narración (mismo hash). */
export function voiceStepFor(manifest: VoiceManifest, lessonId: string, i: number, say: string): VoiceStep | null {
  const v = manifest.voice
  const entry = manifest.lessons[lessonId]?.[i]
  if (!v || !entry || entry.hash !== voiceHash(say, voiceKey(v))) return null
  return entry
}

/** Tiempos de cada paso: del audio generado si existe y está al día; si no, estimados. */
export function stepTimings(script: WalkthroughScript, manifest: VoiceManifest): StepTiming[] {
  return script.steps.map((step, i) => {
    const v = voiceStepFor(manifest, script.lesson, i, step.say)
    if (v) return { narration: v.duration, words: v.words, audio: v.file }
    const d = estimateDuration(step.say)
    return { narration: d, words: estimateWords(step.say, d), audio: null }
  })
}
