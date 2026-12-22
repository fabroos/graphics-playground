'use client'
import { mat3, vec2 } from '@pg/math'
import { Arrow, Dot, Plot2D, Polygon, Text } from '@/components/viz/plot2d'
import { DemoNote, Eq, PanelSection, Segmented, Slider, V } from '@/components/viz/controls'
import { C, fmt } from '@/components/viz/colors'
import { useState } from 'react'
import { defineLesson, type DemoProps } from '../types'

type Order = 'TRS' | 'SRT'
type S = { tx: number; ty: number; rot: number; sc: number; order: Order; stage: number; trail: boolean; showW: boolean }
const initial: S = { tx: 2.2, ty: 0.8, rot: 60, sc: 1.6, order: 'TRS', stage: 3, trail: true, showW: false }

const HOUSE = [[-0.5, 0], [0.5, 0], [0.5, 0.6], [0, 1], [-0.5, 0.6]]
const DOOR = [[-0.12, 0], [0.12, 0], [0.12, 0.35], [-0.12, 0.35]]
type Op = 'S' | 'R' | 'T'
/** En qué orden se APLICAN (de derecha a izquierda en la fórmula). */
const applied = (o: Order): Op[] => (o === 'TRS' ? ['S', 'R', 'T'] : ['T', 'R', 'S'])

function opMatrix(op: Op, s: S, f: number) {
  if (op === 'S') return mat3.fromScaling(mat3.create(), [1 + (s.sc - 1) * f, 1 + (s.sc - 1) * f])
  if (op === 'R') return mat3.fromRotation(mat3.create(), ((s.rot * Math.PI) / 180) * f)
  return mat3.fromTranslation(mat3.create(), [s.tx * f, s.ty * f])
}
/** Matriz compuesta, con el paso `stage` (0..3) aplicado parcialmente para animar. */
export function composite(s: S, stage = s.stage) {
  const m = mat3.create()
  applied(s.order).forEach((op, k) => {
    const f = Math.max(0, Math.min(1, stage - k))
    mat3.multiply(m, opMatrix(op, s, f), m)
  })
  return m
}
const tf = (m: ArrayLike<number>, pts: number[][]) => pts.map((p) => Array.from(mat3.transformPoint2([0, 0], m, p)))

function House({ m, color, opacity = 1, dashed, fill }: { m: ArrayLike<number>; color: string; opacity?: number; dashed?: boolean; fill?: string }) {
  return (
    <>
      <Polygon points={tf(m, HOUSE)} stroke={color} fill={fill ?? 'none'} width={2} opacity={opacity} dashed={dashed} />
      <Polygon points={tf(m, DOOR)} stroke={color} width={1.5} opacity={opacity} dashed={dashed} />
    </>
  )
}

function Demo({ state: s, challenge }: DemoProps<S>) {
  const m = composite(s)
  const ghost = challenge?.target as { m: number[] } | undefined
  const ops = applied(s.order)
  return (
    <Plot2D view={{ x: [-4.5, 4.5], y: [-3, 3] }} width={720} height={480} ariaLabel="Componer transformaciones">
      {ghost && <House m={ghost.m} color={C.d} fill="rgba(217,130,43,0.12)" dashed />}
      <House m={mat3.create()} color={C.muted} opacity={0.6} dashed />
      {s.trail &&
        [1, 2].map((k) =>
          s.stage > k + 0.02 ? <House key={k} m={composite(s, k)} color={C.b} opacity={0.3} /> : null,
        )}
      <House m={m} color={C.ink} fill="rgba(62,99,221,0.12)" />
      <Dot at={[0, 0]} r={4} />
      {s.showW && (
        <>
          <Arrow to={vec2.scale([0, 0], Array.from(mat3.transformVector2([0, 0], m, [1, 0])), 1)} color={C.a} label="dir (w=0)" />
          <Arrow from={tf(m, [[0, 0]])[0]} to={tf(m, [[0.5, 0.6]])[0]} color={C.r} dashed width={2} />
          <Dot at={tf(m, [[0.5, 0.6]])[0]} color={C.r} label="punto (w=1)" />
        </>
      )}
      <Text at={[-4.3, 2.7]} weight={600} mono={false}>
        {`orden de aplicación: ${ops.join(' → ')}`}
      </Text>
      <Text at={[-4.3, 2.35]} color={C.muted} mono={false}>
        {`paso ${Math.min(3, Math.floor(s.stage + 1e-6))} de 3`}
      </Text>
    </Plot2D>
  )
}

