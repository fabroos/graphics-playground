/**
 * Vitrales (02.07): blending y transparencia con el pipeline por software de @pg/gl.
 * N1 el orden de dibujo · N2 depth test y depthMask con vidrio · N3 aditivo para chispas.
 */
import { createFramebuffer, drawTriangles, type BlendMode, type ClipVertex, type Framebuffer } from '@pg/gl/soft'
import { rng, type GameMeta, type Level } from '../kit/types'

export const FW = 120, FH = 80

/** Un rectángulo en NDC con profundidad y color. z menor = más cerca. */
export interface Pane {
  id: string
  name: string
  rect: [number, number, number, number]
  z: number
  rgb: [number, number, number]
  alpha: number
}

const quad = (p: Pane, alpha = p.alpha): ClipVertex[] => {
  const [x0, y0, x1, y1] = p.rect
  const c = [...p.rgb, alpha]
  const v = (x: number, y: number): ClipVertex => ({ pos: [x, y, p.z, 1], attrs: c })
  return [v(x0, y0), v(x1, y0), v(x1, y1), v(x0, y0), v(x1, y1), v(x0, y1)]
}

/** Fondo: la piedra oscura de la catedral, con juntas. */
export function stone(fb: Framebuffer) {
  for (let y = 0; y < FH; y++)
    for (let x = 0; x < FW; x++) {
      const joint = y % 10 === 0 || (x + (Math.floor(y / 10) % 2) * 7) % 14 === 0
      const g = joint ? 0.16 : 0.24 + 0.03 * Math.sin(x * 0.7 + y * 1.3)
      fb.color.set([g, g * 0.97, g * 0.92, 1], (y * FW + x) * 4)
    }
}

export function diff(a: Framebuffer, b: Framebuffer) {
  let d = 0
  for (let i = 0; i < a.color.length; i += 4) if (Math.abs(a.color[i] - b.color[i]) + Math.abs(a.color[i + 1] - b.color[i + 1]) + Math.abs(a.color[i + 2] - b.color[i + 2]) > 0.02) d++
  return d / (FW * FH)
}
/** Píxeles distintos (para dibujar el mapa de diferencias). */
export function diffMask(a: Framebuffer, b: Framebuffer) {
  const m = new Uint8Array(FW * FH)
  for (let i = 0, k = 0; i < a.color.length; i += 4, k++) m[k] = Math.abs(a.color[i] - b.color[i]) + Math.abs(a.color[i + 1] - b.color[i + 1]) + Math.abs(a.color[i + 2] - b.color[i + 2]) > 0.02 ? 1 : 0
  return m
}
export const SOLVED_DIFF = 0.005

/** El píxel de prueba: el centro de la ventana. */
export const PROBE: [number, number] = [0.02, 0.02]
const probeIndex = () => (Math.floor((PROBE[1] * 0.5 + 0.5) * FH) * FW + Math.floor((PROBE[0] * 0.5 + 0.5) * FW)) * 4

/* ---------------- Nivel 1: el orden pinta ---------------- */

export const L1_PANES: Pane[] = [
  { id: 'rojo', name: 'rojo', rect: [-0.78, -0.62, 0.22, 0.42], z: -0.5, rgb: [0.93, 0.22, 0.25], alpha: 0.6 },
  { id: 'oro', name: 'oro', rect: [-0.45, -0.32, 0.55, 0.72], z: 0, rgb: [0.98, 0.76, 0.18], alpha: 0.6 },
  { id: 'azul', name: 'azul', rect: [-0.12, -0.78, 0.82, 0.3], z: 0.5, rgb: [0.2, 0.42, 0.95], alpha: 0.6 },
]
export const L1_TARGET_ORDER = ['azul', 'oro', 'rojo'] // de atrás hacia adelante

/** Dibuja los paneles en ese orden (los primeros `upTo`). Devuelve el framebuffer y la traza del píxel central. */
export function renderOrder(order: string[], upTo = order.length) {
  const fb = createFramebuffer(FW, FH)
  stone(fb)
  const i = probeIndex()
  const trace: Array<{ name: string; rgb: number[] }> = [{ name: 'piedra', rgb: Array.from(fb.color.subarray(i, i + 3)) }]
  for (const id of order.slice(0, upTo)) {
    const p = L1_PANES.find((x) => x.id === id)!
    drawTriangles(fb, quad(p), { width: FW, height: FH, depth: false, blend: 'alpha' })
    trace.push({ name: p.name, rgb: Array.from(fb.color.subarray(i, i + 3)) })
  }
  return { fb, trace }
}
const L1_TARGET = renderOrder(L1_TARGET_ORDER).fb
export const l1Target = () => L1_TARGET

