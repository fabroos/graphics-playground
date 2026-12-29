/**
 * Cabina ciega (m01.12 · Cambio de base). Lógica pura: sin React.
 *
 * La nave es un frame: origen o (dónde está) y ejes u (adelante) y v (izquierda), unitarios y
 * perpendiculares, girados h grados. Un punto tiene coordenadas de mundo y coordenadas locales:
 *   local → mundo:  P = o + x·u + y·v
 *   mundo → local:  x = (P − o) · u,  y = (P − o) · v
 * - Nivel 1: el capitán da la boya en local; tocás dónde está en el mapa del mundo.
 * - Nivel 2: control da la boya en mundo; el timón solo acepta adelante / izquierda.
 * - Nivel 3: sin mapa. Solo la pantalla de la cabina, que muestra el mundo a través de la inversa
 *   del frame de la nave (la view matrix). Maniobrás hasta tener el faro justo adelante a 2.
 */
import type { GameMeta, Level } from '../kit/types'

export type V2 = readonly [number, number]
export interface Ship {
  o: V2
  /** Rumbo en grados (0 = mirando hacia +x del mundo). */
  h: number
}

const rad = (d: number) => (d * Math.PI) / 180
export const dot = (a: V2, b: V2) => a[0] * b[0] + a[1] * b[1]
export const dist = (a: V2, b: V2) => Math.hypot(a[0] - b[0], a[1] - b[1])
export function axes(s: Ship): { u: V2; v: V2 } {
  const c = Math.cos(rad(s.h)), n = Math.sin(rad(s.h))
  return { u: [c, n], v: [-n, c] }
}
/** local → mundo: P = o + x·u + y·v (la matriz del frame, la model matrix de la nave). */
export function toWorld(s: Ship, l: V2): V2 {
  const { u, v } = axes(s)
  return [s.o[0] + l[0] * u[0] + l[1] * v[0], s.o[1] + l[0] * u[1] + l[1] * v[1]]
}
/** mundo → local: la inversa. Con u y v unitarios y perpendiculares, son dos productos punto. */
export function toLocal(s: Ship, p: V2): V2 {
  const { u, v } = axes(s)
  const d: V2 = [p[0] - s.o[0], p[1] - s.o[1]]
  return [dot(d, u), dot(d, v)]
}
/** La misma nave sin girar: lo que uno imagina si se olvida de la rotación. */
export const unrotated = (s: Ship): Ship => ({ o: s.o, h: 0 })

export const MAP = { x: [-5, 5] as const, y: [-3.2, 3.2] as const }
export const inMap = (p: V2, pad = 0) => p[0] >= MAP.x[0] + pad && p[0] <= MAP.x[1] - pad && p[1] >= MAP.y[0] + pad && p[1] <= MAP.y[1] - pad
const last = <T,>(xs: readonly T[]) => xs[xs.length - 1]

/* ---------------- Nivel 1: local → mundo ---------------- */

export interface TapRound {
  ship: Ship
  /** La boya según el capitán: (adelante, izquierda). */
  local: V2
}
export const TAP_OK = 0.35
export const TAP_TRAP = 0.4
export const L1_ROUNDS: TapRound[] = [
  { ship: { o: [-1.5, -1], h: 30 }, local: [2, 1] },
  { ship: { o: [1.5, 0.5], h: 150 }, local: [2, -1] },
  { ship: { o: [-0.5, 1.5], h: -60 }, local: [2.5, 1] },
]
export const buoyOf = (r: TapRound) => toWorld(r.ship, r.local)
export const tapHits = (p: V2, r: TapRound) => dist(p, buoyOf(r)) <= TAP_OK

export interface TapInput {
  taps: V2[]
}
export function tapProgress(taps: readonly V2[]) {
  let k = 0
  for (const p of taps) if (k < L1_ROUNDS.length && tapHits(p, L1_ROUNDS[k])) k++
  return k
}
/** La ronda a la que apuntaba el último toque. */
const tapRound = (s: TapInput) => L1_ROUNDS[Math.min(tapProgress(s.taps.slice(0, -1)), L1_ROUNDS.length - 1)]
/** Las respuestas equivocadas típicas, en coordenadas de mundo. */
export const tapWrong = (r: TapRound) => ({
  /** o + (x, y): sumar las locales como si u y v fueran los ejes del mundo. */
  notRotated: toWorld(unrotated(r.ship), r.local),
  /** (x, y) a secas: medir desde el origen del mundo y no desde la nave. */
  fromOrigin: r.local,
  /** o + x·u − y·v: la izquierda para el otro lado. */
  leftRight: toWorld(r.ship, [r.local[0], -r.local[1]]),
})
const tapTrap = (key: keyof ReturnType<typeof tapWrong>) => (s: TapInput) => {
  if (!s.taps.length) return false
  const r = tapRound(s), p = last(s.taps)
  return !tapHits(p, r) && dist(p, tapWrong(r)[key]) <= TAP_TRAP
}

