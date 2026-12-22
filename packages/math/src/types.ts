/**
 * Tipos de @pg/math.
 *
 * Todas las funciones aceptan cualquier "array-like" de números como entrada
 * (un `number[]`, un `Float32Array`, una tupla), y escriben el resultado en un
 * parámetro `out` que también devuelven. Así podés:
 *
 *   - encadenar sin crear objetos nuevos en el loop de render (cero allocs), y
 *   - usar arrays planos en el estado de React (`[x, y]`) sin convertir nada.
 *
 * Las matrices son **column-major**, igual que WebGL y three.js: el elemento
 * (fila r, columna c) de una mat4 vive en `m[c * 4 + r]`. La traslación queda
 * en `m[12], m[13], m[14]`.
 */
export type Num = number

/** Algo indexable y escribible: `number[]` o `Float32Array`. */
export interface Writable {
  [index: number]: number
  readonly length: number
}

export type ReadonlyVec = ArrayLike<number>
export type Vec2 = Writable
export type Vec3 = Writable
export type Vec4 = Writable
export type Mat3 = Writable
export type Mat4 = Writable
export type Quat = Writable

export const EPSILON = 1e-6