function Mat({ m }: { m: ArrayLike<number> }) {
  return (
    <div className="flex items-center gap-2 font-mono text-[13px] tabular-nums">
      <span className="text-2xl font-light text-zinc-300">[</span>
      <div className="grid grid-cols-3 gap-x-3">
        {[0, 1, 2].map((r) =>
          [0, 1, 2].map((c) => (
            <span key={`${r}${c}`} className={c === 2 && r < 2 ? 'font-semibold text-[#d9822b]' : r === 2 ? 'text-zinc-400' : 'text-zinc-800'}>
              {fmt(m[c * 3 + r])}
            </span>
          )),
        )}
      </div>
      <span className="text-2xl font-light text-zinc-300">]</span>
    </div>
  )
}

function Panel({ state: s, set }: DemoProps<S>) {
  return (
    <div className="space-y-4">
      <PanelSection title="Orden">
        <Segmented value={s.order} onChange={(order) => set({ order })} options={[{ value: 'TRS', label: 'T · R · S' }, { value: 'SRT', label: 'S · R · T' }]} />
        <p className="text-[12.5px] leading-snug text-zinc-600">Se lee de derecha a izquierda: en T·R·S primero escala, después rota y al final traslada.</p>
      </PanelSection>
      <PanelSection title="Aplicar paso a paso">
        <Slider label="paso" value={s.stage} min={0} max={3} step={0.01} format={(v) => `${v.toFixed(2)} / 3`} onChange={(stage) => set({ stage })} />
      </PanelSection>
      <PanelSection title="Parámetros">
        <Slider label="traslación x" value={s.tx} min={-3} max={3} step={0.01} onChange={(tx) => set({ tx })} />
        <Slider label="traslación y" value={s.ty} min={-2} max={2} step={0.01} onChange={(ty) => set({ ty })} />
        <Slider label="rotación" value={s.rot} min={-180} max={180} step={1} format={(v) => `${v.toFixed(0)}°`} onChange={(rot) => set({ rot })} />
        <Slider label="escala" value={s.sc} min={0.3} max={2.5} step={0.01} onChange={(sc) => set({ sc })} />
      </PanelSection>
      <PanelSection title="Matriz 3×3 (homogénea)">
        <Mat m={composite(s)} />
        <p className="text-[12.5px] leading-snug text-zinc-600">
          La <V c={C.d}>tercera columna</V> es la traslación. Un punto (x, y, <b>1</b>) la recibe; una dirección (x, y, <b>0</b>) no.
        </p>
      </PanelSection>
    </div>
  )
}

/* ---------- ¿Dónde se usa? ---------- */

