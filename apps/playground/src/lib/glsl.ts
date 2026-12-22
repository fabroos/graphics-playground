/**
 * Funciones de GLSL en TypeScript, con la misma definición que la spec de GLSL ES 3.00.
 * Cada shader de M03 tiene un "gemelo" en TS: los desafíos de diff de píxeles se puntúan
 * con el gemelo (así se pueden testear en Node) y un test de navegador verifica que la GPU
 * dé lo mismo.
 */
export type Vec3 = [number, number, number]
export type UniformValues = Record<string, number | readonly number[]>

export const clamp = (x: number, a: number, b: number) => Math.min(Math.max(x, a), b)
export const step = (edge: number, x: number) => (x < edge ? 0 : 1)
export const smoothstep = (e0: number, e1: number, x: number) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1)
  return t * t * (3 - 2 * t)
}
export const mix = (a: number, b: number, t: number) => a * (1 - t) + b * t
export const mix3 = (a: readonly number[], b: readonly number[], t: number): Vec3 => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]
export const fract = (x: number) => x - Math.floor(x)
/** mod de GLSL: x − y·floor(x/y). Con negativos difiere del % de JS. */
export const mod = (x: number, y: number) => x - y * Math.floor(x / y)
export const length = (x: number, y: number) => Math.hypot(x, y)

/** Gemelo de un fragment shader: uv en [0,1]², resolución en píxeles → color RGB. */
export type Twin = (u: number, v: number, res: readonly [number, number]) => readonly number[]

/** Imagen RGBA8 calculada con el gemelo, con la fila 0 abajo (como readPixels). */
export function twinPixels(twin: Twin, w: number, h: number) {
  const out = new Uint8Array(w * h * 4)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const c = twin((x + 0.5) / w, (y + 0.5) / h, [w, h])
      const i = (y * w + x) * 4
      for (let k = 0; k < 3; k++) out[i + k] = Math.round(clamp(c[k], 0, 1) * 255)
      out[i + 3] = 255
    }
  return out
}

/** Fracción de píxeles que difieren más que `tolerance` (0..255) en algún canal. */
export function pixelDiff(a: Uint8Array, b: Uint8Array, tolerance = 10) {
  let d = 0
  for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) > tolerance || Math.abs(a[i + 1] - b[i + 1]) > tolerance || Math.abs(a[i + 2] - b[i + 2]) > tolerance) d++
  return d / (a.length / 4)
}

/** Redondea a float de 32 bits (lo que hace cada operación highp en la GPU). */
export const f32 = Math.fround
const fbuf = new Float32Array(1)
const ubuf = new Uint32Array(fbuf.buffer)
/**
 * Emula la mantisa de mediump (half float: 11 bits significativos) redondeando un float de 32
 * bits a 10 bits de fracción. Es la misma cuenta de bits que hace el shader con floatBitsToUint.
 * No emula el rango (un half real se desborda arriba de 65504).
 */
export function mediump(x: number) {
  fbuf[0] = x
  ubuf[0] = ((ubuf[0] + 0x1000) & 0xffffe000) >>> 0
  return fbuf[0]
}
/** Distancia al siguiente float representable (con `bits` bits de fracción). */
export const ulp = (x: number, bits: number) => (x === 0 ? 2 ** -(bits + 14) : 2 ** (Math.floor(Math.log2(Math.abs(x))) - bits))
