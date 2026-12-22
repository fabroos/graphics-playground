'use client'
import type { ReactNode } from 'react'
import { mat3, vec2 } from '@pg/math'
import { Arrow, Dot, Handle, Plot2D, Segment, TargetRing, Text } from '@/components/viz/plot2d'
import { Big, Eq, PanelSection, Slider, V } from '@/components/viz/controls'
import { C, fmt } from '@/components/viz/colors'
import { defineLesson, type DemoProps } from '../types'

/**
 * Un "frame" (sistema de coordenadas) = origen o + ejes u, v.
 * El mismo punto P tiene coordenadas de mundo y coordenadas locales del frame.
 */
type S = { o: number[]; ang: number; su: number; sv: number; P: number[]; frame: boolean; local: boolean; dots: boolean; morph: number }
const initial: S = { o: [-1, -0.5], ang: 30, su: 1, sv: 1, P: [1.5, 1.6], frame: true, local: true, dots: false, morph: 0 }

const rad = (d: number) => (d * Math.PI) / 180
function frameOf(s: S) {
  const u = [Math.cos(rad(s.ang)) * s.su, Math.sin(rad(s.ang)) * s.su]
  const v = [-Math.sin(rad(s.ang)) * s.sv, Math.cos(rad(s.ang)) * s.sv]
  const M = mat3.fromBasis2D(mat3.create(), u, v, s.o) // local → mundo
  const inv = mat3.invert(mat3.create(), M) ?? mat3.create() // mundo → local
  return { u, v, M, inv }
}
export const localOf = (s: S) => Array.from(mat3.transformPoint2([0, 0], frameOf(s).inv, s.P))

/** Interpola entre la identidad y la inversa del frame: "mirar el mundo desde el frame". */
function viewMatrix(s: S) {
  const { inv } = frameOf(s)
  const id = mat3.create()
  return Array.from({ length: 9 }, (_, i) => id[i] + (inv[i] - id[i]) * s.morph)
}

