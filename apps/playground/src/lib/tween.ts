/** Interpolación de estados de demo: números y arrays de números se interpolan; el resto cambia de golpe. */
export type Plain = Record<string, unknown>

export const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)

function mixValue(a: unknown, b: unknown, t: number): unknown {
  if (typeof a === 'number' && typeof b === 'number') return a + (b - a) * t
  if (Array.isArray(a) && Array.isArray(b) && a.length === b.length) return a.map((v, i) => mixValue(v, b[i], t))
  return t > 0 ? b : a
}

/** Estado intermedio entre `from` y `from + patch`. */
export function mixState<S extends Plain>(from: S, patch: Partial<S>, t: number): S {
  const out: Plain = { ...from }
  for (const key of Object.keys(patch)) out[key] = mixValue(from[key], patch[key], t)
  return out as S
}

export function nearlyEqual(a: unknown, b: unknown, eps = 1e-3): boolean {
  if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) <= eps
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v, i) => nearlyEqual(v, b[i], eps))
  return a === b
}

/** ¿El estado ya contiene el patch? (para saber qué opción de una comparación está activa) */
export const matchesPatch = <S extends Plain>(state: S, patch: Partial<S>) =>
  Object.keys(patch).every((k) => nearlyEqual(state[k], patch[k]))
