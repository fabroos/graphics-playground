/**
 * Sombra y sigilo (01.03 · Producto punto). Lógica pura.
 *
 * - Nivel 1: la sombra de a sobre el riel de b (b unitario). Un carrito va hasta la punta de la sombra.
 * - Nivel 2: b mide 2 y el blanco es la lectura del sensor, a · b = sombra × |b|.
 * - Nivel 3: sigilo. El guardia te ve si f · d > 0.77 (d: dirección normalizada hacia vos) y estás cerca.
 */
import type { GameMeta, Level } from '../kit/types'

export type V2 = readonly [number, number]
export const dot = (a: V2, b: V2) => a[0] * b[0] + a[1] * b[1]
export const len = (a: V2) => Math.hypot(a[0], a[1])
const rad = (deg: number) => (deg * Math.PI) / 180
export const fromPolar = (deg: number, r: number): [number, number] => [r * Math.cos(rad(deg)), r * Math.sin(rad(deg))]

/** El ángulo del riel (la dirección de b). */
export const RAIL_DEG = 20
export interface Shot {
  /** Ángulo absoluto de a, en grados. */
  deg: number
  /** Largo de a. */
  len: number
}
/** a, b y el producto punto de un tiro. */
export const aOf = (s: Shot) => fromPolar(s.deg, s.len)
export const bOf = (bLen: number) => fromPolar(RAIL_DEG, bLen)
/** La sombra de a sobre la recta de b (con signo): a · b / |b|. */
export const shadow = (s: Shot) => dot(aOf(s), bOf(1))
/** Ángulo entre a y b, en grados (0 a 180). */
export const angleAB = (s: Shot) => {
  let d = Math.abs(((s.deg - RAIL_DEG) % 360) + 360) % 360
  if (d > 180) d = 360 - d
  return d
}
export const TOL = 0.15

export interface ShadowInput {
  shots: Shot[]
}
export interface Round {
  /** Lo que tiene que dar: la sombra (N1) o a · b (N2). */
  target: number
  /** Largo de b. */
  bLen: number
  /** Si el ángulo de a está trabado (solo se puede cambiar el largo). */
  lockDeg?: number
}
export const reading = (s: Shot, r: Round) => dot(aOf(s), bOf(r.bLen))
export const hits = (s: Shot, r: Round) => Math.abs(reading(s, r) - r.target) <= TOL
/** El signo equivocado: lo pedido es negativo y dio positivo, o al revés. */
const wrongSign = (s: Shot, r: Round) => Math.abs(r.target) > TOL && Math.sign(reading(s, r)) !== Math.sign(r.target) && Math.abs(reading(s, r)) > TOL
const last = <T,>(xs: T[]) => xs[xs.length - 1]

export const L1_ROUNDS: Round[] = [
  { target: 2.2, bLen: 1 },
  { target: -1.5, bLen: 1 },
  { target: 0, bLen: 1 },
]
export const L2_ROUNDS: Round[] = [
  { target: 6, bLen: 2 },
  { target: -2, bLen: 2 },
  { target: -4, bLen: 2, lockDeg: RAIL_DEG + 120 },
]
/** Cuántas marcas acertó (un tiro errado no avanza a la siguiente). */
export function progressOf(rounds: Round[], shots: Shot[]) {
  let k = 0
  for (const s of shots) if (k < rounds.length && hits(s, rounds[k])) k++
  return k
}
/** La marca a la que apuntaba el último tiro. */
const roundOf = (rounds: Round[], s: ShadowInput) => rounds[Math.min(rounds.length - 1, progressOf(rounds, s.shots.slice(0, -1)))]

export const DEG_STEP = 5
export const LEN_STEP = 0.25

