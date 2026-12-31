/**
 * La grúa del puerto (01.11 · Componer transformaciones). Lógica pura.
 *
 * El contenedor cuelga de una grúa cuya base está en el origen. El jugador pone cartas de
 * transformación en casilleros M = [ ]·[ ]·[ ]: la de la derecha se aplica primero.
 */
import type { GameMeta, Level, Trap } from '../kit/types'

/** Matriz afín 2D: x' = a·x + c·y + e, y' = b·x + d·y + f. */
export type Aff = readonly [number, number, number, number, number, number]
export type V2 = readonly [number, number]
export const ID: Aff = [1, 0, 0, 1, 0, 0]
/** A · B (primero B, después A). */
export const mul = (A: Aff, B: Aff): Aff => [
  A[0] * B[0] + A[2] * B[1],
  A[1] * B[0] + A[3] * B[1],
  A[0] * B[2] + A[2] * B[3],
  A[1] * B[2] + A[3] * B[3],
  A[0] * B[4] + A[2] * B[5] + A[4],
  A[1] * B[4] + A[3] * B[5] + A[5],
]
export const apply = (M: Aff, p: V2): [number, number] => [M[0] * p[0] + M[2] * p[1] + M[4], M[1] * p[0] + M[3] * p[1] + M[5]]
export const sameAff = (A: Aff, B: Aff) => A.every((v, i) => Math.abs(v - B[i]) < 1e-6)

export type Card = { id: string; kind: 'T'; x: number; y: number } | { id: string; kind: 'R'; deg: number } | { id: string; kind: 'S'; x: number; y: number }

/** La carta aplicada en una fracción f (0..1), para animar: T avanza, R gira, S crece. */
export function cardAff(c: Card, f = 1): Aff {
  if (c.kind === 'T') return [1, 0, 0, 1, c.x * f, c.y * f]
  if (c.kind === 'S') return [1 + (c.x - 1) * f, 0, 0, 1 + (c.y - 1) * f, 0, 0]
  const a = ((c.deg * Math.PI) / 180) * f
  return [Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0]
}
const num = (v: number) => (Number.isInteger(v) ? String(v) : String(v)).replace('-', '−')
export const cardName = (c: Card) => (c.kind === 'T' ? `T(${num(c.x)}, ${num(c.y)})` : c.kind === 'R' ? `R(${num(c.deg)}°)` : `S(${num(c.x)}, ${num(c.y)})`)

/**
 * La matriz de los casilleros, con `stage` cartas ya aplicadas (puede ser fraccionario, para animar).
 * Se aplican de derecha a izquierda: la del último casillero primero.
 */
export function compose(cards: Card[], slots: ReadonlyArray<string | null>, stage = Infinity): Aff {
  let M = ID
  const order = [...slots].reverse()
  order.forEach((id, k) => {
    const c = cards.find((q) => q.id === id)
    if (!c) return
    const f = Math.max(0, Math.min(1, stage - k))
    if (f > 0) M = mul(cardAff(c, f), M)
  })
  return M
}

export interface CraneLevel {
  cards: Card[]
  slots: number
  /** El contenedor en su lugar de partida (en coordenadas de mundo). */
  box: V2[]
  /** El gancho (el punto del que cuelga). */
  hook: V2
  /** La matriz que hay que lograr. */
  target: Aff
  /** Obstáculos: rectángulos [x0, y0, x1, y1] con nombre. */
  obstacles: Array<{ name: string; r: [number, number, number, number] }>
}
export interface CraneInput {
  slots: Array<string | null>
}

const rect = (x0: number, y0: number, x1: number, y1: number): V2[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]
const idx = (s: CraneInput, id: string) => s.slots.indexOf(id)
const full = (s: CraneInput) => s.slots.every(Boolean)

export const Q = '¿Dónde queda el contenedor con tus cartas?'
const leftToRight = 'Se aplica de izquierda a derecha'

/* ---------------- Nivel 1 ---------------- */