export interface OrderInput {
  order: string[]
  /** Predicción: qué color queda encima en el centro. */
  predict?: string | null
}
const sameOrder = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i])

/* ---------------- Nivel 2: el vidrio fantasma ---------------- */

export const PILLAR: Pane = { id: 'pilar', name: 'pilar', rect: [-0.12, -1, 0.14, 1], z: 0, rgb: [0.55, 0.52, 0.48], alpha: 1 }
export const L2_GLASS: Pane[] = [
  { id: 'adelante', name: 'vidrio de adelante', rect: [-0.75, -0.45, 0.1, 0.55], z: -0.5, rgb: [0.98, 0.62, 0.15], alpha: 0.55 },
  { id: 'atras', name: 'vidrio de atrás', rect: [-0.35, -0.7, 0.75, 0.25], z: 0.5, rgb: [0.15, 0.72, 0.68], alpha: 0.55 },
]
export interface DepthInput {
  depthTest: boolean
  depthWrite: boolean
  /** Predicción antes de la primera corrida. */
  predict?: string | null
}
/** El motor: primero lo opaco (con depth), después los vidrios en el orden en que vienen. */
export function renderDepth(s: Pick<DepthInput, 'depthTest' | 'depthWrite'>, upTo = 3) {
  const fb = createFramebuffer(FW, FH)
  stone(fb)
  const depth = s.depthTest ? ('less' as const) : false
  const steps: Array<() => void> = [
    () => drawTriangles(fb, quad(PILLAR), { width: FW, height: FH, depth, depthWrite: true, blend: 'replace' }),
    ...L2_GLASS.map((g) => () => drawTriangles(fb, quad(g), { width: FW, height: FH, depth, depthWrite: s.depthWrite, blend: 'alpha' })),
  ]
  steps.slice(0, upTo).forEach((f) => f())
  return fb
}
const L2_TARGET = renderDepth({ depthTest: true, depthWrite: false })
export const l2Target = () => L2_TARGET
export const L2_PREDICT = [
  { id: 'mix', label: 'Se ve mezclado a través del de adelante' },
  { id: 'gone', label: 'Desaparece donde lo tapa el de adelante' },
  { id: 'dark', label: 'Se ve, pero más oscuro' },
]

/* ---------------- Nivel 3: fuegos artificiales ---------------- */

export const SPARKS = (() => {
  const r = rng(207)
  return Array.from({ length: 40 }, (_, i) => {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 0.62
    const hot = r()
    return {
      id: i,
      c: [0.15 + 0.45 * Math.cos(a) * d * 1.4, 0.15 + 0.62 * Math.sin(a) * d],
      r: 0.09 + r() * 0.08,
      z: -0.8 + r() * 1.6,
      rgb: (hot < 0.45 ? [1, 0.55, 0.15] : hot < 0.8 ? [1, 0.82, 0.3] : [1, 0.35, 0.25]) as [number, number, number],
    }
  })
})()

/** Una chispa: un hexágono en abanico, opaco en el centro y transparente en el borde. */
function spark(s: (typeof SPARKS)[number]): ClipVertex[] {
  const out: ClipVertex[] = []
  const aspect = FW / FH
  const center: ClipVertex = { pos: [s.c[0], s.c[1], s.z, 1], attrs: [...s.rgb, 0.9] }
  for (let k = 0; k < 6; k++) {
    const a0 = (k / 6) * Math.PI * 2, a1 = ((k + 1) / 6) * Math.PI * 2
    const v = (a: number): ClipVertex => ({ pos: [s.c[0] + (Math.cos(a) * s.r) / aspect, s.c[1] + Math.sin(a) * s.r, s.z, 1], attrs: [...s.rgb, 0] })
    out.push(center, v(a0), v(a1))
  }
  return out
}

