'use client'
import type { ReactNode } from 'react'
import { derivative, forwardDifference, gradient2D } from '@pg/math'
import { Arrow, Dot, FunctionPlot, Handle, InfiniteLine, Plot2D, Polygon, Polyline, Segment, Text } from '@/components/viz/plot2d'
import { Big, Eq, PanelSection, Segmented, Slider, Toggle, V } from '@/components/viz/controls'
import { C, fmt } from '@/components/viz/colors'
import { defineLesson, type DemoProps } from '../types'

type Mode = '1d' | '2d'
type S = {
  mode: Mode
  x: number
  h: number
  central: boolean
  tangent: boolean
  deriv: boolean
  p: number[]
  field: boolean
  path: boolean
  level: boolean
}
const initial: S = { mode: '1d', x: -0.6, h: 1.2, central: false, tangent: true, deriv: false, p: [-0.4, 1.6], field: false, path: false, level: false }

/* ---------- 1D ---------- */
export const f = (x: number) => 1.5 * Math.sin(x) + 0.2 * x
export const df = (x: number) => 1.5 * Math.cos(x) + 0.2
export const estimate = (s: S) => (s.central ? derivative(f, s.x, s.h) : forwardDifference(f, s.x, s.h))
const X_FLAT = Math.acos(-0.2 / 1.5) // f'(x) = 0

/* ---------- 2D ---------- */
export const g = (x: number, y: number) =>
  1.6 * Math.exp(-((x - 1.2) ** 2 + (y - 0.6) ** 2) / 2) - 1.1 * Math.exp(-((x + 1.9) ** 2 + (y + 1.1) ** 2) / 1.2)
export const grad = (p: ArrayLike<number>) => Array.from(gradient2D([0, 0], g, p[0], p[1]))
const glen = (p: ArrayLike<number>) => Math.hypot(...grad(p))

function climb(p0: ArrayLike<number>, n = 80, step = 0.35) {
  const pts: [number, number][] = [[p0[0], p0[1]]]
  let p = [p0[0], p0[1]]
  for (let i = 0; i < n; i++) {
    const d = grad(p)
    p = [p[0] + d[0] * step, p[1] + d[1] * step]
    pts.push([p[0], p[1]])
  }
  return pts
}
/** La cima de la colina, buscada subiendo por el gradiente. */
export const PEAK = (() => {
  const pts = climb([1, 0.5], 400, 0.4)
  return pts[pts.length - 1].map((v) => Math.round(v * 1000) / 1000)
})()

const CELL = 0.15
const CELLS = (() => {
  const out: { pts: [number, number][]; fill: string }[] = []
  for (let i = 0; i < 9 / CELL; i++)
    for (let j = 0; j < 6 / CELL; j++) {
      const x = -4.5 + i * CELL, y = -3 + j * CELL
      const h = g(x + CELL / 2, y + CELL / 2)
      const t = Math.min(1, Math.abs(h) / 1.6)
      // alto → naranja cálido, bajo → azul; cerca de 0 → casi blanco
      const fill = h >= 0 ? mix('#fbfaf7', '#f2b47a', t) : mix('#fbfaf7', '#8fa8ec', t)
      out.push({ pts: [[x, y], [x + CELL + 0.01, y], [x + CELL + 0.01, y + CELL + 0.01], [x, y + CELL + 0.01]], fill })
    }
  return out
})()
function mix(a: string, b: string, t: number) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16))
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16))
  return `rgb(${pa.map((v, i) => Math.round(v + (pb[i] - v) * t)).join(',')})`
}
const FIELD = (() => {
  const out: { at: [number, number]; d: number[] }[] = []
  for (let x = -3.75; x <= 3.76; x += 0.75) for (let y = -2.25; y <= 2.26; y += 0.75) out.push({ at: [x, y], d: grad([x, y]) })
  return out
})()