const L1_CARDS: Card[] = [
  { id: 't', kind: 'T', x: 3, y: 0 },
  { id: 'r', kind: 'R', deg: 90 },
]
export const L1C: CraneLevel = {
  cards: L1_CARDS,
  slots: 2,
  box: rect(-0.6, -0.3, 0.6, 0.3),
  hook: [0, 0],
  target: mul(cardAff(L1_CARDS[0]), cardAff(L1_CARDS[1])),
  obstacles: [{ name: 'la torre', r: [-0.7, 2.2, 0.7, 3.8] }],
}
const L1: Level<CraneInput> = {
  id: 'dos',
  title: 'Dos cartas',
  brief: 'Poné el contenedor parado en el lugar marcado del barco. La grúa gira alrededor de su base: el origen.',
  aha: 'La carta de la derecha actúa primero: M·p = T·(R·p). R gira alrededor del origen, así que conviene girar mientras el contenedor todavía está ahí, y trasladar al final.',
  hints: ['M · p = T · (R · p): ¿qué carta toca primero al contenedor?', 'Girá cuando el contenedor todavía está en el origen.'],
  par: { attempts: 1 },
  predicts: true,
  attemptsLabel: 'maniobras',
  traps: [
    {
      id: 'left-to-right',
      title: leftToRight,
      say: 'La carta de la derecha es la que actúa primero: primero moviste y después giraste. R gira todo alrededor del origen, así que el contenedor hizo un arco de radio 3 y terminó en la torre.',
      when: (s) => full(s) && idx(s, 't') > idx(s, 'r'),
      example: { slots: ['r', 't'] },
    },
  ],
  check: (s) => full(s) && sameAff(compose(L1_CARDS, s.slots), L1C.target),
  solution: { slots: ['t', 'r'] },
}

/* ---------------- Nivel 2 ---------------- */

const L2_CARDS: Card[] = [
  { id: 't', kind: 'T', x: 3, y: 0.5 },
  { id: 'r', kind: 'R', deg: 45 },
  { id: 's', kind: 'S', x: 2, y: 1 },
]
export const L2C: CraneLevel = {
  cards: L2_CARDS,
  slots: 3,
  box: rect(-0.5, -0.35, 0.5, 0.35),
  hook: [0, 0],
  target: mul(cardAff(L2_CARDS[0]), mul(cardAff(L2_CARDS[1]), cardAff(L2_CARDS[2]))),
  obstacles: [{ name: 'las pilas', r: [-1.9, 1.5, -0.5, 3.6] }],
}
const sLeftOfR = (s: CraneInput) => idx(s, 's') < idx(s, 'r')
const L2: Level<CraneInput> = {
  id: 'tres',
  title: 'Tres cartas',
  brief: 'Ahora hay que estirar el contenedor al doble de largo (S), girarlo 45° y llevarlo al barco, sin deformarlo.',
  aha: 'Cada carta actúa sobre lo que dejaron las anteriores, en los ejes del mundo. Por eso three arma T · R · S: primero escala (con el contenedor derecho), después gira y al final traslada.',
  hints: ['S estira en los ejes del mundo: si el contenedor ya está girado, lo deforma.', 'Escala primero, gira después, traslada al final. Y lo primero va a la derecha.'],
  par: { attempts: 1 },
  predicts: true,
  attemptsLabel: 'maniobras',
  traps: [
    {
      id: 'left-to-right',
      title: leftToRight,
      say: 'S · R · T aplica primero T (la de la derecha): el contenedor se fue al barco y después R lo hizo girar alrededor del origen y S lo estiró desde ahí. Se lee de derecha a izquierda.',
      when: (s) => full(s) && s.slots.join() === 's,r,t',
      example: { slots: ['s', 'r', 't'] },
    },
    {
      id: 's-after-r',
      title: 'Da igual cuándo escalo',
      say: 'S estira en los ejes del mundo, no en los del contenedor. Aplicada después de R, estiró al contenedor ya girado en x: quedó hecho un rombo.',
      when: (s) => full(s) && sLeftOfR(s),
      example: { slots: ['t', 's', 'r'] },
    },
    {
      id: 't-not-last',
      title: 'Trasladar primero no cambia nada',
      say: 'Después de T, el contenedor ya no está en el origen, y R y S siguen actuando desde el origen: lo hicieron orbitar y lo alejaron.',
      when: (s) => full(s) && idx(s, 't') !== 0,
      example: { slots: ['r', 't', 's'] },
    },
  ],
  check: (s) => full(s) && sameAff(compose(L2_CARDS, s.slots), L2C.target),
  solution: { slots: ['t', 'r', 's'] },
}

/* ---------------- Nivel 3 ---------------- */