const L1: Level<TapInput> = {
  id: 'local-mundo',
  title: 'Local → mundo',
  brief: 'El capitán da la boya en coordenadas de la nave: tantos adelante (u) y tantos a la izquierda (v). Tocá en el mapa del mundo dónde está. Tres boyas.',
  aha: 'Local → mundo es P = o + x·u + y·v: arrancás en la nave y caminás x pasos de u y y pasos de v. Si la nave está girada, u y v también.',
  hints: ['Arrancá en la nave (o), no en el centro del mapa.', 'Caminá x pasos en la dirección de la flecha u y después y pasos en la de v: las flechas miden 1.'],
  par: { attempts: 3 },
  attemptsLabel: 'pings',
  traps: [
    {
      id: 'not-rotated',
      title: 'Sumo las locales a la posición de la nave',
      say: 'Sumaste x e y sobre los ejes del mundo. Pero adelante es u y la izquierda es v, y la nave está girada: hay que caminar sobre sus flechas, o + x·u + y·v.',
      when: tapTrap('notRotated'),
      example: { taps: [tapWrong(L1_ROUNDS[0]).notRotated] },
    },
    {
      id: 'from-origin',
      title: 'Las coordenadas locales son las del mapa',
      say: 'Tocaste en (x, y) del mundo. Las coordenadas locales se miden desde la nave y con sus ejes: el origen es o, no el centro del mapa.',
      when: tapTrap('fromOrigin'),
      example: { taps: [tapWrong(L1_ROUNDS[0]).fromOrigin] },
    },
    {
      id: 'left-right',
      title: 'La izquierda de la nave es mi izquierda',
      say: 'Fuiste para el lado de −v. La izquierda de la nave es +v: mirá hacia dónde apunta la flecha v, sin importar cómo se ve en el mapa.',
      when: tapTrap('leftRight'),
      example: { taps: [buoyOf(L1_ROUNDS[0]), tapWrong(L1_ROUNDS[1]).leftRight] },
    },
  ],
  check: (s) => tapProgress(s.taps) === L1_ROUNDS.length,
  solution: { taps: L1_ROUNDS.map(buoyOf) },
  text: ['Capitán', 'Boya a', 'adelante', 'a la izquierda', 'a la derecha', 'atrás', 'mapa del mundo', 'o', 'u (adelante)', 'v (izquierda)', 'esto sería si la nave no estuviera girada', 'medido desde el origen del mundo', 'la izquierda es +v'],
}

/* ---------------- Nivel 2: mundo → local ---------------- */

export interface HelmRound {
  ship: Ship
  /** La boya, en coordenadas de mundo (la respuesta correcta en local sale de toLocal). */
  buoy: V2
}
export const HELM_OK = 0.2
export const HELM_TRAP = 0.3
export const HELM_STEP = 0.25
export const HELM_MAX = 4
export const L2_ROUNDS: HelmRound[] = [
  { ship: { o: [0, -0.5], h: 90 }, buoy: toWorld({ o: [0, -0.5], h: 90 }, [2, 1.5]) },
  { ship: { o: [-2.5, 1.5], h: -45 }, buoy: toWorld({ o: [-2.5, 1.5], h: -45 }, [2, -1.5]) },
]
export interface HelmInput {
  /** Cada orden al timón: (adelante, izquierda). */
  helms: V2[]
}
/** Adónde llega la nave con una orden: se mueve sobre sus propios ejes. */
export const helmEnd = (r: HelmRound, cmd: V2) => toWorld(r.ship, cmd)
export const helmHits = (r: HelmRound, cmd: V2) => dist(helmEnd(r, cmd), r.buoy) <= HELM_OK
export function helmProgress(helms: readonly V2[]) {
  let k = 0
  for (const c of helms) if (k < L2_ROUNDS.length && helmHits(L2_ROUNDS[k], c)) k++
  return k
}
const helmRound = (s: HelmInput) => L2_ROUNDS[Math.min(helmProgress(s.helms.slice(0, -1)), L2_ROUNDS.length - 1)]
export const helmWrong = (r: HelmRound) => {
  const l = toLocal(r.ship, r.buoy)
  return {
    /** P − o: restar sin proyectar sobre u y v. */
    notRotated: [r.buoy[0] - r.ship.o[0], r.buoy[1] - r.ship.o[1]] as V2,
    /** P a secas: las coordenadas de mundo de la boya. */
    world: r.buoy,
    /** La izquierda al revés. */
    leftRight: [l[0], -l[1]] as V2,
  }
}
const near = (a: V2, b: V2, tol: number) => Math.abs(a[0] - b[0]) <= tol && Math.abs(a[1] - b[1]) <= tol
const helmTrap = (key: keyof ReturnType<typeof helmWrong>) => (s: HelmInput) => {
  if (!s.helms.length) return false
  const r = helmRound(s), c = last(s.helms)
  return !helmHits(r, c) && near(c, helmWrong(r)[key], HELM_TRAP)
}
/** Redondear al paso del timón (lo que un jugador puede marcar). */
export const snap = (x: number) => Math.round(x / HELM_STEP) * HELM_STEP