export type SparkMode = BlendMode
export interface SparkInput {
  mode: SparkMode
  depthWrite: boolean
}
/** Un frame: las chispas en el orden que les tocó en ese frame (no se pueden ordenar). */
export function renderSparks(s: SparkInput, frame: number) {
  const fb = createFramebuffer(FW, FH)
  for (let i = 0; i < FW * FH; i++) fb.color.set([0.04, 0.035, 0.06, 1], i * 4)
  const r = rng(1000 + frame)
  const order = SPARKS.map((x) => x).sort(() => r() - 0.5)
  for (const sp of order) drawTriangles(fb, spark(sp), { width: FW, height: FH, depth: 'less', depthWrite: s.depthWrite, blend: s.mode })
  return fb
}
const L3_TARGET = renderSparks({ mode: 'additive', depthWrite: false }, 0)
export const l3Target = () => L3_TARGET
/** Diferencia entre dos frames (titila si es grande) y contra el objetivo. */
export const sparkFlicker = (s: SparkInput) => diff(renderSparks(s, 1), renderSparks(s, 2))
export const sparkOff = (s: SparkInput) => diff(renderSparks(s, 1), L3_TARGET)
export const sparksOk = (s: SparkInput) => sparkFlicker(s) < SOLVED_DIFF && sparkOff(s) < SOLVED_DIFF

/* ---------------- Niveles ---------------- */

export const Q1 = 'Antes de renderizar: en el centro, ¿qué color va a quedar encima?'
export const Q2 = 'Antes del primer render: con DEPTH_TEST y depthMask prendidos, ¿qué pasa con el vidrio de atrás?'

const L1: Level<OrderInput> = {
  id: 'orden',
  title: 'El orden pinta',
  brief: 'Tres vidrios de colores a distintas profundidades, con blending alpha y sin depth test. Ordená las cartas de dibujo para que el vitral quede igual a la foto.',
  aha: 'Alpha pinta sobre lo que ya está: src·α + dst·(1 − α). Lo último que se dibuja queda encima, así que los transparentes van de atrás hacia adelante.',
  hints: ['Mirá las z: el que tiene la z más grande está más atrás.', 'Lo último que se dibuja queda arriba. ¿Cuál tiene que quedar arriba, si la foto es como se ve de verdad?'],
  par: { attempts: 1 },
  predicts: true,
  attemptsLabel: 'renders',
  traps: [
    {
      id: 'front-first',
      title: 'Primero se dibuja lo de adelante',
      say: 'Con alpha, el último que se dibuja queda encima. Dibujando de adelante hacia atrás, el azul (el de más atrás) terminó pintado sobre el rojo, que está adelante. Hay que ir de atrás hacia adelante.',
      when: (s) => sameOrder(s.order, ['rojo', 'oro', 'azul']),
      example: { order: ['rojo', 'oro', 'azul'] },
    },
    {
      id: 'order-irrelevant',
      title: 'Con transparencia el orden da igual',
      say: 'src·α + dst·(1 − α) no es conmutativa: un vidrio sobre otro no da lo mismo que al revés. Cada render mezcla sobre el resultado anterior, y el que va último queda encima.',
      when: (s) => s.order.length === 3 && !sameOrder(s.order, L1_TARGET_ORDER) && !sameOrder(s.order, ['rojo', 'oro', 'azul']),
      example: { order: ['oro', 'azul', 'rojo'] },
    },
  ],
  check: (s) => s.order.length === 3 && diff(renderOrder(s.order).fb, L1_TARGET) < SOLVED_DIFF,
  solution: { order: L1_TARGET_ORDER },
  text: [...L1_PANES.map((p) => `${p.name} z = ${p.z}`), Q1, 'Renderizar', 'la foto', 'tu vitral', 'píxeles distintos', 'el píxel del centro, dibujo a dibujo', '1º', '2º', '3º', 'piedra'],
}

