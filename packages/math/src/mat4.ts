/**
 * mat4 column-major (como WebGL y three.js).
 *
 *   | m0 m4 m8  m12 |      columna 0 = eje X transformado
 *   | m1 m5 m9  m13 |      columna 1 = eje Y
 *   | m2 m6 m10 m14 |      columna 2 = eje Z
 *   | m3 m7 m11 m15 |      columna 3 = traslación (m12, m13, m14)
 */
import { EPSILON, type Mat4, type ReadonlyVec, type Vec3 } from './types.ts'

export const create = (): Mat4 => identity(new Float32Array(16))
export const clone = (a: ReadonlyVec): Mat4 => Float32Array.from(a as ArrayLike<number>)

export function identity<T extends Mat4>(out: T): T {
  for (let i = 0; i < 16; i++) out[i] = i % 5 === 0 ? 1 : 0
  return out
}
export function copy<T extends Mat4>(out: T, a: ReadonlyVec): T {
  for (let i = 0; i < 16; i++) out[i] = a[i]
  return out
}

/** Índice en el array plano del elemento (fila, columna). */
export const index = (row: number, col: number) => col * 4 + row
export const getElement = (m: ReadonlyVec, row: number, col: number) => m[col * 4 + row]
export function setElement<T extends Mat4>(out: T, row: number, col: number, v: number): T {
  out[col * 4 + row] = v
  return out
}
export function getTranslation<T extends Vec3>(out: T, m: ReadonlyVec): T {
  out[0] = m[12]
  out[1] = m[13]
  out[2] = m[14]
  return out
}

/** out = a · b. Al transformar un punto, primero actúa b y después a. */
export function multiply<T extends Mat4>(out: T, a: ReadonlyVec, b: ReadonlyVec): T {
  const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3]
  const a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7]
  const a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11]
  const a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15]
  for (let c = 0; c < 4; c++) {
    const b0 = b[c * 4], b1 = b[c * 4 + 1], b2 = b[c * 4 + 2], b3 = b[c * 4 + 3]
    out[c * 4] = a00 * b0 + a10 * b1 + a20 * b2 + a30 * b3
    out[c * 4 + 1] = a01 * b0 + a11 * b1 + a21 * b2 + a31 * b3
    out[c * 4 + 2] = a02 * b0 + a12 * b1 + a22 * b2 + a32 * b3
    out[c * 4 + 3] = a03 * b0 + a13 * b1 + a23 * b2 + a33 * b3
  }
  return out
}

export function fromTranslation<T extends Mat4>(out: T, v: ReadonlyVec): T {
  identity(out)
  out[12] = v[0]
  out[13] = v[1]
  out[14] = v[2]
  return out
}
export function fromScaling<T extends Mat4>(out: T, v: ReadonlyVec): T {
  identity(out)
  out[0] = v[0]
  out[5] = v[1]
  out[10] = v[2]
  return out
}
export function fromRotationX<T extends Mat4>(out: T, rad: number): T {
  const c = Math.cos(rad), s = Math.sin(rad)
  identity(out)
  out[5] = c; out[6] = s
  out[9] = -s; out[10] = c
  return out
}
export function fromRotationY<T extends Mat4>(out: T, rad: number): T {
  const c = Math.cos(rad), s = Math.sin(rad)
  identity(out)
  out[0] = c; out[2] = -s
  out[8] = s; out[10] = c
  return out
}
export function fromRotationZ<T extends Mat4>(out: T, rad: number): T {
  const c = Math.cos(rad), s = Math.sin(rad)
  identity(out)
  out[0] = c; out[1] = s
  out[4] = -s; out[5] = c
  return out
}

/** Rotación desde un cuaternión unitario [x, y, z, w]. */
export function fromQuat<T extends Mat4>(out: T, q: ReadonlyVec): T {
  const x = q[0], y = q[1], z = q[2], w = q[3]
  const x2 = x + x, y2 = y + y, z2 = z + z
  const xx = x * x2, yx = y * x2, yy = y * y2
  const zx = z * x2, zy = z * y2, zz = z * z2
  const wx = w * x2, wy = w * y2, wz = w * z2
  out[0] = 1 - yy - zz; out[1] = yx + wz; out[2] = zx - wy; out[3] = 0
  out[4] = yx - wz; out[5] = 1 - xx - zz; out[6] = zy + wx; out[7] = 0
  out[8] = zx + wy; out[9] = zy - wx; out[10] = 1 - xx - yy; out[11] = 0
  out[12] = 0; out[13] = 0; out[14] = 0; out[15] = 1
  return out
}