function Demo(props: DemoProps<S>) {
  const { state: s, set } = props
  if (s.mode === '2d') return <Demo2D {...props} />
  const fx = f(s.x)
  const est = estimate(s)
  const a: [number, number] = s.central ? [s.x - s.h, f(s.x - s.h)] : [s.x, fx]
  const b: [number, number] = [s.x + s.h, f(s.x + s.h)]
  return (
    <Plot2D view={{ x: [-4.5, 4.5], y: [-3, 3] }} width={720} height={480} ariaLabel="Derivada como pendiente">
      {s.deriv && <FunctionPlot f={df} color={C.e} width={2} opacity={0.7} />}
      {s.deriv && <Text at={[3.1, df(3.1)]} dy={-12} color={C.e}>f′(x)</Text>}
      <FunctionPlot f={f} color={C.ink} width={2.75} />
      <Text at={[-4.3, f(-4.3)]} dy={-14} color={C.ink}>f(x)</Text>
      {s.tangent && <InfiniteLine p={[s.x, fx]} d={[1, df(s.x)]} color={C.r} dashed width={1.5} />}
      <InfiniteLine p={a} d={[b[0] - a[0], b[1] - a[1]]} color={C.b} dashed={false} width={2} />
      <Segment a={a} b={[b[0], a[1]]} color={C.d} width={2} />
      <Segment a={[b[0], a[1]]} b={b} color={C.a} width={2} />
      <Text at={[(a[0] + b[0]) / 2, a[1]]} anchor="middle" dy={b[1] >= a[1] ? 16 : -8} color={C.d} size={12}>
        {s.central ? '2h' : 'h'} = {fmt(b[0] - a[0], 2)}
      </Text>
      <Text at={[b[0], (a[1] + b[1]) / 2]} dx={8} color={C.a} size={12}>
        Δf = {fmt(b[1] - a[1], 2)}
      </Text>
      <Dot at={a} color={C.b} r={4} />
      <Dot at={b} color={C.b} r={4} />
      {s.deriv && <Dot at={[s.x, df(s.x)]} color={C.e} r={4} />}
      <Dot at={[s.x, fx]} color={C.ink} r={5} />
      <Text at={[s.x, fx]} dx={-10} dy={-14} anchor="end" color={C.b} weight={600}>
        pendiente ≈ {fmt(est, 2)}
      </Text>
      <Handle at={[s.x, fx]} color={C.ink} constrain={(p) => [Math.max(-4, Math.min(4, p[0])), f(Math.max(-4, Math.min(4, p[0])))]} onChange={(p) => set({ x: Math.round(p[0] * 100) / 100 })} />
      <Handle at={b} color={C.b} r={6} constrain={(p) => { const x = Math.max(s.x + 0.01, Math.min(s.x + 3, p[0])); return [x, f(x)] }} onChange={(p) => set({ h: Math.round((p[0] - s.x) * 100) / 100 })} />
    </Plot2D>
  )
}

function Demo2D({ state: s, set }: DemoProps<S>) {
  const d = grad(s.p)
  const L = Math.hypot(d[0], d[1])
  const tip: [number, number] = [s.p[0] + d[0] * 1.3, s.p[1] + d[1] * 1.3]
  const lvl = L > 1e-6 ? [-d[1] / L, d[0] / L] : [0, 0]
  const field: ReactNode[] = s.field
    ? FIELD.map(({ at, d }, i) => <Arrow key={i} from={at} to={[at[0] + d[0] * 0.45, at[1] + d[1] * 0.45]} color="#52525b" width={1.25} opacity={0.55} />)
    : []
  return (
    <Plot2D view={{ x: [-4.5, 4.5], y: [-3, 3] }} width={720} height={480} grid={false} ariaLabel="Gradiente sobre un mapa de alturas">
      {CELLS.map((c, i) => <Polygon key={i} points={c.pts} fill={c.fill} stroke="none" width={0} />)}
      <Text at={[1.2, 0.6]} anchor="middle" dy={78} color="#b5672a" size={12}>colina</Text>
      <Text at={[-1.9, -1.1]} anchor="middle" dy={44} color="#4a63b5" size={12}>pozo</Text>
      {field}
      {s.path && <Polyline points={climb(s.p)} color={C.d} width={2.25} dashed />}
      {s.level && L > 1e-3 && (
        <Segment a={[s.p[0] - lvl[0] * 0.9, s.p[1] - lvl[1] * 0.9]} b={[s.p[0] + lvl[0] * 0.9, s.p[1] + lvl[1] * 0.9]} color={C.r} width={2.5} />
      )}
      {L > 1e-3 && <Arrow from={s.p as [number, number]} to={tip} color={C.b} width={3} label="∇f" />}
      <Text at={s.p as [number, number]} dx={12} dy={20} color={C.ink} size={11.5}>
        altura {fmt(g(s.p[0], s.p[1]), 2)}
      </Text>
      <Handle at={s.p as [number, number]} color={C.ink} snap={0.01} onChange={(p) => set({ p })} />
    </Plot2D>
  )
}

