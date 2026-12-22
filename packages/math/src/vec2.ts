import { EPSILON, type ReadonlyVec, type Vec2 } from './types.ts'

export const create = (): Vec2 => new Float32Array(2)
export const fromValues = (x: number, y: number): Vec2 => Float32Array.of(x, y)
export const clone = (a: ReadonlyVec): Vec2 => Float32Array.of(a[0], a[1])

export function set<T extends Vec2>(out: T, x: number, y: number): T {
  out[0] = x
  out[1] = y
  return out
}
export function copy<T extends Vec2>(out: T, a: ReadonlyVec): T {
  out[0] = a[0]
  out[1] = a[1]
  return out
}
export function add<T extends Vec2>(out: T, a: ReadonlyVec, b: ReadonlyVec): T {
  out[0] = a[0] + b[0]
  out[1] = a[1] + b[1]
  return out
}
export function sub<T extends Vec2>(out: T, a: ReadonlyVec, b: ReadonlyVec): T {
  out[0] = a[0] - b[0]
  out[1] = a[1] - b[1]
  return out
}
export function scale<T extends Vec2>(out: T, a: ReadonlyVec, s: number): T {
  out[0] = a[0] * s
  out[1] = a[1] * s
  return out
}
/** out = a + b·s */
export function scaleAndAdd<T extends Vec2>(out: T, a: ReadonlyVec, b: ReadonlyVec, s: number): T {
  out[0] = a[0] + b[0] * s
  out[1] = a[1] + b[1] * s
  return out
}
export function negate<T extends Vec2>(out: T, a: ReadonlyVec): T {
  out[0] = -a[0]
  out[1] = -a[1]
  return out
}

export const dot = (a: ReadonlyVec, b: ReadonlyVec) => a[0] * b[0] + a[1] * b[1]
/** "Producto cruz" 2D: la componente z de (a.x, a.y, 0) × (b.x, b.y, 0). Positivo = b está a la izquierda (antihorario). */
export const cross = (a: ReadonlyVec, b: ReadonlyVec) => a[0] * b[1] - a[1] * b[0]
export const lengthSq = (a: ReadonlyVec) => a[0] * a[0] + a[1] * a[1]
export const length = (a: ReadonlyVec) => Math.hypot(a[0], a[1])

/** Normaliza a longitud 1. El vector cero queda cero (sin NaN). */
export function normalize<T extends Vec2>(out: T, a: ReadonlyVec): T {
  const len = length(a)
  const inv = len > EPSILON ? 1 / len : 0
  out[0] = a[0] * inv
  out[1] = a[1] * inv
  return out
}

export const distanceSq = (a: ReadonlyVec, b: ReadonlyVec) => (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2
export const distance = (a: ReadonlyVec, b: ReadonlyVec) => Math.hypot(b[0] - a[0], b[1] - a[1])

/** Dirección unitaria que va de `from` a `to`. */
export function direction<T extends Vec2>(out: T, from: ReadonlyVec, to: ReadonlyVec): T {
  return normalize(sub(out, to, from), out)
}

/** Ángulo sin signo entre a y b, en radianes [0, π]. */
export function angle(a: ReadonlyVec, b: ReadonlyVec) {
  return Math.atan2(Math.abs(cross(a, b)), dot(a, b))
}
/** Ángulo con signo de a hacia b, en (-π, π]. Positivo = antihorario. */
export function signedAngle(a: ReadonlyVec, b: ReadonlyVec) {
  return Math.atan2(cross(a, b), dot(a, b))
}
/** Ángulo del vector respecto del eje +x (atan2). */
export const heading = (a: ReadonlyVec) => Math.atan2(a[1], a[0])

/** Rota `a` un ángulo `rad` (antihorario) alrededor de `origin` (default: el origen). */
export function rotate<T extends Vec2>(out: T, a: ReadonlyVec, rad: number, origin: ReadonlyVec = [0, 0]): T {
  const x = a[0] - origin[0]
  const y = a[1] - origin[1]
  const c = Math.cos(rad)
  const s = Math.sin(rad)
  out[0] = x * c - y * s + origin[0]
  out[1] = x * s + y * c + origin[1]
  return out
}
/** Perpendicular: rota 90° antihorario. */
export function perp<T extends Vec2>(out: T, a: ReadonlyVec): T {
  const x = a[0]
  out[0] = -a[1]
  out[1] = x
  return out
}

export function lerp<T extends Vec2>(out: T, a: ReadonlyVec, b: ReadonlyVec, t: number): T {
  out[0] = a[0] + (b[0] - a[0]) * t
  out[1] = a[1] + (b[1] - a[1]) * t
  return out
}

/** Proyección de a sobre b: la "sombra" de a sobre la recta de b. */
export function project<T extends Vec2>(out: T, a: ReadonlyVec, b: ReadonlyVec): T {
  const d = lengthSq(b)
  const s = d > EPSILON ? dot(a, b) / d : 0
  return scale(out, b, s)
}
/** Refleja a contra una superficie de normal n (unitaria): a − 2(a·n)n. */
export function reflect<T extends Vec2>(out: T, a: ReadonlyVec, n: ReadonlyVec): T {
  const d = 2 * dot(a, n)
  out[0] = a[0] - d * n[0]
  out[1] = a[1] - d * n[1]
  return out
}

/** Polar → cartesiano. */
export function fromPolar<T extends Vec2>(out: T, r: number, theta: number): T {
  out[0] = r * Math.cos(theta)
  out[1] = r * Math.sin(theta)
  return out
}
/** Cartesiano → polar: out = [r, θ] con θ en (-π, π]. */
export function toPolar<T extends Vec2>(out: T, a: ReadonlyVec): T {
  const r = length(a)
  const t = Math.atan2(a[1], a[0])
  out[0] = r
  out[1] = t
  return out
}

export const equals = (a: ReadonlyVec, b: ReadonlyVec, eps = EPSILON) =>
  Math.abs(a[0] - b[0]) <= eps && Math.abs(a[1] - b[1]) <= eps
