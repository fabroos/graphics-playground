import { EPSILON } from './types.ts'

export const PI = Math.PI
export const TAU = Math.PI * 2

export const degToRad = (deg: number) => (deg * Math.PI) / 180
export const radToDeg = (rad: number) => (rad * 180) / Math.PI

/** Envuelve un ángulo al rango (-π, π]. */
export function wrapAngle(rad: number) {
  const a = rad - TAU * Math.floor((rad + Math.PI) / TAU)
  return a === -Math.PI ? Math.PI : a
}

export const clamp = (v: number, min: number, max: number) => (v < min ? min : v > max ? max : v)
export const saturate = (v: number) => clamp(v, 0, 1)

/** Interpolación lineal: t=0 → a, t=1 → b. No clampea t. */
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t

/** Inversa de lerp: ¿qué t produce v entre a y b? Si a = b devuelve 0. */
export function inverseLerp(a: number, b: number, v: number) {
  const d = b - a
  return Math.abs(d) < EPSILON ? 0 : (v - a) / d
}

/** Lleva v del rango [inMin, inMax] al rango [outMin, outMax] (sin clampear). */
export const remap = (v: number, inMin: number, inMax: number, outMin: number, outMax: number) =>
  lerp(outMin, outMax, inverseLerp(inMin, inMax, v))

/** Igual que remap pero clampea t a [0, 1]. */
export const remapClamped = (v: number, inMin: number, inMax: number, outMin: number, outMax: number) =>
  lerp(outMin, outMax, saturate(inverseLerp(inMin, inMax, v)))

/**
 * Suavizado exponencial independiente del frame rate.
 * `lambda` = qué tan rápido converge (1/s). Dos pasos de dt dan lo mismo que uno de 2·dt.
 */
export const damp = (a: number, b: number, lambda: number, dt: number) => lerp(a, b, 1 - Math.exp(-lambda * dt))

export const fract = (x: number) => x - Math.floor(x)
/** Módulo con el signo del divisor (como `mod` de GLSL). */
export const mod = (x: number, y: number) => x - y * Math.floor(x / y)
export const step = (edge: number, x: number) => (x < edge ? 0 : 1)

export function smoothstep(edge0: number, edge1: number, x: number) {
  const t = saturate((x - edge0) / (edge1 - edge0))
  return t * t * (3 - 2 * t)
}

export function smootherstep(edge0: number, edge1: number, x: number) {
  const t = saturate((x - edge0) / (edge1 - edge0))
  return t * t * t * (t * (t * 6 - 15) + 10)
}

export const approxEqual = (a: number, b: number, eps = EPSILON) => Math.abs(a - b) <= eps * Math.max(1, Math.abs(a), Math.abs(b))
