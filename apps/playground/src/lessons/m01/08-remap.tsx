'use client'
import { clamp, inverseLerp, lerp } from '@pg/math'
import { Dot, Handle, Plot2D, Polygon, Segment, TargetRing, Text } from '@/components/viz/plot2d'
import { Big, DemoNote, Eq, PanelSection, Slider, Toggle, V } from '@/components/viz/controls'
import { C, fmt, fp } from '@/components/viz/colors'
import { useState } from 'react'
import { defineLesson, type DemoProps } from '../types'

/** Dos rectas numéricas: arriba la entrada (ej: scroll), abajo la salida (ej: rotación). */
type S = { v: number; inMin: number; inMax: number; outMin: number; outMax: number; clamp: boolean; showT: boolean; showOut: boolean }
const initial: S = { v: 5, inMin: 3, inMax: 7, outMin: 2, outMax: 9, clamp: false, showT: true, showOut: true }

const X0 = -4, X1 = 4 // las rectas van de 0 a 10 en el mundo [-4, 4]
const wx = (u: number) => X0 + ((X1 - X0) * u) / 10
const ux = (x: number) => ((x - X0) / (X1 - X0)) * 10
const YIN = 1.4, YOUT = -1.2

const tOf = (s: S) => {
  const t = inverseLerp(s.inMin, s.inMax, s.v)
  return s.clamp ? clamp(t, 0, 1) : t
}
const outOf = (s: S) => lerp(s.outMin, s.outMax, tOf(s))

function NumberLine({ y, label }: { y: number; label: string }) {
  return (
    <>
      <Segment a={[X0 - 0.2, y]} b={[X1 + 0.2, y]} color="#d4d4d8" width={1.5} />
      {Array.from({ length: 11 }, (_, i) => (
        <g key={i}>
          <Segment a={[wx(i), y - 0.07]} b={[wx(i), y + 0.07]} color="#a1a1aa" width={1.25} />
          <Text at={[wx(i), y]} dy={-12} anchor="middle" color={C.muted} size={10.5}>{i}</Text>
        </g>
      ))}
      <Text at={[X0 - 0.2, y]} dy={-34} color={C.ink} weight={600} mono={false} size={12.5}>{label}</Text>
    </>
  )
}