function Demo({ state: s, set, challenge }: DemoProps<S>) {
  const { u, v, M } = frameOf(s)
  const V = viewMatrix(s)
  const w = (p: number[]) => Array.from(mat3.transformPoint2([0, 0], V, p))
  const L = localOf(s)
  const lines: ReactNode[] = []
  const N = 7
  // grilla del mundo (gris) y del frame (naranja), ambas vistas a través de V
  for (let k = -N; k <= N; k++) {
    lines.push(<Segment key={`wx${k}`} a={w([k, -N])} b={w([k, N])} color={k === 0 ? '#c4c4cc' : '#ececef'} width={1} />)
    lines.push(<Segment key={`wy${k}`} a={w([-N, k])} b={w([N, k])} color={k === 0 ? '#c4c4cc' : '#ececef'} width={1} />)
  }
  if (s.frame)
    for (let k = -N; k <= N; k++) {
      const a1 = mat3.transformPoint2([0, 0], M, [k, -N]), b1 = mat3.transformPoint2([0, 0], M, [k, N])
      const a2 = mat3.transformPoint2([0, 0], M, [-N, k]), b2 = mat3.transformPoint2([0, 0], M, [N, k])
      lines.push(<Segment key={`fx${k}`} a={w(Array.from(a1))} b={w(Array.from(b1))} color="#f4c99c" width={k === 0 ? 1.5 : 1} opacity={0.8} />)
      lines.push(<Segment key={`fy${k}`} a={w(Array.from(a2))} b={w(Array.from(b2))} color="#f4c99c" width={k === 0 ? 1.5 : 1} opacity={0.8} />)
    }
  const o = w(s.o)
  const ou = w(vec2.add([0, 0], s.o, u))
  const ov = w(vec2.add([0, 0], s.o, v))
  const P = w(s.P)
  const goal = challenge?.target as { local?: number[] } | undefined
  const goalWorld = goal?.local ? w(Array.from(mat3.transformPoint2([0, 0], M, goal.local))) : null
  const editable = s.morph < 0.01
  return (
    <Plot2D view={{ x: [-4.5, 4.5], y: [-3, 3] }} width={720} height={480} grid={false} axes={false} ariaLabel="Cambio de base">
      {lines}
      {goalWorld && <TargetRing at={goalWorld} r={0.22} />}
      {s.frame && s.local && (
        <>
          <Segment a={o} b={w(Array.from(mat3.transformPoint2([0, 0], M, [L[0], 0])))} color={C.a} width={4} opacity={0.5} />
          <Segment a={w(Array.from(mat3.transformPoint2([0, 0], M, [L[0], 0])))} b={P} color={C.r} width={4} opacity={0.5} />
        </>
      )}
      {s.dots && (
        <>
          <Segment a={o} b={P} color={C.muted} dashed width={1.25} />
        </>
      )}
      {s.frame && (
        <>
          <Arrow from={o} to={ou} color={C.a} label="u" />
          <Arrow from={o} to={ov} color={C.r} label="v" />
          <Dot at={o} color={C.d} r={5} label="o" labelOffset={[-18, 18]} />
        </>
      )}
      <Dot at={P} r={7} color={C.b} />
      <Text at={P} dx={12} dy={-12} color={C.b} weight={700}>P</Text>
      <Text at={P} dx={12} dy={6} color={C.muted} size={11.5}>mundo ({fmt(s.P[0], 1)}, {fmt(s.P[1], 1)})</Text>
      {s.frame && <Text at={P} dx={12} dy={22} color={C.d} size={11.5}>frame ({fmt(L[0], 1)}, {fmt(L[1], 1)})</Text>}
      {editable && <Handle at={s.P} color={C.b} snap={0.05} onChange={(p) => set({ P: p })} />}
      {editable && s.frame && <Handle at={s.o} color={C.d} snap={0.05} onChange={(p) => set({ o: p })} />}
      {s.morph > 0.01 && <Text at={[0, 2.7]} anchor="middle" color={C.d} weight={600} mono={false}>Vista desde el frame: ahora u y v son los ejes</Text>}
    </Plot2D>
  )
}

function Panel({ state: s, set }: DemoProps<S>) {
  const { u, v } = frameOf(s)
  const L = localOf(s)
  const d = vec2.sub([0, 0], s.P, s.o)
  const ortho = Math.abs(s.su - 1) < 1e-3 && Math.abs(s.sv - 1) < 1e-3
  return (
    <div className="space-y-4">
      <PanelSection title="P en coordenadas del frame">
        <Big c={C.d}>
          ({fmt(L[0])}, {fmt(L[1])})
        </Big>
      </PanelSection>
      <PanelSection title="Local → mundo">
        <Eq>
          P = <V c={C.d}>o</V> + {fmt(L[0])}·<V c={C.a}>u</V> + {fmt(L[1])}·<V c={C.r}>v</V>
        </Eq>
        <p className="text-[12.5px] leading-snug text-zinc-600">Es una matriz cuyas columnas son u, v y o: la que pone un objeto en el mundo.</p>
      </PanelSection>
      <PanelSection title="Mundo → local">
        {ortho ? (
          <Eq>
            x = (P − o)·<V c={C.a}>u</V> = {fmt(vec2.dot(d, u))}
            <br />y = (P − o)·<V c={C.r}>v</V> = {fmt(vec2.dot(d, v))}
          </Eq>
        ) : (
          <Eq>P_local = M⁻¹ · P</Eq>
        )}
        <p className="text-[12.5px] leading-snug text-zinc-600">{ortho ? 'Con u y v unitarios y perpendiculares, la inversa es la transpuesta: alcanza con productos punto.' : 'Ejes no unitarios: hace falta la inversa completa.'}</p>
      </PanelSection>
      <PanelSection title="El frame">
        <Slider label="rotación" value={s.ang} min={-180} max={180} step={1} format={(x) => `${x.toFixed(0)}°`} onChange={(ang) => set({ ang, frame: true })} />
        <Slider label={<V c={C.a}>largo de u</V>} value={s.su} min={0.4} max={2} step={0.01} color={C.a} onChange={(su) => set({ su, frame: true })} />
        <Slider label={<V c={C.r}>largo de v</V>} value={s.sv} min={0.4} max={2} step={0.01} color={C.r} onChange={(sv) => set({ sv, frame: true })} />
        <Slider label="ver desde el frame" value={s.morph} min={0} max={1} step={0.01} color={C.d} onChange={(morph) => set({ morph, frame: true })} />
      </PanelSection>
    </div>
  )
}

