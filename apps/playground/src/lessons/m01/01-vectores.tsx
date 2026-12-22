'use client'
import { vec2 } from '@pg/math'
import { Arrow, Dot, Handle, Plot2D, Segment, TargetRing, Text } from '@/components/viz/plot2d'
import { Big, DemoNote, Eq, PanelSection, Slider, V } from '@/components/viz/controls'
import { C, fmt } from '@/components/viz/colors'
import { Mini, MiniArrow } from '@/components/viz/mini'
import { useState } from 'react'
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
          <>
            <Eq>
              <V c={C.r}>a + b</V> = ({fmt(sum[0], 1)}, {fmt(sum[1], 1)})
            </Eq>
            <p className="text-[12.5px] leading-snug text-zinc-500">
              Restar también va componente a componente: (a + b) − b = a. Por eso, si sabés a dónde querés llegar, a = destino − b.
            </p>
          </>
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

/* ---------- ¿Dónde se usa? ---------- */

const BOAT: [number, number] = [0.6, 0]

/** Un bote con motor (v) en un río con corriente (c): por segundo avanza v + c. */
function BoatCurrent() {
  const [v, setV] = useState<[number, number]>([1.7, 0.7])
  const [c, setC] = useState<[number, number]>([0.6, -1.2])
  const sum = vec2.add([0, 0], v, c)
  const at = (t: number, d: number[]): [number, number] => [BOAT[0] + d[0] * t, BOAT[1] + d[1] * t]
  const tipV = at(1, v)
  return (
    <div>
      <Plot2D view={{ x: [-0.4, 9.6], y: [-2.5, 2.5] }} width={560} height={280} axes={false} ticks={false} ariaLabel="Un bote con motor y corriente: la velocidad real es la suma">
        {[1, 2, 3].map((t) => (
          <Dot key={`n${t}`} at={at(t, v)} r={3.5} color={C.muted} hollow />
        ))}
        {[1, 2, 3].map((t) => (
          <g key={`s${t}`}>
            <Dot at={at(t, sum)} r={4.5} color={C.r} />
            {t > 1 && <Text at={at(t, sum)} dx={8} dy={16} size={11} color={C.r}>{t} s</Text>}
          </g>
        ))}
        <Arrow from={BOAT} to={at(1, sum)} color={C.r} label="v + c (1 s)" labelOffset={[10, 20]} />
        <Arrow from={tipV} to={at(1, sum)} color={C.b} label="c" labelOffset={[8, -6]} />
        <Arrow from={BOAT} to={tipV} color={C.a} label="v" />
        <Dot at={BOAT} r={7} color={C.ink} />
        <Text at={BOAT} dy={-14} anchor="middle" mono={false} color={C.muted}>bote</Text>
        <Handle at={tipV} color={C.a} snap={0.1} onChange={(p) => setV([p[0] - BOAT[0], p[1] - BOAT[1]])} />
        <Handle at={at(1, sum)} color={C.b} snap={0.1} onChange={(p) => setC([p[0] - tipV[0], p[1] - tipV[1]])} />
      </Plot2D>
      <DemoNote>
        arrastrá las puntas de v (motor) y c (corriente) · por segundo avanza v + c = ({fmt(sum[0], 1)}, {fmt(sum[1], 1)}) · los círculos huecos: sin corriente
      </DemoNote>
    </div>
  )
}

