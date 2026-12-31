/**
 * Tres tuberías (03.08): attributes, uniforms y varyings.
 * N1 clasificar datos que caen · N2 deducir los colores de las esquinas por sondas · N3 flat.
 */
import { rng, type GameMeta, type Level, type Trap } from '../kit/types'

export type Pipe = 'attribute' | 'uniform' | 'varying'
export type RGB = readonly [number, number, number]

/* ---------------- Nivel 1: clasificar ---------------- */

export interface DataCard {
  id: string
  /** Qué dato es, sin el nombre (el prefijo a/u/v lo delataría). */
  text: string
  pipe: Pipe
  /** El nombre que tendría en el shader (se muestra después de mandarla). */
  name: string
}

export const CARDS: DataCard[] = [
  { id: 'pos', text: 'La posición de cada vértice del triángulo', pipe: 'attribute', name: 'aPos' },
  { id: 'time', text: 'Los segundos desde que arrancó la animación', pipe: 'uniform', name: 'uTime' },
  { id: 'mix', text: 'El color mezclado que le toca a cada píxel', pipe: 'varying', name: 'vColor' },
  { id: 'col', text: 'El color propio de cada esquina', pipe: 'attribute', name: 'aColor' },
  { id: 'bright', text: 'Un slider de brillo para todo el dibujo', pipe: 'uniform', name: 'uBrightness' },
  { id: 'id', text: 'Un número distinto para cada vértice', pipe: 'attribute', name: 'aId' },
  { id: 'offset', text: 'Cuánto correr el objeto entero (lo pone JavaScript)', pipe: 'uniform', name: 'uOffset' },
  { id: 'calc', text: 'Algo que calcula el vertex shader y el fragment shader necesita, mezclado', pipe: 'varying', name: 'vDist' },
  { id: 'scale', text: 'La escala de todo el objeto', pipe: 'uniform', name: 'uScale' },
]

/** Orden de caída: mezclado, pero el mismo siempre (semilla fija). */
export const DECK = (() => {
  const r = rng(3008)
  const d = CARDS.slice()
  for (let i = d.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1))
    ;[d[i], d[j]] = [d[j], d[i]]
  }
  return d
})()

/** Segundos que tarda en caer la carta n (cada vez más rápido). */
export const fallTime = (n: number) => Math.max(3.4, 8 - n * 0.6)

export const PIPES: Array<{ id: Pipe; label: string; sub: string }> = [
  { id: 'attribute', label: 'attribute', sub: 'uno por vértice' },
  { id: 'uniform', label: 'uniform', sub: 'uno para todo el dibujo' },
  { id: 'varying', label: 'varying', sub: 'vertex → mezcla → fragment' },
]

/** Lo que hizo el jugador en N1: [carta, tubería elegida] en orden (null = se cayó sin mandarla). */
export type Routing = Array<[string, Pipe | null]>
const card = (id: string) => CARDS.find((c) => c.id === id)!
export const routingErrors = (r: Routing) => r.filter(([id, p]) => card(id).pipe !== p).length
export const MAX_ERRORS = 2
const lastIs = (r: Routing, f: (c: DataCard, p: Pipe | null) => boolean) => r.length > 0 && f(card(r[r.length - 1][0]), r[r.length - 1][1])

