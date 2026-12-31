/**
 * La w decide (04.02 · Coordenadas homogéneas). Lógica pura: niveles, chequeo y trampas.
 *
 * - Nivel 1: un puerto que se traslada. Cada cosa lleva w = 1 (un lugar) o w = 0 (una dirección).
 * - Nivel 2: copias del mismo punto en su rayo, a distintas alturas w.
 * - Nivel 3: la fila de w (p) que hace converger las vías al punto de fuga.
 */
import type { GameMeta, Level } from '../kit/types'

export type V2 = readonly [number, number]
const add = (a: V2, b: V2): [number, number] => [a[0] + b[0], a[1] + b[1]]
const near = (a: number, b: number) => Math.abs(a - b) < 1e-6

/** M · (x, y, w) para una traslación (tx, ty): la última columna se multiplica por w. */
export const translate = (t: V2, v: V2, w: number): [number, number] => [v[0] + t[0] * w, v[1] + t[1] * w]

/* ---------------- Nivel 1: el puerto ---------------- */

/** La traslación que se le aplica a todo el puerto. */
export const T: V2 = [2.2, 0]
export const SHIP: V2 = [-3.2, -0.8]
export const VEL: V2 = [1.4, 0.9]
/** El barco llega al muelle siguiendo su velocidad… */
export const DOCK = add(SHIP, VEL)
/** …y si la velocidad se trasladó (w = 1), llega a las rocas. */
export const ROCKS = add(DOCK, T)
export const LIGHTHOUSE: V2 = [1.35, 1.3]
export const BUOY: V2 = [-1.1, -1.45]
/** El costado del muelle (el lado por donde no atraca el barco). */
export const PIER_SIDE: V2 = [DOCK[0] - 0.14, DOCK[1] + 0.5]

export type ItemId = 'barco' | 'faro' | 'boya' | 'vel' | 'viento' | 'normal'
export interface Item {
  id: ItemId
  name: string
  /** w correcta: 1 si es un lugar, 0 si es una dirección. */
  w: 0 | 1
  /** Lugar (w = 1) o la flecha (w = 0). */
  v: V2
  /** Dónde se dibuja la flecha de una dirección. */
  anchor?: ItemId | 'muelle'
}
export const ITEMS: Item[] = [
  { id: 'barco', name: 'El barco', w: 1, v: SHIP },
  { id: 'vel', name: 'La velocidad del barco', w: 0, v: VEL, anchor: 'barco' },
  { id: 'faro', name: 'El faro', w: 1, v: LIGHTHOUSE },
  { id: 'viento', name: 'El viento', w: 0, v: [-0.95, 0.35], anchor: 'boya' },
  { id: 'boya', name: 'La boya', w: 1, v: BUOY },
  { id: 'normal', name: 'La normal del muelle', w: 0, v: [-0.6, 0], anchor: 'muelle' },
]
export const item = (id: ItemId) => ITEMS.find((i) => i.id === id)!
/** Segundos para marcar todo antes de que salga la traslación. */
export const L1_SECONDS = 30

export type WInput = Partial<Record<ItemId, 0 | 1 | null>>

/** Dónde queda una cosa después de la traslación (con la w que le dio el jugador). */
export function placeAfter(input: WInput, id: ItemId | 'muelle'): [number, number] {
  if (id === 'muelle') return translate(T, PIER_SIDE, 1)
  const it = item(id)
  const w = input[id] ?? it.w
  return translate(T, it.v, w)
}
/** La flecha de una dirección después de la traslación: con w = 1 se le suma (tx, ty). */
export const arrowAfter = (input: WInput, id: ItemId) => {
  const it = item(id)
  return translate(T, it.v, input[id] ?? 0)
}
/** Adónde navega el barco: su lugar después de trasladar + su velocidad después de trasladar. */
export const sailEnd = (input: WInput) => add(placeAfter(input, 'barco'), arrowAfter(input, 'vel'))
export const dockAfter = () => translate(T, DOCK, 1)
export const rocksAfter = () => translate(T, ROCKS, 1)

export const L1_PREDICT = [
  { id: 'same', label: 'Igual: mismo largo y misma dirección' },
  { id: 'unit', label: 'De largo 1: w = 0 la normaliza' },
  { id: 'stretch', label: 'Se estira hacia donde se corre el puerto' },
]
export const Q1 = 'La velocidad del barco, con w = 0: ¿cómo queda después de la traslación?'