function Panel({ state: s, set }: DemoProps<S>) {
  const mode = (
    <PanelSection title="Dimensión">
      <Segmented value={s.mode} onChange={(mode) => set({ mode })} options={[{ value: '1d', label: '1D: pendiente' }, { value: '2d', label: '2D: gradiente' }]} />
    </PanelSection>
  )
  if (s.mode === '2d') {
    const d = grad(s.p)
    return (
      <div className="space-y-4">
        <PanelSection title="Gradiente en el punto">
          <Big c={C.b}>
            ({fmt(d[0])}, {fmt(d[1])})
          </Big>
          <Eq>
            ∇f = (∂f/∂x, ∂f/∂y) · |∇f| = {fmt(Math.hypot(d[0], d[1]))}
          </Eq>
          <p className="text-[12.5px] leading-snug text-zinc-600">Apunta hacia donde f sube más rápido. Su largo dice qué tan empinado es.</p>
        </PanelSection>
        <PanelSection title="Ver">
          <Toggle label="Campo de gradientes" value={s.field} onChange={(field) => set({ field })} />
          <Toggle label={<>Curva de nivel (<V c={C.r}>⊥ ∇f</V>)</>} value={s.level} onChange={(level) => set({ level })} />
          <Toggle label={<>Seguir el gradiente (<V c={C.d}>subir</V>)</>} value={s.path} onChange={(path) => set({ path })} />
        </PanelSection>
        {mode}
      </div>
    )
  }
  const est = estimate(s)
  const err = Math.abs(est - df(s.x))
  return (
    <div className="space-y-4">
      <PanelSection title="Pendiente estimada">
        <Big c={C.b}>{fmt(est, 3)}</Big>
        <Eq>
          {s.central ? <>(f(x+h) − f(x−h)) / 2h</> : <>(f(x+h) − f(x)) / h</>}
        </Eq>
        <Eq>
          real f′({fmt(s.x, 2)}) = <V c={C.r}>{fmt(df(s.x), 3)}</V> · error = <span className={err < 0.02 ? 'text-emerald-700' : 'text-rose-700'}>{fmt(err, 3)}</span>
        </Eq>
      </PanelSection>
      <PanelSection title="Controles">
        <Slider label="x" value={s.x} min={-4} max={4} step={0.01} onChange={(x) => set({ x })} />
        <Slider label={<V c={C.d}>h</V>} value={s.h} min={0.01} max={2.5} step={0.01} color={C.d} onChange={(h) => set({ h })} />
        <Toggle label="Diferencia central" value={s.central} onChange={(central) => set({ central })} hint="Mira a los dos lados: mucho más precisa con el mismo h." />
        <Toggle label={<>Tangente real (<V c={C.r}>verde</V>)</>} value={s.tangent} onChange={(tangent) => set({ tangent })} />
        <Toggle label={<>Graficar f′(x) (<V c={C.e}>violeta</V>)</>} value={s.deriv} onChange={(deriv) => set({ deriv })} />
      </PanelSection>
      {mode}
    </div>
  )
}

const errOf = (s: S) => Math.abs(estimate(s) - df(s.x))