const L1: Level<ShadowInput> = {
  id: 'sombra',
  title: 'La sombra',
  brief: 'El sol cae perpendicular al riel de b (b mide 1). Elegí el ángulo y el largo de a y soltá el carrito: va hasta la punta de la sombra de a. Llevalo a +2.2, después a −1.5 y después a 0.',
  aha: 'El producto punto es la sombra de una flecha sobre la otra: positivo si a apunta para el lado de b, cero si son perpendiculares y negativo si pasa los 90°. El largo la estira, pero no le cambia el signo.',
  hints: ['La sombra mide |a| · cos θ, con θ el ángulo entre a y b.', 'Para una sombra negativa, a tiene que formar más de 90° con b. Para 0, exactamente 90°.'],
  par: { attempts: 4 },
  attemptsLabel: 'carritos',
  traps: [
    {
      id: 'neg-acute',
      title: 'Para que dé negativo alcanza con achicar a',
      say: 'Mientras a forme menos de 90° con b, la sombra cae hacia adelante y es positiva, por más corta que sea a. Para que dé negativa, a tiene que pasar los 90°.',
      when: (s) => s.shots.length > 0 && roundOf(L1_ROUNDS, s).target < 0 && wrongSign(last(s.shots), roundOf(L1_ROUNDS, s)),
      example: { shots: [{ deg: 50, len: 2.5 }, { deg: 60, len: 0.75 }] },
    },
    {
      id: 'zero-short',
      title: 'Cero es cuando a es cortita',
      say: 'Achicar a achica la sombra, pero no la anula. La sombra es 0 cuando a es perpendicular a b: el sol la aplasta en un punto.',
      when: (s) => s.shots.length > 0 && roundOf(L1_ROUNDS, s).target === 0 && !hits(last(s.shots), roundOf(L1_ROUNDS, s)) && last(s.shots).len <= 1,
      example: { shots: [{ deg: 50, len: 2.5 }, { deg: 160, len: 2 }, { deg: 40, len: 0.5 }] },
    },
  ],
  check: (s) => progressOf(L1_ROUNDS, s.shots) === L1_ROUNDS.length,
  solution: { shots: [{ deg: 50, len: 2.5 }, { deg: 160, len: 2 }, { deg: 110, len: 2 }] },
  text: ['Soltar el carrito', 'el riel de b', 'la sombra', 'ángulo de a', 'largo de a', 'el sol', 'marca', 'Alargá a sin girarla: ¿cambió el signo?', 'θ'],
}

const L2: Level<ShadowInput> = {
  id: 'sensor',
  title: 'El sensor',
  brief: 'Ahora b mide 2 y el blanco es lo que lee el sensor: a · b. Acertá 6, después −2 y por último −4 con el ángulo trabado.',
  aha: 'a · b = sombra de a × |b|. Con b de largo 2, la lectura es el doble de la sombra. Y alargar a nunca cambia el signo: solo el ángulo lo decide.',
  hints: ['a · b = |a| · |b| · cos θ. Acá |b| = 2.', 'Con el ángulo trabado en 120°, cos θ = −0.5: a · b = |a| · 2 · (−0.5) = −|a|.'],
  par: { attempts: 4 },
  attemptsLabel: 'lecturas',
  traps: [
    {
      id: 'forgot-b',
      title: 'a · b es la sombra de a, y listo',
      say: 'La sombra de a dio justo el número, pero el sensor multiplica por el largo de b: a · b = sombra × |b|, y |b| = 2. Te pasaste al doble.',
      when: (s) => s.shots.length > 0 && Math.abs(shadow(last(s.shots)) - roundOf(L2_ROUNDS, s).target) <= TOL && !hits(last(s.shots), roundOf(L2_ROUNDS, s)),
      example: { shots: [{ deg: RAIL_DEG, len: 3 }, { deg: RAIL_DEG + 180, len: 2 }] },
    },
    {
      id: 'length-sign',
      title: 'Si alargo a, el signo se da vuelta',
      say: 'El largo de a estira la lectura, pero el signo lo decide el ángulo: con más de 90° entre a y b siempre da negativo, y con menos, positivo.',
      when: (s) => s.shots.length > 0 && wrongSign(last(s.shots), roundOf(L2_ROUNDS, s)),
      example: { shots: [{ deg: RAIL_DEG, len: 3 }, { deg: RAIL_DEG + 40, len: 3.5 }] },
    },
  ],
  check: (s) => progressOf(L2_ROUNDS, s.shots) === L2_ROUNDS.length,
  solution: { shots: [{ deg: RAIL_DEG, len: 3 }, { deg: RAIL_DEG + 180, len: 1 }, { deg: RAIL_DEG + 120, len: 4 }] },
  text: ['Leer el sensor', 'sensor', 'a · b =', 'trabado', 'sombra × |b|'],
}

/* ---------------- Nivel 3: sigilo ---------------- */

export const GUARD: V2 = [0, 0]
export const FOV_COS = 0.77
export const RANGE = 2.6
export const START: V2 = [-3.6, -1.2]
export const VAULT: V2 = [3.6, 1.1]
export const VAULT_R = 0.35
/** Velocidad de giro del guardia (rad/s) y ángulo inicial de su mirada. */
export const SPIN = 0.75
export const F0 = (200 * Math.PI) / 180
export const SPEED = 1.5
/** El mundo del nivel 3: x ∈ [−4.2, 4.2], y ∈ [−2.1, 2.1]. */
export const BOUNDS = { x: [-4.2, 4.2] as const, y: [-2.1, 2.1] as const }

