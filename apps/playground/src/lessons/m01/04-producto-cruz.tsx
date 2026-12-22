'use client'
import { vec3 } from '@pg/math'
import { Arrow3, Label3, Line3, Poly3, Scene3D } from '@/components/viz/scene3d'
import { Big, Eq, PanelSection, Slider, V } from '@/components/viz/controls'
import { C, fmt, fmtDeg, fp } from '@/components/viz/colors'
import { defineLesson, type DemoProps } from '../types'

type S = { aAng: number; bAng: number; aLen: number; bLen: number; lift: number; para: boolean; cross: boolean; swap: boolean; yaw: number; pitch: number; tri: boolean }
const initial: S = { aAng: 0, bAng: 70, aLen: 1.6, bLen: 1.4, lift: 0, para: false, cross: false, swap: false, yaw: 0.7, pitch: 0.38, tri: false }

const rad = (d: number) => (d * Math.PI) / 180
/** a y b viven en el piso (plano xz); `lift` inclina b hacia arriba. */
function vecs(s: S) {
  const a = [Math.cos(rad(s.aAng)) * s.aLen, 0, -Math.sin(rad(s.aAng)) * s.aLen]
  const l = rad(s.lift)
  const b = [Math.cos(rad(s.bAng)) * Math.cos(l) * s.bLen, Math.sin(l) * s.bLen, -Math.sin(rad(s.bAng)) * Math.cos(l) * s.bLen]
  const c = s.swap ? vec3.cross([0, 0, 0], b, a) : vec3.cross([0, 0, 0], a, b)
  return { a, b, c }
}

function Demo({ state: s, set }: DemoProps<S>) {
  const { a, b, c } = vecs(s)
  const ab = vec3.add([0, 0, 0], a, b)
  return (
    <Scene3D width={720} height={480} yaw={s.yaw} pitch={s.pitch} distance={9.5} target={[0, 0.9, 0]} onOrbit={(yaw, pitch) => set({ yaw, pitch })}>
      {s.para && !s.tri && <Poly3 points={[[0, 0, 0], a, ab, b]} fill="rgba(217,130,43,0.16)" stroke={C.d} width={1.25} dashed />}
      {s.tri && <Poly3 points={[[0, 0, 0], a, b]} fill="rgba(217,130,43,0.22)" stroke={C.d} width={1.5} />}
      {s.cross && <Line3 a={[c[0], 0, c[2]]} b={c} color={C.faint} dashed width={1} />}
      <Arrow3 to={a} color={C.a} label={s.swap ? 'a (2.º)' : 'a'} />
      <Arrow3 to={b} color={C.b} label={s.swap ? 'b (1.º)' : 'b'} />
      {s.cross && <Arrow3 to={c} color={C.r} width={3.5} label={s.swap ? 'b × a' : 'a × b'} />}
      {s.para && <Label3 at={vec3.scale([0, 0, 0], ab, s.tri ? 0.33 : 0.5)} color={C.d}>{s.tri ? 'triángulo' : 'área'} = {fmt(vec3.length(c) * (s.tri ? 0.5 : 1))}</Label3>}
    </Scene3D>
  )
}

function Panel({ state: s, set }: DemoProps<S>) {
  const { a, b, c } = vecs(s)
  const first = s.swap ? b : a, second = s.swap ? a : b
  return (
    <div className="space-y-4">
      <PanelSection title={s.swap ? 'b × a' : 'a × b'}>
        <Big c={C.r}>
          ({fmt(c[0], 1)}, {fmt(c[1], 1)}, {fmt(c[2], 1)})
        </Big>
        <Eq className="text-[12.5px] leading-6">
          x = {fp(first[1], 1)}·{fp(second[2], 1)} − {fp(first[2], 1)}·{fp(second[1], 1)}
          <br />y = {fp(first[2], 1)}·{fp(second[0], 1)} − {fp(first[0], 1)}·{fp(second[2], 1)}
          <br />z = {fp(first[0], 1)}·{fp(second[1], 1)} − {fp(first[1], 1)}·{fp(second[0], 1)}
        </Eq>
        <Eq>
          |a × b| = {fmt(vec3.length(c))} = |a||b| sin {fmtDeg(vec3.angle(a, b))}
        </Eq>
      </PanelSection>
      <PanelSection title="Controles">
        <Slider label={<V c={C.a}>dirección de a</V>} value={s.aAng} min={-180} max={180} step={1} color={C.a} format={(v) => `${v.toFixed(0)}°`} onChange={(aAng) => set({ aAng })} />
        <Slider label={<V c={C.b}>dirección de b</V>} value={s.bAng} min={-180} max={180} step={1} color={C.b} format={(v) => `${v.toFixed(0)}°`} onChange={(bAng) => set({ bAng })} />
        <Slider label={<V c={C.b}>inclinación de b</V>} value={s.lift} min={-80} max={80} step={1} color={C.b} format={(v) => `${v.toFixed(0)}°`} onChange={(lift) => set({ lift })} />
        <Slider label={<V c={C.b}>largo de b</V>} value={s.bLen} min={0.2} max={3} step={0.05} color={C.b} onChange={(bLen) => set({ bLen })} />
      </PanelSection>
      <p className="text-[12px] text-zinc-400">Arrastrá el fondo para orbitar la cámara.</p>
    </div>
  )
}

