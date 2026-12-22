'use client'
import { Arrow3, Dot3, Label3, Line3, Poly3, Scene3D, type P3 } from '@/components/viz/scene3d'
import { Arrow, Dot, Handle, Plot2D, Polygon, Polyline, Segment, Text, TargetRing } from '@/components/viz/plot2d'
import { DemoNote, PanelSection, Slider } from '@/components/viz/controls'
import { C, fmt } from '@/components/viz/colors'
import { Mat4View, VecRow } from '@/components/viz/matrix'
import { useState } from 'react'
import { defineLesson, type DemoProps } from '../types'

type S = { hx: number; hy: number; hw: number; tx: number; ty: number; py: number; oyaw: number; opitch: number }
const initial: S = { hx: 1, hy: 0.5, hw: 1, tx: 0, ty: 0, py: 0, oyaw: 0.75, opitch: 0.32 }

type V3 = [number, number, number]
/** La matriz 3×3 (column-major): traslación (tx, ty) y una última fila (0, py, 1). */
export const matrixOf = (s: S) => [1, 0, 0, 0, 1, s.py, s.tx, s.ty, 1]
export const applyM = (s: S, h: readonly number[]): V3 => [h[0] + s.tx * h[2], h[1] + s.ty * h[2], s.py * h[1] + h[2]]
/** Dividir por w: el punto donde el rayo corta el plano w = 1 (null si w = 0). */
export const divide = (h: readonly number[]): [number, number] | null => (Math.abs(h[2]) < 1e-6 ? null : [h[0] / h[2], h[1] / h[2]])

/** (x, y, w) → escena 3D: w hacia arriba, y hacia adentro. */
const S3 = (h: readonly number[]): P3 => [h[0], h[2], -h[1]]

/** El "piso": una grilla en el plano, de x ∈ [−1, 1] e y ∈ [0, 2]. */
const GRID_LINES: [number, number][][] = [
  ...[-1, -0.5, 0, 0.5, 1].map((x) => [[x, 0], [x, 2]] as [number, number][]),
  ...[0, 0.5, 1, 1.5, 2].map((y) => [[-1, y], [1, y]] as [number, number][]),
]
const sample = (a: [number, number], b: [number, number], n = 12) => Array.from({ length: n + 1 }, (_, i) => [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n] as [number, number])
const h = (s: S): V3 => [s.hx, s.hy, s.hw]

