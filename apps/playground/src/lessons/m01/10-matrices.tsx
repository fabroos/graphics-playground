'use client'
import type { ReactNode } from 'react'
import { Arrow, Dot, Handle, Plot2D, Polygon, Segment, Text } from '@/components/viz/plot2d'
import { Big, Eq, PanelSection, V } from '@/components/viz/controls'
import { C, fmt, fp } from '@/components/viz/colors'
import { Mini } from '@/components/viz/mini'
import { defineLesson, type DemoProps } from '../types'

/** Una matriz 2×2 = dónde caen î y ĵ. */
type S = { i: number[]; j: number[]; v: number[]; showV: boolean; det: boolean; grid: boolean }
const initial: S = { i: [1, 0], j: [0, 1], v: [1.5, 1], showV: false, det: false, grid: true }

const apply = (s: S, p: number[]) => [s.i[0] * p[0] + s.j[0] * p[1], s.i[1] * p[0] + s.j[1] * p[1]]
const detOf = (s: S) => s.i[0] * s.j[1] - s.i[1] * s.j[0]

function Demo({ state: s, set, challenge }: DemoProps<S>) {
  const lines: ReactNode[] = []
  const N = 6
  if (s.grid)
    for (let k = -N; k <= N; k++) {
      lines.push(<Segment key={`a${k}`} a={apply(s, [k, -N])} b={apply(s, [k, N])} color={k === 0 ? '#7aa2f7' : '#c9d6fa'} width={k === 0 ? 1.75 : 1.1} />)
      lines.push(<Segment key={`b${k}`} a={apply(s, [-N, k])} b={apply(s, [N, k])} color={k === 0 ? '#7aa2f7' : '#c9d6fa'} width={k === 0 ? 1.75 : 1.1} />)
    }
  const d = detOf(s)
  const ghost = challenge?.target as { i: number[]; j: number[] } | undefined
  const vt = apply(s, s.v)
  return (
    <Plot2D view={{ x: [-4.5, 4.5], y: [-3, 3] }} width={720} height={480} ariaLabel="Una matriz como transformación del plano">
      {lines}
      {ghost && (
        <>
          <Polygon points={[[0, 0], ghost.i, [ghost.i[0] + ghost.j[0], ghost.i[1] + ghost.j[1]], ghost.j]} fill="rgba(217,130,43,0.14)" stroke={C.d} dashed width={1.5} />
          <Arrow to={ghost.i} color={C.d} opacity={0.5} width={2} />
          <Arrow to={ghost.j} color={C.d} opacity={0.5} width={2} />
        </>
      )}
      {s.det && (
        <>
          <Polygon points={[[0, 0], s.i, [s.i[0] + s.j[0], s.i[1] + s.j[1]], s.j]} fill={d >= 0 ? 'rgba(47,158,107,0.18)' : 'rgba(229,72,77,0.16)'} stroke={d >= 0 ? C.r : C.a} width={1.5} />
          <Text at={[(s.i[0] + s.j[0]) / 2, (s.i[1] + s.j[1]) / 2]} anchor="middle" color={d >= 0 ? C.r : C.a} weight={700}>det = {fmt(d)}</Text>
        </>
      )}
      {s.showV && (
        <>
          <Arrow to={[s.i[0] * s.v[0], s.i[1] * s.v[0]]} color={C.a} dashed width={2} opacity={0.6} />
          <Arrow from={[s.i[0] * s.v[0], s.i[1] * s.v[0]]} to={vt} color={C.r} dashed width={2} opacity={0.6} />
          <Arrow to={vt} color={C.d} label={`M·v`} />
        </>
      )}
      <Arrow to={s.i} color={C.a} label="î" />
      <Arrow to={s.j} color={C.r} label="ĵ" />
      <Dot at={[0, 0]} r={3.5} />
      <Handle at={s.i} color={C.a} snap={0.05} onChange={(p) => set({ i: p })} />
      <Handle at={s.j} color={C.r} snap={0.05} onChange={(p) => set({ j: p })} />
    </Plot2D>
  )
}