const L1: Level<WInput> = {
  id: 'lugar',
  title: '¿Lugar o dirección?',
  brief: `La matriz del puerto lo va a trasladar (${T[0]}, ${T[1]}). Antes de que salga, marcá cada cosa: ¿es un lugar (w = 1) o una dirección (w = 0)? Tenés ${L1_SECONDS} segundos.`,
  aha: 'Con w = 1 la traslación te mueve: es un lugar. Con w = 0 la última columna se multiplica por 0 y la flecha queda igual: es una dirección. Por eso el barco se corre y su velocidad no.',
  hints: ['Preguntate: ¿tiene sentido decir "dónde está"? Entonces es un lugar.', 'Una velocidad, el viento y una normal dicen "hacia dónde", no "dónde".'],
  par: { attempts: 1, seconds: 20 },
  predicts: true,
  attemptsLabel: 'traslaciones',
  traps: [
    {
      id: 'dir-as-place',
      title: 'Una velocidad también es un lugar',
      say: 'La traslación también movió la flecha: una velocidad no es un lugar. Con w = 1 se le suma (tx, ty), así que se estira y apunta a otro lado.',
      when: (s) => ITEMS.some((i) => i.w === 0 && s[i.id] === 1),
      example: { barco: 1, faro: 1, boya: 1, vel: 1, viento: 0, normal: 0 },
    },
    {
      id: 'place-as-dir',
      title: 'La w es un detalle: el lugar ya está en x e y',
      say: 'Con w = 0 la última columna se multiplica por 0: la traslación no lo movió y se quedó atrás, mientras el resto del puerto se corrió.',
      when: (s) => ITEMS.some((i) => i.w === 1 && s[i.id] === 0),
      example: { barco: 1, faro: 0, boya: 1, vel: 0, viento: 0, normal: 0 },
    },
  ],
  check: (s) => ITEMS.every((i) => s[i.id] === i.w),
  solution: { barco: 1, faro: 1, boya: 1, vel: 0, viento: 0, normal: 0 },
  text: [...ITEMS.map((i) => i.name), 'Lugar', 'Dirección', 'Trasladar', 'la traslación sale en', 'aplicada', 'el muelle', 'las rocas', 'debería estar acá', 'la flecha de verdad', 'largo 1: lo que pensabas', 'w = 0 no normaliza, solo hace que la traslación no la toque.', Q1, ...L1_PREDICT.map((p) => p.label), 'Se acabó el tiempo: quedaron cosas sin marcar.'],
}

/* ---------------- Nivel 2: el mismo punto ---------------- */

/** El punto original, en el plano w = 1. */
export const P: V2 = [-1, 0.5]
/** Las alturas de las copias. */
export const COPY_W = [0.5, 2, 3] as const
export type Copies = Array<readonly [number, number]>
export interface SameInput {
  copies: Copies
}
const copyOk = (c: readonly [number, number], w: number) => near(c[0], P[0] * w) && near(c[1], P[1] * w)
export const copiesOk = (s: SameInput) => s.copies.every((c, i) => copyOk(c, COPY_W[i]))
/** Dónde cae cada copia al dividir por w. */
export const landing = (c: readonly [number, number], w: number): [number, number] => [c[0] / w, c[1] / w]

export const Q2 = 'Cuando se divida por w, ¿dónde cae cada copia bien puesta?'
export const L2_PREDICT = [
  { id: 'same', label: `En el punto original (${P[0]}, ${P[1]})` },
  { id: 'far', label: 'Más lejos: con w = 3 queda al triple' },
  { id: 'none', label: 'En ningún lado: solo con w = 1 es un punto' },
]

const L2: Level<SameInput> = {
  id: 'mismo',
  title: 'El mismo punto',
  brief: `El punto (${P[0]}, ${P[1]}) vive en el plano w = 1. Poné tres copias suyas en su rayo, a w = ${COPY_W.join(', ')}: elegí la x y la y de cada una. Después se divide por w.`,
  aha: 'Todo el rayo desde el origen es un solo punto: multiplicar (x, y, w) por cualquier número no lo cambia. Dividir por w desliza cada copia por su rayo hasta el plano w = 1, y caen todas en el mismo lugar.',
  hints: ['Si w se duplica, para seguir en el mismo rayo x e y también se duplican.', `La copia con w = 2 es (${P[0] * 2}, ${P[1] * 2}, 2).`],
  par: { attempts: 2 },
  predicts: true,
  attemptsLabel: 'divisiones',
  traps: [
    {
      id: 'not-scaled',
      title: 'Si cambio w, sigue siendo el mismo punto',
      say: `Cambiar solo w te saca del rayo: (${P[0]}, ${P[1]}, 2) ÷ 2 = (${P[0] / 2}, ${P[1] / 2}), otro punto. Para quedarse en el rayo, x e y se multiplican por lo mismo que w.`,
      when: (s) => s.copies.some((c, i) => !copyOk(c, COPY_W[i]) && near(c[0], P[0]) && near(c[1], P[1])),
      example: { copies: [[-0.5, 0.25], [P[0], P[1]], [-3, 1.5]] },
    },
    {
      id: 'added',
      title: 'Si w sube 1, le sumo 1 a todo',
      say: `Sumar corre el vector fuera del rayo: (${P[0] + 1}, ${P[1] + 1}, 2) ÷ 2 = (${(P[0] + 1) / 2}, ${(P[1] + 1) / 2}). El rayo se recorre multiplicando las tres coordenadas por el mismo número.`,
      when: (s) => s.copies.some((c, i) => !copyOk(c, COPY_W[i]) && near(c[0] - P[0], COPY_W[i] - 1) && near(c[1] - P[1], COPY_W[i] - 1)),
      example: { copies: [[-0.5, 0.25], [P[0] + 1, P[1] + 1], [-3, 1.5]] },
    },
  ],
  check: copiesOk,
  solution: { copies: COPY_W.map((w) => [P[0] * w, P[1] * w] as const) },
  text: ['Dividir por w', 'El punto original', 'copia con w =', 'el rayo', '✓ el mismo punto', '✗ otro punto', 'Arrastrá para girar', Q2, ...L2_PREDICT.map((p) => p.label)],
}