function Scene({ s }: { s: S }) {
  const hp = applyM(s, h(s))
  const pt = divide(hp)
  const lifted = GRID_LINES.map(([a, b]) => sample(a, b).map((p) => applyM(s, [p[0], p[1], 1])))
  const onPlane = lifted.map((l) => l.map((q) => [q[0] / q[2], q[1] / q[2], 1]))
  const corners: [number, number][] = [[-1, 0], [1, 0], [1, 2], [-1, 2]]
  const showLift = Math.abs(s.py) > 0.01
  return (
    <Scene3D width={720} height={480} yaw={s.oyaw} pitch={s.opitch} distance={7.2} target={[0, 0.9, -1]} axes={false} fov={40}>
      <Poly3 points={[[-2.5, 1, 1.2], [2.5, 1, 1.2], [2.5, 1, -3.2], [-2.5, 1, -3.2]]} fill="#3e63dd" stroke="#b3c3f2" opacity={0.07} />
      <Label3 at={[2.9, 1, 1.2]} color="#3e63dd" size={12}>
        w = 1
      </Label3>
      <Line3 a={[0, 0, 0]} b={[2.6, 0, 0]} color="#f2a5a7" width={1.5} />
      <Line3 a={[0, 0, 0]} b={[0, 0, -3.4]} color="#a8dcc3" width={1.5} />
      <Line3 a={[0, 0, 0]} b={[0, 2.6, 0]} color="#c4b5fd" width={1.5} />
      <Label3 at={[2.8, 0, 0]} color={C.a} size={12}>x</Label3>
      <Label3 at={[0, 0, -3.6]} color={C.r} size={12}>y</Label3>
      <Label3 at={[0, 2.8, 0]} color={C.e} size={12}>w</Label3>
      {/* Rayos desde el origen por las esquinas del piso: dividir por w = cortar el rayo con el plano. */}
      {corners.map((c, k) => {
        const q = applyM(s, [c[0], c[1], 1])
        const far = q.map((v) => (v / q[2]) * 1.6)
        return <Line3 key={k} a={[0, 0, 0]} b={S3(far)} color={C.muted} width={1} dashed opacity={0.6} />
      })}
      {showLift &&
        lifted.map((l, k) => (
          <g key={k}>
            {l.slice(1).map((q, i) => (
              <Line3 key={i} a={S3(l[i])} b={S3(q)} color={C.e} width={1.25} opacity={0.45} />
            ))}
          </g>
        ))}
      {onPlane.map((l, k) => (
        <g key={k}>
          {l.slice(1).map((q, i) => (
            <Line3 key={i} a={S3(l[i])} b={S3(q)} color={C.ink} width={1.6} />
          ))}
        </g>
      ))}
      {/* El vector homogéneo (después de la matriz) y su rayo. */}
      {pt ? (
        <>
          <Line3 a={[0, 0, 0]} b={S3([pt[0] * 2.2, pt[1] * 2.2, 2.2].map((v) => v * Math.sign(hp[2])))} color="#ca8a04" width={1.25} dashed />
          <Arrow3 to={S3(hp)} color={C.d} width={3} />
          <Dot3 at={S3([pt[0], pt[1], 1])} r={6} color={C.ink} />
          <Dot3 at={S3([pt[0], pt[1], 1])} r={3.5} color="#facc15" />
        </>
      ) : (
        <>
          <Arrow3 to={S3(hp)} color={C.d} width={3} />
          <Label3 at={S3([hp[0] * 1.15, hp[1] * 1.15, 0.12])} color={C.d} size={12}>
            w = 0: dirección
          </Label3>
        </>
      )}
    </Scene3D>
  )
}

function Plane({ s, set, target }: { s: S; set: (p: Partial<S>) => void; target?: [number, number] | null }) {
  const hp = applyM(s, h(s))
  const pt = divide(hp)
  const lines = GRID_LINES.map(([a, b]) => sample(a, b).map((p) => divide(applyM(s, [p[0], p[1], 1]))!))
  const orig = divide(h(s))
  const vanish = Math.abs(s.py) > 0.02 ? divide(applyM(s, [0, 1, 0])) : null
  return (
    <Plot2D view={{ x: [-2.4, 2.4], y: [-0.9, 2.7] }} width={360} height={270} grid={0.5} ticks={false} ariaLabel="El plano w = 1">
      {GRID_LINES.map(([a, b], k) => (
        <Polyline key={`o${k}`} points={[a, b]} color={C.faint} width={1.25} />
      ))}
      {lines.map((l, k) => (
        <Polyline key={k} points={l} color={C.ink} width={1.6} />
      ))}
      {vanish && <Dot at={vanish} r={4} color={C.e} label="fuga" />}
      {target && <TargetRing at={target} r={0.12} />}
      {pt && <Dot at={pt} r={5.5} color="#facc15" />}
      {!pt && <Arrow to={[hp[0] * 0.8, hp[1] * 0.8]} color={C.d} label="dirección" />}
      {orig && <Handle at={orig} color={C.d} r={6} onChange={([x, y]) => set({ hx: x * s.hw, hy: y * s.hw })} />}
      {!orig && <Handle at={[s.hx * 0.8, s.hy * 0.8]} color={C.d} r={6} onChange={([x, y]) => set({ hx: x / 0.8, hy: y / 0.8 })} />}
      <Text at={[-2.3, 2.5]} size={11} color="#71717a">
        el plano w = 1, visto de arriba
      </Text>
    </Plot2D>
  )
}