export const facing = (t: number): [number, number] => [Math.cos(F0 + SPIN * t), Math.sin(F0 + SPIN * t)]
export function sight(p: V2, f: V2) {
  const to: V2 = [p[0] - GUARD[0], p[1] - GUARD[1]]
  const dist = len(to)
  const d: V2 = dist > 1e-9 ? [to[0] / dist, to[1] / dist] : [1, 0]
  const fd = dot(f, d)
  return { fd, dist, d, seen: fd > FOV_COS && dist < RANGE }
}

export interface StealthInput {
  /** Posiciones del ladrón en cada instante (t, x, y). */
  path: Array<readonly [number, number, number]>
}
/** El primer instante en que el guardia te ve (o null). */
export function firstSeen(s: StealthInput) {
  for (const [t, x, y] of s.path) {
    const v = sight([x, y], facing(t))
    if (v.seen) return { t, p: [x, y] as V2, ...v }
  }
  return null
}
export const reached = (s: StealthInput) => {
  const e = s.path[s.path.length - 1]
  return !!e && Math.hypot(e[1] - VAULT[0], e[2] - VAULT[1]) <= VAULT_R
}

/** Un recorrido que llega sin ser visto: esperar a que el guardia mire al otro lado y cruzar por detrás. */
function solutionPath(): StealthInput['path'] {
  const out: Array<[number, number, number]> = []
  const dt = 1 / 30
  let t = 0
  let p: [number, number] = [START[0], START[1]]
  // esperar a que la mirada termine de barrer el lado de abajo y cruzar por ahí, detrás del guardia
  const go = (to: V2) => {
    while (Math.hypot(to[0] - p[0], to[1] - p[1]) > 1e-3) {
      const dx = to[0] - p[0], dy = to[1] - p[1], dd = Math.hypot(dx, dy), step = Math.min(dd, SPEED * dt)
      p = [p[0] + (dx / dd) * step, p[1] + (dy / dd) * step]
      t += dt
      out.push([t, p[0], p[1]])
    }
  }
  const wait = (until: number) => {
    while (t < until) {
      t += dt
      out.push([t, p[0], p[1]])
    }
  }
  out.push([0, p[0], p[1]])
  wait(3.2)
  go([-1.2, -1.9])
  go([1.6, -1.9])
  go([3.1, -1.9])
  go(VAULT)
  return out
}

const L3: Level<StealthInput> = {
  id: 'sigilo',
  title: 'Sigilo',
  brief: `Llevá al ladrón hasta la caja fuerte (flechas o las teclas W A S D, o tocá el mapa para caminar). El guardia gira y te ve si f · d > ${FOV_COS} y estás a menos de ${RANGE}.`,
  aha: 'El chip del guardia hace un solo cálculo: f · d. Detrás suyo da negativo, de costado 0, y recién cerca de 1 estás en el cono. Un punto y una comparación reemplazan a ángulos y arcos.',
  hints: ['Mirá el medidor: cuando f · d es negativo, estás detrás del guardia.', 'Esperá a que te dé la espalda y cruzá por abajo, lejos de la mirada.'],
  par: { attempts: 1, seconds: 45 },
  attemptsLabel: 'intentos',
  traps: [
    {
      id: 'cone-edge',
      title: 'De costado no me ve',
      say: `El cono no es solo lo que tiene adelante: f · d > ${FOV_COS} es hasta 40° a cada lado de la mirada. Te vio con el ángulo marcado. De verdad a salvo es con f · d negativo: detrás.`,
      when: (s) => {
        const v = firstSeen(s)
        return !!v && v.fd < 0.94
      },
      example: { path: [[0, 2.1 * Math.cos(F0 + 0.6), 2.1 * Math.sin(F0 + 0.6)]] },
    },
    {
      id: 'in-front',
      title: 'Si paso rápido, no me ve',
      say: 'El guardia calcula f · d en cada instante: pasar por delante, aunque sea un momento, da casi 1. Hay que cruzar cuando te da la espalda.',
      when: (s) => {
        const v = firstSeen(s)
        return !!v && v.fd >= 0.94
      },
      example: { path: [[0, 1.5 * Math.cos(F0), 1.5 * Math.sin(F0)]] },
    },
  ],
  check: (s) => reached(s) && firstSeen(s) === null,
  solution: { path: solutionPath() },
  text: ['la caja fuerte', 'guardia', 'f · d', 'ladrón', '¡Te vio!', 'detrás', 'a salvo', 'en el cono', 'lejos'],
}

export const META: GameMeta = {
  lessonId: 'm01.03',
  title: 'Sombra y sigilo',
  tagline: 'Primero el producto punto como una sombra, después como el único número que calcula el chip de un guardia.',
  levels: [L1, L2, L3],
}