function Demo({ state: s, set, challenge }: DemoProps<S>) {
  const t = tOf(s)
  const out = outOf(s)
  const goal = challenge?.target?.out as number | undefined
  const rot = (out / 10) * 360
  return (
    <Plot2D view={{ x: [-4.5, 4.5], y: [-3, 3] }} width={720} height={480} grid={false} axes={false} ariaLabel="Remap entre dos rangos">
      <Polygon points={[[wx(s.inMin), YIN], [wx(s.inMax), YIN], [wx(s.outMax), YOUT], [wx(s.outMin), YOUT]]} fill="rgba(62,99,221,0.06)" stroke="none" />
      <Segment a={[wx(s.inMin), YIN]} b={[wx(s.outMin), YOUT]} color={C.b} dashed width={1.25} opacity={0.6} />
      <Segment a={[wx(s.inMax), YIN]} b={[wx(s.outMax), YOUT]} color={C.b} dashed width={1.25} opacity={0.6} />
      <NumberLine y={YIN} label="entrada" />
      <NumberLine y={YOUT} label="salida" />
      <Segment a={[wx(s.inMin), YIN]} b={[wx(s.inMax), YIN]} color={C.a} width={6} opacity={0.55} />
      <Segment a={[wx(s.outMin), YOUT]} b={[wx(s.outMax), YOUT]} color={C.b} width={6} opacity={0.55} />
      {goal !== undefined && <TargetRing at={[wx(goal), YOUT]} r={0.2} />}
      {s.showT && <Text at={[wx(s.v), (YIN + YOUT) / 2 + 0.4]} anchor="middle" color={C.d} weight={700}>t = {fmt(t)}</Text>}
      {s.showOut && (
        <>
          <Segment a={[wx(s.v), YIN]} b={[wx(out), YOUT]} color={C.d} width={2} />
          <Dot at={[wx(out), YOUT]} r={7} color={C.d} label={fmt(out)} labelOffset={[10, 22]} />
          <g transform={`translate(${((wx(out) + 4.5) / 9) * 720} ${((3 - (YOUT - 1.15)) / 6) * 480}) rotate(${-rot})`}>
            <rect x={-14} y={-14} width={28} height={28} rx={4} fill={C.d} opacity={0.85} />
            <line x1={0} y1={0} x2={14} y2={0} stroke="white" strokeWidth={2} />
          </g>
        </>
      )}
      <Text at={[wx(s.inMin), YIN]} dy={24} anchor="middle" color={C.a} size={11} weight={600}>inMin</Text>
      <Text at={[wx(s.inMax), YIN]} dy={24} anchor="middle" color={C.a} size={11} weight={600}>inMax</Text>
      <Text at={[wx(s.outMin), YOUT]} dy={24} anchor="middle" color={C.b} size={11} weight={600}>outMin</Text>
      <Text at={[wx(s.outMax), YOUT]} dy={24} anchor="middle" color={C.b} size={11} weight={600}>outMax</Text>
      <Handle at={[wx(s.inMin), YIN]} color={C.a} r={5} onChange={(p) => set({ inMin: Math.round(clamp(ux(p[0]), 0, 10) * 10) / 10 })} />
      <Handle at={[wx(s.inMax), YIN]} color={C.a} r={5} onChange={(p) => set({ inMax: Math.round(clamp(ux(p[0]), 0, 10) * 10) / 10 })} />
      <Handle at={[wx(s.outMin), YOUT]} color={C.b} r={5} onChange={(p) => set({ outMin: Math.round(clamp(ux(p[0]), 0, 10) * 10) / 10 })} />
      <Handle at={[wx(s.outMax), YOUT]} color={C.b} r={5} onChange={(p) => set({ outMax: Math.round(clamp(ux(p[0]), 0, 10) * 10) / 10 })} />
      <Dot at={[wx(s.v), YIN]} r={8} color={C.ink} />
      <Handle at={[wx(s.v), YIN]} color={C.ink} onChange={(p) => set({ v: Math.round(clamp(ux(p[0]), 0, 10) * 20) / 20 })} />
      <Text at={[wx(s.v), YIN]} dy={-30} anchor="middle" weight={700}>v = {fmt(s.v)}</Text>
    </Plot2D>
  )
}

/* ---------- ¿Dónde se usa? ---------- */

const r2 = (v: number) => Math.round(v * 100) / 100
const remap01 = (v: number, a: number, b: number, c: number, d: number) => lerp(c, d, clamp(inverseLerp(a, b, v), 0, 1))