const L1_TRAPS: Trap<Routing>[] = [
  {
    id: 'uniform-as-attribute',
    title: 'Un valor para todo el dibujo va por attribute',
    say: 'Un attribute es un valor por vértice: tendrías que repetir el mismo número en cada vértice, y reescribirlos todos cada vez que cambia. Si un vértice se queda con el valor viejo, solo esa esquina cambia. Para uno solo en todo el dibujo: uniform.',
    when: (r) => lastIs(r, (c, p) => c.pipe === 'uniform' && p === 'attribute'),
    example: [['bright', 'attribute']],
  },
  {
    id: 'attribute-as-uniform',
    title: 'Lo de cada vértice va por uniform',
    say: 'Un uniform es un solo valor para todo el dibujo: los tres vértices recibirían el mismo. Con un color así, el triángulo queda de un solo color; con una posición, los tres vértices caen en el mismo punto.',
    when: (r) => lastIs(r, (c, p) => c.pipe === 'attribute' && p === 'uniform'),
    example: [['col', 'uniform']],
  },
  {
    id: 'js-as-varying',
    title: 'JavaScript escribe los varyings',
    say: 'Un varying lo escribe el vertex shader en cada vértice y la GPU lo mezcla para cada píxel. JavaScript no lo toca: le pasa datos al shader solo por attributes y uniforms.',
    when: (r) => lastIs(r, (c, p) => c.pipe !== 'varying' && p === 'varying'),
    example: [['time', 'varying']],
  },
  {
    id: 'varying-as-input',
    title: 'El fragment shader lee los attributes directo',
    say: 'Los attributes y lo que calcula el vertex shader no le llegan solos al fragment shader. Para que algo de cada vértice llegue mezclado a cada píxel, el vertex shader lo escribe en un varying.',
    when: (r) => lastIs(r, (c, p) => c.pipe === 'varying' && p !== null && p !== 'varying'),
    example: [['mix', 'attribute']],
  },
]

/* ---------------- Nivel 2: tres gotas ---------------- */

export const PALETTE: Array<{ id: string; name: string; rgb: RGB }> = [
  { id: 'rojo', name: 'rojo', rgb: [0.92, 0.2, 0.22] },
  { id: 'amarillo', name: 'amarillo', rgb: [0.98, 0.82, 0.18] },
  { id: 'azul', name: 'azul', rgb: [0.18, 0.36, 0.92] },
  { id: 'blanco', name: 'blanco', rgb: [1, 1, 1] },
  { id: 'verde', name: 'verde', rgb: [0.16, 0.7, 0.4] },
  { id: 'negro', name: 'negro', rgb: [0.08, 0.08, 0.1] },
]
export const rgbOf = (i: number) => PALETTE[i].rgb

/** El triángulo (en unidades con y ∈ [−1, 1]). */
export const TRI: Array<[number, number]> = [[-1.05, -0.72], [1.05, -0.72], [0, 0.82]]
export const CORNER_NAMES = ['A', 'B', 'C']

export function mixW(w: readonly number[], cols: readonly RGB[]): RGB {
  return [0, 1, 2].map((k) => w[0] * cols[0][k] + w[1] * cols[1][k] + w[2] * cols[2][k]) as unknown as RGB
}
export function baryOf(p: readonly number[], t: ReadonlyArray<readonly number[]> = TRI) {
  const [a, b, c] = t
  const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
  const wa = ((b[0] - p[0]) * (c[1] - p[1]) - (b[1] - p[1]) * (c[0] - p[0])) / area
  const wb = ((c[0] - p[0]) * (a[1] - p[1]) - (c[1] - p[1]) * (a[0] - p[0])) / area
  return [wa, wb, 1 - wa - wb]
}

/** Las sondas: pesos fijos (A, B, C). */
export const PROBES: Array<{ id: string; w: [number, number, number]; label: string }> = [
  { id: 'ab', w: [0.5, 0.5, 0], label: 'mitad de AB' },
  { id: 'bc', w: [0, 0.5, 0.5], label: 'mitad de BC' },
  { id: 'g', w: [1 / 3, 1 / 3, 1 / 3], label: 'centro' },
]
export const probeAt = (w: readonly number[]) => [0, 1].map((k) => w[0] * TRI[0][k] + w[1] * TRI[1][k] + w[2] * TRI[2][k]) as [number, number]
/** Esquinas del objetivo (índices de la paleta): A rojo, B blanco, C azul. */
export const TARGET_CORNERS: [number, number, number] = [0, 3, 2]
export const probeColor = (corners: readonly number[], w: readonly number[]) => mixW(w, corners.map(rgbOf))
export const sameRGB = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 0.02
export const probesMatch = (corners: readonly number[]) => PROBES.map((p) => sameRGB(probeColor(corners, p.w), probeColor(TARGET_CORNERS, p.w)))