export default defineLesson<S>({
  id: 'm01.14',
  module: 'm01',
  slug: 'derivadas-y-gradientes',
  number: '01.14',
  title: 'Derivadas y gradientes',
  intro: (
    <>
      La <b>derivada</b> es la pendiente de una curva en un punto: cuánto cambia f si movés x un poquito. En 2D, el <b>gradiente</b> junta las dos pendientes en una flecha que apunta cuesta arriba. Con eso salen las normales de un SDF, el bump mapping y las velocidades.
    </>
  ),
  initial,
  Demo,
  Panel,
  steps: [
    { caption: <>Una curva f(x). ¿Qué tan empinada es en el punto negro?</>, state: { ...initial, tangent: false, h: 1.6 }, duration: 4 },
    { caption: <>Tomemos otro punto a distancia <b>h</b> y unámoslos: la <b>secante</b>. Su pendiente es Δf / h.</>, state: {}, duration: 5 },
    { caption: <>Achiquemos h…</>, state: { h: 0.05 }, duration: 5, tween: 4.5 },
    { caption: <>…la secante se pega a la <b>tangente</b>. Esa pendiente límite es la derivada f′(x).</>, state: { tangent: true }, duration: 5 },
    { caption: <>Si movemos el punto, la pendiente cambia. f′ también es una función (violeta).</>, state: { deriv: true, x: 1.0, h: 0.4 }, duration: 5, tween: 3 },
    { caption: <>En la cima, la tangente es horizontal: <b>f′ = 0</b>. Ahí f′ cruza el eje.</>, state: { x: X_FLAT }, duration: 4.5, tween: 2.5 },
    { caption: <>En código no hay límite: usamos un h chico. <b>Hacia adelante</b> mira solo a la derecha y se equivoca bastante…</>, state: { deriv: false, x: 0.4, h: 0.9, central: false }, duration: 5, tween: 1.5 },
    { caption: <>…la <b>diferencia central</b> mira a los dos lados con el mismo costo y casi coincide con la tangente.</>, state: { central: true }, duration: 5 },
    { caption: <>En 2D, f(x, y) es un mapa de alturas: colina naranja, pozo azul.</>, state: { mode: '2d', p: [-0.4, 1.6], field: false, path: false, level: false }, duration: 4.5 },
    { caption: <>El <b>gradiente</b> ∇f = (∂f/∂x, ∂f/∂y): dos derivadas, una por eje. Apunta cuesta arriba.</>, state: { p: [0.1, 1.4] }, duration: 5, tween: 2 },
    { caption: <>En cada punto hay una flecha: el campo de gradientes. Más larga donde es más empinado; cero en la cima y en el fondo del pozo.</>, state: { field: true }, duration: 5.5 },
    { caption: <>Perpendicular al gradiente, f no cambia: es la <b>curva de nivel</b>.</>, state: { level: true, field: false }, duration: 4.5 },
    { caption: <>Seguir el gradiente te lleva a la cima: así optimiza el descenso por gradiente. En un SDF, la normal es ∇f normalizado.</>, state: { level: false, path: true, p: [-1.2, 2.2] }, duration: 6, tween: 2 },
  ],
  comparisons: [
    { id: 'diff', label: 'Cómo estimar', options: [{ label: 'Hacia adelante', state: { mode: '1d', central: false, h: 0.9 } }, { label: 'Central', state: { mode: '1d', central: true, h: 0.9 } }] },
    { id: 'h', label: 'Tamaño de h', options: [{ label: 'h grande', state: { mode: '1d', h: 1.8 } }, { label: 'h chico', state: { mode: '1d', h: 0.05 } }] },
    { id: 'field', label: 'Campo 2D', options: [{ label: 'Un punto', state: { mode: '2d', field: false } }, { label: 'Todo el campo', state: { mode: '2d', field: true } }] },
  ],
  challenges: [
    {
      id: 'flat',
      goal: <>Encontrá un punto donde la <b>pendiente sea 0</b> (la cima de la curva).</>,
      setup: { mode: '1d', x: -0.6, h: 0.05, central: true, tangent: true, deriv: false },
      score: (s) => (s.mode === '1d' ? 1 - Math.min(1, Math.abs(df(s.x)) / 1.7) : 0),
      solved: (s) => s.mode === '1d' && Math.abs(df(s.x)) < 0.03,
      readout: (s) => <>f′(x) = {fmt(df(s.x), 3)}</>,
      hints: ['Buscá donde la tangente verde quede horizontal.', 'Está un poco a la derecha de x = 1.5. Activar f′ ayuda: buscá donde cruza el 0.'],
      solution: { x: Math.round(X_FLAT * 100) / 100 },
    },
    {
      id: 'h',
      goal: <>Con diferencia <b>hacia adelante</b> en x = 0.6, elegí el h <b>más grande</b> posible con error &lt; 0.02.</>,
      setup: { mode: '1d', x: 0.6, h: 1.2, central: false, tangent: true, deriv: false },
      score: (s) => (s.mode !== '1d' || s.central ? 0 : errOf(s) < 0.02 ? Math.min(1, s.h / 0.045) : 1 - Math.min(1, (errOf(s) - 0.02) / 0.5)),
      solved: (s) => s.mode === '1d' && !s.central && Math.abs(s.x - 0.6) < 0.005 && errOf(s) < 0.02 && s.h >= 0.04,
      readout: (s) => <>h = {fmt(s.h, 2)} · error = {fmt(errOf(s), 3)}</>,
      hints: ['El error de la diferencia hacia adelante es más o menos proporcional a h.', 'Con h = 1.2 el error es ~0.4. Probá algo 25 veces más chico.'],
      solution: { h: 0.04 },
    },
    {
      id: 'peak',
      goal: <>En el mapa 2D, llevá el punto a donde el <b>gradiente sea casi 0</b> en la colina (|∇f| &lt; 0.03).</>,
      setup: { mode: '2d', p: [-0.4, 1.6], field: true, path: false, level: false },
      score: (s) => (s.mode === '2d' ? 1 - Math.min(1, Math.hypot(s.p[0] - PEAK[0], s.p[1] - PEAK[1]) / 3) : 0),
      solved: (s) => s.mode === '2d' && glen(s.p) < 0.03 && g(s.p[0], s.p[1]) > 0.5,
      readout: (s) => <>|∇f| = {fmt(glen(s.p), 3)}</>,
      hints: ['Seguí las flechas: todas apuntan cuesta arriba.', 'La cima está cerca de (1.2, 0.6), un poco corrida por el pozo.'],
      solution: { p: PEAK },
    },
  ],
  questions: [
    {
      id: 'what',
      prompt: '¿Qué mide la derivada f′(x)?',
      step: 3,
      options: [
        { id: 'slope', label: 'La pendiente de la tangente a la curva en x', correct: true, why: 'Es el límite de Δf/h cuando h → 0.' },
        { id: 'area', label: 'El área bajo la curva hasta x', why: 'Eso es la integral, la operación inversa.' },
        { id: 'value', label: 'La altura de la curva en x', why: 'Eso es f(x). La derivada es cuánto cambia esa altura.' },
      ],
    },
    {
      id: 'central',
      prompt: 'Con el mismo h, ¿por qué conviene la diferencia central?',
      step: 7,
      options: [
        { id: 'sym', label: 'Al mirar a los dos lados se cancelan errores: con h a la mitad, el error cae a la cuarta parte en vez de a la mitad', correct: true, why: 'Por eso en la demo casi coincide con la tangente aun con h grande.' },
        { id: 'cheap', label: 'Porque evalúa f menos veces', why: 'Evalúa f dos veces, igual que la de adelante.' },
        { id: 'exact', label: 'Porque da la derivada exacta', why: 'Sigue siendo una aproximación; solo que mucho mejor.' },
      ],
    },
    {
      id: 'grad',
      prompt: 'En un mapa de alturas, el gradiente en un punto…',
      step: 10,
      options: [
        { id: 'up', label: 'apunta hacia donde la altura sube más rápido', correct: true, why: 'Y su largo es qué tan empinado es.' },
        { id: 'level', label: 'apunta a lo largo de la curva de nivel', why: 'Es perpendicular a la curva de nivel: a lo largo de ella f no cambia.' },
        { id: 'peak', label: 'apunta siempre a la cima más alta', why: 'Apunta cuesta arriba localmente; puede llevarte a una cima que no es la más alta.' },
      ],
    },
    {
      id: 'sdf',
      prompt: '¿Cómo se calcula la normal de una superficie definida por un SDF?',
      step: 12,
      options: [
        { id: 'grad', label: 'Normalizando el gradiente del SDF en ese punto', correct: true, why: 'El gradiente es perpendicular a la superficie (la curva de nivel 0).' },
        { id: 'pos', label: 'Normalizando la posición del punto', why: 'Solo funciona para una esfera centrada en el origen.' },
        { id: 'cross', label: 'Con el producto cruz de x e y', why: 'x × y es siempre z: no depende de la superficie.' },
      ],
    },
  ],
  video: { title: 'The paradox of the derivative', source: '3Blue1Brown — Essence of calculus', url: 'https://www.youtube.com/watch?v=9vKqVkMQHKk', youtubeId: '9vKqVkMQHKk' },
  links: [{ label: 'Inigo Quilez — normales de SDF por gradiente', url: 'https://iquilezles.org/articles/normalsSDF/' }],
})
