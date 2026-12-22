'use client'
import { vec2 } from '@pg/math'
import { Arc, Arrow, Dot, Handle, InfiniteLine, Plot2D, Polygon, RightAngle, Segment, TargetRing, Text } from '@/components/viz/plot2d'
import { Big, Eq, PanelSection, V } from '@/components/viz/controls'
import { C, fmt, fmtDeg } from '@/components/viz/colors'
import { Mini, MiniArrow } from '@/components/viz/mini'
import { defineLesson, type DemoProps } from '../types'

type S = {
  a: number[]
  b: number[]
  proj: boolean
  unit: boolean
  half: boolean
}

const initial: S = { a: [3, 1], b: [1, 2.5], proj: false, unit: false, half: false }

/** Si `unit`, la demo muestra (y calcula con) los vectores normalizados. */
const eff = (s: S) => (s.unit ? { a: vec2.normalize([0, 0], s.a), b: vec2.normalize([0, 0], s.b) } : { a: s.a, b: s.b })
const dotOf = (s: S) => {
  const { a, b } = eff(s)
  return vec2.dot(a, b)
}
const cosOf = (s: S) => {
  const la = vec2.length(s.a), lb = vec2.length(s.b)
  return la > 1e-6 && lb > 1e-6 ? vec2.dot(s.a, s.b) / (la * lb) : 0
}

function Demo({ state: s, set, challenge }: DemoProps<S>) {
  const { a, b } = eff(s)
  const P = vec2.project([0, 0], a, b)
  const d = vec2.dot(a, b)
  const angA = Math.atan2(a[1], a[0]), angB = Math.atan2(b[1], b[0])
  let sweep = angA - angB
  while (sweep > Math.PI) sweep -= 2 * Math.PI
  while (sweep < -Math.PI) sweep += 2 * Math.PI
  const bn = vec2.normalize([0, 0], b)
  const perp = [-bn[1], bn[0]]
  const big = 20
  const marker = challenge?.target?.shadow as number | undefined
  return (
    <Plot2D view={{ x: [-4.5, 4.5], y: [-3, 3] }} width={720} height={480} ariaLabel="Producto punto entre a y b">
      {s.half && (
        <>
          <Polygon points={[[perp[0] * big, perp[1] * big], [perp[0] * big + bn[0] * big, perp[1] * big + bn[1] * big], [-perp[0] * big + bn[0] * big, -perp[1] * big + bn[1] * big], [-perp[0] * big, -perp[1] * big]]} fill={C.r} stroke="none" opacity={0.07} />
          <InfiniteLine p={[0, 0]} d={perp} color={C.r} />
          <Text at={[bn[0] * 2.6 + perp[0] * 1.8, bn[1] * 2.6 + perp[1] * 1.8]} color={C.r} anchor="middle">a·b &gt; 0</Text>
          <Text at={[-bn[0] * 2.6 + perp[0] * 1.8, -bn[1] * 2.6 + perp[1] * 1.8]} color={C.muted} anchor="middle">a·b &lt; 0</Text>
        </>
      )}
      {(s.proj || marker !== undefined) && <InfiniteLine p={[0, 0]} d={b} color={C.faint} dashed={false} width={1} />}
      {s.unit && <Arc r={1} start={0} end={Math.PI * 2 - 1e-3} color={C.muted} width={1} />}
      <Arc r={0.6} start={angB} end={angB + sweep} color={C.ink} fill="rgba(24,24,27,0.05)" label={fmtDeg(Math.abs(sweep))} labelR={0.95} />
      {marker !== undefined && <TargetRing at={[bn[0] * marker, bn[1] * marker]} r={0.22} />}
      <Arrow to={b} color={C.b} label="b" />
      <Arrow to={a} color={C.a} label="a" />
      {s.proj && (
        <>
          <Segment a={a} b={P} color={C.muted} dashed width={1.5} />
          {vec2.length(P) > 0.2 && Math.abs(vec2.cross(a, b)) > 0.05 && <RightAngle at={P} u={[a[0] - P[0], a[1] - P[1]]} v={vec2.scale([0, 0], P, -1)} size={0.18} color={C.muted} />}
          <Arrow to={P} color={C.r} width={6} />
          <Text at={P} color={C.r} dx={8} dy={20}>sombra = {fmt(d / (vec2.length(b) || 1))}</Text>
        </>
      )}
      <Dot at={[0, 0]} r={3.5} />
      {!s.unit && (
        <>
          <Handle at={s.b} color={C.b} snap={0.05} onChange={(p) => set({ b: p })} />
          <Handle at={s.a} color={C.a} snap={0.05} onChange={(p) => set({ a: p })} />
        </>
      )}
      {s.unit && (
        <>
          {/* normalizados: arrastrar solo cambia la dirección, el largo guardado se conserva */}
          <Handle at={b} color={C.b} onChange={(p) => set({ b: Array.from(vec2.scale([0, 0], vec2.normalize([0, 0], p), vec2.length(s.b))) })} />
          <Handle at={a} color={C.a} onChange={(p) => set({ a: Array.from(vec2.scale([0, 0], vec2.normalize([0, 0], p), vec2.length(s.a))) })} />
        </>
      )}
    </Plot2D>
  )
}

