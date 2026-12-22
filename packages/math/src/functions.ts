/**
 * Funciones de forma ("shaping functions") y easings.
 * Las de Inigo Quilez: https://iquilezles.org/articles/functions/
 * Todas toman x en [0, 1] (salvo que se diga otra cosa) y devuelven ~[0, 1].
 */
import { clamp } from './scalar.ts'

export const linear = (x: number) => x
export const easeInQuad = (x: number) => x * x
export const easeOutQuad = (x: number) => 1 - (1 - x) * (1 - x)
export const easeInOutCubic = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2)
export const easeOutBack = (x: number, s = 1.70158) => 1 + (s + 1) * Math.pow(x - 1, 3) + s * Math.pow(x - 1, 2)

/** Potencia: k > 1 arranca lento, k < 1 arranca rápido. */
export const power = (x: number, k: number) => Math.pow(clamp(x, 0, 1), k)

/** Impulso exponencial: sube rápido y cae lento. Máximo (=1) en x = 1/k. */
export const expImpulse = (x: number, k: number) => {
  const h = k * x
  return h * Math.exp(1 - h)
}

/** Parábola que vale 0 en x=0 y x=1, y 1 en x=0.5. k la afila. */
export const parabola = (x: number, k: number) => Math.pow(4 * x * (1 - x), k)

/** Pulso cúbico centrado en c con semi-ancho w (un smoothstep simétrico barato). */
export function cubicPulse(c: number, w: number, x: number) {
  let d = Math.abs(x - c)
  if (d > w) return 0
  d /= w
  return 1 - d * d * (3 - 2 * d)
}

/** Gain: k > 1 hace una S (contraste), k < 1 la S inversa. gain(0.5) = 0.5 siempre. */
export function gain(x: number, k: number) {
  const a = 0.5 * Math.pow(2 * (x < 0.5 ? x : 1 - x), k)
  return x < 0.5 ? a : 1 - a
}

/** Exponencial normalizada: arranca plano y explota al final. */
export const expo = (x: number, k: number) => (k === 0 ? x : (Math.exp(k * x) - 1) / (Math.exp(k) - 1))