/** Predicción de N2: cuánto pesa C en la mitad de AB. */
export const PREDICT_W = [
  { id: 'w0', label: 'Nada (0)' },
  { id: 'w13', label: 'Un tercio' },
  { id: 'w12', label: 'La mitad' },
]
export interface PaintInput {
  corners: [number, number, number]
  predict: 'w0' | 'w13' | 'w12' | null
}

/* ---------------- Nivel 3: sin mezclar ---------------- */

/** Tira de 4 triángulos: 6 vértices en zigzag. */
export const STRIP_V: Array<[number, number]> = [[-1.3, -0.6], [-0.78, 0.6], [-0.26, -0.6], [0.26, 0.6], [0.78, -0.6], [1.3, 0.6]]
/** Índices de cada triángulo, en el orden en que se mandan. */
export const STRIP_T: Array<[number, number, number]> = [[0, 1, 2], [2, 1, 3], [2, 3, 4], [4, 3, 5]]
/** Color objetivo de cada triángulo (índice de la paleta). */
export const STRIP_TARGET = [0, 1, 2, 4]
export interface FlatInput {
  flat: boolean
  /** Color de cada uno de los 6 vértices (índice de la paleta). */
  colors: number[]
}
export const lastVertex = (t: number) => STRIP_T[t][2]
export const flatOk = (s: FlatInput) => s.flat && STRIP_T.every((_, t) => s.colors[lastVertex(t)] === STRIP_TARGET[t])
export const STRIP_START: number[] = [3, 3, 3, 3, 3, 3]

/* ---------------- Niveles ---------------- */

const L1: Level<Routing> = {
  id: 'clasificar',
  title: 'Clasificá',
  brief: `Caen datos que necesita un shader. Mandá cada uno por su tubería: attribute (uno por vértice), uniform (uno para todo el dibujo) o varying (lo escribe el vertex shader y la GPU lo mezcla para cada píxel). Podés equivocarte ${MAX_ERRORS} veces.`,
  aha: 'La pregunta es siempre la misma: ¿cuántos valores hay? Uno por vértice es attribute; uno para todo el dibujo es uniform; y si el fragment shader necesita algo de cada vértice, mezclado, va por un varying.',
  hints: ['Preguntate: ¿hay un valor por vértice o uno solo para todo el dibujo?', 'JavaScript manda attributes y uniforms. Un varying sale del vertex shader.'],
  par: { attempts: 0 },
  attemptsLabel: 'errores',
  traps: L1_TRAPS,
  check: (r) => DECK.every((c) => r.some(([id]) => id === c.id)) && routingErrors(r) <= MAX_ERRORS,
  solution: DECK.map((c) => [c.id, c.pipe] as [string, Pipe]),
  text: [...CARDS.map((c) => `${c.name} (${c.text})`), ...PIPES.map((p) => `${p.label} ${p.sub}`), 'JavaScript', 'vertex shader', 'GPU mezcla', 'fragment shader', 'se cayó sin tubería', 'combo'],
}