function Panel({ state: s }: DemoProps<S>) {
  const { a, b } = eff(s)
  const d = vec2.dot(a, b)
  const c = cosOf(s)
  const verdict = Math.abs(c) < 0.03 ? 'perpendiculares' : c > 0 ? 'apuntan para el mismo lado' : 'apuntan para lados opuestos'
  return (
    <div className="space-y-4">
      <PanelSection title="Producto punto">
        <Big c={Math.abs(c) < 0.03 ? C.ink : d > 0 ? C.r : C.a}>a · b = {fmt(d)}</Big>
        <p className="text-[13px] text-zinc-600">a y b {verdict}.</p>
      </PanelSection>
      <PanelSection title="Componente a componente">
        <Eq>
          <V c={C.a}>{fmt(a[0])}</V>·<V c={C.b}>{fmt(b[0])}</V> + <V c={C.a}>{fmt(a[1])}</V>·<V c={C.b}>{fmt(b[1])}</V> = {fmt(d)}
        </Eq>
      </PanelSection>
      <PanelSection title="Geométrico">
        <Eq>
          |<V c={C.a}>a</V>| |<V c={C.b}>b</V>| cos θ = {fmt(vec2.length(a))} · {fmt(vec2.length(b))} · {fmt(c)}
        </Eq>
        <Eq className="text-zinc-500">θ = {fmtDeg(Math.acos(Math.max(-1, Math.min(1, c))))}</Eq>
      </PanelSection>
    </div>
  )
}

const pair = (a: [number, number], b: [number, number]) => (
  <Mini view={3}>
    <MiniArrow to={b} color={C.b} />
    <MiniArrow to={a} color={C.a} />
  </Mini>
)

