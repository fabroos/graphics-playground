/** Derivadas numéricas: lo que usás para normales de SDF, bump mapping y velocidades. */
import type { Vec2 } from './types.ts'

export type Fn1 = (x: number) => number
export type Fn2 = (x: number, y: number) => number

/** Diferencia hacia adelante: (f(x+h) − f(x)) / h. Error O(h). */
export const forwardDifference = (f: Fn1, x: number, h = 1e-4) => (f(x + h) - f(x)) / h

/** Diferencia central: (f(x+h) − f(x−h)) / 2h. Error O(h²): mucho mejor por el mismo costo. */
export const derivative = (f: Fn1, x: number, h = 1e-4) => (f(x + h) - f(x - h)) / (2 * h)

export const secondDerivative = (f: Fn1, x: number, h = 1e-3) => (f(x + h) - 2 * f(x) + f(x - h)) / (h * h)

/** Gradiente ∇f = (∂f/∂x, ∂f/∂y) por diferencias centrales. Apunta hacia donde f sube más rápido. */
export function gradient2D<T extends Vec2>(out: T, f: Fn2, x: number, y: number, h = 1e-4): T {
  out[0] = (f(x + h, y) - f(x - h, y)) / (2 * h)
  out[1] = (f(x, y + h) - f(x, y - h)) / (2 * h)
  return out
}

/** Velocidad promedio entre dos posiciones separadas dt segundos. */
export function velocity<T extends { [i: number]: number; length: number }>(out: T, p0: ArrayLike<number>, p1: ArrayLike<number>, dt: number): T {
  for (let i = 0; i < p0.length; i++) out[i] = (p1[i] - p0[i]) / dt
  return out
}