function Demo({ state: s, set, challenge }: DemoProps<S>) {
  const target = challenge?.id === 'vanish' ? VANISH : challenge?.id === 'same' ? ([1, 0.5] as [number, number]) : null
  return (
    <div className="relative">
      <Scene s={s} />
      <div className="absolute right-3 top-3 w-[38%] overflow-hidden rounded-xl bg-white/95 ring-1 ring-zinc-200">
        <Plane s={s} set={set} target={target} />
      </div>
      <div className="pointer-events-none absolute bottom-3 left-3 text-[11px] text-zinc-400">Arrastrá para girar · el punto naranja se arrastra en el plano</div>
    </div>
  )
}

function Panel({ state: s, set }: DemoProps<S>) {
  const hp = applyM(s, h(s))
  const pt = divide(hp)
  return (
    <div className="space-y-4">
      <PanelSection title="La matriz, el vector y la división">
        <div className="flex flex-wrap items-center gap-2">
          <Mat4View n={3} m={matrixOf(s)} tone={(r, c) => (c === 2 && r < 2 ? C.d : r === 2 && c < 2 ? C.e : undefined)} />
          <span className="text-zinc-400">·</span>
          <VecRow v={h(s)} names={['x', 'y', 'w']} />
        </div>
        <div className="font-mono text-[12px] text-zinc-700">
          = <VecRow v={hp} names={['x', 'y', 'w']} hl={[2]} />
        </div>
        <div className="font-mono text-[12px] text-zinc-700">
          ÷ w → {pt ? <b>({fmt(pt[0], 2)}, {fmt(pt[1], 2)})</b> : <span className="text-amber-700">w = 0: no hay punto, es una dirección</span>}
        </div>
      </PanelSection>
      <PanelSection title="El vector homogéneo (x, y, w)">
        <Slider label="x" value={s.hx} min={-3} max={3} step={0.05} onChange={(hx) => set({ hx })} />
        <Slider label="y" value={s.hy} min={-3} max={3} step={0.05} onChange={(hy) => set({ hy })} />
        <Slider label="w" value={s.hw} min={-0.5} max={2.5} step={0.05} color={C.e} onChange={(hw) => set({ hw })} />
      </PanelSection>
      <PanelSection title="La matriz">
        <Slider label="Traslación x (tx)" value={s.tx} min={-1.5} max={1.5} step={0.05} color={C.d} onChange={(tx) => set({ tx })} />
        <Slider label="Traslación y (ty)" value={s.ty} min={-1} max={1} step={0.05} color={C.d} onChange={(ty) => set({ ty })} />
        <Slider label="Fila de w (p)" value={s.py} min={0} max={1.5} step={0.01} color={C.e} onChange={(py) => set({ py })} hint="w' = p · y + w" />
      </PanelSection>
    </div>
  )
}

/* ---------------- Desafíos ---------------- */

const VANISH: [number, number] = [0, 1.25]
const sameErr = (s: S) => {
  const p = divide(h(s))
  return p ? Math.abs(s.hw - 2) + Math.hypot(p[0] - 1, p[1] - 0.5) : 3
}

/* ---------------- ¿Dónde se usa? ---------------- */

