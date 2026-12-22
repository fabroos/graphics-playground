import type { ReadonlyVec, Vec4 } from './types.ts'

export const create = (): Vec4 => new Float32Array(4)
export const fromValues = (x: number, y: number, z: number, w: number): Vec4 => Float32Array.of(x, y, z, w)

export function set<T extends Vec4>(out: T, x: number, y: number, z: number, w: number): T {
  out[0] = x
  out[1] = y
  out[2] = z
  out[3] = w
  return out
}
export function add<T extends Vec4>(out: T, a: ReadonlyVec, b: ReadonlyVec): T {
  for (let i = 0; i < 4; i++) out[i] = a[i] + b[i]
  return out
}
export function scale<T extends Vec4>(out: T, a: ReadonlyVec, s: number): T {
  for (let i = 0; i < 4; i++) out[i] = a[i] * s
  return out
}
export function lerp<T extends Vec4>(out: T, a: ReadonlyVec, b: ReadonlyVec, t: number): T {
  for (let i = 0; i < 4; i++) out[i] = a[i] + (b[i] - a[i]) * t
  return out
}
export const dot = (a: ReadonlyVec, b: ReadonlyVec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]

/** out = M · a (vec4 completo, sin dividir por w). */
export function transformMat4<T extends Vec4>(out: T, a: ReadonlyVec, m: ReadonlyVec): T {
  const x = a[0], y = a[1], z = a[2], w = a[3]
  out[0] = m[0] * x + m[4] * y + m[8] * z + m[12] * w
  out[1] = m[1] * x + m[5] * y + m[9] * z + m[13] * w
  out[2] = m[2] * x + m[6] * y + m[10] * z + m[14] * w
  out[3] = m[3] * x + m[7] * y + m[11] * z + m[15] * w
  return out
}