const near = (a: number[], b: number[], tol: number) => Math.hypot(a[0] - b[0], a[1] - b[1]) < tol

export default defineLesson<S>({
  id: 'm01.12',
  module: 'm01',
  slug: 'cambio-de-base',
  number: '01.12',
  title: 'Cambio de base',
  intro: (
    <>
      Un mismo punto tiene <b>distintas coordenadas según quién lo mire</b>. Un frame (origen + ejes) es un punto de vista; cambiar de base es traducir entre puntos de vista. Es lo que hacen la model matrix, la cámara y lookAt.
    </>
  ),
  initial,
  Demo,
  Panel,
  steps: [
    { caption: <>Un punto P en el mundo, en (1.5, 1.6).</>, state: { ...initial, frame: false, local: false }, duration: 3.5 },
    { caption: <>Otro sistema de coordenadas: un <b>frame</b> con origen o y ejes u y v, rotado 30°. Tiene su propia grilla.</>, state: { frame: true }, duration: 5 },
    { caption: <>Medido desde el frame, P es "tantos pasos de u y tantos de v". Mismo punto, <b>otros números</b>.</>, state: { local: true }, duration: 5 },
    { caption: <>Local → mundo: <code>P = o + x·u + y·v</code>. Es una matriz con columnas u, v y o. Así es una <b>model matrix</b>.</>, state: {}, duration: 5.5 },
    { caption: <>Mundo → local: la inversa. Si u y v son unitarios y perpendiculares, alcanza con <b>productos punto</b> contra cada eje.</>, state: { dots: true }, duration: 5.5 },
    { caption: <>Ahora miremos el mundo <b>desde el frame</b>: aplicamos la inversa a todo. El frame queda derecho y el mundo gira.</>, state: { morph: 1, dots: false }, duration: 5.5, tween: 3 },
    { caption: <>Eso es una cámara: la <b>view matrix</b> es la inversa del frame de la cámara. lookAt arma ese frame con productos cruz.</>, state: {}, duration: 5.5 },
    { caption: <>Si estirás un eje, las coordenadas locales cambian aunque P no se mueva.</>, state: { morph: 0, su: 1.6 }, duration: 5, tween: 2.5 },
  ],
  comparisons: [
    { id: 'view', label: 'Punto de vista', options: [{ label: 'Desde el mundo', state: { morph: 0 } }, { label: 'Desde el frame', state: { morph: 1, frame: true } }] },
    { id: 'frame', label: 'Frame', options: [{ label: 'Oculto', state: { frame: false, local: false } }, { label: 'Visible', state: { frame: true, local: true } }] },
  ],
  challenges: [
    {
      id: 'local21',
      goal: <>Mové P para que en el frame valga <b>(2, 1)</b>.</>,
      setup: { frame: true, local: true, morph: 0, P: [0, 2], ang: 30, su: 1, sv: 1, o: [-1, -0.5] },
      target: { local: [2, 1] },
      score: (s) => 1 - Math.min(1, Math.hypot(localOf(s)[0] - 2, localOf(s)[1] - 1) / 3),
      solved: (s) => near(localOf(s), [2, 1], 0.06),
      readout: (s) => <>P en el frame = ({fmt(localOf(s)[0])}, {fmt(localOf(s)[1])})</>,
      hints: ['Contá en la grilla naranja: 2 pasos de u y 1 de v desde o.', 'El marcador muestra dónde está.'],
      solution: { P: (() => { const s = { ...initial, frame: true, ang: 30, su: 1, sv: 1, o: [-1, -0.5] }; return Array.from(mat3.transformPoint2([0, 0], frameOf(s).M, [2, 1])) })() },
    },
    {
      id: 'frame02',
      goal: <>Sin mover P, rotá y mové el frame para que P valga <b>(0, 2)</b> en el frame (ejes de largo 1).</>,
      setup: { frame: true, local: true, morph: 0, P: [1.5, 1.6], ang: 0, su: 1, sv: 1, o: [0, 0] },
      score: (s) => 1 - Math.min(1, Math.hypot(localOf(s)[0], localOf(s)[1] - 2) / 3),
      solved: (s) => near(localOf(s), [0, 2], 0.06) && near(s.P, [1.5, 1.6], 0.06) && Math.abs(s.su - 1) < 0.02 && Math.abs(s.sv - 1) < 0.02,
      readout: (s) => <>P en el frame = ({fmt(localOf(s)[0])}, {fmt(localOf(s)[1])})</>,
      hints: ['(0, 2) significa: P está justo sobre el eje v, a 2 unidades de o.', 'Una opción: dejá el frame sin rotar y llevá o a 2 unidades debajo de P.'],
      solution: { o: [1.5, -0.4], ang: 0 },
    },
  ],
  questions: [
    {
      id: 'same',
      prompt: 'Movés el frame pero no el punto. ¿Qué cambia?',
      step: 2,
      options: [
        { id: 'local', label: 'Sus coordenadas locales; las de mundo quedan igual', correct: true, why: 'El punto no se movió: cambió quién lo mide.' },
        { id: 'world', label: 'Sus coordenadas de mundo', why: 'El mundo no cambió, así que tampoco sus coordenadas de mundo.' },
        { id: 'none', label: 'Nada', why: 'Las locales sí cambian: dependen del frame.' },
      ],
    },
    {
      id: 'view',
      prompt: '¿Qué es la view matrix de una cámara?',
      step: 6,
      options: [
        { id: 'inv', label: 'La inversa de la matriz que ubica a la cámara en el mundo', correct: true, why: 'Lleva todo del mundo al frame de la cámara.' },
        { id: 'same', label: 'La misma matriz que ubica a la cámara', why: 'Esa es la matriz de mundo de la cámara; la view es su inversa.' },
        { id: 'proj', label: 'La matriz de proyección', why: 'La proyección viene después: aplana la vista en la pantalla.' },
      ],
    },
    {
      id: 'dot',
      prompt: 'Si u y v son unitarios y perpendiculares, ¿cómo sacás la coordenada x local de P?',
      step: 4,
      options: [
        { id: 'dot', label: '(P − o) · u', correct: true, why: 'El producto punto con un eje unitario mide cuánto avanzás en ese eje.' },
        { id: 'sub', label: 'P.x − o.x', why: 'Eso solo vale si el frame no está rotado.' },
        { id: 'cross', label: '(P − o) × u', why: 'El cruz da un perpendicular (o un área), no una proyección.' },
      ],
    },
  ],
  video: { title: 'Change of basis', source: '3Blue1Brown · Essence of linear algebra, cap. 13', url: 'https://www.youtube.com/watch?v=P2LTAUO1TdA', youtubeId: 'P2LTAUO1TdA' },
  links: [{ label: 'Scratchapixel — Coordinate systems', url: 'https://www.scratchapixel.com/lessons/mathematics-physics-for-computer-graphics/geometry/coordinate-systems.html' }],
})
