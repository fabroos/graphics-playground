'use client'
import { vec2 } from '@pg/math'
import { Arc, Arrow, Dot, Handle, Plot2D, RightAngle, Segment, TargetRing, Text } from '@/components/viz/plot2d'
import { Big, Eq, PanelSection, V } from '@/components/viz/controls'
import { C, fmt } from '@/components/viz/colors'
import { Mini, MiniArrow, MiniCircle } from '@/components/viz/mini'
import { defineLesson, type DemoProps } from '../types'

type S = { v: number[]; tri: boolean; unit: boolean; circle: boolean }
const initial: S = { v: [3, 2], tri: false, unit: false, circle: false }

function Demo({ state: s, set, challenge }: DemoProps<S>) {
  const n = vec2.normalize([0, 0], s.v)
  const len = vec2.length(s.v)
  const targetDeg = challenge?.target?.deg as number | undefined
  return (
    <Plot2D view={{ x: [-4.5, 4.5], y: [-3, 3] }} width={720} height={480} ariaLabel="Magnitud y normalización">
      {(s.circle || s.unit) && <Arc r={1} start={0} end={Math.PI * 2 - 1e-3} color={C.muted} width={1.25} />}
      {targetDeg !== undefined && <TargetRing at={[Math.cos((targetDeg * Math.PI) / 180), Math.sin((targetDeg * Math.PI) / 180)]} r={0.16} />}
      {s.tri && (
        <>
          <Segment a={[0, 0]} b={[s.v[0], 0]} color={C.ink} width={2} />
          <Segment a={[s.v[0], 0]} b={s.v} color={C.ink} width={2} />
          {Math.abs(s.v[0]) > 0.3 && Math.abs(s.v[1]) > 0.3 && <RightAngle at={[s.v[0], 0]} u={[-s.v[0], 0]} v={[0, s.v[1]]} size={0.2} />}
          <Text at={[s.v[0] / 2, 0]} dy={s.v[1] >= 0 ? 18 : -8} anchor="middle">x = {fmt(s.v[0], 1)}</Text>
          <Text at={[s.v[0], s.v[1] / 2]} dx={s.v[0] >= 0 ? 8 : -8} anchor={s.v[0] >= 0 ? 'start' : 'end'}>y = {fmt(s.v[1], 1)}</Text>
        </>
      )}
      <Arrow to={s.v} color={C.a} label={`|v| = ${fmt(len)}`} />
      {s.unit && (len > 1e-6 ? <Arrow to={n} color={C.r} width={4} label="v̂" labelOffset={[-22, -10]} /> : <Text at={[0, 0]} dx={10} dy={-10} color={C.r}>normalize(0) = (0, 0)</Text>)}
      <Dot at={[0, 0]} r={3.5} />
      <Handle at={s.v} color={C.a} snap={0.05} onChange={(p) => set({ v: p })} />
    </Plot2D>
  )
}

function Panel({ state: s }: DemoProps<S>) {
  const len = vec2.length(s.v)
  const n = vec2.normalize([0, 0], s.v)
  return (
    <div className="space-y-4">
      <PanelSection title="Magnitud">
        <Big c={C.a}>|v| = {fmt(len)}</Big>
        <Eq>
          √(<V c={C.a}>{fmt(s.v[0])}</V>² + <V c={C.a}>{fmt(s.v[1])}</V>²) = √{fmt(vec2.lengthSq(s.v))}
        </Eq>
        <p className="text-[12.5px] leading-snug text-zinc-500">Pitágoras: la flecha es la hipotenusa del triángulo que forman sus componentes.</p>
      </PanelSection>
      <PanelSection title="Normalizado">
        <Eq>
          <V c={C.r}>v̂</V> = v / |v| = ({fmt(n[0])}, {fmt(n[1])})
        </Eq>
        <Eq className="text-zinc-500">|v̂| = {fmt(vec2.length(n))}</Eq>
      </PanelSection>
    </div>
  )
}