const L2: Level<DepthInput> = {
  id: 'fantasma',
  title: 'El vidrio fantasma',
  brief: 'El motor dibuja primero el pilar de piedra (opaco) y después los dos vidrios en el orden en que vienen: el de adelante y después el de atrás. No los puede reordenar. Ajustá el depth test y la escritura de profundidad hasta que se vea como la foto.',
  aha: 'El depth buffer no sabe que el vidrio es transparente: si el vidrio escribe su profundidad, lo de atrás no pasa el depth test y desaparece. Para los transparentes se deja el depth test (así el pilar los tapa) y se apaga depthMask.',
  hints: ['Sin depth test, ¿quién tapa al vidrio de atrás donde pasa detrás del pilar?', 'El depth test es para los opacos. El problema es lo que escribe el vidrio de adelante.'],
  par: { attempts: 2 },
  predicts: true,
  attemptsLabel: 'renders',
  traps: [
    {
      id: 'depth-handles-it',
      title: 'El depth test se encarga de la transparencia',
      say: 'El vidrio de adelante escribió su profundidad; el de atrás no pasó el depth test y no se dibujó ahí. El depth buffer guarda una sola profundidad por píxel y no sabe que el vidrio deja ver lo de atrás.',
      when: (s) => s.depthTest && s.depthWrite,
      example: { depthTest: true, depthWrite: true },
    },
    {
      id: 'depth-off',
      title: 'Apagar el depth test arregla el vidrio',
      say: 'Sin depth test no se descarta nada: el vidrio de atrás se pintó encima del pilar de piedra, que está adelante. El depth test hace falta para que los opacos tapen; lo que molesta es que el vidrio escriba su profundidad.',
      when: (s) => !s.depthTest,
      example: { depthTest: false, depthWrite: false },
    },
  ],
  check: (s) => diff(renderDepth(s), L2_TARGET) < SOLVED_DIFF,
  solution: { depthTest: true, depthWrite: false },
  text: ['DEPTH_TEST', 'depthMask (escribir profundidad)', 'pilar', ...L2_GLASS.map((g) => g.name), Q2, ...L2_PREDICT.map((p) => p.label), 'depth buffer', 'cerca', 'lejos', 'opaco'],
}

const L3: Level<SparkInput> = {
  id: 'fuegos',
  title: 'Fuegos artificiales',
  brief: '40 chispas transparentes se superponen y cada frame se dibujan en otro orden (se mueven todo el tiempo: no se pueden ordenar). Elegí el blending y la escritura de profundidad para que no titile y brille como la foto.',
  aha: 'La suma es conmutativa: con blending aditivo el orden no cambia nada, y donde se apilan las chispas el color sube hacia el blanco. Con depthMask apagado, ninguna chispa descarta a otra.',
  hints: ['Necesitás una mezcla en la que el orden no importe.', 'Aunque la mezcla no dependa del orden, una chispa que escribe profundidad puede descartar a las de atrás.'],
  par: { attempts: 2 },
  attemptsLabel: 'encendidos',
  traps: [
    {
      id: 'alpha-flicker',
      title: 'Alpha sirve si las ordeno',
      say: 'Con alpha queda encima la última chispa que se dibujó, y el orden cambia en cada frame: el resultado titila. Ordenarlas no sirve, porque se mueven y se cruzan todo el tiempo.',
      when: (s) => s.mode === 'alpha',
      example: { mode: 'alpha', depthWrite: false },
    },
    {
      id: 'replace',
      title: 'Sin blending, se ven todas',
      say: 'Sin blending, cada chispa pisa lo que había: no se suman, se tapan entre ellas. Con depthMask queda la de adelante (estable, pero con bordes duros y sin brillo); sin depthMask queda la última que se dibujó, y titila.',
      when: (s) => s.mode === 'replace',
      example: { mode: 'replace', depthWrite: false },
    },
    {
      id: 'additive-depthwrite',
      title: 'Con aditivo ya no importa nada',
      say: 'La suma no depende del orden, pero las chispas siguen escribiendo profundidad: una chispa de adelante dibujada antes descarta a las de atrás. Para partículas se apaga depthMask.',
      when: (s) => s.mode === 'additive' && s.depthWrite,
      example: { mode: 'additive', depthWrite: true },
    },
  ],
  check: sparksOk,
  solution: { mode: 'additive', depthWrite: false },
  text: ['Sin blend', 'Alpha', 'Aditivo', 'depthMask (escribir profundidad)', 'Encender', 'frame A', 'frame B', 'titila', 'estable', 'la foto'],
}

export const META: GameMeta = {
  lessonId: 'm02.07',
  title: 'Vitrales',
  tagline: 'Armá la ventana de una catedral con vidrios de colores: orden de dibujo, depth buffer y blending.',
  levels: [L1, L2, L3],
}