/** Rotación con ángulos de Euler en orden 'XYZ' (el default de three): R = Rx · Ry · Rz. */
export function fromEulerXYZ<T extends Mat4>(out: T, x: number, y: number, z: number): T {
  const a = Math.cos(x), b = Math.sin(x)
  const c = Math.cos(y), d = Math.sin(y)
  const e = Math.cos(z), f = Math.sin(z)
  const ae = a * e, af = a * f, be = b * e, bf = b * f
  out[0] = c * e; out[4] = -c * f; out[8] = d
  out[1] = af + be * d; out[5] = ae - bf * d; out[9] = -b * c
  out[2] = bf - ae * d; out[6] = be + af * d; out[10] = a * c
  out[3] = 0; out[7] = 0; out[11] = 0
  out[12] = 0; out[13] = 0; out[14] = 0; out[15] = 1
  return out
}

/** T · R · S con R dada por un cuaternión (igual que `Matrix4.compose` de three). */
export function compose<T extends Mat4>(out: T, t: ReadonlyVec, q: ReadonlyVec, s: ReadonlyVec): T {
  fromQuat(out, q)
  out[0] *= s[0]; out[1] *= s[0]; out[2] *= s[0]
  out[4] *= s[1]; out[5] *= s[1]; out[6] *= s[1]
  out[8] *= s[2]; out[9] *= s[2]; out[10] *= s[2]
  out[12] = t[0]; out[13] = t[1]; out[14] = t[2]
  return out
}

/** Base 3D: las columnas son los ejes x, y, z del nuevo frame y su origen. */
export function fromBasis<T extends Mat4>(out: T, x: ReadonlyVec, y: ReadonlyVec, z: ReadonlyVec, origin: ReadonlyVec = [0, 0, 0]): T {
  out[0] = x[0]; out[1] = x[1]; out[2] = x[2]; out[3] = 0
  out[4] = y[0]; out[5] = y[1]; out[6] = y[2]; out[7] = 0
  out[8] = z[0]; out[9] = z[1]; out[10] = z[2]; out[11] = 0
  out[12] = origin[0]; out[13] = origin[1]; out[14] = origin[2]; out[15] = 1
  return out
}

export function transpose<T extends Mat4>(out: T, a: ReadonlyVec): T {
  if (out === a) {
    for (let r = 0; r < 4; r++)
      for (let c = r + 1; c < 4; c++) {
        const t = out[c * 4 + r]
        out[c * 4 + r] = out[r * 4 + c]
        out[r * 4 + c] = t
      }
    return out
  }
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) out[c * 4 + r] = a[r * 4 + c]
  return out
}

export function determinant(a: ReadonlyVec) {
  const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3]
  const a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7]
  const a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11]
  const a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15]
  const b0 = a00 * a11 - a01 * a10
  const b1 = a00 * a12 - a02 * a10
  const b2 = a01 * a12 - a02 * a11
  const b3 = a20 * a31 - a21 * a30
  const b4 = a20 * a32 - a22 * a30
  const b5 = a21 * a32 - a22 * a31
  const b6 = a00 * a13 - a03 * a10
  const b7 = a01 * a13 - a03 * a11
  const b8 = a02 * a13 - a03 * a12
  const b9 = a20 * a33 - a23 * a30
  const b10 = a21 * a33 - a23 * a31
  const b11 = a22 * a33 - a23 * a32
  return b0 * b11 - b1 * b10 + b2 * b9 + b6 * b5 - b7 * b4 + b8 * b3
}

