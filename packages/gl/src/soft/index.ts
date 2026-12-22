/**
 * Pipeline por software: lo mismo que hace la GPU con un triángulo, paso a paso y legible.
 * Lo usan las demos del módulo 02 para dibujar cada etapa, y los tests lo comparan contra
 * la GPU real.
 *
 * Convenciones de GL: clip space → (÷w) → NDC [-1, 1] → viewport → píxeles con y hacia ARRIBA.
 * Un triángulo es "de frente" si en pantalla sus vértices van en sentido antihorario (CCW).
 */

export type V2 = readonly [number, number] | number[]
export type V4 = readonly [number, number, number, number] | number[]

/** Un vértice que sale del vertex shader: posición en clip space + atributos a interpolar. */
export interface ClipVertex {
  pos: V4
  attrs: number[]
}

export interface Viewport {
  x: number
  y: number
  w: number
  h: number
}

/* ---------------- Clipping ---------------- */

/** Los 6 planos del volumen de clip: un punto está adentro si -w ≤ x, y, z ≤ w. */
const PLANES: ((p: V4) => number)[] = [
  (p) => p[3] + p[0], // x ≥ -w
  (p) => p[3] - p[0], // x ≤ w
  (p) => p[3] + p[1],
  (p) => p[3] - p[1],
  (p) => p[3] + p[2], // near
  (p) => p[3] - p[2], // far
]
export const PLANE_NAMES = ['izquierda', 'derecha', 'abajo', 'arriba', 'near', 'far'] as const

const lerpV = (a: ClipVertex, b: ClipVertex, t: number): ClipVertex => ({
  pos: a.pos.map((v, i) => v + (b.pos[i] - v) * t),
  attrs: a.attrs.map((v, i) => v + (b.attrs[i] - v) * t),
})

/**
 * Sutherland–Hodgman en clip space (antes de dividir por w, que es donde se hace en la GPU).
 * Devuelve un polígono convexo (0 a 9 vértices) que después se re-triangula en abanico.
 */
export function clipPolygon(poly: ClipVertex[], planes: number[] = [0, 1, 2, 3, 4, 5]): ClipVertex[] {
  let out = poly
  for (const pi of planes) {
    const d = PLANES[pi]
    const input = out
    out = []
    for (let i = 0; i < input.length; i++) {
      const a = input[i], b = input[(i + 1) % input.length]
      const da = d(a.pos), db = d(b.pos)
      if (da >= 0) out.push(a)
      if (da >= 0 !== db >= 0) out.push(lerpV(a, b, da / (da - db)))
    }
    if (!out.length) break
  }
  return out
}

export const isInside = (p: V4) => PLANES.every((d) => d(p) >= 0)

/** Abanico: un polígono convexo de n vértices → n − 2 triángulos. */
export function fan<T>(poly: T[]): [T, T, T][] {
  const tris: [T, T, T][] = []
  for (let i = 1; i + 1 < poly.length; i++) tris.push([poly[0], poly[i], poly[i + 1]])
  return tris
}

/* ---------------- Divide por w y viewport ---------------- */

export const toNDC = (p: V4): [number, number, number] => [p[0] / p[3], p[1] / p[3], p[2] / p[3]]

/** NDC → píxeles de ventana (y hacia arriba). z va de [-1, 1] a [0, 1] como gl.depthRange por defecto. */
export function toScreen(ndc: readonly number[], vp: Viewport): [number, number, number] {
  return [vp.x + (ndc[0] * 0.5 + 0.5) * vp.w, vp.y + (ndc[1] * 0.5 + 0.5) * vp.h, ndc[2] * 0.5 + 0.5]
}

/* ---------------- Rasterización ---------------- */

/** Edge function: > 0 si p está a la izquierda de a→b (con y hacia arriba). Es 2× el área con signo de (a, b, p). */
export const edge = (a: V2, b: V2, p: V2) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])

/** Área con signo × 2. Positiva = antihorario (CCW) = de frente por defecto. */
export const signedArea2 = (a: V2, b: V2, c: V2) => edge(a, b, c)

export type CullMode = 'none' | 'back' | 'front'

export interface Fragment {
  x: number
  y: number
  /** Coordenadas baricéntricas en pantalla (suman 1). */
  bary: [number, number, number]
}

/**
 * Regla top-left: un píxel cuyo centro cae justo sobre un borde se pinta solo si el borde es
 * "arriba" o "izquierda". Así dos triángulos que comparten un borde no pintan dos veces.
 */
function isTopLeft(a: V2, b: V2, ccw: boolean) {
  const dx = b[0] - a[0], dy = b[1] - a[1]
  // con y hacia arriba y CCW: borde superior = horizontal yendo a la izquierda; izquierdo = yendo hacia abajo
  return ccw ? (dy === 0 && dx < 0) || dy < 0 : (dy === 0 && dx > 0) || dy > 0
}

export interface RasterResult {
  fragments: Fragment[]
  frontFacing: boolean
  culled: boolean
  area: number
}