const unitOpt = (v: [number, number], ok?: boolean) => (
  <Mini view={2.6}>
    <MiniCircle r={1} />
    <MiniArrow to={[1.6, 1.2]} color={C.a} w={0.08} dashed />
    <MiniArrow to={v} color={ok ? C.r : C.r} />
  </Mini>
)

export default defineLesson<S>({
  id: 'm01.02',
  module: 'm01',
  slug: 'magnitud-y-normalizacion',
  number: '01.02',
  title: 'Magnitud y normalización',
  intro: (
    <>
      La <b>magnitud</b> es el largo de la flecha. <b>Normalizar</b> es quedarse solo con la dirección: el mismo vector, pero de largo 1. Normales, direcciones de luz y de cámara viven normalizadas.
    </>
  ),
  initial,
  Demo,
  Panel,
  steps: [
    { caption: <>Un vector v = (3, 2). ¿Cuánto mide la flecha?</>, state: { ...initial }, duration: 3.5 },
    { caption: <>Sus componentes forman un triángulo rectángulo. La flecha es la <b>hipotenusa</b>.</>, state: { tri: true }, duration: 4.5 },
    { caption: <>Pitágoras: <code>|v| = √(x² + y²)</code> = √13 ≈ 3.61.</>, state: {}, duration: 4.5 },
    { caption: <>Para normalizar dividimos cada componente por el largo. El resultado cae sobre el <b>círculo de radio 1</b>.</>, state: { tri: false, unit: true, circle: true }, duration: 5 },
    { caption: <>Mové v a donde quieras: v̂ siempre se queda en el círculo. Solo cambia su dirección.</>, state: { v: [-2.2, 2.5] }, duration: 4.5, tween: 2.5 },
    { caption: <>Por eso un shader normaliza las normales: para iluminar solo importa hacia dónde apuntan, no cuánto miden.</>, state: { v: [0.6, -2.8] }, duration: 5, tween: 2.5 },
    { caption: <>Caso borde: el vector cero no tiene dirección. Dividir por 0 daría NaN; @pg/math devuelve (0, 0).</>, state: { v: [0, 0] }, duration: 5, tween: 1.5 },
  ],
  comparisons: [
    { id: 'unit', label: 'Normalizar', options: [{ label: 'Solo v', state: { unit: false } }, { label: 'v y v̂', state: { unit: true, circle: true } }] },
    { id: 'tri', label: 'Pitágoras', options: [{ label: 'Oculto', state: { tri: false } }, { label: 'Triángulo', state: { tri: true } }] },
  ],
  challenges: [
    {
      id: 'len',
      goal: <>Hacé que <b>|v| = 2.5</b> (±0.03).</>,
      setup: { v: [1, 1], tri: true },
      score: (s) => 1 - Math.min(1, Math.abs(vec2.length(s.v) - 2.5) / 2.5),
      solved: (s) => Math.abs(vec2.length(s.v) - 2.5) <= 0.03,
      readout: (s) => <>|v| = {fmt(vec2.length(s.v), 3)}</>,
      hints: ['Todos los puntos a distancia 2.5 del origen forman un círculo.', 'Una opción fácil: (1.5, 2), porque 1.5² + 2² = 6.25.'],
      solution: { v: [1.5, 2] },
    },
    {
      id: 'dir',
      goal: <>Llevá <b>v̂</b> (la flecha verde) al marcador del círculo, a 135°.</>,
      setup: { v: [2, 1], unit: true, circle: true },
      target: { deg: 135 },
      score: (s) => {
        const n = vec2.normalize([0, 0], s.v)
        return (vec2.dot(n, [-Math.SQRT1_2, Math.SQRT1_2]) + 1) / 2
      },
      solved: (s) => vec2.length(s.v) > 0.2 && vec2.dot(vec2.normalize([0, 0], s.v), [-Math.SQRT1_2, Math.SQRT1_2]) > 0.9995,
      readout: (s) => {
        const n = vec2.normalize([0, 0], s.v)
        return <>v̂ = ({fmt(n[0])}, {fmt(n[1])})</>
      },
      hints: ['El largo de v no importa: solo su dirección.', 'Cualquier v con x = −y y x < 0 funciona, por ejemplo (−2, 2).'],
      solution: { v: [-2, 2] },
    },
    {
      id: 'triple',
      goal: <>Encontrá un v con <b>componentes enteras</b> que mida <b>exactamente 5</b> (y que no esté sobre un eje).</>,
      setup: { v: [1, 1], tri: true },
      score: (s) => 1 - Math.min(1, Math.abs(vec2.length(s.v) - 5) / 5),
      solved: (s) => {
        const ix = Math.round(s.v[0]), iy = Math.round(s.v[1])
        return Math.abs(s.v[0] - ix) < 0.03 && Math.abs(s.v[1] - iy) < 0.03 && ix !== 0 && iy !== 0 && ix * ix + iy * iy === 25
      },
      readout: (s) => <>v = ({fmt(s.v[0], 2)}, {fmt(s.v[1], 2)}) · |v| = {fmt(vec2.length(s.v), 3)}</>,
      hints: ['Necesitás x² + y² = 25 con x e y enteros.', 'El triángulo 3-4-5 es famoso por algo.'],
      solution: { v: [4, -3] },
    },
  ],
  questions: [
    {
      id: '34',
      prompt: '¿Cuánto mide el vector (3, 4)?',
      step: 2,
      options: [
        { id: '5', label: '5', correct: true, why: '√(9 + 16) = √25 = 5.' },
        { id: '7', label: '7', why: 'Sumar componentes no da el largo: hay que usar Pitágoras.' },
        { id: '25', label: '25', why: 'Eso es el largo al cuadrado (lengthSq). Falta la raíz.' },
        { id: '1', label: '1', why: 'Mide 1 recién después de normalizarlo.' },
      ],
    },
    {
      id: 'which-unit',
      prompt: 'La flecha punteada es v. ¿Cuál es v normalizado?',
      visual: true,
      step: 3,
      options: [
        { id: 'ok', label: unitOpt([0.8, 0.6], true), correct: true, why: 'Misma dirección que v y termina justo en el círculo de radio 1.' },
        { id: 'long', label: unitOpt([1.6, 1.2]), why: 'Esa es v misma: mide 2, no 1.' },
        { id: 'wrongdir', label: unitOpt([0.6, 0.8]), why: 'Mide 1, pero la dirección cambió: normalizar no gira.' },
        { id: 'short', label: unitOpt([0.4, 0.3]), why: 'Misma dirección pero mide 0.5: no llega al círculo.' },
      ],
    },
    {
      id: 'sq',
      prompt: 'Para saber cuál de dos enemigos está más cerca, ¿por qué alcanza con comparar lengthSq?',
      options: [
        { id: 'order', label: 'Porque la raíz no cambia el orden y es más barato no calcularla', correct: true, why: 'Si a² < b² (con a, b ≥ 0) entonces a < b. Te ahorrás un sqrt por enemigo.' },
        { id: 'exact', label: 'Porque lengthSq es más preciso', why: 'La precisión es parecida; la ventaja es de costo.' },
        { id: 'same', label: 'Porque length y lengthSq dan el mismo número', why: 'Solo coinciden cuando el largo es 0 o 1.' },
      ],
    },
  ],
  video: { title: "The Simple Yet Powerful Math We Don't Talk About", source: 'Freya Holmér · charla', url: 'https://www.youtube.com/watch?v=NzjF1pdlK7Y', youtubeId: 'NzjF1pdlK7Y' },
  links: [{ label: 'Scratchapixel — Math operations on points and vectors (length, normalize)', url: 'https://www.scratchapixel.com/lessons/mathematics-physics-for-computer-graphics/geometry/math-operations-on-points-and-vectors.html' }],
})
