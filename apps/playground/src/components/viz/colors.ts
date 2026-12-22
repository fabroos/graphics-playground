/** Paleta de datos: la misma en todas las lecciones, para que "rojo = a" se vuelva automático. */
export const C = {
  a: '#e5484d',
  b: '#3e63dd',
  r: '#2f9e6b',
  d: '#d9822b',
  e: '#8e4ec6',
  ink: '#18181b',
  muted: '#a1a1aa',
  faint: '#e4e4e7',
  grid: '#f0f0f2',
  bg: '#ffffff',
} as const
export type ColorKey = keyof typeof C

export const fmt = (n: number, digits = 2) => {
  if (!Number.isFinite(n)) return n > 0 ? '∞' : n < 0 ? '−∞' : '—'
  const v = Math.abs(n) < 0.5 * 10 ** -digits ? 0 : n
  return v.toFixed(digits).replace('-', '−')
}
export const fmtDeg = (rad: number, digits = 0) => `${fmt((rad * 180) / Math.PI, digits)}°`
/** Como fmt, pero envuelve los negativos entre paréntesis para usarlos dentro de una fórmula: 2·(−1.5). */
export const fp = (n: number, digits = 2) => {
  const s = fmt(n, digits)
  return s.startsWith('−') ? `(${s})` : s
}