export default defineLesson<S>({
  id: 'm01.03',
  module: 'm01',
  slug: 'producto-punto',
  number: '01.03',
  title: 'Producto punto',
  intro: (
    <>
      Dos vectores entran, <b>un número</b> sale: cuánto apunta uno en la dirección del otro. Es la operación más usada en gráficos: decide la luz de cada píxel, si un enemigo te ve y de qué lado de un plano estás.
    </>
  ),
  initial,
  Demo,
  Panel,
  steps: [
    { caption: <>Dos vectores, <b>a</b> y <b>b</b>, salen del origen. El producto punto los reduce a un solo número.</>, state: { a: [3, 1], b: [1, 2.5], proj: false, unit: false, half: false }, duration: 4 },
    { caption: <>La receta: multiplicá componente a componente y sumá. <code>a·b = ax·bx + ay·by</code>. Mirá el panel.</>, state: {}, duration: 4.5 },
    { caption: <>Lo que significa: la <b>sombra</b> de a sobre la recta de b, multiplicada por el largo de b.</>, state: { proj: true }, duration: 5 },
    { caption: <>Si a gira hacia b, la sombra crece. Alineados, el punto es máximo: <code>|a|·|b|</code>.</>, state: { a: [1.3, 3.1] }, duration: 4.5, tween: 2 },
    { caption: <>A 90° la sombra desaparece: <b>a·b = 0</b>. Así se detecta que dos vectores son perpendiculares.</>, state: { a: [2.6, -1.04] }, duration: 5, tween: 2 },
    { caption: <>Pasados los 90°, la sombra apunta al revés y el número se vuelve <b>negativo</b>.</>, state: { a: [-1.6, -2.2] }, duration: 4.5, tween: 2 },
    { caption: <>Con vectores <b>unitarios</b>, a·b es directamente cos θ: un "qué tan parecidos" entre −1 y 1.</>, state: { unit: true, a: [2.5, 1.5], b: [1, 2.5] }, duration: 5 },
    { caption: <>El signo parte el plano en dos: todo lo que queda del lado de b da positivo. Así un shader sabe si una cara mira a la luz.</>, state: { half: true, proj: false }, duration: 5.5 },
  ],
  comparisons: [
    { id: 'unit', label: 'Vectores', options: [{ label: 'Con su largo', state: { unit: false } }, { label: 'Normalizados', state: { unit: true }, note: 'Ahora a·b = cos θ: el largo ya no influye, solo el ángulo.' }] },
    { id: 'half', label: 'Ver el signo', options: [{ label: 'Oculto', state: { half: false } }, { label: 'Zona a·b > 0', state: { half: true }, note: 'La recta punteada es perpendicular a b: ahí a·b = 0.' }] },
    { id: 'proj', label: 'Proyección', options: [{ label: 'Oculta', state: { proj: false } }, { label: 'Mostrar sombra', state: { proj: true } }] },
  ],
  challenges: [
    {
      id: 'perpendicular',
      goal: <>Mové <b>a</b> hasta que <b>a · b = 0</b>.</>,
      setup: { a: [2.5, 1.5], b: [1.5, 1], proj: true },
      score: (s) => 1 - Math.min(1, Math.abs(cosOf(s))),
      solved: (s) => Math.abs(cosOf(s)) < 0.03 && vec2.length(s.a) > 0.5,
      readout: (s) => <>a · b = {fmt(dotOf(s))}</>,
      hints: ['El producto punto es cero cuando la sombra de a sobre b desaparece.', 'Buscá que a y b formen un ángulo recto (90°).', 'Probá con a = (−by, bx): es b rotado 90°.'],
      solution: { a: [-1, 1.5] },
    },
    {
      id: 'six',
      goal: <>Dejá b quieto y hacé que <b>a · b valga 6</b> (±0.15).</>,
      setup: { a: [0.5, 2], b: [2, 1], proj: true },
      score: (s) => 1 - Math.min(1, Math.abs(dotOf(s) - 6) / 6),
      solved: (s) => Math.abs(dotOf(s) - 6) <= 0.15 && vec2.equals(s.b, [2, 1], 0.06),
      readout: (s) => <>a · b = {fmt(dotOf(s))} (objetivo: 6.00)</>,
      hints: ['|b| ≈ 2.24. Necesitás que la sombra de a mida 6 / 2.24 ≈ 2.68.', 'Cualquier punto sobre una recta perpendicular a b sirve: todos tienen la misma sombra.'],
      solution: { a: [2.4, 1.2] },
    },
    {
      id: 'shadow',
      goal: <>Hacé que la sombra de a sobre b caiga justo en el <b>marcador naranja</b>.</>,
      setup: { a: [-1, 2], b: [3, 1], proj: true },
      target: { shadow: 2.2 },
      score: (s) => {
        const sh = vec2.dot(s.a, s.b) / (vec2.length(s.b) || 1)
        return 1 - Math.min(1, Math.abs(sh - 2.2) / 2.2)
      },
      solved: (s) => Math.abs(vec2.dot(s.a, s.b) / (vec2.length(s.b) || 1) - 2.2) < 0.08 && vec2.equals(s.b, [3, 1], 0.06),
      readout: (s) => <>sombra = a·b / |b| = {fmt(vec2.dot(s.a, s.b) / (vec2.length(s.b) || 1))}</>,
      hints: ['La sombra no depende de qué tan "arriba" esté a, solo de su componente a lo largo de b.', 'Arrastrá a en línea recta paralela a b hasta que la flecha verde termine en el marcador.'],
      solution: { a: [1.45, 2.06] },
    },
  ],
  questions: [
    {
      id: 'sign',
      prompt: 'Si a · b es negativo, ¿cómo es el ángulo entre a y b?',
      step: 5,
      options: [
        { id: 'lt', label: 'Menor que 90°', why: 'Con menos de 90° la sombra cae del lado de b y el producto es positivo.' },
        { id: 'eq', label: 'Exactamente 90°', why: 'A 90° la sombra mide cero, así que a · b = 0, no negativo.' },
        { id: 'gt', label: 'Mayor que 90°', correct: true, why: 'Exacto: la sombra apunta en contra de b, cos θ < 0.' },
        { id: 'len', label: 'Depende de los largos', why: 'Los largos escalan el número, pero nunca le cambian el signo: eso lo decide cos θ.' },
      ],
    },
    {
      id: 'which-zero',
      prompt: '¿En cuál de estos casos a · b = 0?',
      visual: true,
      step: 4,
      options: [
        { id: 'same', label: pair([2, 1], [1.2, 0.6]), why: 'Apuntan igual: el producto es máximo (positivo), no cero.' },
        { id: 'perp', label: pair([2, 1], [-0.8, 1.6]), correct: true, why: 'Forman 90°: la sombra de uno sobre el otro desaparece.' },
        { id: 'opp', label: pair([2, 1], [-1.6, -0.8]), why: 'Opuestos: a · b es lo más negativo posible.' },
        { id: 'acute', label: pair([2, 1], [0.5, 2]), why: 'Forman menos de 90°: hay sombra, a · b > 0.' },
      ],
    },
    {
      id: 'unit-one',
      prompt: 'a y b miden 1 y a · b = 1. ¿Cómo están ubicados?',
      step: 6,
      options: [
        { id: 'same', label: 'Apuntan exactamente igual', correct: true, why: 'Con unitarios a·b = cos θ, y cos θ = 1 solo si θ = 0°.' },
        { id: 'perp', label: 'Son perpendiculares', why: 'Perpendiculares darían 0.' },
        { id: 'opp', label: 'Apuntan en direcciones opuestas', why: 'Opuestos darían −1.' },
        { id: 'double', label: 'Uno es el doble del otro', why: 'Los dos miden 1 por enunciado; con unitarios solo importa el ángulo.' },
      ],
    },
    {
      id: 'live',
      prompt: 'En la demo, mové a hasta que el panel diga a · b = 0. ¿Qué ángulo marca el arco?',
      step: 4,
      options: [
        { id: '0', label: '0°', why: 'A 0° están alineados y el producto es máximo.' },
        { id: '45', label: '45°', why: 'A 45° cos θ ≈ 0.71: todavía hay sombra.' },
        { id: '90', label: '90°', correct: true, why: 'cos 90° = 0, así que a · b = 0 sin importar los largos.' },
        { id: '180', label: '180°', why: 'A 180° están opuestos: a · b = −|a||b|.' },
      ],
    },
  ],
  video: { title: 'Dot products and duality', source: '3Blue1Brown · Essence of linear algebra', url: 'https://www.youtube.com/watch?v=LyGKycYT2v0', youtubeId: 'LyGKycYT2v0' },
  links: [
    { label: '3Blue1Brown — Dot products (lección escrita)', url: 'https://www.3blue1brown.com/lessons/dot-products' },
    { label: 'Scratchapixel — Math operations on points and vectors', url: 'https://www.scratchapixel.com/lessons/mathematics-physics-for-computer-graphics/geometry/math-operations-on-points-and-vectors.html' },
  ],
})
