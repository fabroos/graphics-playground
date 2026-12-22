/**
 * La cadena de espacios del módulo 04: local → mundo → vista → clip → NDC → pantalla.
 * Todo con @pg/math (column-major, como WebGL). También el "morph" continuo entre espacios
 * que usan las demos para animar un espacio hacia el siguiente.
 */
import { mat4 } from '@pg/math'

export type V3 = [number, number, number]
export type V4 = [number, number, number, number]

export interface Rig {
  /** Modelo: rotación en Y (rad), traslación y escala uniforme. */
  rotY: number
  tx: number
  ty: number
  scale: number
  /** Cámara: orbita alrededor de TARGET. */
  camDist: number
  camYaw: number
  camPitch: number
  /** Proyección. fov vertical en grados (perspectiva) o alto visible (ortográfica). */
  fov: number
  ortho?: boolean
  orthoH?: number
  near: number
  far: number
  /** Viewport en píxeles. */
  W: number
  H: number
}

export const TARGET: V3 = [0, 0.6, 0]

export const apply = (m: ArrayLike<number>, p: readonly number[]): V4 => {
  const [x, y, z] = p, w = p.length > 3 ? p[3] : 1
  return [m[0] * x + m[4] * y + m[8] * z + m[12] * w, m[1] * x + m[5] * y + m[9] * z + m[13] * w, m[2] * x + m[6] * y + m[10] * z + m[14] * w, m[3] * x + m[7] * y + m[11] * z + m[15] * w]
}

export function eyeOf(r: Pick<Rig, 'camDist' | 'camYaw' | 'camPitch'>): V3 {
  const c = Math.cos(r.camPitch)
  return [TARGET[0] + r.camDist * c * Math.sin(r.camYaw), TARGET[1] + r.camDist * Math.sin(r.camPitch), TARGET[2] + r.camDist * c * Math.cos(r.camYaw)]
}

/** Modelo con TRS "parcial" (t ∈ [0,1]) para animar de local a mundo. */
export function modelMatrix(r: Pick<Rig, 'rotY' | 'tx' | 'ty' | 'scale'>, t = 1) {
  const s = 1 + (r.scale - 1) * t
  const T = mat4.fromTranslation(mat4.create(), [r.tx * t, r.ty * t, 0])
  const R = mat4.fromRotationY(mat4.create(), r.rotY * t)
  const S = mat4.fromScaling(mat4.create(), [s, s, s])
  return mat4.multiply(mat4.create(), T, mat4.multiply(mat4.create(), R, S))
}

/**
 * Vista "parcial": la inversa de una cámara que va desde el origen (t = 0) hasta su lugar (t = 1).
 * Con t = 1 es exactamente lookAt(eye, TARGET, up).
 */
export function viewMatrix(r: Pick<Rig, 'camDist' | 'camYaw' | 'camPitch'>, t = 1) {
  const eye = eyeOf(r)
  const Rx = mat4.fromRotationX(mat4.create(), r.camPitch * t)
  const Ry = mat4.fromRotationY(mat4.create(), -r.camYaw * t)
  const T = mat4.fromTranslation(mat4.create(), [-eye[0] * t, -eye[1] * t, -eye[2] * t])
  return mat4.multiply(mat4.create(), Rx, mat4.multiply(mat4.create(), Ry, T))
}

export const aspectOf = (r: Pick<Rig, 'W' | 'H'>) => r.W / r.H

export function projMatrix(r: Rig) {
  const a = aspectOf(r)
  if (r.ortho) {
    const h = (r.orthoH ?? 4) / 2
    return mat4.ortho(mat4.create(), -h * a, h * a, -h, h, r.near, r.far)
  }
  return mat4.perspective(mat4.create(), (r.fov * Math.PI) / 180, a, r.near, r.far)
}

export interface ChainPoint {
  local: V4
  world: V4
  view: V4
  clip: V4
  ndc: V3
  /** Píxel (origen abajo a la izquierda, como gl_FragCoord) y profundidad de ventana [0, 1]. */
  screen: V3
}

