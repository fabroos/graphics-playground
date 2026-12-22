import { EPSILON, type ReadonlyVec, type Vec3 } from './types.ts'

export const create = (): Vec3 => new Float32Array(3)
export const fromValues = (x: number, y: number, z: number): Vec3 => Float32Array.of(x, y, z)
export const clone = (a: ReadonlyVec): Vec3 => Float32Array.of(a[0], a[1], a[2])

export function set<T extends Vec3>(out: T, x: number, y: number, z: number): T {
  out[0] = x
  out[1] = y
  out[2] = z
  return out
}
export function copy<T extends Vec3>(out: T, a: ReadonlyVec): T {
  out[0] = a[0]
  out[1] = a[1]
  out[2] = a[2]
  return out
}
export function add<T extends Vec3>(out: T, a: ReadonlyVec, b: ReadonlyVec): T {
  out[0] = a[0] + b[0]
  out[1] = a[1] + b[1]
  out[2] = a[2] + b[2]
  return out
}
export function sub<T extends Vec3>(out: T, a: ReadonlyVec, b: ReadonlyVec): T {
  out[0] = a[0] - b[0]
  out[1] = a[1] - b[1]
  out[2] = a[2] - b[2]
  return out
}
export function scale<T extends Vec3>(out: T, a: ReadonlyVec, s: number): T {
  out[0] = a[0] * s
  out[1] = a[1] * s
  out[2] = a[2] * s
  return out
}
export function scaleAndAdd<T extends Vec3>(out: T, a: ReadonlyVec, b: ReadonlyVec, s: number): T {
  out[0] = a[0] + b[0] * s
  out[1] = a[1] + b[1] * s
  out[2] = a[2] + b[2] * s
  return out
}
export function negate<T extends Vec3>(out: T, a: ReadonlyVec): T {
  out[0] = -a[0]
  out[1] = -a[1]
  out[2] = -a[2]
  return out
}
export function multiply<T extends Vec3>(out: T, a: ReadonlyVec, b: ReadonlyVec): T {
  out[0] = a[0] * b[0]
  out[1] = a[1] * b[1]
  out[2] = a[2] * b[2]
  return out
}

export const dot = (a: ReadonlyVec, b: ReadonlyVec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

/** Producto cruz (regla de la mano derecha): perpendicular a a y b, de largo |a||b|sin θ. */
export function cross<T extends Vec3>(out: T, a: ReadonlyVec, b: ReadonlyVec): T {
  const ax = a[0], ay = a[1], az = a[2]
  const bx = b[0], by = b[1], bz = b[2]
  out[0] = ay * bz - az * by
  out[1] = az * bx - ax * bz
  out[2] = ax * by - ay * bx
  return out
}

export const lengthSq = (a: ReadonlyVec) => a[0] * a[0] + a[1] * a[1] + a[2] * a[2]
export const length = (a: ReadonlyVec) => Math.sqrt(lengthSq(a))

export function normalize<T extends Vec3>(out: T, a: ReadonlyVec): T {
  const len = length(a)
  const inv = len > EPSILON ? 1 / len : 0
  out[0] = a[0] * inv
  out[1] = a[1] * inv
  out[2] = a[2] * inv
  return out
}

export const distanceSq = (a: ReadonlyVec, b: ReadonlyVec) => (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 + (b[2] - a[2]) ** 2
export const distance = (a: ReadonlyVec, b: ReadonlyVec) => Math.sqrt(distanceSq(a, b))

export function direction<T extends Vec3>(out: T, from: ReadonlyVec, to: ReadonlyVec): T {
  return normalize(sub(out, to, from), out)
}

const tmp = new Float32Array(3)
/** Ángulo entre a y b en [0, π] (estable numéricamente con atan2). */
export function angle(a: ReadonlyVec, b: ReadonlyVec) {
  return Math.atan2(length(cross(tmp, a, b)), dot(a, b))
}

export function lerp<T extends Vec3>(out: T, a: ReadonlyVec, b: ReadonlyVec, t: number): T {
  out[0] = a[0] + (b[0] - a[0]) * t
  out[1] = a[1] + (b[1] - a[1]) * t
  out[2] = a[2] + (b[2] - a[2]) * t
  return out
}

export function project<T extends Vec3>(out: T, a: ReadonlyVec, b: ReadonlyVec): T {
  const d = lengthSq(b)
  return scale(out, b, d > EPSILON ? dot(a, b) / d : 0)
}

export function reflect<T extends Vec3>(out: T, a: ReadonlyVec, n: ReadonlyVec): T {
  const d = 2 * dot(a, n)
  out[0] = a[0] - d * n[0]
  out[1] = a[1] - d * n[1]
  out[2] = a[2] - d * n[2]
  return out
}

/** Transforma un PUNTO (w = 1) por una mat4. Divide por w si la matriz es proyectiva. */
export function transformMat4<T extends Vec3>(out: T, a: ReadonlyVec, m: ReadonlyVec): T {
  const x = a[0], y = a[1], z = a[2]
  const w = m[3] * x + m[7] * y + m[11] * z + m[15] || 1
  out[0] = (m[0] * x + m[4] * y + m[8] * z + m[12]) / w
  out[1] = (m[1] * x + m[5] * y + m[9] * z + m[13]) / w
  out[2] = (m[2] * x + m[6] * y + m[10] * z + m[14]) / w
  return out
}
/** Transforma una DIRECCIÓN (w = 0): ignora la traslación. No normaliza. */
export function transformMat4Direction<T extends Vec3>(out: T, a: ReadonlyVec, m: ReadonlyVec): T {
  const x = a[0], y = a[1], z = a[2]
  out[0] = m[0] * x + m[4] * y + m[8] * z
  out[1] = m[1] * x + m[5] * y + m[9] * z
  out[2] = m[2] * x + m[6] * y + m[10] * z
  return out
}
/** Transforma por una mat3 (column-major). */
export function transformMat3<T extends Vec3>(out: T, a: ReadonlyVec, m: ReadonlyVec): T {
  const x = a[0], y = a[1], z = a[2]
  out[0] = m[0] * x + m[3] * y + m[6] * z
  out[1] = m[1] * x + m[4] * y + m[7] * z
  out[2] = m[2] * x + m[5] * y + m[8] * z
  return out
}

/** Rota a por el cuaternión unitario q (v' = q v q*), con la forma optimizada. */
export function transformQuat<T extends Vec3>(out: T, a: ReadonlyVec, q: ReadonlyVec): T {
  const qx = q[0], qy = q[1], qz = q[2], qw = q[3]
  const x = a[0], y = a[1], z = a[2]
  // t = 2 · (q.xyz × v)
  const tx = 2 * (qy * z - qz * y)
  const ty = 2 * (qz * x - qx * z)
  const tz = 2 * (qx * y - qy * x)
  // v' = v + w·t + q.xyz × t
  out[0] = x + qw * tx + (qy * tz - qz * ty)
  out[1] = y + qw * ty + (qz * tx - qx * tz)
  out[2] = z + qw * tz + (qx * ty - qy * tx)
  return out
}

export const equals = (a: ReadonlyVec, b: ReadonlyVec, eps = EPSILON) =>
  Math.abs(a[0] - b[0]) <= eps && Math.abs(a[1] - b[1]) <= eps && Math.abs(a[2] - b[2]) <= eps