function Panel({ state: s }: DemoProps<S>) {
  const vt = apply(s, s.v)
  return (
    <div className="space-y-4">
      <PanelSection title="La matriz">
        <div className="flex items-center gap-3 font-mono text-[20px] font-semibold tabular-nums">
          <span className="text-3xl font-light text-zinc-300">[</span>
          <div className="grid grid-cols-2 gap-x-5 gap-y-1">
            <V c={C.a}>{fmt(s.i[0])}</V>
            <V c={C.r}>{fmt(s.j[0])}</V>
            <V c={C.a}>{fmt(s.i[1])}</V>
            <V c={C.r}>{fmt(s.j[1])}</V>
          </div>
          <span className="text-3xl font-light text-zinc-300">]</span>
        </div>
        <p className="text-[12.5px] leading-snug text-zinc-600">
          Columna 1 = dónde cae <V c={C.a}>î</V>. Columna 2 = dónde cae <V c={C.r}>ĵ</V>.
        </p>
      </PanelSection>
      <PanelSection title="Transformar v = (1.5, 1)">
        <Eq>
          M·v = {fmt(s.v[0], 1)}·<V c={C.a}>î</V> + {fmt(s.v[1], 1)}·<V c={C.r}>ĵ</V>
        </Eq>
        <Eq>
          = ({fmt(vt[0])}, {fmt(vt[1])})
        </Eq>
      </PanelSection>
      <PanelSection title="Determinante">
        <Big c={detOf(s) >= 0 ? C.r : C.a}>{fmt(detOf(s))}</Big>
        <Eq className="text-[12.5px]">
          {fp(s.i[0])}·{fp(s.j[1])} − {fp(s.j[0])}·{fp(s.i[1])}
        </Eq>
        <p className="text-[12.5px] leading-snug text-zinc-600">{Math.abs(detOf(s)) < 0.02 ? 'El plano se aplastó a una línea: no hay vuelta atrás (sin inversa).' : detOf(s) < 0 ? 'Negativo: el plano quedó espejado (como dar vuelta una hoja).' : 'Cuánto se agranda el área de cualquier figura.'}</p>
      </PanelSection>
    </div>
  )
}

const PRESETS = {
  id: { i: [1, 0], j: [0, 1] },
  rot: { i: [Math.SQRT1_2, Math.SQRT1_2], j: [-Math.SQRT1_2, Math.SQRT1_2] },
  scale: { i: [2, 0], j: [0, 2] },
  shear: { i: [1, 0], j: [1, 1] },
  mirror: { i: [-1, 0], j: [0, 1] },
}

const close = (a: number[], b: number[], tol = 0.08) => Math.hypot(a[0] - b[0], a[1] - b[1]) < tol

const gridOpt = (i: number[], j: number[]) => (
  <Mini view={2.6}>
    {[-2, -1, 0, 1, 2].map((k) => (
      <g key={k}>
        <line x1={i[0] * k - j[0] * 2} y1={i[1] * k - j[1] * 2} x2={i[0] * k + j[0] * 2} y2={i[1] * k + j[1] * 2} stroke="#b9c7f3" strokeWidth={0.06} />
        <line x1={j[0] * k - i[0] * 2} y1={j[1] * k - i[1] * 2} x2={j[0] * k + i[0] * 2} y2={j[1] * k + i[1] * 2} stroke="#b9c7f3" strokeWidth={0.06} />
      </g>
    ))}
    <line x1={0} y1={0} x2={i[0]} y2={i[1]} stroke={C.a} strokeWidth={0.14} />
    <line x1={0} y1={0} x2={j[0]} y2={j[1]} stroke={C.r} strokeWidth={0.14} />
  </Mini>
)