export function chain(r: Rig, p: readonly number[]): ChainPoint {
  const local: V4 = [p[0], p[1], p[2], 1]
  const world = apply(modelMatrix(r), local)
  const view = apply(viewMatrix(r), world)
  const clip = apply(projMatrix(r), view)
  const ndc: V3 = [clip[0] / clip[3], clip[1] / clip[3], clip[2] / clip[3]]
  const screen: V3 = [(ndc[0] * 0.5 + 0.5) * r.W, (ndc[1] * 0.5 + 0.5) * r.H, ndc[2] * 0.5 + 0.5]
  return { local, world, view, clip, ndc, screen }
}

/** Esquinas del frustum en espacio de vista: 4 del plano near y 4 del far. */
export function frustumView(r: Rig): V3[] {
  const a = aspectOf(r)
  const out: V3[] = []
  for (const d of [r.near, r.far]) {
    const h = r.ortho ? (r.orthoH ?? 4) / 2 : d * Math.tan((r.fov * Math.PI) / 360)
    out.push([-h * a, -h, -d], [h * a, -h, -d], [h * a, h, -d], [-h * a, h, -d])
  }
  return out
}
export const BOX_EDGES: [number, number][] = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]]

/**
 * Etapas continuas para dibujar: 0 local · 1 mundo · 2 vista · 3 NDC · 4 pantalla.
 * Entre vista y NDC se interpola la proyección (I → P) y se divide por w: las rectas siguen
 * siendo rectas, y el frustum se convierte de a poco en el cubo. En el dibujo, la z de NDC
 * se muestra invertida (−z) para que "adelante" siga quedando adelante.
 */
export const STAGES = ['Local', 'Mundo', 'Vista', 'NDC', 'Pantalla'] as const

/** Posición dibujada de un punto dado en espacio local (o de mundo si `world`). */
export function drawnAt(r: Rig, p: readonly number[], stage: number, world = false, noDivide = false): V3 {
  const st = Math.max(0, Math.min(4, stage))
  let q: V4 = [p[0], p[1], p[2], 1]
  if (!world) q = apply(modelMatrix(r, Math.min(1, st)), q)
  if (st <= 1) return [q[0], q[1], q[2]]
  q = apply(viewMatrix(r, Math.min(1, st - 1)), q)
  if (st <= 2) return [q[0], q[1], q[2]]
  const t = Math.min(1, st - 2)
  const P = projMatrix(r)
  const F = mat4.multiply(mat4.create(), mat4.fromScaling(mat4.create(), [1, 1, -1]), P)
  const I = mat4.identity(mat4.create())
  const M = Array.from({ length: 16 }, (_, i) => I[i] + (F[i] - I[i]) * t)
  const c = apply(M, q)
  const w = noDivide ? 1 : c[3]
  const d: V3 = [c[0] / w, c[1] / w, c[2] / w]
  if (st <= 3) return d
  const u = st - 3
  return [d[0] * (1 + (aspectOf(r) - 1) * u), d[1], d[2] * (1 - u)]
}

/* ---------------- La casita ---------------- */

export const HOUSE: V3[] = [
  [-0.5, 0, 0.5], [0.5, 0, 0.5], [0.5, 0, -0.5], [-0.5, 0, -0.5],
  [-0.5, 1, 0.5], [0.5, 1, 0.5], [0.5, 1, -0.5], [-0.5, 1, -0.5],
  [-0.5, 1.5, 0], [0.5, 1.5, 0],
]
export const HOUSE_EDGES: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4],
  [0, 4], [1, 5], [2, 6], [3, 7], [8, 9], [4, 8], [7, 8], [5, 9], [6, 9],
]
export const HOUSE_FACES: number[][] = [[0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7], [4, 5, 9, 8], [6, 7, 8, 9], [7, 4, 8], [5, 6, 9]]
/** La puerta, en el frente (z = +0.5): para ver hacia dónde mira la casa. */
export const DOOR: V3[] = [[-0.15, 0, 0.501], [0.15, 0, 0.501], [0.15, 0.55, 0.501], [-0.15, 0.55, 0.501]]