const PAGE = 3000, VIEW = 800, IN0 = 800, IN1 = 1600
const MY0 = 20, MY1 = 240, MK = (MY1 - MY0) / PAGE
/** El scroll de una página (minimapa a la izquierda) anima una tarjeta solo entre 800 y 1600 px. */
function ScrollMap() {
  const W = 560, H = 260
  const [scroll, setScroll] = useState(1040)
  const t = clamp(inverseLerp(IN0, IN1, scroll), 0, 1)
  const rot = lerp(0, 180, t), op = lerp(0.25, 1, t), x = lerp(250, 430, t)
  const drag = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.type !== 'pointerdown' && e.buttons !== 1) return
    const r = e.currentTarget.getBoundingClientRect()
    const y = ((e.clientY - r.top) / r.height) * H
    setScroll(Math.round(clamp((y - MY0) / MK - VIEW / 2, 0, PAGE - VIEW) / 10) * 10)
  }
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="block w-full touch-none select-none" role="img" aria-label="El scroll de una página remapeado a la rotación de una tarjeta" onPointerDown={drag} onPointerMove={drag}>
        <rect width={W} height={H} fill="#fff" />
        <rect x={40} y={MY0} width={70} height={MY1 - MY0} rx={4} fill="#fafafa" stroke={C.faint} />
        <rect x={40} y={r2(MY0 + IN0 * MK)} width={70} height={r2((IN1 - IN0) * MK)} fill={C.a} opacity={0.12} />
        <text x={116} y={r2(MY0 + IN0 * MK + 4)} fontSize={10.5} className="font-mono" fill={C.a}>800</text>
        <text x={116} y={r2(MY0 + IN1 * MK + 4)} fontSize={10.5} className="font-mono" fill={C.a}>1600</text>
        <rect x={36} y={r2(MY0 + scroll * MK)} width={78} height={r2(VIEW * MK)} rx={4} fill={C.ink} opacity={0.08} stroke={C.ink} strokeWidth={1.5} style={{ cursor: 'grab' }} />
        <text x={40} y={MY0 - 6} fontSize={10.5} className="font-mono" fill={C.muted}>página</text>
        <g transform={`translate(${r2(x)} 118) rotate(${r2(rot)})`} opacity={r2(op)}>
          <rect x={-34} y={-34} width={68} height={68} rx={10} fill={C.d} />
          <line x1={0} y1={0} x2={28} y2={0} stroke="#fff" strokeWidth={3} />
        </g>
        <rect x={180} y={200} width={340} height={6} rx={3} fill={C.faint} />
        <rect x={180} y={200} width={r2(340 * t)} height={6} rx={3} fill={C.d} />
        <text x={180} y={234} fontSize={12} className="font-mono" fill={C.ink}>
          scroll {scroll} px → t = {fmt(t)} → {fmt(rot, 0)}°
        </text>
        <text x={180} y={252} fontSize={11} className="font-mono" fill={C.muted}>
          mismo t: x = {fmt(x, 0)} px · opacidad = {fmt(op)}
        </text>
      </svg>
      <DemoNote>arrastrá la ventana sobre la página · fuera de 800–1600 px, t queda clampeado en 0 o 1 y la tarjeta no se mueve</DemoNote>
    </div>
  )
}

/** Barra de vida: remap de la vida al ancho y al color; y un rango invertido para el borde rojo. */
function HealthBar() {
  const W = 560, H = 210
  const [hp, setHp] = useState(22)
  const t = clamp(inverseLerp(0, 100, hp), 0, 1)
  const width = lerp(0, 360, t)
  const col = [Math.round(lerp(229, 47, t)), Math.round(lerp(72, 158, t)), Math.round(lerp(77, 107, t))]
  const danger = remap01(hp, 30, 0, 0, 0.55)
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="block w-full select-none" role="img" aria-label="Una barra de vida que cambia de ancho y color">
        <defs>
          <radialGradient id="hb-vignette" cx="50%" cy="50%" r="70%">
            <stop offset="55%" stopColor={C.a} stopOpacity={0} />
            <stop offset="100%" stopColor={C.a} stopOpacity={1} />
          </radialGradient>
        </defs>
        <rect width={W} height={H} fill="#18181b" />
        <rect width={W} height={H} fill="url(#hb-vignette)" opacity={r2(danger)} />
        <text x={100} y={62} fontSize={13} className="font-mono" fill="#a1a1aa">VIDA {fmt(hp, 0)} / 100</text>
        <rect x={100} y={74} width={360} height={22} rx={5} fill="#3f3f46" />
        <rect x={100} y={74} width={r2(width)} height={22} rx={5} fill={`rgb(${col.join(',')})`} />
        <text x={100} y={130} fontSize={12} className="font-mono" fill="#d4d4d8">ancho = remap(vida, 0, 100, 0, 360) = {fmt(width, 0)} px</text>
        <text x={100} y={152} fontSize={12} className="font-mono" fill="#d4d4d8">borde rojo = remap(vida, 30, 0, 0, 0.55) = {fmt(danger)}</text>
        <text x={100} y={174} fontSize={11.5} className="font-mono" fill="#71717a">(los dos con clamp: la barra nunca se pasa de 0 ni de 360)</text>
      </svg>
      <div className="px-4 pt-2">
        <Slider label="vida (probá fuera de 0–100: curas y daño de más)" value={hp} min={-30} max={130} step={1} format={(v) => v.toFixed(0)} color={C.a} onChange={setHp} />
      </div>
      <DemoNote>mové la vida · el borde rojo usa un rango de entrada invertido (30 → 0): aparece recién por debajo de 30</DemoNote>
    </div>
  )
}

