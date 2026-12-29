/**
 * Juegos por lección: tipos y reglas compartidas. Sin React ni `window`: lo importan los tests.
 *
 * Cada juego tiene una parte **lógica** (`logic.ts`: niveles, chequeo, trampas, textos) y una parte
 * **visual** (`Game.tsx`). Todo el texto que enseña algo vive en la lógica, así el test de términos
 * lo revisa contra lo que la lección ya presentó.
 */

/**
 * Una idea equivocada conocida. `when` la reconoce en lo que armó el jugador; `say` explica qué
 * pasó; la parte visual dibuja un "fantasma" de adónde lleva esa idea.
 */
export interface Trap<I> {
  id: string
  /** La idea equivocada, en primera persona y corta: "La T se aplica primero". */
  title: string
  /** Qué pasó de verdad y por qué. */
  say: string
  when: (input: I) => boolean
  /** Una jugada que cae en esta trampa (el test verifica que se detecta y no gana). */
  example: I
}

/** Par: el límite para la segunda estrella. Si un campo falta, no se mide. */
export interface Par {
  /** Intentos (corridas, chequeos o errores, según el juego). */
  attempts?: number
  /** Segundos desde que arrancó el nivel. */
  seconds?: number
}

export interface Level<I = any> {
  id: string
  title: string
  /** Qué hay que hacer, en una o dos oraciones. */
  brief: string
  /** Lo que se aprende: se muestra al ganar. */
  aha: string
  /** Pistas, de a una. Usar una quita la tercera estrella. */
  hints: string[]
  par: Par
  /** ¿El nivel pide predecir antes de ver? (la tercera estrella pide acertar) */
  predicts?: boolean
  /** Qué cuenta como intento en este nivel (para el HUD): "corridas", "errores"… */
  attemptsLabel: string
  traps: Trap<I>[]
  /** ¿Lo que armó el jugador gana el nivel? */
  check: (input: I) => boolean
  /** Una jugada ganadora (el test de "se puede ganar"). */
  solution: I
  /** Más texto que muestra el nivel (etiquetas de cartas, opciones de predicción…). */
  text?: string[]
}

export interface GameMeta {
  lessonId: string
  title: string
  /** Una línea: de qué se trata. */
  tagline: string
  levels: Level[]
  /** Texto común a todos los niveles. */
  text?: string[]
}

/** La primera trampa que reconoce lo que armó el jugador, o null. */
export function detectTrap<I>(traps: Trap<I>[], input: I): Trap<I> | null {
  for (const t of traps) if (t.when(input)) return t
  return null
}

export interface LevelResult {
  solved: boolean
  attempts: number
  seconds: number
  hints: number
  /** ¿Acertó la predicción? (true si el nivel no pide predecir) */
  predictionOk: boolean
}

/**
 * ★ = resuelto · ★★ = dentro del par · ★★★ = dentro del par + predicción acertada + sin pistas.
 */
export function starsFor(r: LevelResult, par: Par): 0 | 1 | 2 | 3 {
  if (!r.solved) return 0
  const within = (par.attempts === undefined || r.attempts <= par.attempts) && (par.seconds === undefined || r.seconds <= par.seconds)
  if (!within) return 1
  return r.predictionOk && r.hints === 0 ? 3 : 2
}

/** Todo el texto que muestra un juego (para el test de términos). */
export function gameText(g: GameMeta): string[] {
  const out = [g.title, g.tagline, ...(g.text ?? [])]
  for (const l of g.levels) {
    out.push(l.title, l.brief, l.aha, ...l.hints, ...(l.text ?? []))
    for (const t of l.traps) out.push(t.title, t.say)
  }
  return out
}

/* ---------------- utilidades chicas ---------------- */

export const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x))
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const easeOut = (t: number) => 1 - Math.pow(1 - t, 3)
export const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
/** Generador pseudoaleatorio determinístico (mulberry32): el mismo en servidor, cliente y tests. */
export function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