const LINKS = [1.5, 1.15, 0.6]
const BASE: [number, number] = [-1.2, -1.85]
/** Brazo robot: cada articulación es hija de la anterior. mundo(i) = mundo(i − 1) · T(largo) · R(ángulo). */
function RobotArm() {
  const [ang, setAng] = useState([70, -45, -40])
  const mats: ArrayLike<number>[] = []
  let m = mat3.fromTranslation(mat3.create(), BASE)
  LINKS.forEach((len, k) => {
    m = mat3.multiply(mat3.create(), m, mat3.fromRotation(mat3.create(), (ang[k] * Math.PI) / 180))
    mats.push(m)
    m = mat3.multiply(mat3.create(), m, mat3.fromTranslation(mat3.create(), [len, 0]))
  })
  const joints = mats.map((mm) => Array.from(mat3.transformPoint2([0, 0], mm, [0, 0])))
  const tip = Array.from(mat3.transformPoint2([0, 0], m, [0, 0]))
  const colors = [C.a, C.b, C.r]
  return (
    <div>
      <Plot2D view={{ x: [-4, 4], y: [-2, 2] }} width={560} height={280} axes={false} ticks={false} ariaLabel="Un brazo robot de tres articulaciones">
        <Polygon points={[[BASE[0] - 0.5, -2], [BASE[0] + 0.5, -2], [BASE[0] + 0.3, BASE[1]], [BASE[0] - 0.3, BASE[1]]]} fill={C.ink} stroke={C.ink} />
        {mats.map((mm, k) => (
          <Polygon key={k} points={[[0, -0.09], [LINKS[k], -0.06], [LINKS[k], 0.06], [0, 0.09]].map((p) => Array.from(mat3.transformPoint2([0, 0], mm, p)))} fill={colors[k]} stroke={colors[k]} width={2} />
        ))}
        {joints.map((j, k) => (
          <Dot key={k} at={j} r={6} color="#fff" hollow />
        ))}
        <Dot at={tip} r={5} color={C.d} />
        <Text at={[-3.85, 1.7]} size={12}>punta = ({fmt(tip[0])}, {fmt(tip[1])})</Text>
        <Text at={[-3.85, 1.42]} size={11} color={C.muted}>M_hombro · M_codo · M_muñeca · (0, 0, 1)</Text>
      </Plot2D>
      <div className="grid grid-cols-3 gap-4 px-4 pt-2">
        {['hombro', 'codo', 'muñeca'].map((n, k) => (
          <Slider key={n} label={n} value={ang[k]} min={-150} max={150} step={1} color={colors[k]} format={(v) => `${v.toFixed(0)}°`} onChange={(v) => setAng(ang.map((a, i) => (i === k ? v : a)))} />
        ))}
      </div>
      <DemoNote>mové el hombro: el codo y la muñeca lo siguen sin cambiar sus ángulos · cada pieza multiplica su matriz por la de su padre</DemoNote>
    </div>
  )
}

/** CSS aplica las funciones de transform de derecha a izquierda, como T · R · S. */
function CssOrder() {
  const [deg, setDeg] = useState(40)
  const W = 560, H = 230
  const card = (ox: number, label: string, tf: string) => (
    <g>
      <text x={ox - 125} y={26} fontSize={12.5} className="font-mono" fill={C.ink}>{label}</text>
      <circle cx={ox - 60} cy={120} r={4} fill={C.ink} />
      <rect x={ox - 60 - 34} y={120 - 22} width={68} height={44} rx={6} fill="none" stroke={C.faint} strokeDasharray="4 4" />
      <g transform={`translate(${ox - 60} 120) ${tf}`}>
        <rect x={-34} y={-22} width={68} height={44} rx={6} fill={C.b} opacity={0.85} />
        <rect x={10} y={-22} width={24} height={44} rx={6} fill={C.ink} opacity={0.5} />
      </g>
    </g>
  )
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="block w-full select-none" role="img" aria-label="El mismo par de transformaciones en dos órdenes distintos">
        <rect width={W} height={H} fill="#fff" />
        <line x1={W / 2} x2={W / 2} y1={12} y2={H - 12} stroke={C.faint} />
        {card(150, `translateX(80px) rotate(${deg}deg)`, `translate(80 0) rotate(${deg})`)}
        {card(430, `rotate(${deg}deg) translateX(80px)`, `rotate(${deg}) translate(80 0)`)}
        <text x={30} y={46} fontSize={11} className="font-mono" fill={C.muted}>gira en su lugar</text>
        <text x={310} y={46} fontSize={11} className="font-mono" fill={C.muted}>orbita el punto de origen</text>
      </svg>
      <div className="px-4 pt-2">
        <Slider label="ángulo" value={deg} min={-180} max={180} step={1} format={(v) => `${v.toFixed(0)}°`} onChange={setDeg} />
      </div>
      <DemoNote>mové el ángulo · mismas dos funciones, distinto orden: la de más a la derecha se aplica primero (el punto negro es donde estaba la tarjeta)</DemoNote>
    </div>
  )
}

const target: S = { ...initial, tx: 2, ty: 1, rot: 90, sc: 1.5, order: 'TRS', stage: 3 }
const targetM = Array.from(composite(target))
const errTo = (s: S) => {
  const m = composite({ ...s, stage: 3 })
  let e = 0
  for (let i = 0; i < 9; i++) e += Math.abs(m[i] - targetM[i])
  return e
}