const VEL: [number, number] = [1.1, 0.5]
/** Nave en t: su posición es M · (0, 0, 1) y su velocidad, M · (vx, vy, 0). El bug: M · (vx, vy, 1). */
function ShipVelocity() {
  const [t, setT] = useState<[number, number]>([0.8, -1.1])
  const good: [number, number] = [t[0] + VEL[0], t[1] + VEL[1]]
  const asPoint = [VEL[0] + t[0], VEL[1] + t[1]]
  const bad: [number, number] = [t[0] + asPoint[0], t[1] + asPoint[1]]
  const ang = Math.atan2(VEL[1], VEL[0])
  const ship = [[0.32, 0], [-0.2, 0.17], [-0.2, -0.17]].map(([x, y]) => [t[0] + x * Math.cos(ang) - y * Math.sin(ang), t[1] + x * Math.sin(ang) + y * Math.cos(ang)])
  return (
    <div>
      <Plot2D view={{ x: [-3.6, 3.6], y: [-2.2, 1.4] }} width={560} height={280} grid={0.5} ticks={false} ariaLabel="Posición con w = 1 y velocidad con w = 0">
        <Segment a={[0, 0]} b={t} color={C.muted} width={1.25} dashed />
        <Text at={[t[0] / 2, t[1] / 2]} dx={-6} dy={-8} size={11} anchor="end" color="#71717a" mono={false}>
          traslación ({fmt(t[0], 1)}, {fmt(t[1], 1)})
        </Text>
        <Arrow from={t} to={bad} color={C.a} width={2.25} dashed label="w = 1" labelOffset={[8, -6]} />
        <Arrow from={t} to={good} color={C.r} width={3} label="w = 0" labelOffset={[8, -8]} />
        <Polygon points={ship} fill={C.ink} stroke={C.ink} width={1} />
        <Handle at={t} color={C.b} snap={0.05} onChange={setT} />
      </Plot2D>
      <DemoNote>
        arrastrá la nave · M·(1.1, 0.5, 0) = (1.1, 0.5) siempre · M·(1.1, 0.5, 1) = ({fmt(asPoint[0], 2)}, {fmt(asPoint[1], 2)}): depende de dónde esté
      </DemoNote>
    </div>
  )
}