const L2: Level<HelmInput> = {
  id: 'mundo-local',
  title: 'Mundo → local',
  brief: 'Control da la boya en coordenadas de mundo, pero el timón solo entiende «adelante» y «a la izquierda» de la nave. Marcá la orden y Avanzar. Cada intento gasta combustible.',
  aha: 'Mundo → local es la inversa: x = (P − o) · u, y = (P − o) · v. Las sombras de P − o sobre los ejes de la nave son justo lo que hay que marcar en el timón.',
  hints: ['Primero P − o: la flecha de la nave a la boya. Después, su sombra sobre u y sobre v.', 'u y v miden 1 y son perpendiculares: (P − o) · u es cuánto avanza la flecha sobre u.'],
  par: { attempts: 2 },
  attemptsLabel: 'tanques',
  traps: [
    {
      id: 'not-rotated',
      title: 'x local = P.x − o.x',
      say: 'Restaste P − o y lo mandaste al timón tal cual. Eso solo vale si la nave no está girada: la nave fantasma sin girar llega, la de verdad no. Hay que proyectar: x = (P − o) · u, y = (P − o) · v.',
      when: helmTrap('notRotated'),
      example: { helms: [helmWrong(L2_ROUNDS[0]).notRotated] },
    },
    {
      id: 'world',
      title: 'Al timón le paso las coordenadas de mundo',
      say: 'Marcaste la posición de la boya en el mundo. El timón mide desde la nave y sobre sus ejes: primero restá o, y después proyectá sobre u y v.',
      when: helmTrap('world'),
      example: { helms: [snapV(L2_ROUNDS[0].buoy)] },
    },
    {
      id: 'left-right',
      title: 'Izquierda y derecha, al revés',
      say: 'El adelante estaba bien, pero el lado no: la boya cae del lado de −v (a la derecha de la nave) y marcaste izquierda, o al revés. El signo de (P − o) · v dice de qué lado está.',
      when: helmTrap('leftRight'),
      example: { helms: [helmWrong(L2_ROUNDS[0]).leftRight] },
    },
  ],
  check: (s) => helmProgress(s.helms) === L2_ROUNDS.length,
  solution: { helms: L2_ROUNDS.map((r) => snapV(toLocal(r.ship, r.buoy))) },
  text: ['Control', 'boya en el mundo', 'adelante', 'izquierda', 'Avanzar', 'combustible', 'mundo', 'local', 'P − o', 'sombra sobre u', 'sombra sobre v', 'esto sería si la nave no estuviera girada', 'reserva'],
}
function snapV(p: V2): V2 {
  return [snap(p[0]), snap(p[1])]
}

/* ---------------- Nivel 3: solo la cabina ---------------- */

