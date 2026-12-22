'use client'
import { vec2 } from '@pg/math'
import { Arrow, Dot, Handle, Plot2D, Segment, TargetRing, Text } from '@/components/viz/plot2d'
import { Big, Eq, PanelSection, Slider, V } from '@/components/viz/controls'
import { C, fmt } from '@/components/viz/colors'
import { Mini, MiniArrow } from '@/components/viz/mini'
import { defineLesson, type DemoProps } from '../types'

type S = {
  a: number[]
  b: number[]
  k: number
  comp: boolean
  sum: boolean
  scale: boolean
  copy: number[]
  showCopy: boolean
  matrix: boolean
}

const initial: S = { a: [2, 1], b: [-1, 1.5], k: 1, comp: false, sum: false, scale: false, copy: [-3, -2], showCopy: false, matrix: false }

function Demo({ state: s, set, challenge }: DemoProps<S>) {
  const ka = vec2.scale([0, 0], s.a, s.k)
  const sum = vec2.add([0, 0], s.a, s.b)
  const target = challenge?.target?.point as number[] | undefined
  return (
    <Plot2D view={{ x: [-4.5, 4.5], y: [-3, 3] }} width={720} height={480} ariaLabel="Vectores a y b">
      {target && <TargetRing at={target} />}
      {s.comp && (
        <>
          <Segment a={[0, 0]} b={[s.a[0], 0]} color={C.a} dashed width={1.75} />
          <Segment a={[s.a[0], 0]} b={s.a} color={C.a} dashed width={1.75} />
          <Text at={[s.a[0] / 2, 0]} dy={18} anchor="middle" color={C.a}>x = {fmt(s.a[0], 1)}</Text>
          <Text at={[s.a[0], s.a[1] / 2]} dx={8} color={C.a}>y = {fmt(s.a[1], 1)}</Text>
        </>
      )}
      {s.showCopy && (
        <>
          <Arrow from={s.copy} to={vec2.add([0, 0], s.copy, s.a)} color={C.a} opacity={0.45} label="a" />
          <Text at={s.copy} dy={18} color={C.muted}>la misma a, en otro lugar</Text>
        </>
      )}
      {s.sum && (
        <>
          <Arrow from={s.a} to={sum} color={C.b} opacity={0.5} dashed />
          <Arrow to={sum} color={C.r} label="a + b" />
        </>
      )}
      {s.scale && <Arrow to={ka} color={C.d} width={6} opacity={0.55} label={`${fmt(s.k, 1)}·a`} labelOffset={[10, 18]} />}
      <Arrow to={s.b} color={C.b} label="b" />
      <Arrow to={s.a} color={C.a} label="a" />
      <Dot at={[0, 0]} r={3.5} />
      <Handle at={s.b} color={C.b} snap={0.1} onChange={(p) => set({ b: p })} />
      <Handle at={s.a} color={C.a} snap={0.1} onChange={(p) => set({ a: p })} />
    </Plot2D>
  )
}

function Panel({ state: s, set }: DemoProps<S>) {
  const sum = vec2.add([0, 0], s.a, s.b)
  return (
    <div className="space-y-4">
      <PanelSection title="Vectores">
        <Eq>
          <V c={C.a}>a</V> = ({fmt(s.a[0], 1)}, {fmt(s.a[1], 1)})
        </Eq>
        <Eq>
          <V c={C.b}>b</V> = ({fmt(s.b[0], 1)}, {fmt(s.b[1], 1)})
        </Eq>
        {s.sum && (
          <Eq>
            <V c={C.r}>a + b</V> = ({fmt(sum[0], 1)}, {fmt(sum[1], 1)})
          </Eq>
        )}
      </PanelSection>
      <PanelSection title="Escalar">
        <Slider label={<>k (un escalar: un solo número)</>} value={s.k} min={-2} max={2.5} step={0.05} color={C.d} onChange={(k) => set({ k, scale: true })} />
        {s.scale && (
          <Eq>
            <V c={C.d}>k·a</V> = ({fmt(s.k * s.a[0], 2)}, {fmt(s.k * s.a[1], 2)})
          </Eq>
        )}
      </PanelSection>
      {s.matrix && (
        <PanelSection title="Matriz = vectores en columnas">
          <div className="flex items-center gap-3 font-mono text-[15px]">
            <span className="text-2xl font-light text-zinc-300">[</span>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1 tabular-nums">
              <V c={C.a}>{fmt(s.a[0], 1)}</V>
              <V c={C.b}>{fmt(s.b[0], 1)}</V>
              <V c={C.a}>{fmt(s.a[1], 1)}</V>
              <V c={C.b}>{fmt(s.b[1], 1)}</V>
            </div>
            <span className="text-2xl font-light text-zinc-300">]</span>
          </div>
          <p className="text-[12.5px] leading-snug text-zinc-500">En memoria (column-major, como WebGL):</p>
          <Big>
            <span className="text-[16px]">
              [<V c={C.a}>{fmt(s.a[0], 1)}, {fmt(s.a[1], 1)}</V>, <V c={C.b}>{fmt(s.b[0], 1)}, {fmt(s.b[1], 1)}</V>]
            </span>
          </Big>
        </PanelSection>
      )}
    </div>
  )
}

