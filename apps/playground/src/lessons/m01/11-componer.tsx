'use client'
import { mat3, vec2 } from '@pg/math'
import { Arrow, Dot, Plot2D, Polygon, Text } from '@/components/viz/plot2d'
import { Eq, PanelSection, Segmented, Slider, V } from '@/components/viz/controls'
import { C, fmt } from '@/components/viz/colors'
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
  video: { title: 'Matrix multiplication as composition', source: '3Blue1Brown · Essence of linear algebra, cap. 4', url: 'https://www.youtube.com/watch?v=XkY2DOUCWMU', youtubeId: 'XkY2DOUCWMU' },
  links: [
    { label: '3Blue1Brown — Three-dimensional linear transformations (cap. 5)', url: 'https://www.youtube.com/watch?v=rHLEWRxRGiM' },
    { label: 'WebGL2 Fundamentals — 2D matrices', url: 'https://webgl2fundamentals.org/webgl/lessons/webgl-2d-matrices.html' },
  ],
})