export interface Move {
  /** Giro en grados (+ = a la izquierda). */
  turn: number
  /** Cuánto avanza por u después de girar. */
  adv: number
}
export interface CabinInput {
  moves: Move[]
}
export const TURN_STEP = 15
export const ADV_STEP = 0.25
export const START: Ship = { o: [-2, -2], h: 20 }
/** El faro: arranca a 60° a la izquierda de la proa, a 3.5. */
export const LIGHTHOUSE: V2 = toWorld(START, [3.5 * Math.cos(rad(60)), 3.5 * Math.sin(rad(60))])
/** Donde tiene que quedar el faro: justo adelante, a 2. */
export const GOAL_LOCAL: V2 = [2, 0]
export const GOAL_TOL = 0.2
/** Piedras para que el mundo de la pantalla tenga algo que girar. */
export const ROCKS: V2[] = [
  [0.6, -1.2],
  [-3.4, 0.4],
  [1.8, 1.9],
  [-0.4, 2.6],
  [2.6, -0.4],
]
export function step(s: Ship, m: Move): Ship {
  const h = s.h + m.turn
  const t: Ship = { o: s.o, h }
  return { o: toWorld(t, [m.adv, 0]), h }
}
export const shipAfter = (moves: readonly Move[]) => moves.reduce(step, START)
/** Rumbo del faro visto desde la nave, en grados (−180, 180]: + a la izquierda de la proa. */
export function bearing(s: Ship) {
  const l = toLocal(s, LIGHTHOUSE)
  return (Math.atan2(l[1], l[0]) * 180) / Math.PI
}
export const arrived = (s: Ship) => dist(toLocal(s, LIGHTHOUSE), GOAL_LOCAL) <= GOAL_TOL
const before = (s: CabinInput) => shipAfter(s.moves.slice(0, -1))

const L3: Level<CabinInput> = {
  id: 'cabina',
  title: 'Solo la cabina',
  brief: 'Sin mapa: solo la pantalla de la cabina, con la proa siempre hacia arriba. Girá y avanzá hasta dejar el faro justo adelante, a 2. Cada maniobra gasta combustible.',
  aha: 'La pantalla de la cabina muestra el mundo a través de la inversa del frame de la nave: si la nave gira a la izquierda, el mundo de la pantalla gira a la derecha. Eso es la view matrix de una cámara.',
  hints: ['En la pantalla, arriba es adelante (u) y a la izquierda es v. ¿Para qué lado está el faro?', 'Girá hasta que el faro quede arriba en el centro, y después avanzá lo que sobre para quedar a 2.'],
  par: { attempts: 1 },
  attemptsLabel: 'maniobras',
  predicts: true,
  traps: [
    {
      id: 'wrong-way',
      title: 'Giro para el lado que se ve en la pantalla',
      say: 'El faro estaba a un lado de la proa y giraste la nave hacia el otro. En la cabina, el mundo gira al revés que la nave: para traer el faro al centro, girá la nave hacia el faro.',
      when: (s) => {
        if (!s.moves.length) return false
        const b = bearing(before(s)), m = last(s.moves)
        return Math.abs(b) >= 10 && m.turn !== 0 && Math.sign(m.turn) !== Math.sign(b) && !arrived(shipAfter(s.moves))
      },
      example: { moves: [{ turn: -60, adv: 1.5 }] },
    },
    {
      id: 'sideways',
      title: 'Avanzar me acerca al faro',
      say: 'Avanzar es siempre por u, la proa. Con el faro de costado, avanzar sin girar te deja al costado: primero girá hacia él.',
      when: (s) => {
        if (!s.moves.length) return false
        const m = last(s.moves)
        return m.turn === 0 && m.adv !== 0 && Math.abs(bearing(before(s))) >= 20 && !arrived(shipAfter(s.moves))
      },
      example: { moves: [{ turn: 0, adv: 1.5 }] },
    },
  ],
  check: (s) => arrived(shipAfter(s.moves)),
  solution: { moves: [{ turn: 60, adv: 1.5 }] },
  text: ['la pantalla de la cabina', 'proa', 'faro', 'girar', 'avanzar', 'Maniobrar', 'acá tiene que quedar el faro', 'combustible', 'el mundo gira al revés que la nave', 'girando hacia el otro lado', 'avanzar es siempre por u'],
}

/** La predicción del nivel 3. */
export const PREDICT = {
  question: 'Si la nave gira 45° a la izquierda, en la pantalla de la cabina el mundo gira…',
  options: [
    { id: 'right', label: '45° a la derecha' },
    { id: 'left', label: '45° a la izquierda' },
    { id: 'none', label: 'Nada: la que gira es la nave' },
  ],
  correct: 'right',
} as const

export const META: GameMeta = {
  lessonId: 'm01.12',
  title: 'Cabina ciega',
  tagline: 'Un mismo punto, dos juegos de números: el del mapa y el de la nave. Y una cabina que solo ve la inversa.',
  levels: [L1, L2, L3],
}