/* ---------------- Nivel 3: punto de fuga ---------------- */

/** La altura del sol en el horizonte: ahí tienen que juntarse las vías. */
export const SUN_Y = 2
export const RAIL_X = 0.6
export interface FugaInput {
  /** La fila de w: (0, p, 1). */
  p: number
  /** Una traslación en y (el señuelo). */
  ty: number
}
/** M = [[1, 0, 0], [0, 1, ty], [0, p, 1]] aplicada a (x, y, 1) y dividida por w. */
export const project = (s: FugaInput, x: number, y: number): [number, number] => {
  const w = s.p * y + 1
  return [x / w, (y + s.ty) / w]
}
/** La fuga: la imagen de la dirección (0, 1, 0) → (0, 1, p), dividida por w. Sin fila de w, no hay. */
export const vanish = (s: FugaInput): [number, number] | null => (Math.abs(s.p) < 1e-6 ? null : [0, 1 / s.p])

const L3: Level<FugaInput> = {
  id: 'fuga',
  title: 'Punto de fuga',
  brief: `Las vías del tren son paralelas en el piso. Elegí la fila de w (0, p, 1) para que, después de dividir por w, se junten en el sol, a y = ${SUN_Y}, sin mover su arranque (las marcas en y = 0). Las vías se dibujan recién cuando probás.`,
  aha: 'La perspectiva es una última fila distinta de (0, 0, 1) seguida de la división por w. La fuga es adonde va la dirección (0, 1, 0): (0, 1, p) ÷ p, o sea y = 1 / p. Ninguna traslación la mueve.',
  hints: ['La fuga es la imagen de la dirección de las vías, (0, 1, 0).', 'La matriz la lleva a (0, 1, p). Dividí por w: y = 1 / p.'],
  par: { attempts: 2 },
  attemptsLabel: 'pruebas',
  traps: [
    {
      id: 'translate',
      title: 'Para subir la fuga, subo el piso',
      say: 'La traslación corre el piso, pero la fuga no se mueve: es la imagen de la dirección (0, 1, 0), y a una dirección (w = 0) la traslación no la toca. Lo que la mueve es la fila de w.',
      when: (s) => !near(s.ty, 0),
      example: { p: 0.5, ty: 1 },
    },
    {
      id: 'p-is-y',
      title: 'p es la altura de la fuga',
      say: `La matriz lleva (0, 1, 0) a (0, 1, p) y al dividir por w queda en y = 1 / p. Con p = ${SUN_Y} la fuga cae en ${1 / SUN_Y}, no en ${SUN_Y}.`,
      when: (s) => near(s.p, SUN_Y),
      example: { p: SUN_Y, ty: 0 },
    },
    {
      id: 'flat',
      title: 'Las vías se juntan solas a lo lejos',
      say: 'Con p = 0 la última fila es (0, 0, 1): w queda en 1, nada se achica al dividir y las vías siguen paralelas para siempre.',
      when: (s) => near(s.p, 0) && near(s.ty, 0),
      example: { p: 0, ty: 0 },
    },
  ],
  check: (s) => near(s.ty, 0) && near(s.p, 1 / SUN_Y),
  solution: { p: 1 / SUN_Y, ty: 0 },
  text: ['Probar', 'La matriz', 'la fila de w: (0, p, 1)', 'Traslación y (ty)', 'el sol', 'arranque', 'Elegí la matriz y probá: recién ahí se dibujan las vías.', 'se juntan en y =', 'paralelas: no se juntan nunca', 'w = 0, no se juntan', 'fuga en y ='],
}

export const META: GameMeta = {
  lessonId: 'm04.02',
  title: 'La w decide',
  tagline: 'Un puerto que se traslada, un punto con infinitas coordenadas y unas vías que se juntan en el sol.',
  levels: [L1, L2, L3],
}