export default defineLesson<S>({
  id: 'm04.02',
  module: 'm04',
  slug: 'coordenadas-homogeneas',
  number: '04.02',
  title: 'Coordenadas homogéneas',
  intro: (
    <>
      Agregar una coordenada <b>w</b> hace que trasladar y proyectar sean multiplicaciones por una matriz. Un punto es un <b>rayo</b> desde el origen: dividir por w es cortarlo con el plano w = 1.
    </>
  ),
  initial,
  Demo,
  Panel,
  steps: [
    { caption: <>Un punto 2D (x, y) se escribe <b>(x, y, 1)</b>: vive en el plano w = 1. El vector naranja va del origen a ese punto.</>, state: { ...initial }, duration: 5 },
    { caption: <>(2, 1, 2) es otro vector, pero <b>el mismo punto</b>: dividir por w da (1, 0.5) otra vez. Todo el rayo desde el origen es un solo punto.</>, state: { hx: 2, hy: 1, hw: 2 }, duration: 5.5, tween: 2 },
    { caption: <>Con w = 0.5, lo mismo: (0.5, 0.25, 0.5) ÷ 0.5 = (1, 0.5). Lo que importa es la <b>dirección del rayo</b>, no su largo.</>, state: { hx: 0.5, hy: 0.25, hw: 0.5 }, duration: 5, tween: 2 },
    { caption: <>Con <b>w = 0</b> el vector queda acostado en el piso: su rayo nunca toca el plano w = 1. No es un punto: es una <b>dirección</b>.</>, state: { hx: 1, hy: 0.5, hw: 0 }, duration: 5.5, tween: 2 },
    { caption: <>Una <b>traslación</b> es una matriz con (tx, ty) en la última columna. En 3D es un corte (shear): cuanto más alto está algo, más se corre. Sobre el plano w = 1, todo se corre lo mismo.</>, state: { hw: 1, tx: 1, ty: 0.3 }, duration: 6.5, tween: 2.5 },
    { caption: <>A una dirección (w = 0) la traslación <b>no la mueve</b>: la última columna se multiplica por 0. Por eso normales y velocidades van con w = 0.</>, state: { hw: 0 }, duration: 6, tween: 1.5 },
    { caption: <>Si la última fila no es (0, 0, 1), w deja de ser 1: lo que está más lejos (y grande) queda con w más grande y, al dividir, <b>se achica</b>. El piso converge a un punto de fuga: perspectiva.</>, state: { hw: 1, tx: 0, ty: 0, py: 0.6, oyaw: 1.05 }, duration: 7, tween: 3 },
    { caption: <>El punto de fuga es la imagen de una <b>dirección</b>: (0, 1, 0) pasa a tener w = p, y deja de estar en el infinito. En 3D, la proyección hace lo mismo con z.</>, state: { hx: 0, hy: 1, hw: 0 }, duration: 6.5, tween: 2 },
  ],
  comparisons: [
    { id: 'w', label: 'Mismo punto', options: [{ label: 'w = 1', state: { hx: 1, hy: 0.5, hw: 1 } }, { label: 'w = 2', state: { hx: 2, hy: 1, hw: 2 } }, { label: 'w = 0', state: { hx: 1, hy: 0.5, hw: 0 } }] },
    { id: 'm', label: 'Matriz', options: [{ label: 'Identidad', state: { tx: 0, ty: 0, py: 0 } }, { label: 'Traslación', state: { tx: 1, ty: 0.3, py: 0 } }, { label: 'Perspectiva', state: { tx: 0, ty: 0, py: 0.6 } }] },
  ],
  challenges: [
    {
      id: 'same',
      goal: <>Escribí el punto <b>(1, 0.5)</b> con <b>w = 2</b>.</>,
      setup: { ...initial, hx: -1, hy: 1.5, hw: 1 },
      score: (s) => Math.max(0, 1 - sameErr(s) / sameErr({ ...initial, hx: -1, hy: 1.5, hw: 1 })),
      solved: (s) => sameErr(s) < 0.06 && Math.abs(s.tx) + Math.abs(s.ty) + Math.abs(s.py) < 0.01,
      readout: (s) => {
        const p = divide(h(s))
        return <>h = ({fmt(s.hx, 2)}, {fmt(s.hy, 2)}, {fmt(s.hw, 2)}) → {p ? `(${fmt(p[0], 2)}, ${fmt(p[1], 2)})` : 'dirección'}</>
      },
      hints: ['Primero poné w = 2. El punto se va a mover: está bien.', 'Después multiplicá: x = 1 · 2, y = 0.5 · 2.'],
      solution: { hx: 2, hy: 1, hw: 2 },
    },
    {
      id: 'vanish',
      goal: <>Elegí la <b>fila de w</b> (p) para que el piso converja al <b>punto de fuga marcado</b>, en y = {fmt(VANISH[1], 2)}.</>,
      setup: { ...initial, py: 0.2 },
      score: (s) => Math.max(0, 1 - Math.abs(s.py - 0.8) / 0.6),
      solved: (s) => Math.abs(s.py - 0.8) < 0.015 && Math.abs(s.tx) + Math.abs(s.ty) < 0.01,
      readout: (s) => <>p = {fmt(s.py, 2)} · fuga en y = {s.py > 0.01 ? fmt(1 / s.py, 2) : '∞'}</>,
      hints: ['La fuga es adonde va la dirección (0, 1, 0).', 'La matriz la lleva a (0, 1, p). Dividí por w.', 'y = 1 / p. Para y = 1.25, p = 0.8.'],
      solution: { py: 0.8 },
    },
    {
      id: 'immune',
      goal: <>Con la traslación puesta, encontrá un vector (no nulo) al que <b>la matriz no le cambie nada</b>.</>,
      setup: { ...initial, tx: 1, ty: 0.5 },
      score: (s) => Math.max(0, 1 - Math.abs(s.hw)),
      solved: (s) => Math.abs(s.hw) < 0.01 && Math.hypot(s.hx, s.hy) > 0.1 && Math.abs(s.py) < 0.01 && Math.abs(s.tx) + Math.abs(s.ty) > 0.5,
      readout: (s) => {
        const hp = applyM(s, h(s))
        return <>h = ({fmt(s.hx, 2)}, {fmt(s.hy, 2)}, {fmt(s.hw, 2)}) → M·h = ({fmt(hp[0], 2)}, {fmt(hp[1], 2)}, {fmt(hp[2], 2)})</>
      },
      hints: ['La traslación suma tx · w y ty · w.', '¿Con qué w esas sumas valen 0?'],
      solution: { hw: 0 },
    },
  ],
  questions: [
    {
      id: 'same',
      prompt: '¿(2, 4, 2) y (1, 2, 1) representan el mismo punto?',
      step: 1,
      options: [
        { id: 'yes', label: 'Sí: los dos dan (1, 2) al dividir por w', correct: true, why: 'Están sobre el mismo rayo desde el origen.' },
        { id: 'no', label: 'No: (2, 4, 2) es el doble de lejos', why: 'Como vectores son distintos, pero como puntos son el mismo: se divide por w.' },
        { id: 'dir', label: 'No: el primero es una dirección', why: 'Una dirección tiene w = 0. Acá w vale 2.' },
      ],
    },
    {
      id: 'inf',
      prompt: 'Con w = 0, ¿dónde corta el rayo al plano w = 1?',
      step: 3,
      options: [
        { id: 'never', label: 'En ningún lado: es paralelo. Representa una dirección (un punto en el infinito)', correct: true, why: 'Dividir por 0 no da un punto; da una dirección.' },
        { id: 'origin', label: 'En el origen', why: 'El origen del plano es (0, 0, 1), y ese rayo tiene w = 1, no 0.' },
        { id: 'xy', label: 'En (x, y)', why: 'Eso pasa con w = 1. Con w = 0 el rayo nunca llega al plano.' },
      ],
    },
    {
      id: 'normals',
      prompt: '¿Por qué las normales y las direcciones se transforman con w = 0?',
      step: 5,
      options: [
        { id: 'translate', label: 'Para que la traslación no las afecte: una dirección no tiene posición', correct: true, why: 'La columna de traslación se multiplica por w = 0.' },
        { id: 'length', label: 'Para que queden de largo 1', why: 'w = 0 no normaliza nada; eso hay que hacerlo aparte.' },
        { id: 'fast', label: 'Porque es más rápido', why: 'El costo es el mismo; es una cuestión de significado.' },
      ],
    },
    {
      id: 'persp',
      prompt: '¿Qué tiene una matriz que produce perspectiva?',
      step: 6,
      options: [
        { id: 'row', label: 'Una última fila distinta de (0, 0, 1): w depende de la posición', correct: true, why: 'Después, dividir por w achica lo que tiene w grande (lo lejano).' },
        { id: 'scale', label: 'Una escala menor que 1', why: 'Escalar achica todo por igual; la perspectiva achica según la distancia.' },
        { id: 'trans', label: 'Una traslación grande', why: 'Trasladar mueve todo lo mismo; no hace converger las líneas.' },
      ],
    },
  ],
  uses: [
    {
      tag: 'Juegos',
      title: 'Posición con w = 1, velocidad con w = 0',
      body: <>La misma matriz del objeto mueve su posición y gira su velocidad, sus normales y la dirección en la que dispara. Si a una dirección le das w = 1, la traslación se le suma: la flecha cambia según dónde esté la nave.</>,
      Demo: ShipVelocity,
    },
    {
      tag: 'Motores 3D',
      title: 'applyMatrix4 o transformDirection',
      body: <>three.js tiene las dos versiones. <code>applyMatrix4</code> trata al vector como punto (w = 1, y divide por w); <code>transformDirection</code>, como dirección (w = 0) y además normaliza. Una luz direccional es eso mismo: un vector con w = 0, sin posición.</>,
      code: 'p.applyMatrix4(mesh.matrixWorld)        // punto: se traslada\nd.transformDirection(mesh.matrixWorld)  // dirección: solo gira',
    },
    {
      tag: 'Web',
      title: 'El perspective() de CSS es una fila de w',
      body: <>Los transforms 3D de CSS son matrices 4×4 homogéneas. <code>perspective(800px)</code> pone −1/800 en la fila de w: w = 1 − z/800. Un elemento a z = −400px queda con w = 1.5 y se ve al 67 % de su tamaño.</>,
      code: "el.style.transform = 'perspective(800px) translateZ(-400px)'\ngetComputedStyle(el).transform // 'matrix3d(…)'",
    },
  ],
  video: { title: 'Homogeneous Coordinates', source: 'Song Ho Ahn (artículo en inglés)', url: 'https://www.songho.ca/math/homogeneous/homogeneous.html' },
  links: [{ label: 'Wikipedia — Coordenadas homogéneas', url: 'https://es.wikipedia.org/wiki/Coordenadas_homog%C3%A9neas' }],
})
