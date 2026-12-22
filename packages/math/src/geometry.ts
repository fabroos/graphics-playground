import { cross as cross3, length as length3, sub as sub3 } from './vec3.ts'
import type { ReadonlyVec, Vec3 } from './types.ts'

const e1 = new Float32Array(3), e2 = new Float32Array(3), n = new Float32Array(3)

/** Área de un triángulo 3D = |(b − a) × (c − a)| / 2. */
export function triangleArea(a: ReadonlyVec, b: ReadonlyVec, c: ReadonlyVec) {
  return length3(cross3(n, sub3(e1, b, a), sub3(e2, c, a))) / 2
}
/** Normal de cara (sin normalizar; su largo = 2·área). Con orden CCW apunta "hacia afuera". */
export function faceNormal<T extends Vec3>(out: T, a: ReadonlyVec, b: ReadonlyVec, c: ReadonlyVec): T {
  return cross3(out, sub3(e1, b, a), sub3(e2, c, a))
}

/** Área con signo en 2D: positiva si a→b→c gira antihorario (CCW). */
export const signedArea2D = (a: ReadonlyVec, b: ReadonlyVec, c: ReadonlyVec) =>
  ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2

export type Winding = 'ccw' | 'cw' | 'degenerate'
export function winding2D(a: ReadonlyVec, b: ReadonlyVec, c: ReadonlyVec, eps = 1e-9): Winding {
  const s = signedArea2D(a, b, c)
  return s > eps ? 'ccw' : s < -eps ? 'cw' : 'degenerate'
}

/** Coordenadas baricéntricas (u, v, w) de p respecto del triángulo abc (2D). Suman 1. */
export function barycentric2D<T extends { [i: number]: number }>(out: T, p: ReadonlyVec, a: ReadonlyVec, b: ReadonlyVec, c: ReadonlyVec) {
  const area = signedArea2D(a, b, c)
  if (Math.abs(area) < 1e-12) {
    out[0] = out[1] = out[2] = NaN
    return out
  }
  out[0] = signedArea2D(p, b, c) / area
  out[1] = signedArea2D(a, p, c) / area
  out[2] = signedArea2D(a, b, p) / area
  return out
}