/** Rasteriza un triángulo en píxeles de ventana: prueba el centro (x + 0.5, y + 0.5) de cada píxel. */
export function rasterize(tri: readonly V2[], width: number, height: number, cull: CullMode = 'none'): RasterResult {
  const [a, b, c] = tri
  const area = signedArea2(a, b, c)
  const frontFacing = area > 0
  const culled = area === 0 || (cull === 'back' && !frontFacing) || (cull === 'front' && frontFacing)
  if (culled) return { fragments: [], frontFacing, culled, area: area / 2 }
  const ccw = area > 0
  const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0])))
  const x1 = Math.min(width - 1, Math.ceil(Math.max(a[0], b[0], c[0])))
  const y0 = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1])))
  const y1 = Math.min(height - 1, Math.ceil(Math.max(a[1], b[1], c[1])))
  const tl = [isTopLeft(b, c, ccw), isTopLeft(c, a, ccw), isTopLeft(a, b, ccw)]
  const fragments: Fragment[] = []
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      const p = [x + 0.5, y + 0.5]
      const w = [edge(b, c, p), edge(c, a, p), edge(a, b, p)].map((e) => (ccw ? e : -e))
      if (w.every((e, i) => e > 0 || (e === 0 && tl[i]))) {
        const s = Math.abs(area)
        fragments.push({ x, y, bary: [w[0] / s, w[1] / s, w[2] / s] })
      }
    }
  return { fragments, frontFacing, culled, area: area / 2 }
}

/** Interpolación lineal en pantalla (lo que pasaría sin corrección de perspectiva). */
export const interpolateLinear = (bary: readonly number[], values: readonly number[][]) =>
  values[0].map((_, k) => bary[0] * values[0][k] + bary[1] * values[1][k] + bary[2] * values[2][k])

/** Interpolación con corrección de perspectiva: interpola attr/w y 1/w, y divide. Es lo que hace la GPU. */
export function interpolatePerspective(bary: readonly number[], values: readonly number[][], w: readonly number[]) {
  const iw = bary[0] / w[0] + bary[1] / w[1] + bary[2] / w[2]
  return values[0].map((_, k) => (bary[0] * values[0][k] / w[0] + bary[1] * values[1][k] / w[1] + bary[2] * values[2][k] / w[2]) / iw)
}

/* ---------------- Depth y blend ---------------- */

export type DepthFunc = 'less' | 'lequal' | 'greater' | 'always'
export function depthPasses(func: DepthFunc, incoming: number, stored: number) {
  switch (func) {
    case 'less': return incoming < stored
    case 'lequal': return incoming <= stored
    case 'greater': return incoming > stored
    case 'always': return true
  }
}

export type BlendMode = 'replace' | 'alpha' | 'additive'
/** Mezcla un color RGBA (0..1) sobre el destino. 'alpha' = SRC_ALPHA, ONE_MINUS_SRC_ALPHA. */
export function blend(src: ArrayLike<number>, dst: ArrayLike<number>, mode: BlendMode): [number, number, number, number] {
  if (mode === 'replace') return [src[0], src[1], src[2], src[3]]
  if (mode === 'additive') return [Math.min(1, src[0] * src[3] + dst[0]), Math.min(1, src[1] * src[3] + dst[1]), Math.min(1, src[2] * src[3] + dst[2]), Math.min(1, src[3] + dst[3])]
  const a = src[3]
  return [src[0] * a + dst[0] * (1 - a), src[1] * a + dst[1] * (1 - a), src[2] * a + dst[2] * (1 - a), a + dst[3] * (1 - a)]
}

/* ---------------- Todo junto ---------------- */

export interface DrawOptions {
  width: number
  height: number
  viewport?: Viewport
  cull?: CullMode
  depth?: DepthFunc | false
  /** Escribir la profundidad de los fragmentos que pasan (gl.depthMask). Default: true. */
  depthWrite?: boolean
  blend?: BlendMode
}

export interface Framebuffer {
  width: number
  height: number
  color: Float32Array
  depth: Float32Array
}

export function createFramebuffer(width: number, height: number, clear: readonly number[] = [0, 0, 0, 0]): Framebuffer {
  const color = new Float32Array(width * height * 4)
  for (let i = 0; i < width * height; i++) color.set(clear, i * 4)
  return { width, height, color, depth: new Float32Array(width * height).fill(1) }
}

/**
 * Dibuja triángulos (de a 3 vértices) con el pipeline completo. `attrs` de cada vértice
 * se interpreta como color RGBA (o RGB, con alpha 1).
 */
export function drawTriangles(fb: Framebuffer, verts: ClipVertex[], opts: DrawOptions) {
  const vp = opts.viewport ?? { x: 0, y: 0, w: fb.width, h: fb.height }
  const stats = { input: verts.length / 3, clipped: 0, culled: 0, fragments: 0, depthRejected: 0 }
  for (let t = 0; t + 2 < verts.length; t += 3) {
    const poly = clipPolygon([verts[t], verts[t + 1], verts[t + 2]])
    if (poly.length < 3) {
      stats.clipped++
      continue
    }
    for (const tri of fan(poly)) {
      const scr = tri.map((v) => toScreen(toNDC(v.pos), vp))
      const r = rasterize(scr, fb.width, fb.height, opts.cull ?? 'none')
      if (r.culled) {
        stats.culled++
        continue
      }
      for (const f of r.fragments) {
        const z = f.bary[0] * scr[0][2] + f.bary[1] * scr[1][2] + f.bary[2] * scr[2][2]
        const i = f.y * fb.width + f.x
        if (opts.depth && !depthPasses(opts.depth, z, fb.depth[i])) {
          stats.depthRejected++
          continue
        }
        const c = interpolatePerspective(f.bary, tri.map((v) => v.attrs), tri.map((v) => v.pos[3]))
        const src = c.length >= 4 ? c : [c[0], c[1], c[2], 1]
        fb.color.set(blend(src, fb.color.subarray(i * 4, i * 4 + 4), opts.blend ?? 'replace'), i * 4)
        if (opts.depth && opts.depthWrite !== false) fb.depth[i] = z
        stats.fragments++
      }
    }
  }
  return stats
}