/** Parallax: cada capa se corre k·m, donde m es el vector del centro al cursor. */
const LAYERS = [
  { k: 0.06, color: '#e4e4e7', hills: 'M-80,170 Q40,90 160,150 T400,130 T640,150 L640,320 L-80,320 Z', label: 'fondo' },
  { k: 0.16, color: '#a1a1aa', hills: 'M-80,200 Q60,140 200,190 T460,180 T700,200 L700,320 L-80,320 Z', label: 'medio' },
  { k: 0.32, color: '#3f3f46', hills: 'M-80,235 Q90,190 230,230 T520,225 T760,240 L760,320 L-80,320 Z', label: 'frente' },
]
function Parallax() {
  const W = 560, H = 260
  const [m, setM] = useState<[number, number]>([150, -40])
  const r2 = (v: number) => Math.round(v * 100) / 100
  return (
    <div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="block w-full touch-none select-none"
        role="img"
        aria-label="Capas que se corren con el cursor, cada una por un escalar distinto"
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          setM([((e.clientX - r.left) / r.width) * W - W / 2, ((e.clientY - r.top) / r.height) * H - H / 2])
        }}
      >
        <rect width={W} height={H} fill="#fafafa" />
        <circle cx={r2(420 + m[0] * 0.02)} cy={r2(60 + m[1] * 0.02)} r={26} fill={C.d} opacity={0.5} />
        {LAYERS.map((l) => (
          <g key={l.k} transform={`translate(${r2(-l.k * m[0])} ${r2(-l.k * m[1])})`}>
            <path d={l.hills} fill={l.color} />
          </g>
        ))}
        <line x1={W / 2} y1={H / 2} x2={r2(W / 2 + m[0])} y2={r2(H / 2 + m[1])} stroke={C.a} strokeWidth={2} strokeDasharray="5 5" />
        <circle cx={W / 2} cy={H / 2} r={3} fill={C.a} />
        <circle cx={r2(W / 2 + m[0])} cy={r2(H / 2 + m[1])} r={5} fill="none" stroke={C.a} strokeWidth={2} />
        <text x={r2(W / 2 + m[0] + 10)} y={r2(H / 2 + m[1] - 8)} fill={C.a} fontSize={13} fontWeight={600} className="font-mono">m</text>
        {LAYERS.map((l, i) => (
          <text key={l.k} x={12} y={20 + i * 17} fontSize={11.5} className="font-mono" fill={i === 2 ? C.ink : '#71717a'}>
            {l.label}: −{l.k}·m = ({fmt(-l.k * m[0], 0)}, {fmt(-l.k * m[1], 0)}) px
          </text>
        ))}
      </svg>
      <DemoNote>mové el cursor · m va del centro al cursor; cada capa se corre −k·m con su propio escalar k</DemoNote>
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
    { caption: <>Arrastrá a o b mientras mirás la suma: siempre se suma componente a componente. Restar también: si a + b = destino, entonces a = destino − b.</>, state: { a: [2.5, -1], b: [-0.5, 2.5] }, duration: 4.5, tween: 2 },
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
  uses: [
    {
      tag: 'Juegos',
      title: 'Un bote en un río con corriente',
      body: <>El motor empuja al bote con una velocidad v y el río lo arrastra con otra, c. Lo que de verdad se mueve por segundo es <b>v + c</b>: el juego suma los dos vectores y después multiplica por el tiempo (un escalar).</>,
      code: 'velocity.copy(motor).add(current) // three.js Vector2\nboat.position.addScaledVector(velocity, dt)',
      Demo: BoatCurrent,
    },
    {
      tag: 'Creative dev',
      title: 'Parallax con el cursor',
      body: <>El vector m va del centro de la pantalla al cursor. Cada capa se corre <b>k·m</b> con su propio escalar: el fondo con k chico, el frente con k grande. Con tres números distintos aparece la profundidad.</>,
      Demo: Parallax,
    },
    {
      tag: 'Web',
      title: 'CSS matrix() son dos columnas',
      body: <>En CSS, <code>matrix(a, b, c, d, tx, ty)</code> recibe la matriz columna por columna: (a, b) es hacia dónde va el eje x del elemento y (c, d) hacia dónde va el eje y. Es la misma pila de vectores de esta lección.</>,
      code: "el.style.transform = 'matrix(1, 0.5, -0.5, 1, 0, 0)'\n// eje x → (1, 0.5), eje y → (−0.5, 1)",
    },
  ],
  video: { title: 'Vectors, what even are they?', source: '3Blue1Brown · Essence of linear algebra, cap. 1', url: 'https://www.youtube.com/watch?v=fNk_zzaMoSs', youtubeId: 'fNk_zzaMoSs' },
  links: [
    { label: 'WebGL2 Fundamentals — Matrices vs math (column-major)', url: 'https://webgl2fundamentals.org/webgl/lessons/webgl-matrix-vs-math.html' },
    { label: 'Scratchapixel — Points, vectors and normals', url: 'https://www.scratchapixel.com/lessons/mathematics-physics-for-computer-graphics/geometry/points-vectors-and-normals.html' },
  ],
})