const tipToTail = (ok: boolean | 'mid') => (
  <Mini view={3.2}>
    {ok === 'mid' ? (
      <>
        <MiniArrow to={[1.8, 0.6]} color={C.a} />
        <MiniArrow to={[-1, 1.8]} color={C.b} />
        <MiniArrow to={[0.4, 1.2]} color={C.r} />
      </>
    ) : ok ? (
      <>
        <MiniArrow to={[1.8, 0.6]} color={C.a} />
        <MiniArrow from={[1.8, 0.6]} to={[0.8, 2.4]} color={C.b} />
        <MiniArrow to={[0.8, 2.4]} color={C.r} />
      </>
    ) : (
      <>
        <MiniArrow to={[1.8, 0.6]} color={C.a} />
        <MiniArrow to={[-1, 1.8]} color={C.b} />
        <MiniArrow from={[1.8, 0.6]} to={[-1, 1.8]} color={C.r} />
      </>
    )}
  </Mini>
)

export default defineLesson<S>({
  id: 'm01.01',
  module: 'm01',
  slug: 'vectores',
  number: '01.01',
  title: 'Escalares, vectores y matrices',
  intro: (
    <>
      Un <b>escalar</b> es un número. Un <b>vector</b> son varios números que juntos dicen "cuánto y hacia dónde". Una <b>matriz</b> es una pila de vectores. Con estas tres piezas se describe todo lo que se mueve en pantalla.
    </>
  ),
  initial,
  Demo,
  Panel,
  steps: [
    { caption: <>Un vector son dos números, <code>(2, 1)</code>, que dibujamos como una flecha desde el origen.</>, state: { ...initial }, duration: 4 },
    { caption: <>Cada número es un <b>componente</b>: 2 hacia la derecha, 1 hacia arriba.</>, state: { comp: true }, duration: 4.5 },
    { caption: <>Un vector no tiene posición: es un desplazamiento. La misma flecha puede estar en cualquier lugar.</>, state: { comp: false, showCopy: true, copy: [-3.5, -2.2] }, duration: 5 },
    { caption: <>Sumar es encadenar: poné la cola de b en la punta de a. <b>a + b</b> va del inicio al final.</>, state: { showCopy: false, sum: true }, duration: 5 },
    { caption: <>Arrastrá a o b mientras mirás la suma: siempre se suma componente a componente.</>, state: { a: [2.5, -1], b: [-0.5, 2.5] }, duration: 4.5, tween: 2 },
    { caption: <>Multiplicar por un escalar estira la flecha. Con k = 2 mide el doble…</>, state: { sum: false, scale: true, k: 2 }, duration: 4.5, tween: 1.5 },
    { caption: <>…y con k negativo da vuelta la dirección.</>, state: { k: -1 }, duration: 4, tween: 1.5 },
    { caption: <>Una <b>matriz</b> 2×2 son dos vectores puestos como columnas. WebGL las guarda columna por columna.</>, state: { scale: false, k: 1, matrix: true }, duration: 6 },
  ],
  comparisons: [
    { id: 'sum', label: 'Suma', options: [{ label: 'Oculta', state: { sum: false } }, { label: 'a + b', state: { sum: true }, note: 'La flecha punteada es b, movida a la punta de a.' }] },
    { id: 'comp', label: 'Componentes de a', options: [{ label: 'Ocultos', state: { comp: false } }, { label: 'x e y', state: { comp: true } }] },
    { id: 'mat', label: 'Matriz', options: [{ label: 'Oculta', state: { matrix: false } }, { label: 'Columnas a | b', state: { matrix: true } }] },
  ],
  challenges: [
    {
      id: 'sum-target',
      goal: <>Dejá b como está y mové a para que <b>a + b</b> termine en el marcador.</>,
      setup: { a: [1, 2], b: [1, 1], sum: true },
      target: { point: [3, -1] },
      score: (s) => 1 - Math.min(1, vec2.distance(vec2.add([0, 0], s.a, s.b), [3, -1]) / 4),
      solved: (s) => vec2.distance(vec2.add([0, 0], s.a, s.b), [3, -1]) < 0.12 && vec2.distance(s.b, [1, 1]) < 0.12,
      readout: (s) => {
        const p = vec2.add([0, 0], s.a, s.b)
        return <>a + b = ({fmt(p[0], 1)}, {fmt(p[1], 1)}) · objetivo (3, −1)</>
      },
      hints: ['a + b = objetivo, así que a = objetivo − b.', 'a = (3 − 1, −1 − 1).'],
      solution: { a: [2, -2] },
    },
    {
      id: 'scale-target',
      goal: <>Sin mover a, usá el slider <b>k</b> para que k·a llegue al marcador.</>,
      setup: { a: [2, 1], scale: true, k: 1 },
      target: { point: [-3, -1.5] },
      score: (s) => 1 - Math.min(1, vec2.distance(vec2.scale([0, 0], s.a, s.k), [-3, -1.5]) / 5),
      solved: (s) => vec2.distance(vec2.scale([0, 0], s.a, s.k), [-3, -1.5]) < 0.1 && vec2.distance(s.a, [2, 1]) < 0.12,
      readout: (s) => <>k = {fmt(s.k)}</>,
      hints: ['El marcador está del lado contrario de a: k tiene que ser negativo.', '(−3, −1.5) = k · (2, 1). ¿Qué k cumple ambas componentes?'],
      solution: { k: -1.5 },
    },
  ],
  questions: [
    {
      id: 'tip',
      prompt: '¿Cuál dibujo muestra bien a + b?',
      visual: true,
      step: 3,
      options: [
        { id: 'ok', label: tipToTail(true), correct: true, why: 'Cola de b en la punta de a; la suma va del origen a la punta final.' },
        { id: 'bad', label: tipToTail(false), why: 'Eso es b − a: va de la punta de a a la punta de b.' },
        { id: 'mid', label: tipToTail('mid'), why: 'Eso es el promedio (a + b) / 2: la mitad de la suma.' },
      ],
    },
    {
      id: 'neg',
      prompt: '¿Qué le pasa a un vector cuando lo multiplicás por −1?',
      step: 6,
      options: [
        { id: 'flip', label: 'Apunta exactamente al revés, mismo largo', correct: true, why: 'Cada componente cambia de signo: misma recta, sentido contrario.' },
        { id: 'perp', label: 'Gira 90°', why: 'Girar 90° es (−y, x), no (−x, −y).' },
        { id: 'zero', label: 'Se vuelve cero', why: 'Eso pasa con k = 0.' },
        { id: 'short', label: 'Se achica a la mitad', why: 'Eso sería k = 0.5.' },
      ],
    },
    {
      id: 'mem',
      prompt: 'Una matriz 2×2 tiene columnas a = (1, 2) y b = (3, 4). ¿Cómo queda guardada en memoria, columna por columna (column-major), como la guarda WebGL?',
      step: 7,
      options: [
        { id: 'col', label: '[1, 2, 3, 4]', correct: true, why: 'Column-major: primero toda la columna a, después toda la b.' },
        { id: 'row', label: '[1, 3, 2, 4]', why: 'Eso es row-major (fila por fila). WebGL y three usan column-major.' },
        { id: 'rev', label: '[3, 4, 1, 2]', why: 'Las columnas van en orden: a primero.' },
        { id: 'diag', label: '[1, 4, 2, 3]', why: 'No hay un orden "diagonal": se guarda columna por columna.' },
      ],
    },
  ],
  video: { title: 'Vectors, what even are they?', source: '3Blue1Brown · Essence of linear algebra, cap. 1', url: 'https://www.youtube.com/watch?v=fNk_zzaMoSs', youtubeId: 'fNk_zzaMoSs' },
  links: [
    { label: 'WebGL2 Fundamentals — Matrices vs math (column-major)', url: 'https://webgl2fundamentals.org/webgl/lessons/webgl-matrix-vs-math.html' },
    { label: 'Scratchapixel — Points, vectors and normals', url: 'https://www.scratchapixel.com/lessons/mathematics-physics-for-computer-graphics/geometry/points-vectors-and-normals.html' },
  ],
})