function Panel({ state: s, set }: DemoProps<S>) {
  const tRaw = inverseLerp(s.inMin, s.inMax, s.v)
  const t = tOf(s)
  return (
    <div className="space-y-4">
      <PanelSection title="1 · inverseLerp: ¿dónde cae v en la entrada?">
        <Eq>
          <V c={C.d}>t</V> = (v − inMin) / (inMax − inMin)
        </Eq>
        <Eq>
          = ({fp(s.v)} − {fp(s.inMin)}) / ({fp(s.inMax)} − {fp(s.inMin)}) = {fmt(tRaw, 3)}
        </Eq>
        <p className="text-[12.5px] leading-snug text-zinc-500">
          Como función: inverseLerp(inMin, inMax, v) = inverseLerp({fmt(s.inMin, 1)}, {fmt(s.inMax, 1)}, {fmt(s.v)}). Primero el rango, después el valor.
        </p>
      </PanelSection>
      {s.clamp && (
        <PanelSection title="2 · clamp">
          <Eq>
            clamp({fmt(tRaw, 3)}, 0, 1) = <V c={C.d}>{fmt(t, 3)}</V>
          </Eq>
        </PanelSection>
      )}
      <PanelSection title={`${s.clamp ? 3 : 2} · lerp en la salida`}>
        <Big c={C.d}>{fmt(outOf(s))}</Big>
        <Eq>
          lerp({fp(s.outMin)}, {fp(s.outMax)}, {fp(t, 3)})
        </Eq>
        <p className="text-[12.5px] leading-snug text-zinc-500">
          Todo junto es remap(v, inMin, inMax, outMin, outMax) = remap({fmt(s.v)}, {fmt(s.inMin, 1)}, {fmt(s.inMax, 1)}, {fmt(s.outMin, 1)}, {fmt(s.outMax, 1)}) = {fmt(outOf(s))}.
        </p>
      </PanelSection>
      <PanelSection title="Controles">
        <Slider label="v (por ejemplo: el scroll)" value={s.v} min={0} max={10} step={0.05} onChange={(v) => set({ v })} />
        <Toggle label="clamp" hint="Que la salida no se pase de su rango" value={s.clamp} onChange={(c) => set({ clamp: c })} />
      </PanelSection>
    </div>
  )
}