export default defineLesson<S>({
  id: 'm01.10',
  module: 'm01',
  slug: 'matrices-como-transformaciones',
  number: '01.10',
  title: 'Matrices como transformaciones',
  intro: (
    <>
      Una matriz no es una tabla de números: es una <b>receta para deformar el espacio</b>. Sus columnas dicen dónde terminan los ejes î y ĵ; todo lo demás los sigue.
    </>
  ),
  initial,
  Demo,
  Panel,
  steps: [
    { caption: <>La grilla y los dos vectores base: <b>î = (1, 0)</b> y <b>ĵ = (0, 1)</b>. Es la matriz identidad.</>, state: { ...initial }, duration: 4 },
    { caption: <>Cualquier punto es "x veces î más y veces ĵ". v = (1.5, 1) = 1.5·î + 1·ĵ.</>, state: { showV: true }, duration: 5 },
    { caption: <>Si movemos î y ĵ, la grilla entera los sigue. Esto es una <b>rotación de 45°</b>…</>, state: PRESETS.rot, duration: 5, tween: 2 },
    { caption: <>…y v sigue siendo 1.5·î + 1·ĵ, pero con los nuevos î y ĵ. Las columnas de la matriz son exactamente î y ĵ.</>, state: {}, duration: 5 },
    { caption: <><b>Escalar</b>: î y ĵ el doble de largos.</>, state: PRESETS.scale, duration: 4, tween: 2 },
    { caption: <><b>Cizalla</b>: ĵ se inclina y la grilla se tuerce, pero las líneas siguen rectas y paralelas: eso es una transformación lineal.</>, state: PRESETS.shear, duration: 5, tween: 2 },
    { caption: <>El <b>determinante</b> es cuánto cambia el área: el cuadradito de 1×1 ahora mide det.</>, state: { det: true, showV: false, i: [1.5, 0.3], j: [0.4, 1.2] }, duration: 5.5, tween: 2 },
    { caption: <>Si î y ĵ se cruzan, det &lt; 0: el plano quedó <b>espejado</b>.</>, state: { i: [-1, 0.4], j: [0.3, 1.2] }, duration: 5, tween: 2.5 },
    { caption: <>Si quedan alineados, det = 0: todo se aplasta en una línea y no se puede deshacer (no hay inversa).</>, state: { i: [1.2, 0.6], j: [-0.8, -0.4] }, duration: 5.5, tween: 2.5 },
  ],
  comparisons: [
    {
      id: 'preset',
      label: 'Probá',
      options: [
        { label: 'Identidad', state: PRESETS.id },
        { label: 'Rotar 45°', state: PRESETS.rot },
        { label: 'Escala 2×', state: PRESETS.scale },
        { label: 'Cizalla', state: PRESETS.shear },
        { label: 'Espejo', state: PRESETS.mirror },
      ],
    },
    { id: 'det', label: 'Área', options: [{ label: 'Oculta', state: { det: false } }, { label: 'Ver determinante', state: { det: true } }] },
  ],
  challenges: [
    {
      id: 'rot-scale',
      goal: <>Armá la matriz que <b>rota 45° y escala 2×</b>: hacé coincidir î y ĵ con el fantasma naranja.</>,
      setup: { ...PRESETS.id, det: false, showV: false },
      target: { i: [Math.SQRT2, Math.SQRT2], j: [-Math.SQRT2, Math.SQRT2] },
      score: (s) => 1 - Math.min(1, (Math.hypot(s.i[0] - Math.SQRT2, s.i[1] - Math.SQRT2) + Math.hypot(s.j[0] + Math.SQRT2, s.j[1] - Math.SQRT2)) / 4),
      solved: (s) => close(s.i, [Math.SQRT2, Math.SQRT2]) && close(s.j, [-Math.SQRT2, Math.SQRT2]),
      readout: (s) => <>î = ({fmt(s.i[0])}, {fmt(s.i[1])}) · ĵ = ({fmt(s.j[0])}, {fmt(s.j[1])})</>,
      hints: ['La primera columna es î rotado 45° y estirado al doble.', 'î = 2·(cos 45°, sin 45°) ≈ (1.41, 1.41). ĵ es î rotado 90° más.'],
      solution: { i: [Math.SQRT2, Math.SQRT2], j: [-Math.SQRT2, Math.SQRT2] },
    },
    {
      id: 'mirror',
      goal: <>Hacé una transformación que <b>espeje</b> (det &lt; 0) pero <b>conserve el área</b> (|det| = 1 ± 0.03).</>,
      setup: { i: [1.2, 0.2], j: [0.3, 1.1], det: true },
      score: (s) => (detOf(s) < 0 ? 0.4 : 0) + 0.6 * (1 - Math.min(1, Math.abs(Math.abs(detOf(s)) - 1))),
      solved: (s) => detOf(s) < 0 && Math.abs(Math.abs(detOf(s)) - 1) <= 0.03,
      readout: (s) => <>det = {fmt(detOf(s), 3)}</>,
      hints: ['Det negativo: î y ĵ tienen que "cruzarse" (ĵ queda a la derecha de î).', 'El espejo más simple: î = (−1, 0), ĵ = (0, 1).'],
      solution: PRESETS.mirror,
    },
    {
      id: 'collapse',
      goal: <>Aplastá todo el plano a una línea (<b>det = 0</b>) sin que î ni ĵ midan menos de 0.5.</>,
      setup: { i: [1, 0.2], j: [-0.2, 1], det: true },
      score: (s) => 1 - Math.min(1, Math.abs(detOf(s))),
      solved: (s) => Math.abs(detOf(s)) < 0.02 && Math.hypot(s.i[0], s.i[1]) >= 0.5 && Math.hypot(s.j[0], s.j[1]) >= 0.5,
      readout: (s) => <>det = {fmt(detOf(s), 3)}</>,
      hints: ['El área es cero cuando î y ĵ apuntan sobre la misma recta.', 'Por ejemplo î = (1, 0.5), ĵ = (2, 1).'],
      solution: { i: [1, 0.5], j: [2, 1] },
    },
  ],
  questions: [
    {
      id: 'cols',
      prompt: '¿Qué te dice la primera columna de una matriz 2×2?',
      step: 3,
      options: [
        { id: 'i', label: 'Dónde termina î = (1, 0) después de transformar', correct: true, why: 'M·(1, 0) devuelve exactamente la primera columna.' },
        { id: 'x', label: 'Cuánto se mueve todo en x', why: 'Eso sería una traslación (mover todo sin girar ni estirar), que una 2×2 no puede hacer.' },
        { id: 'row', label: 'La fila de arriba', why: 'Columna y fila son cosas distintas: la columna es vertical.' },
      ],
    },
    {
      id: 'rot90',
      prompt: '¿Cuál de estas grillas es una rotación de 90° (antihoraria)?',
      visual: true,
      step: 2,
      options: [
        { id: 'r90', label: gridOpt([0, 1], [-1, 0]), correct: true, why: 'î va a (0, 1) y ĵ a (−1, 0): todo giró un cuarto de vuelta.' },
        { id: 'shear', label: gridOpt([1, 0], [1, 1]), why: 'Esa es una cizalla: î no se movió.' },
        { id: 'mirror', label: gridOpt([-1, 0], [0, 1]), why: 'Ese es un espejo horizontal (det = −1).' },
        { id: 'scale', label: gridOpt([1.6, 0], [0, 0.8]), why: 'Escala distinta en cada eje, sin rotar.' },
      ],
    },
    {
      id: 'det0',
      prompt: 'Si det(M) = 0, ¿qué pasa?',
      step: 8,
      options: [
        { id: 'flat', label: 'El plano se aplasta a una línea (o un punto) y M no tiene inversa', correct: true, why: 'Se pierde una dimensión: no hay forma de saber de dónde vino cada punto.' },
        { id: 'id', label: 'M es la identidad', why: 'La identidad tiene det = 1.' },
        { id: 'rot', label: 'M es una rotación', why: 'Las rotaciones conservan el área: det = 1.' },
      ],
    },
  ],
  video: { title: 'Linear transformations and matrices', source: '3Blue1Brown · Essence of linear algebra, cap. 3', url: 'https://www.youtube.com/watch?v=kYB8IZa5AuE', youtubeId: 'kYB8IZa5AuE' },
  links: [
    { label: '3Blue1Brown — The determinant (cap. 6)', url: 'https://www.youtube.com/watch?v=Ip3X9LOh2dk' },
    { label: '3Blue1Brown — Inverse matrices (cap. 7)', url: 'https://www.youtube.com/watch?v=uQhTuRlWMxw' },
  ],
})