const angleBetween = (s: S) => {
  const { a, b } = vecs(s)
  return (vec3.angle(a, b) * 180) / Math.PI
}

export default defineLesson<S>({
  id: 'm01.04',
  module: 'm01',
  slug: 'producto-cruz',
  number: '01.04',
  title: 'Producto cruz',
  intro: (
    <>
      Dos vectores 3D entran, <b>un vector perpendicular a ambos</b> sale. Su largo es el área del paralelogramo que forman, y su sentido dice para qué lado "gira" a hacia b. Así se calcula la normal de un triángulo.
    </>
  ),
  initial,
  Demo,
  Panel,
  steps: [
    { caption: <>Dos vectores apoyados en el piso: <b>a</b> y <b>b</b>.</>, state: { ...initial }, duration: 3.5 },
    { caption: <>a × b es un vector <b>perpendicular a los dos</b>: sale del piso.</>, state: { cross: true }, duration: 4.5 },
    { caption: <>Su largo es el <b>área del paralelogramo</b> que forman a y b.</>, state: { para: true }, duration: 4.5 },
    { caption: <>Si b se acerca a a, el paralelogramo se aplasta y a × b se achica…</>, state: { bAng: 12 }, duration: 4.5, tween: 2.5 },
    { caption: <>…y si son paralelos, el área es 0: <b>a × b = (0, 0, 0)</b>.</>, state: { bAng: 0 }, duration: 4, tween: 1.5 },
    { caption: <>A 90° el área es máxima: <code>|a|·|b|</code>.</>, state: { bAng: 90 }, duration: 4, tween: 2 },
    { caption: <>El orden importa: <b>b × a = −(a × b)</b>. Mano derecha: dedos de a hacia b, el pulgar marca el sentido.</>, state: { swap: true }, duration: 5.5 },
    { caption: <>Con tres vértices de un triángulo, (B − A) × (C − A) da su <b>normal</b>. Si el orden es antihorario, apunta "hacia afuera": así decide la GPU qué caras descartar.</>, state: { swap: false, tri: true, bAng: 60, yaw: 0.3, pitch: 0.9 }, duration: 7 },
  ],
  comparisons: [
    { id: 'order', label: 'Orden', options: [{ label: 'a × b', state: { swap: false } }, { label: 'b × a', state: { swap: true }, note: 'Mismo largo, sentido opuesto: el producto cruz es anticonmutativo.' }] },
    { id: 'area', label: 'Área', options: [{ label: 'Oculta', state: { para: false, tri: false } }, { label: 'Paralelogramo', state: { para: true, tri: false } }, { label: 'Triángulo', state: { para: true, tri: true }, note: 'Área del triángulo = |a × b| / 2.' }] },
  ],
  challenges: [
    {
      id: 'down',
      goal: <>Sin tocar el orden, hacé que <b>a × b apunte hacia abajo</b> (y &lt; 0) con largo de al menos 1.2.</>,
      setup: { cross: true, para: true, swap: false, bAng: 60 },
      score: (s) => {
        const { c } = vecs(s)
        const len = vec3.length(c)
        return len < 1e-6 ? 0 : Math.max(0, Math.min(1, (-c[1] / len + 1) / 2)) * Math.min(1, len / 1.2)
      },
      solved: (s) => {
        const { c } = vecs(s)
        return !s.swap && c[1] < -0.5 && vec3.length(c) >= 1.2
      },
      readout: (s) => {
        const { c } = vecs(s)
        return <>a × b = ({fmt(c[0], 1)}, {fmt(c[1], 1)}, {fmt(c[2], 1)})</>
      },
      hints: ['Regla de la mano derecha: si b queda "a la izquierda" de a mirando desde arriba, el pulgar sube.', 'Llevá b al otro lado de a: dirección de b negativa respecto de a.'],
      solution: { bAng: -80, lift: 0 },
    },
    {
      id: 'area3',
      goal: <>Hacé que el área del paralelogramo sea <b>3</b> (±0.05).</>,
      setup: { cross: true, para: true, bAng: 30, bLen: 1.2 },
      score: (s) => 1 - Math.min(1, Math.abs(vec3.length(vecs(s).c) - 3) / 3),
      solved: (s) => Math.abs(vec3.length(vecs(s).c) - 3) <= 0.05,
      readout: (s) => <>área = |a × b| = {fmt(vec3.length(vecs(s).c), 3)}</>,
      hints: ['Área = |a|·|b|·sin θ, y |a| = 1.6.', 'Con θ = 90°, necesitás |b| = 3 / 1.6 = 1.875.'],
      solution: { bAng: 90, lift: 0, bLen: 1.875 },
    },
    {
      id: 'zero',
      goal: <>Hacé que <b>a × b = 0</b> sin achicar b por debajo de 1.</>,
      setup: { cross: true, para: true, bAng: 120, bLen: 1.4 },
      score: (s) => 1 - Math.min(1, vec3.length(vecs(s).c) / 4),
      solved: (s) => vec3.length(vecs(s).c) < 0.06 && s.bLen >= 1,
      readout: (s) => <>|a × b| = {fmt(vec3.length(vecs(s).c), 3)} · ángulo = {fmt(angleBetween(s), 0)}°</>,
      hints: ['El área es cero cuando el paralelogramo se aplasta.', 'Poné b paralelo a a (mismo sentido u opuesto), sin inclinarlo.'],
      solution: { bAng: 180, lift: 0 },
    },
  ],
  questions: [
    {
      id: 'parallel',
      prompt: 'Si a y b son paralelos, ¿cuánto da a × b?',
      step: 4,
      options: [
        { id: 'zero', label: 'El vector cero', correct: true, why: 'El paralelogramo no tiene área: sin θ = 0.' },
        { id: 'max', label: 'El vector más largo posible', why: 'El máximo es a 90°, no con vectores paralelos.' },
        { id: 'a', label: 'Un vector igual a a', why: 'a × b siempre es perpendicular a a; nunca puede ser a.' },
        { id: 'one', label: 'El número 1', why: 'El producto cruz devuelve un vector, no un número.' },
      ],
    },
    {
      id: 'swap',
      prompt: '¿Qué relación hay entre a × b y b × a?',
      step: 6,
      options: [
        { id: 'neg', label: 'Son opuestos: b × a = −(a × b)', correct: true, why: 'Mismo largo, sentido contrario. Por eso el orden de los vértices importa.' },
        { id: 'eq', label: 'Son iguales', why: 'Eso vale para el producto punto, no para el cruz.' },
        { id: 'perp', label: 'Son perpendiculares entre sí', why: 'Están sobre la misma recta, solo cambia el sentido.' },
      ],
    },
    {
      id: 'tri',
      prompt: 'Un triángulo tiene aristas e1 y e2 con |e1 × e2| = 8. ¿Cuál es su área?',
      step: 7,
      options: [
        { id: '4', label: '4', correct: true, why: 'El triángulo es medio paralelogramo: 8 / 2.' },
        { id: '8', label: '8', why: '8 es el área del paralelogramo completo.' },
        { id: '16', label: '16', why: 'Es la mitad, no el doble.' },
        { id: '64', label: '64', why: 'No hay que elevar al cuadrado.' },
      ],
    },
  ],
  video: { title: 'Cross products', source: '3Blue1Brown · Essence of linear algebra, cap. 10', url: 'https://www.youtube.com/watch?v=eu6i7WJeinw', youtubeId: 'eu6i7WJeinw' },
  links: [{ label: '3Blue1Brown — Cross products (lección escrita)', url: 'https://www.3blue1brown.com/lessons/cross-products' }],
})