/** Inversa por cofactores. Devuelve null si es singular. */
export function invert<T extends Mat4>(out: T, a: ReadonlyVec): T | null {
  const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3]
  const a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7]
  const a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11]
  const a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15]
  const b00 = a00 * a11 - a01 * a10
  const b01 = a00 * a12 - a02 * a10
  const b02 = a00 * a13 - a03 * a10
  const b03 = a01 * a12 - a02 * a11
  const b04 = a01 * a13 - a03 * a11
  const b05 = a02 * a13 - a03 * a12
  const b06 = a20 * a31 - a21 * a30
  const b07 = a20 * a32 - a22 * a30
  const b08 = a20 * a33 - a23 * a30
  const b09 = a21 * a32 - a22 * a31
  const b10 = a21 * a33 - a23 * a31
  const b11 = a22 * a33 - a23 * a32
  let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06
  if (Math.abs(det) < EPSILON) return null
  det = 1 / det
  out[0] = (a11 * b11 - a12 * b10 + a13 * b09) * det
  out[1] = (a02 * b10 - a01 * b11 - a03 * b09) * det
  out[2] = (a31 * b05 - a32 * b04 + a33 * b03) * det
  out[3] = (a22 * b04 - a21 * b05 - a23 * b03) * det
  out[4] = (a12 * b08 - a10 * b11 - a13 * b07) * det
  out[5] = (a00 * b11 - a02 * b08 + a03 * b07) * det
  out[6] = (a32 * b02 - a30 * b05 - a33 * b01) * det
  out[7] = (a20 * b05 - a22 * b02 + a23 * b01) * det
  out[8] = (a10 * b10 - a11 * b08 + a13 * b06) * det
  out[9] = (a01 * b08 - a00 * b10 - a03 * b06) * det
  out[10] = (a30 * b04 - a31 * b02 + a33 * b00) * det
  out[11] = (a21 * b02 - a20 * b04 - a23 * b00) * det
  out[12] = (a11 * b07 - a10 * b09 - a12 * b06) * det
  out[13] = (a00 * b09 - a01 * b07 + a02 * b06) * det
  out[14] = (a31 * b01 - a30 * b03 - a32 * b00) * det
  out[15] = (a20 * b03 - a21 * b01 + a22 * b00) * det
  return out
}

/** Cámara mirando desde `eye` hacia `target`. Devuelve la VIEW matrix (inversa del mundo de la cámara). */
export function lookAt<T extends Mat4>(out: T, eye: ReadonlyVec, target: ReadonlyVec, up: ReadonlyVec): T {
  // z de la cámara apunta HACIA ATRÁS (la cámara mira hacia -z)
  let zx = eye[0] - target[0], zy = eye[1] - target[1], zz = eye[2] - target[2]
  let len = Math.hypot(zx, zy, zz) || 1
  zx /= len; zy /= len; zz /= len
  let xx = up[1] * zz - up[2] * zy
  let xy = up[2] * zx - up[0] * zz
  let xz = up[0] * zy - up[1] * zx
  len = Math.hypot(xx, xy, xz) || 1
  xx /= len; xy /= len; xz /= len
  const yx = zy * xz - zz * xy
  const yy = zz * xx - zx * xz
  const yz = zx * xy - zy * xx
  out[0] = xx; out[1] = yx; out[2] = zx; out[3] = 0
  out[4] = xy; out[5] = yy; out[6] = zy; out[7] = 0
  out[8] = xz; out[9] = yz; out[10] = zz; out[11] = 0
  out[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2])
  out[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2])
  out[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2])
  out[15] = 1
  return out
}

/** Proyección perspectiva para el clip space de WebGL (z de NDC en [-1, 1]). */
export function perspective<T extends Mat4>(out: T, fovY: number, aspect: number, near: number, far: number): T {
  const f = 1 / Math.tan(fovY / 2)
  const nf = 1 / (near - far)
  for (let i = 0; i < 16; i++) out[i] = 0
  out[0] = f / aspect
  out[5] = f
  out[10] = (far + near) * nf
  out[11] = -1
  out[14] = 2 * far * near * nf
  return out
}

/** Proyección ortográfica (z de NDC en [-1, 1]). */
export function ortho<T extends Mat4>(out: T, left: number, right: number, bottom: number, top: number, near: number, far: number): T {
  const lr = 1 / (left - right), bt = 1 / (bottom - top), nf = 1 / (near - far)
  for (let i = 0; i < 16; i++) out[i] = 0
  out[0] = -2 * lr
  out[5] = -2 * bt
  out[10] = 2 * nf
  out[12] = (left + right) * lr
  out[13] = (top + bottom) * bt
  out[14] = (far + near) * nf
  out[15] = 1
  return out
}

export const equals = (a: ReadonlyVec, b: ReadonlyVec, eps = EPSILON) => {
  for (let i = 0; i < 16; i++) if (Math.abs(a[i] - b[i]) > eps) return false
  return true
}