export default defineLesson<S>({
  id: 'm01.11',
  module: 'm01',
  slug: 'componer-transformaciones',
  number: '01.11',
  title: 'Componer transformaciones: el orden importa',
  intro: (
    <>
      Escalar, rotar y trasladar se combinan <b>multiplicando matrices</b>. Pero A·B no es B·A: el mismo trío en otro orden deja el objeto en otro lugar. Y para que trasladar sea una matriz, sumamos una coordenada: <b>w</b>.
    </>
  ),
  initial,
  Demo,
  Panel,
  steps: [
    { caption: <>Una casa en el origen. Queremos escalarla, rotarla y llevarla a otro lado: <b>M = T · R · S</b>.</>, state: { ...initial, order: 'TRS', stage: 0, showW: false }, duration: 4.5 },
    { caption: <>La fórmula se aplica de <b>derecha a izquierda</b>. Primero S: escala desde el origen.</>, state: { stage: 1 }, duration: 3.5, tween: 2 },
    { caption: <>Después R: rota alrededor del origen (donde todavía está la casa).</>, state: { stage: 2 }, duration: 3.5, tween: 2 },
    { caption: <>Al final T: la lleva a su lugar. Así arma three cada objeto: <code>matrix = T · R · S</code>.</>, state: { stage: 3 }, duration: 4.5, tween: 2 },
    { caption: <>Ahora al revés: <b>S · R · T</b>. Primero trasladamos…</>, state: { order: 'SRT', stage: 0 }, duration: 2.5, tween: 0.6 },
    { caption: <>…la casa se va a su destino sin girar todavía.</>, state: { stage: 1 }, duration: 2.5, tween: 2 },
    { caption: <>…y al rotar, la casa <b>orbita alrededor del origen</b> en vez de girar sobre sí misma.</>, state: { stage: 2 }, duration: 4, tween: 2.5 },
    { caption: <>La escala también se aplica desde el origen y la aleja. Terminó en otro lado: <b>A·B ≠ B·A</b>.</>, state: { stage: 3 }, duration: 5, tween: 2 },
    { caption: <>¿Cómo entra la traslación en una matriz? Con <b>coordenadas homogéneas</b>: el punto es (x, y, 1) y la tercera columna se le suma. Una dirección (x, y, 0) solo rota y escala.</>, state: { order: 'TRS', showW: true }, duration: 7 },
  ],
  comparisons: [
    { id: 'order', label: 'Orden', options: [{ label: 'T · R · S', state: { order: 'TRS' } }, { label: 'S · R · T', state: { order: 'SRT' }, note: 'Trasladar primero hace que rotar y escalar "orbiten" el origen.' }] },
    { id: 'w', label: 'Punto vs dirección', options: [{ label: 'Oculto', state: { showW: false } }, { label: 'w = 1 vs w = 0', state: { showW: true } }] },
  ],
  challenges: [
    {
      id: 'match',
      goal: <>Con el orden <b>T·R·S</b>, llevá la casa a la del fantasma naranja (posición, giro y tamaño).</>,
      setup: { tx: 0, ty: 0, rot: 0, sc: 1, order: 'TRS', stage: 3, trail: false, showW: false },
      target: { m: targetM },
      score: (s) => 1 - Math.min(1, errTo(s) / 6),
      solved: (s) => errTo(s) < 0.12 && s.order === 'TRS',
      readout: (s) => <>diferencia = {fmt(errTo(s), 2)}</>,
      hints: ['Empezá por la rotación y la escala: compará la orientación del techo y el tamaño.', 'Gira un cuarto de vuelta y mide 1.5 veces más. Después mové la traslación hasta el centro de la base del fantasma.'],
      solution: { tx: 2, ty: 1, rot: 90, sc: 1.5 },
    },
    {
      id: 'match-srt',
      goal: <>Ahora con el orden <b>S·R·T</b> (traslada primero): llegá al <b>mismo</b> fantasma.</>,
      setup: { tx: 2, ty: 1, rot: 90, sc: 1.5, order: 'SRT', stage: 3, trail: true, showW: false },
      target: { m: targetM },
      score: (s) => 1 - Math.min(1, errTo(s) / 6),
      solved: (s) => errTo(s) < 0.12 && s.order === 'SRT',
      readout: (s) => <>diferencia = {fmt(errTo(s), 2)} · t = ({fmt(s.tx)}, {fmt(s.ty)})</>,
      hints: ['La rotación y la escala son las mismas; lo que cambia es la traslación.', 'Después de trasladar, la rotación de 90° y la escala ×1.5 mueven también ese desplazamiento. Necesitás un t que, rotado 90° y escalado 1.5, dé (2, 1).', 't = (1, −2) / 1.5 ≈ (0.67, −1.33).'],
      solution: { tx: 0.6667, ty: -1.3333, rot: 90, sc: 1.5 },
    },
  ],
  questions: [
    {
      id: 'first',
      prompt: 'En M = T · R · S, ¿qué se le aplica primero al objeto?',
      step: 1,
      options: [
        { id: 's', label: 'S (escala)', correct: true, why: 'M·p = T·(R·(S·p)): la matriz más cercana al punto actúa primero.' },
        { id: 't', label: 'T (traslación)', why: 'T está a la izquierda: es lo último que se aplica.' },
        { id: 'all', label: 'Las tres a la vez, el orden no importa', why: 'Importa: con S·R·T el resultado es otro (mirá el paso 8).' },
      ],
    },
    {
      id: 'orbit',
      prompt: 'Trasladaste un objeto y después lo rotaste. ¿Qué viste?',
      step: 6,
      options: [
        { id: 'orbit', label: 'Giró alrededor del origen, como en una órbita', correct: true, why: 'Las rotaciones siempre giran alrededor del origen; si el objeto ya no está ahí, orbita.' },
        { id: 'spin', label: 'Giró sobre su propio centro', why: 'Eso pasa si rotás antes de trasladar (T·R).' },
        { id: 'none', label: 'Nada: la rotación no afecta a objetos trasladados', why: 'La rotación afecta a todo el espacio.' },
      ],
    },
    {
      id: 'w',
      prompt: '¿Por qué una dirección (como una normal) se multiplica con w = 0?',
      step: 8,
      options: [
        { id: 'no-t', label: 'Para que la traslación no la afecte', correct: true, why: 'Con w = 0 la tercera columna se multiplica por 0: solo rota y escala.' },
        { id: 'norm', label: 'Para que quede normalizada', why: 'w no tiene que ver con el largo.' },
        { id: 'perf', label: 'Porque es más rápido', why: 'Es por corrección: trasladar una dirección no tiene sentido.' },
      ],
    },
  ],
  uses: [
    {
      tag: 'Motores 3D',
      title: 'Jerarquías: un brazo robot',
      body: <>En three.js, si hacés <code>codo.add(muñeca)</code>, la matriz de la muñeca en el mundo es la del padre por la suya: <code>matrixWorld = parent.matrixWorld · matrix</code>. Girás el hombro y todo lo que cuelga lo sigue. Igual un sistema solar: la luna es hija del planeta.</>,
      code: 'shoulder.add(elbow); elbow.add(wrist)\nshoulder.rotation.z = 0.5 // el codo y la muñeca vienen con él',
      Demo: RobotArm,
    },
    {
      tag: 'Web',
      title: 'El orden en CSS transform',
      body: <>CSS aplica las funciones de <code>transform</code> de derecha a izquierda, como T · R · S. <code>translateX(80px) rotate(40deg)</code> rota la tarjeta en su lugar y después la corre; al revés, primero la corre y la rotación la hace orbitar.</>,
      Demo: CssOrder,
    },
    {
      tag: 'Creative dev',
      title: 'position, rotation y scale de three.js',
      body: <>Cada Object3D guarda tres valores sueltos y en cada frame arma <code>matrix = T · R · S</code>: primero escala, después rota y al final traslada. Por eso un mesh escalado y rotado nunca "orbita" por accidente.</>,
      code: 'mesh.matrix.compose(mesh.position, mesh.quaternion, mesh.scale)\n// es lo que hace updateMatrix(): T · R · S',
    },
  ],
  video: { title: 'Matrix multiplication as composition', source: '3Blue1Brown · Essence of linear algebra, cap. 4', url: 'https://www.youtube.com/watch?v=XkY2DOUCWMU', youtubeId: 'XkY2DOUCWMU' },
  links: [
    { label: '3Blue1Brown — Three-dimensional linear transformations (cap. 5)', url: 'https://www.youtube.com/watch?v=rHLEWRxRGiM' },
    { label: 'WebGL2 Fundamentals — 2D matrices', url: 'https://webgl2fundamentals.org/webgl/lessons/webgl-2d-matrices.html' },
  ],
})
