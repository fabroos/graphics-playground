/**
 * Cuaterniones [x, y, z, w] (mismo orden que three.js y gl-matrix).
 * Un cuaternión unitario q = (sin(θ/2)·eje, cos(θ/2)) representa una rotación de θ alrededor de `eje`.
 */
import { EPSILON, type Quat, type ReadonlyVec } from './types.ts'

export const create = (): Quat => Float32Array.of(0, 0, 0, 1)
export const fromValues = (x: number, y: number, z: number, w: number): Quat => Float32Array.of(x, y, z, w)

export function identity<T extends Quat>(out: T): T {
  out[0] = 0; out[1] = 0; out[2] = 0; out[3] = 1
  return out
}
export function copy<T extends Quat>(out: T, a: ReadonlyVec): T {
  out[0] = a[0]; out[1] = a[1]; out[2] = a[2]; out[3] = a[3]
  return out
}

/** Rotación de `rad` alrededor de `axis` (se normaliza adentro). */
export function fromAxisAngle<T extends Quat>(out: T, axis: ReadonlyVec, rad: number): T {
  const len = Math.hypot(axis[0], axis[1], axis[2]) || 1
  const s = Math.sin(rad / 2) / len
  out[0] = axis[0] * s
  out[1] = axis[1] * s
  out[2] = axis[2] * s
  out[3] = Math.cos(rad / 2)
  return out
}

/** Devuelve el ángulo y escribe el eje unitario en `outAxis`. */
export function toAxisAngle(outAxis: { [i: number]: number }, q: ReadonlyVec) {
  const w = Math.min(1, Math.max(-1, q[3]))
  const rad = 2 * Math.acos(w)
  const s = Math.sqrt(1 - w * w)
  if (s < EPSILON) {
    outAxis[0] = 1; outAxis[1] = 0; outAxis[2] = 0
  } else {
    outAxis[0] = q[0] / s; outAxis[1] = q[1] / s; outAxis[2] = q[2] / s
  }
  return rad
}

/** out = a · b (aplicar b primero, después a — igual que con matrices). */
export function multiply<T extends Quat>(out: T, a: ReadonlyVec, b: ReadonlyVec): T {
  const ax = a[0], ay = a[1], az = a[2], aw = a[3]
  const bx = b[0], by = b[1], bz = b[2], bw = b[3]
  out[0] = ax * bw + aw * bx + ay * bz - az * by
  out[1] = ay * bw + aw * by + az * bx - ax * bz
  out[2] = az * bw + aw * bz + ax * by - ay * bx
  out[3] = aw * bw - ax * bx - ay * by - az * bz
  return out
}

export function conjugate<T extends Quat>(out: T, a: ReadonlyVec): T {
  out[0] = -a[0]; out[1] = -a[1]; out[2] = -a[2]; out[3] = a[3]
  return out
}
export const dot = (a: ReadonlyVec, b: ReadonlyVec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]
export const length = (a: ReadonlyVec) => Math.hypot(a[0], a[1], a[2], a[3])

export function normalize<T extends Quat>(out: T, a: ReadonlyVec): T {
  const len = length(a)
  const inv = len > EPSILON ? 1 / len : 0
  out[0] = a[0] * inv; out[1] = a[1] * inv; out[2] = a[2] * inv; out[3] = len > EPSILON ? a[3] * inv : 1
  return out
}

export function invert<T extends Quat>(out: T, a: ReadonlyVec): T {
  const d = dot(a, a)
  const inv = d > EPSILON ? 1 / d : 0
  out[0] = -a[0] * inv; out[1] = -a[1] * inv; out[2] = -a[2] * inv; out[3] = a[3] * inv
  return out
}

/**
 * Interpolación esférica: recorre el arco más corto a velocidad angular constante.
 * Si a y b están casi alineados cae a nlerp para evitar dividir por ~0.
 */
export function slerp<T extends Quat>(out: T, a: ReadonlyVec, b: ReadonlyVec, t: number): T {
  let bx = b[0], by = b[1], bz = b[2], bw = b[3]
  let cos = dot(a, b)
  if (cos < 0) {
    // q y -q son la misma rotación: elegimos el camino corto
    cos = -cos
    bx = -bx; by = -by; bz = -bz; bw = -bw
  }
  let s0: number, s1: number
  if (1 - cos > EPSILON) {
    const omega = Math.acos(cos)
    const sin = Math.sin(omega)
    s0 = Math.sin((1 - t) * omega) / sin
    s1 = Math.sin(t * omega) / sin
  } else {
    s0 = 1 - t
    s1 = t
  }
  out[0] = s0 * a[0] + s1 * bx
  out[1] = s0 * a[1] + s1 * by
  out[2] = s0 * a[2] + s1 * bz
  out[3] = s0 * a[3] + s1 * bw
  return 1 - cos > EPSILON ? out : normalize(out, out)
}

/** Interpolación lineal + normalizar: más barata, velocidad no constante. */
export function nlerp<T extends Quat>(out: T, a: ReadonlyVec, b: ReadonlyVec, t: number): T {
  const sign = dot(a, b) < 0 ? -1 : 1
  for (let i = 0; i < 4; i++) out[i] = a[i] + (b[i] * sign - a[i]) * t
  return normalize(out, out)
}

/** Euler (radianes) en orden 'XYZ', igual que `Quaternion.setFromEuler` de three: q = qx · qy · qz. */
export function fromEulerXYZ<T extends Quat>(out: T, x: number, y: number, z: number): T {
  const c1 = Math.cos(x / 2), c2 = Math.cos(y / 2), c3 = Math.cos(z / 2)
  const s1 = Math.sin(x / 2), s2 = Math.sin(y / 2), s3 = Math.sin(z / 2)
  out[0] = s1 * c2 * c3 + c1 * s2 * s3
  out[1] = c1 * s2 * c3 - s1 * c2 * s3
  out[2] = c1 * c2 * s3 + s1 * s2 * c3
  out[3] = c1 * c2 * c3 - s1 * s2 * s3
  return out
}

/** Ángulo (radianes) de la rotación que lleva a hasta b. */
export function angleBetween(a: ReadonlyVec, b: ReadonlyVec) {
  const d = Math.min(1, Math.abs(dot(a, b)))
  return 2 * Math.acos(d)
}