/** El gancho del contenedor, lejos del origen. */
export const HOOK: V2 = [2, 1]
const L3_CARDS: Card[] = [
  { id: 'tp', kind: 'T', x: HOOK[0], y: HOOK[1] },
  { id: 'tm', kind: 'T', x: -HOOK[0], y: -HOOK[1] },
  { id: 'r', kind: 'R', deg: 90 },
  { id: 'rm', kind: 'R', deg: -90 },
]
export const L3C: CraneLevel = {
  cards: L3_CARDS,
  slots: 3,
  box: rect(HOOK[0], HOOK[1] - 0.3, HOOK[0] + 1.4, HOOK[1] + 0.3),
  hook: HOOK,
  target: mul(cardAff(L3_CARDS[0]), mul(cardAff(L3_CARDS[2]), cardAff(L3_CARDS[1]))),
  obstacles: [
    { name: 'la torre', r: [-1.2, 1.6, -0.2, 3.6] },
    { name: 'las pilas', r: [3.0, 2.2, 4.6, 3.6] },
  ],
}
/** Dónde está el gancho justo antes de que actúe una carta de rotación (null si no hay). */
export function hookBeforeR(s: CraneInput, cards = L3_CARDS, hook = HOOK): V2 | null {
  const i = s.slots.findIndex((id) => cards.find((c) => c.id === id)?.kind === 'R')
  if (i < 0) return null
  return apply(compose(cards, s.slots.slice(i + 1)), hook)
}
const L3_TRAPS: Trap<CraneInput>[] = [
  {
    id: 'mirror',
    title: 'Primero llevo al origen, así que T(−p) va a la izquierda',
    say: 'Pensaste bien los pasos, pero los escribiste al revés: la carta de la derecha actúa primero. El gancho se alejó a 2p, la rotación lo hizo orbitar alrededor del origen y terminó lejos.',
    when: (s) => full(s) && s.slots.join() === 'tm,r,tp',
    example: { slots: ['tm', 'r', 'tp'] },
  },
  {
    id: 'pivot-origin',
    title: 'R gira alrededor del gancho',
    say: 'R siempre gira alrededor del origen. Cuando actuó, el gancho no estaba en el origen: el contenedor hizo un arco en vez de pararse sobre su gancho. Hay que llevar el gancho al origen justo antes de girar.',
    when: (s) => {
      if (!full(s)) return false
      const h = hookBeforeR(s)
      return h !== null && Math.hypot(h[0], h[1]) > 1e-6
    },
    example: { slots: ['tp', 'tm', 'r'] },
  },
  {
    id: 'clockwise',
    title: 'Con −90° se para hacia arriba',
    say: 'Los ángulos positivos giran en sentido antihorario. Con −90° el contenedor giró sobre su gancho, pero hacia abajo: al agua.',
    when: (s) => full(s) && s.slots.includes('rm') && !s.slots.includes('r'),
    example: { slots: ['tp', 'rm', 'tm'] },
  },
]
const L3: Level<CraneInput> = {
  id: 'bisagra',
  title: 'La bisagra',
  brief: `El contenedor está acostado y tiene el gancho en p = (${HOOK[0]}, ${HOOK[1]}). Paralo girándolo 90° sobre su gancho, como una bisagra. Sobra una carta.`,
  aha: 'Para girar alrededor de un punto p que no es el origen: llevar p al origen, girar y devolverlo. M = T(p) · R · T(−p), y se lee de derecha a izquierda.',
  hints: ['R gira alrededor del origen. ¿Dónde tiene que estar el gancho cuando actúa R?', 'Primero T(−p), después R, al final T(p). Lo primero va a la derecha.'],
  par: { attempts: 1 },
  predicts: true,
  attemptsLabel: 'maniobras',
  traps: L3_TRAPS,
  check: (s) => full(s) && sameAff(compose(L3_CARDS, s.slots), L3C.target),
  solution: { slots: ['tp', 'r', 'tm'] },
}

export const CRANES = [L1C, L2C, L3C]

/** Las opciones de la predicción: adónde lleva tu orden, el orden inverso y el correcto (sin repetir). */
export function predictOptions(lv: CraneLevel, s: CraneInput, solution: CraneInput): Aff[] {
  const mine = compose(lv.cards, s.slots)
  const rev = compose(lv.cards, [...s.slots].reverse())
  const good = compose(lv.cards, solution.slots)
  const out: Aff[] = []
  for (const M of [mine, rev, good]) if (!out.some((o) => sameAff(o, M))) out.push(M)
  return out
}

export const META: GameMeta = {
  lessonId: 'm01.11',
  title: 'La grúa del puerto',
  tagline: 'Una grúa que gira alrededor de su base y cartas de transformación que se leen de derecha a izquierda.',
  levels: [L1, L2, L3],
  text: [Q, 'Operar grúa', 'Cartas', 'se aplica', 'el origen', 'el barco', 'radio', 'el orden correcto', 'Predijiste', '¡Justo ahí!', 'Terminó en otro lado: mirá el camino punteado.', 'fuera del mapa', ...[...L1_CARDS, ...L2_CARDS, ...L3_CARDS].map(cardName), ...CRANES.flatMap((c) => c.obstacles.map((o) => o.name))],
}