const L2: Level<PaintInput> = {
  id: 'tres-gotas',
  title: 'Pintá con tres gotas',
  brief: 'No ves el triángulo objetivo: solo tres sondas que dicen qué color tiene en tres puntos. Elegí el color de cada esquina (attribute) para que las tres coincidan.',
  aha: 'Un píxel de adentro es una mezcla de las tres esquinas, con pesos. En la mitad de un lado, la esquina opuesta pesa 0: por eso la mitad de AB solo habla de A y de B.',
  hints: ['Empezá por la mitad de AB: ahí C pesa 0, así que es mitad A y mitad B.', 'Rosa = rojo + blanco. Celeste = blanco + azul. ¿Qué esquina comparten AB y BC?'],
  par: { attempts: 2 },
  predicts: true,
  attemptsLabel: 'pruebas',
  traps: [
    {
      id: 'avg-three',
      title: 'En la mitad de AB pesan las tres esquinas',
      say: 'La mitad del lado AB está sobre el lado opuesto a C: ahí C pesa 0. Los pesos son ½ A + ½ B + 0 C. El promedio de los tres es el color del centro, no el de la mitad de un lado.',
      when: (s) => s.predict === 'w13',
      example: { corners: [3, 3, 3], predict: 'w13' },
    },
    {
      id: 'half-c',
      title: 'C pesa la mitad en la mitad de AB',
      say: 'Sobre el lado AB, C pesa 0: la mitad de AB es ½ A + ½ B. C pesa ½ en la mitad de los lados que llegan a C (AC y BC).',
      when: (s) => s.predict === 'w12',
      example: { corners: [3, 3, 3], predict: 'w12' },
    },
  ],
  check: (s) => probesMatch(s.corners).every(Boolean),
  solution: { corners: TARGET_CORNERS, predict: 'w0' },
  text: ['En la mitad del lado AB, ¿cuánto pesa la esquina C?', ...PREDICT_W.map((p) => p.label), ...PALETTE.map((p) => p.name), ...PROBES.map((p) => p.label), 'objetivo', 'tuyo', 'Probar colores', 'esquina'],
}

const L3: Level<FlatInput> = {
  id: 'sin-mezclar',
  title: 'Sin mezclar',
  brief: 'El objetivo es una tira de 4 triángulos, cada uno de un solo color, que comparten vértices. Elegí si el varying del color es flat y pintá los vértices hasta que coincida.',
  aha: 'flat apaga la mezcla: todo el triángulo usa el valor de un solo vértice, el último que se manda: el provoking vertex (el que "provoca" el valor). Por eso el orden de los índices decide de quién es el color.',
  hints: ['Con vértices compartidos, mezclando nunca quedan triángulos de un solo color: hace falta flat.', 'Mirá la lista de índices: el que manda en cada triángulo es el tercero.'],
  par: { attempts: 2 },
  attemptsLabel: 'pruebas',
  traps: [
    {
      id: 'no-flat',
      title: 'Pintando bien las esquinas no hace falta flat',
      say: 'Sin flat, cada píxel mezcla los tres vértices de su triángulo. Acá los triángulos vecinos comparten vértices, así que un vértice no puede tener el rojo de un triángulo y el amarillo del otro: siempre queda un degradé.',
      when: (s) => !s.flat,
      example: { flat: false, colors: [0, 0, 0, 1, 2, 4] },
    },
    {
      id: 'first-vertex',
      title: 'flat usa el color del primer vértice',
      say: 'flat toma el valor del último vértice de cada triángulo: el provoking vertex (el que "provoca" el valor). En T1 = v0, v1, v2 manda v2, no v0.',
      when: (s) => s.flat && !flatOk(s) && STRIP_T.some((t, i) => s.colors[t[0]] === STRIP_TARGET[i] && s.colors[t[2]] !== STRIP_TARGET[i]),
      example: { flat: true, colors: [0, 3, 1, 3, 2, 3] },
    },
  ],
  check: flatOk,
  solution: { flat: true, colors: [3, 3, 0, 1, 2, 4] },
  text: ['flat', 'índices', 'Dibujar', 'vértice', 'T1', 'T2', 'T3', 'T4', 'manda'],
}

export const META: GameMeta = {
  lessonId: 'm03.08',
  title: 'Tres tuberías',
  tagline: 'Mandá cada dato por attribute, uniform o varying, y mirá qué hace la GPU en el medio.',
  levels: [L1, L2, L3],
}