export default defineLesson<S>({
  id: 'm01.08',
  module: 'm01',
  slug: 'inverse-lerp-remap-clamp',
  number: '01.08',
  title: 'Inverse lerp, remap y clamp',
  intro: (
    <>
      lerp va de t a un valor. <b>inverseLerp</b> hace el camino de vuelta: dado un valor, ¿qué t es? Encadenados forman <b>remap</b>: pasar un número de un rango a otro, como "el scroll entre 800 y 1600 px → una rotación de 0 a 180°".
    </>
  ),
  initial,
  Demo,
  Panel,
  steps: [
    { caption: <>Arriba, un valor de entrada <b>v</b> (pensalo como el scroll). Marcamos un rango de entrada: de inMin a inMax.</>, state: { ...initial, showT: false, showOut: false }, duration: 4.5 },
    { caption: <><b>inverseLerp</b>: ¿qué fracción del rango recorrió v? Eso es t: 0 en inMin, 1 en inMax.</>, state: { showT: true }, duration: 5 },
    { caption: <>Mové v: t sube de 0 a 1 mientras v cruza el rango.</>, state: { v: 7 }, duration: 3.5, tween: 2.5 },
    { caption: <>Ahora usamos t en <b>otro rango</b> con lerp: eso es remap. La salida hace girar el cuadradito. Se escribe <code>remap(v, inMin, inMax, outMin, outMax)</code>: el valor, el rango de entrada y el de salida.</>, state: { v: 4, showOut: true }, duration: 5 },
    { caption: <>Si invertís el rango de salida (outMin &gt; outMax), la salida baja mientras v sube.</>, state: { outMin: 9, outMax: 2 }, duration: 5, tween: 2 },
    { caption: <>¿Y si v se sale del rango? t pasa de 1 y la salida se escapa de su rango…</>, state: { outMin: 2, outMax: 9, v: 9.5 }, duration: 5, tween: 2 },
    { caption: <><b>clamp</b> recorta t a [0, 1]. Ahora la salida se queda quieta en sus bordes: lo que querés con un scroll.</>, state: { clamp: true }, duration: 5 },
  ],
  comparisons: [
    { id: 'clamp', label: 'Fuera de rango', options: [{ label: 'Sin clamp', state: { clamp: false } }, { label: 'Con clamp', state: { clamp: true } }] },
    { id: 'dir', label: 'Rango de salida', options: [{ label: 'Normal', state: { outMin: 2, outMax: 9 } }, { label: 'Invertido', state: { outMin: 9, outMax: 2 } }] },
  ],
  challenges: [
    {
      id: 'map',
      goal: <>Sin mover v ni el rango de entrada, ajustá el rango de salida para que <b>v = 6 dé 2</b> (±0.05).</>,
      setup: { v: 6, inMin: 4, inMax: 8, outMin: 5, outMax: 9, showT: true, showOut: true, clamp: false },
      target: { out: 2 },
      score: (s) => 1 - Math.min(1, Math.abs(outOf(s) - 2) / 6),
      solved: (s) => Math.abs(outOf(s) - 2) <= 0.05 && s.v === 6 && s.inMin === 4 && s.inMax === 8,
      readout: (s) => <>salida = {fmt(outOf(s))}</>,
      hints: ['v = 6 está justo en la mitad del rango de entrada: t = 0.5.', 'Necesitás que la mitad del rango de salida sea 2, por ejemplo [1, 3] o [0, 4].'],
      solution: { outMin: 1, outMax: 3 },
    },
    {
      id: 'range',
      goal: <>Configurá la entrada para que la salida empiece a moverse en <b>v = 3</b> y termine en <b>v = 7</b> (con clamp).</>,
      setup: { inMin: 1, inMax: 9, outMin: 0, outMax: 10, clamp: true, showOut: true, v: 5 },
      score: (s) => 1 - Math.min(1, (Math.abs(s.inMin - 3) + Math.abs(s.inMax - 7)) / 8),
      solved: (s) => Math.abs(s.inMin - 3) < 0.05 && Math.abs(s.inMax - 7) < 0.05 && s.clamp,
      readout: (s) => <>entrada: [{fmt(s.inMin, 1)}, {fmt(s.inMax, 1)}]</>,
      hints: ['El rango de entrada es justamente "dónde se mueve".', 'Arrastrá inMin a 3 e inMax a 7.'],
      solution: { inMin: 3, inMax: 7 },
    },
    {
      id: 'flip',
      goal: <>Hacé que la salida <b>baje mientras v sube</b>, y que v = 5 dé exactamente 5.</>,
      setup: { v: 5, inMin: 2, inMax: 8, outMin: 1, outMax: 6, showOut: true, clamp: false },
      score: (s) => (s.outMin > s.outMax ? 0.5 : 0) + 0.5 * (1 - Math.min(1, Math.abs(outOf(s) - 5) / 5)),
      solved: (s) => s.outMin > s.outMax && Math.abs(outOf(s) - 5) <= 0.05,
      readout: (s) => <>out: [{fmt(s.outMin, 1)} → {fmt(s.outMax, 1)}] · v=5 → {fmt(outOf(s))}</>,
      hints: ['Para que baje, outMin tiene que ser mayor que outMax.', 'v = 5 está en la mitad (t = 0.5): necesitás un rango cuyo centro sea 5, por ejemplo [8, 2].'],
      solution: { outMin: 8, outMax: 2 },
    },
  ],
  questions: [
    {
      id: 'inv',
      prompt: '¿Cuánto da inverseLerp(10, 20, 15)?',
      step: 1,
      options: [
        { id: '0.5', label: '0.5', correct: true, why: '15 está justo en la mitad entre 10 y 20.' },
        { id: '15', label: '15', why: 'inverseLerp devuelve una fracción (t), no el valor.' },
        { id: '1.5', label: '1.5', why: 'Eso sería 15/10: hay que restar inMin primero.' },
        { id: '0.75', label: '0.75', why: '(15 − 10) / (20 − 10) = 0.5.' },
      ],
    },
    {
      id: 'remap',
      prompt: 'remap(v, 0, 100, 0, 360): ¿a cuánto lleva v = 25?',
      step: 3,
      options: [
        { id: '90', label: '90', correct: true, why: 't = 0.25 y 0.25 · 360 = 90.' },
        { id: '25', label: '25', why: 'Eso es no remapear.' },
        { id: '0.25', label: '0.25', why: 'Ese es t: falta el lerp al rango de salida.' },
        { id: '180', label: '180', why: 'Eso correspondería a v = 50.' },
      ],
    },
    {
      id: 'clamp',
      prompt: 'Sin clamp, v = 12 en un rango de entrada [0, 10]. ¿Qué t sale?',
      step: 5,
      options: [
        { id: '1.2', label: '1.2', correct: true, why: 'Pasado el rango, t pasa de 1. Con clamp quedaría en 1.' },
        { id: '1', label: '1', why: 'Eso pasa solo si clampeás.' },
        { id: '0.2', label: '0.2', why: '12/10 = 1.2, no 0.2.' },
      ],
    },
  ],
  uses: [
    {
      tag: 'Web',
      title: 'El scroll anima entre dos alturas',
      body: <>Una tarjeta que gira 180° mientras el scroll va de 800 a 1600 px: inverseLerp da el progreso t, clamp lo deja quieto fuera del tramo y lerp lo lleva a grados, píxeles u opacidad. Es lo que hace ScrollTrigger: su progress ya viene clampeado entre 0 y 1.</>,
      code: 'const toDeg = gsap.utils.mapRange(0, 1, 0, 180)\nScrollTrigger.create({ start: 800, end: 1600,\n  onUpdate: (s) => gsap.set(card,\n    { rotation: toDeg(s.progress) }) })',
      Demo: ScrollMap,
    },
    {
      tag: 'Juegos',
      title: 'Barra de vida',
      body: <>La vida (0 a 100) se remapea al ancho de la barra y al color. Con clamp, una cura de más no hace que la barra se salga del marco. Un rango invertido (30 → 0) prende el borde rojo solo cuando queda poca vida.</>,
      Demo: HealthBar,
    },
    {
      tag: 'Creative dev',
      title: 'Un uniform desde el mouse',
      body: <>Para que un shader reaccione al mouse, se pasa la x del cursor (0 a innerWidth px) al rango que espera el efecto, por ejemplo una intensidad de 0.2 a 1.5. three.js trae la cuenta hecha.</>,
      code: 'material.uniforms.uIntensity.value =\n  THREE.MathUtils.mapLinear(e.clientX, 0, innerWidth, 0.2, 1.5)',
    },
  ],
  video: { title: "The Simple Yet Powerful Math We Don't Talk About", source: 'Freya Holmér · charla (lerp, inverse lerp, remap)', url: 'https://www.youtube.com/watch?v=NzjF1pdlK7Y', youtubeId: 'NzjF1pdlK7Y' },
  links: [{ label: 'The Book of Shaders — Shaping functions', url: 'https://thebookofshaders.com/05/' }],
})
