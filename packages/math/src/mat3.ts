/**
 * mat3 column-major. Se usa sobre todo como transformación 2D en coordenadas
 * homogéneas: (x, y, 1). La traslación vive en m[6], m[7].
 *
 *   | m0 m3 m6 |
 *   | m1 m4 m7 |
 *   | m2 m5 m8 |
 */
import { EPSILON, type Mat3, type ReadonlyVec, type Vec2 } from './types.ts'

export const create = (): Mat3 => identity(new Float32Array(9))

export function identity<T extends Mat3>(out: T): T {
  for (let i = 0; i < 9; i++) out[i] = i % 4 === 0 ? 1 : 0
  return out
}
export function copy<T extends Mat3>(out: T, a: ReadonlyVec): T {
  for (let i = 0; i < 9; i++) out[i] = a[i]
  return out
}
export const index = (row: number, col: number) => col * 3 + row
export const getElement = (m: ReadonlyVec, row: number, col: number) => m[col * 3 + row]

/** out = a · b  (primero se aplica b, después a). */
export function multiply<T extends Mat3>(out: T, a: ReadonlyVec, b: ReadonlyVec): T {
  const a00 = a[0], a01 = a[1], a02 = a[2]
  const a10 = a[3], a11 = a[4], a12 = a[5]
  const a20 = a[6], a21 = a[7], a22 = a[8]
  for (let c = 0; c < 3; c++) {
    const b0 = b[c * 3], b1 = b[c * 3 + 1], b2 = b[c * 3 + 2]
    out[c * 3] = a00 * b0 + a10 * b1 + a20 * b2
    out[c * 3 + 1] = a01 * b0 + a11 * b1 + a21 * b2
    out[c * 3 + 2] = a02 * b0 + a12 * b1 + a22 * b2
  }
  return out
}

export function fromTranslation<T extends Mat3>(out: T, v: ReadonlyVec): T {
  identity(out)
  out[6] = v[0]
  out[7] = v[1]
  return out
}
export function fromRotation<T extends Mat3>(out: T, rad: number): T {
  const c = Math.cos(rad), s = Math.sin(rad)
  identity(out)
  out[0] = c
  out[1] = s
  out[3] = -s
  out[4] = c
  return out
}
export function fromScaling<T extends Mat3>(out: T, v: ReadonlyVec): T {
  identity(out)
  out[0] = v[0]
  out[4] = v[1]
  return out
}
/** Base 2D: columnas = eje x' (i), eje y' (j) y origen. */
export function fromBasis2D<T extends Mat3>(out: T, i: ReadonlyVec, j: ReadonlyVec, origin: ReadonlyVec = [0, 0]): T {
  out[0] = i[0]; out[1] = i[1]; out[2] = 0
  out[3] = j[0]; out[4] = j[1]; out[5] = 0
  out[6] = origin[0]; out[7] = origin[1]; out[8] = 1
  return out
}

export function transpose<T extends Mat3>(out: T, a: ReadonlyVec): T {
  const a01 = a[1], a02 = a[2], a12 = a[5]
  out[0] = a[0]; out[4] = a[4]; out[8] = a[8]
  out[1] = a[3]; out[3] = a01
  out[2] = a[6]; out[6] = a02
  out[5] = a[7]; out[7] = a12
  return out
}

export function determinant(a: ReadonlyVec) {
  return (
    a[0] * (a[4] * a[8] - a[7] * a[5]) -
    a[3] * (a[1] * a[8] - a[7] * a[2]) +
    a[6] * (a[1] * a[5] - a[4] * a[2])
  )
}

/** Inversa. Devuelve null si la matriz es singular (det ≈ 0). */
export function invert<T extends Mat3>(out: T, a: ReadonlyVec): T | null {
  const a00 = a[0], a01 = a[1], a02 = a[2]
  const a10 = a[3], a11 = a[4], a12 = a[5]
  const a20 = a[6], a21 = a[7], a22 = a[8]
  const b01 = a22 * a11 - a12 * a21
  const b11 = -a22 * a10 + a12 * a20
  const b21 = a21 * a10 - a11 * a20
  let det = a00 * b01 + a01 * b11 + a02 * b21
  if (Math.abs(det) < EPSILON) return null
  det = 1 / det
  out[0] = b01 * det
  out[1] = (-a22 * a01 + a02 * a21) * det
  out[2] = (a12 * a01 - a02 * a11) * det
  out[3] = b11 * det
  out[4] = (a22 * a00 - a02 * a20) * det
  out[5] = (-a12 * a00 + a02 * a10) * det
  out[6] = b21 * det
  out[7] = (-a21 * a00 + a01 * a20) * det
  out[8] = (a11 * a00 - a01 * a10) * det
  return out
}

/** Punto 2D (w = 1): la traslación SÍ aplica. */
export function transformPoint2<T extends Vec2>(out: T, m: ReadonlyVec, p: ReadonlyVec): T {
  const x = p[0], y = p[1]
  out[0] = m[0] * x + m[3] * y + m[6]
  out[1] = m[1] * x + m[4] * y + m[7]
  return out
}
/** Vector 2D (w = 0): la traslación NO aplica. */
export function transformVector2<T extends Vec2>(out: T, m: ReadonlyVec, v: ReadonlyVec): T {
  const x = v[0], y = v[1]
  out[0] = m[0] * x + m[3] * y
  out[1] = m[1] * x + m[4] * y
  return out
}

/** La parte 3×3 superior izquierda de una mat4 (rotación/escala). */
export function fromMat4<T extends Mat3>(out: T, m: ReadonlyVec): T {
  out[0] = m[0]; out[1] = m[1]; out[2] = m[2]
  out[3] = m[4]; out[4] = m[5]; out[5] = m[6]
  out[6] = m[8]; out[7] = m[9]; out[8] = m[10]
  return out
}
/** Normal matrix = inversa transpuesta de la 3×3 de la model(-view) matrix. */
export function normalFromMat4<T extends Mat3>(out: T, m: ReadonlyVec): T | null {
  fromMat4(out, m)
  if (!invert(out, out)) return null
  return transpose(out, out)
}
