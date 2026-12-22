'use client'
import { Arc, Arrow, Dot, Handle, Plot2D, Polyline, Segment, TargetRing, Text } from '@/components/viz/plot2d'
import { Big, Eq, PanelSection, Slider, V } from '@/components/viz/controls'
import { C, fmt } from '@/components/viz/colors'
import { Mini, MiniArrow, MiniCircle } from '@/components/viz/mini'
import { defineLesson, type DemoProps } from '../types'

/** θ en grados (más fácil de animar y de leer); la matemática usa radianes. */
type S = { deg: number; r: number; proj: boolean; wave: boolean; cosWave: boolean; arcLen: boolean; tan: boolean; radians: boolean }
const initial: S = { deg: 35, r: 1, proj: false, wave: false, cosWave: false, arcLen: false, tan: false, radians: false }

const CX = -2.6 // centro del círculo
const WX = -0.6 // donde empieza la onda
const WK = 4.6 / (2 * Math.PI) // ancho de la onda por radián
const rad = (d: number) => (d * Math.PI) / 180

function Demo({ state: s, set, challenge }: DemoProps<S>) {
  const th = rad(s.deg)
  const R = 1.5 * s.r
  const p = [CX + Math.cos(th) * R, Math.sin(th) * R]
  const wave: number[][] = []
  const cwave: number[][] = []
  const thWrapped = ((th % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)
  for (let i = 0; i <= 120; i++) {
    const t = (i / 120) * 2 * Math.PI
    wave.push([WX + t * WK, Math.sin(t) * R])
    cwave.push([WX + t * WK, Math.cos(t) * R])
  }
  const shown = wave.filter((q) => (q[0] - WX) / WK <= thWrapped + 1e-6)
  const target = challenge?.target?.deg as number | undefined
  const tanVal = Math.tan(th)
  return (
    <Plot2D view={{ x: [-4.5, 4.5], y: [-3, 3] }} width={720} height={480} grid={0.5} axes={false} ariaLabel="Círculo unidad y onda seno">
      <Segment a={[-4.5, 0]} b={[4.5, 0]} color="#d4d4d8" width={1.25} />
      <Segment a={[CX, -2.8]} b={[CX, 2.8]} color="#d4d4d8" width={1.25} />
      <Arc c={[CX, 0]} r={R} start={0} end={Math.PI * 2 - 1e-3} color={C.muted} width={1.25} />
      {target !== undefined && <TargetRing at={[CX + Math.cos(rad(target)) * R, Math.sin(rad(target)) * R]} r={0.2} />}
      {s.wave && (
        <>
          <Segment a={[WX, 0]} b={[WX + 2 * Math.PI * WK, 0]} color="#d4d4d8" width={1} />
          <Polyline points={wave} color={C.faint} width={1.5} />
          <Polyline points={shown} color={C.b} width={2.75} />
          <Segment a={p} b={[WX + thWrapped * WK, p[1]]} color={C.b} dashed width={1.25} opacity={0.6} />
          <Dot at={[WX + thWrapped * WK, p[1]]} color={C.b} />
          {[0.5, 1, 1.5, 2].map((k) => (
            <Text key={k} at={[WX + k * Math.PI * WK, 0]} dy={16} anchor="middle" color={C.muted} size={11}>
              {s.radians ? `${k === 1 ? '' : k}π` : `${k * 180}°`}
            </Text>
          ))}
        </>
      )}
      {s.cosWave && <Polyline points={cwave} color={C.a} width={1.75} dashed opacity={0.7} />}
      {s.arcLen && <Arc c={[CX, 0]} r={R} start={0} end={th} color={C.d} width={5} />}
      {s.arcLen && <Text at={[CX + Math.cos(th / 2) * (R + 0.35), Math.sin(th / 2) * (R + 0.35)]} color={C.d} anchor="middle">arco = {fmt(th * s.r)}</Text>}
      {!s.arcLen && <Arc c={[CX, 0]} r={0.45} start={0} end={th} color={C.ink} label={s.radians ? `${fmt(th)} rad` : `${fmt(s.deg, 0)}°`} labelR={0.85} />}
      {s.tan && Math.abs(Math.cos(th)) > 0.05 && (
        <>
          <Segment a={[CX + R, -3]} b={[CX + R, 3]} color={C.e} dashed width={1} opacity={0.5} />
          <Segment a={[CX, 0]} b={[CX + R, tanVal * R]} color={C.e} width={1.5} />
          <Dot at={[CX + R, Math.max(-2.9, Math.min(2.9, tanVal * R))]} color={C.e} label={`tan = ${fmt(tanVal)}`} />
        </>
      )}
      {s.proj && (
        <>
          <Segment a={[CX, 0]} b={[p[0], 0]} color={C.a} width={4} />
          <Segment a={[p[0], 0]} b={p} color={C.b} width={4} />
          <Text at={[(CX + p[0]) / 2, 0]} dy={p[1] >= 0 ? 18 : -8} anchor="middle" color={C.a}>cos</Text>
          <Text at={[p[0], p[1] / 2]} dx={Math.cos(th) >= 0 ? 8 : -8} anchor={Math.cos(th) >= 0 ? 'start' : 'end'} color={C.b}>sin</Text>
        </>
      )}
      <Arrow from={[CX, 0]} to={p} color={C.ink} width={2.25} />
      <Handle at={p} color={C.ink} onChange={(q) => {
        let deg = (Math.atan2(q[1], q[0] - CX) * 180) / Math.PI
        if (deg < 0) deg += 360
        set({ deg })
      }} />
    </Plot2D>
  )
}

function Panel({ state: s, set }: DemoProps<S>) {
  const th = rad(s.deg)
  return (
    <div className="space-y-4">
      <PanelSection title="Ángulo">
        <Big>{s.radians ? `${fmt(th, 3)} rad` : `${fmt(s.deg, 1)}°`}</Big>
        <Eq className="text-zinc-500">
          {fmt(s.deg, 1)}° · π/180 = {fmt(th, 3)} rad
        </Eq>
      </PanelSection>
      <PanelSection title="Coordenadas del punto">
        <Eq>
          x = r·<V c={C.a}>cos θ</V> = {fmt(s.r)}·{fmt(Math.cos(th), 3)} = {fmt(s.r * Math.cos(th), 3)}
        </Eq>
        <Eq>
          y = r·<V c={C.b}>sin θ</V> = {fmt(s.r)}·{fmt(Math.sin(th), 3)} = {fmt(s.r * Math.sin(th), 3)}
        </Eq>
        <Eq>
          <V c={C.e}>tan θ</V> = sin/cos = {Math.abs(Math.cos(th)) < 1e-3 ? '∞' : fmt(Math.tan(th), 3)}
        </Eq>
      </PanelSection>
      <PanelSection title="Controles">
        <Slider label="θ" value={s.deg} min={0} max={360} step={0.5} format={(v) => `${v.toFixed(1)}°`} onChange={(deg) => set({ deg })} />
        <Slider label="radio r (polar → cartesiano)" value={s.r} min={0.3} max={1.6} step={0.01} onChange={(r) => set({ r })} />
      </PanelSection>
    </div>
  )
}

const pointAt = (deg: number) => (
  <Mini view={1.5}>
    <MiniCircle r={1} />
    <MiniArrow to={[Math.cos(rad(deg)), Math.sin(rad(deg))]} color={C.ink} w={0.07} />
  </Mini>
)

const close = (a: number, b: number, tol: number) => Math.abs(((a - b + 540) % 360) - 180) <= tol

export default defineLesson<S>({
  id: 'm01.06',
  module: 'm01',
  slug: 'trigonometria',
  number: '01.06',
  title: 'Trigonometría: sin, cos, tan y radianes',
  intro: (
    <>
      Girá un punto sobre un círculo: su <b>x</b> es el coseno y su <b>y</b> es el seno. Todo lo que gira, oscila u orbita en gráficos sale de acá.
    </>
  ),
  initial,
  Demo,
  Panel,
  steps: [
    { caption: <>Un punto sobre un círculo de radio 1, a un ángulo θ desde el eje +x.</>, state: { ...initial }, duration: 3.5 },
    { caption: <>Su coordenada x es <b>cos θ</b> y su y es <b>sin θ</b>. Eso es todo: sin y cos son las coordenadas de un punto que gira.</>, state: { proj: true }, duration: 5 },
    { caption: <>Si giramos y anotamos la altura a lo largo del tiempo, se dibuja la <b>onda seno</b>.</>, state: { wave: true, deg: 0 }, duration: 2.5, tween: 0.8 },
    { caption: <>Una vuelta completa = un ciclo de la onda.</>, state: { deg: 360 }, duration: 6, tween: 6 },
    { caption: <>El coseno es la misma onda, adelantada un cuarto de vuelta.</>, state: { cosWave: true, deg: 90 }, duration: 4.5, tween: 1.5 },
    { caption: <><b>Radianes</b>: el ángulo medido como largo de arco en un círculo de radio 1. Media vuelta = π ≈ 3.14.</>, state: { cosWave: false, arcLen: true, radians: true, deg: 180 }, duration: 5.5, tween: 2 },
    { caption: <>Math.sin y los shaders piden <b>radianes</b>. Pasar grados es el bug más común: <code>rad = deg · π / 180</code>.</>, state: { deg: 57.3 }, duration: 5, tween: 1.5 },
    { caption: <><b>tan θ = sin/cos</b>: la pendiente de la flecha. Cerca de 90° el coseno → 0 y la tangente explota.</>, state: { arcLen: false, tan: true, deg: 84 }, duration: 5.5, tween: 2 },
    { caption: <>Con un radio r: <code>(r·cos θ, r·sin θ)</code>. Así se ubica cualquier cosa en órbita (coordenadas polares).</>, state: { tan: false, r: 1.5, deg: 135 }, duration: 5 },
  ],
  comparisons: [
    { id: 'units', label: 'Unidades', options: [{ label: 'Grados', state: { radians: false } }, { label: 'Radianes', state: { radians: true } }] },
    { id: 'wave', label: 'Onda', options: [{ label: 'Oculta', state: { wave: false, cosWave: false } }, { label: 'Seno', state: { wave: true, cosWave: false } }, { label: 'Seno + coseno', state: { wave: true, cosWave: true } }] },
    { id: 'proj', label: 'Proyecciones', options: [{ label: 'Ocultas', state: { proj: false } }, { label: 'cos y sin', state: { proj: true } }] },
  ],
  challenges: [
    {
      id: 'half',
      goal: <>Encontrá un ángulo donde <b>sin θ = 0.5</b> (±0.01).</>,
      setup: { deg: 0, proj: true, wave: true },
      score: (s) => 1 - Math.min(1, Math.abs(Math.sin(rad(s.deg)) - 0.5)),
      solved: (s) => Math.abs(Math.sin(rad(s.deg)) - 0.5) <= 0.01,
      readout: (s) => <>sin θ = {fmt(Math.sin(rad(s.deg)), 3)}</>,
      hints: ['La altura del punto tiene que ser la mitad del radio.', 'Hay dos respuestas entre 0° y 360°: 30° es una. ¿Cuál es la otra?'],
      solution: { deg: 150 },
    },
    {
      id: 'marker',
      goal: <>Llevá el punto al marcador. El panel te dice su ángulo en <b>radianes</b>.</>,
      setup: { deg: 10, radians: true },
      target: { deg: 225 },
      score: (s) => 1 - Math.abs(((s.deg - 225 + 540) % 360) - 180) / 180,
      solved: (s) => close(s.deg, 225, 1),
      readout: (s) => <>θ = {fmt(rad(s.deg), 3)} rad (objetivo: 5π/4 ≈ 3.927)</>,
      hints: ['El marcador está abajo a la izquierda: x e y negativos.', '5π/4 = 225°.'],
      solution: { deg: 225 },
    },
    {
      id: 'equal',
      goal: <>Encontrá el ángulo donde <b>cos θ = sin θ</b> y los dos son negativos.</>,
      setup: { deg: 0, proj: true },
      score: (s) => {
        const c = Math.cos(rad(s.deg)), si = Math.sin(rad(s.deg))
        return (1 - Math.min(1, Math.abs(c - si))) * (c < 0 && si < 0 ? 1 : 0.5)
      },
      solved: (s) => close(s.deg, 225, 1),
      readout: (s) => <>cos = {fmt(Math.cos(rad(s.deg)), 3)} · sin = {fmt(Math.sin(rad(s.deg)), 3)}</>,
      hints: ['cos = sin cuando el punto está sobre la diagonal y = x.', 'La diagonal toca el círculo en dos lugares; uno es 45°.'],
      solution: { deg: 225 },
    },
  ],
  questions: [
    {
      id: 'pi',
      prompt: '¿Cuántos radianes son 180°?',
      step: 5,
      options: [
        { id: 'pi', label: 'π ≈ 3.14', correct: true, why: 'Media vuelta mide π en un círculo de radio 1.' },
        { id: '2pi', label: '2π ≈ 6.28', why: '2π es la vuelta completa (360°).' },
        { id: '180', label: '180', why: 'Ese es el número en grados.' },
        { id: 'half', label: 'π/2', why: 'π/2 son 90°.' },
      ],
    },
    {
      id: 'which90',
      prompt: '¿Cuál de estos puntos está en θ = π/2?',
      visual: true,
      step: 4,
      options: [
        { id: '90', label: pointAt(90), correct: true, why: 'π/2 = 90°: (cos, sin) = (0, 1), arriba.' },
        { id: '0', label: pointAt(0), why: 'Eso es θ = 0.' },
        { id: '180', label: pointAt(180), why: 'Eso es θ = π (180°).' },
        { id: '45', label: pointAt(45), why: 'Eso es π/4 (45°).' },
      ],
    },
    {
      id: 'bug',
      prompt: 'Escribís Math.sin(90) esperando 1 y te da 0.89. ¿Por qué?',
      step: 6,
      options: [
        { id: 'rad', label: 'Math.sin espera radianes: 90 rad no son 90°', correct: true, why: 'Hay que pasar 90 · π/180 = π/2.' },
        { id: 'prec', label: 'Error de precisión de punto flotante', why: 'El error del punto flotante (cómo guarda la computadora los números con decimales) es del orden de 1e-16, no 0.11.' },
        { id: 'cos', label: 'Debería usar Math.cos', why: 'cos(90°) es 0; el problema son las unidades.' },
      ],
    },
    {
      id: 'tan',
      prompt: '¿Por qué tan θ "explota" cerca de 90°?',
      step: 7,
      options: [
        { id: 'cos0', label: 'Porque cos θ → 0 y tan = sin/cos', correct: true, why: 'Dividir por algo cada vez más chico da un número cada vez más grande.' },
        { id: 'sin0', label: 'Porque sin θ → 0', why: 'A 90° el seno vale 1, no 0.' },
        { id: 'deg', label: 'Porque está en grados', why: 'Pasa igual en radianes, a π/2.' },
      ],
    },
  ],
  video: { title: 'Spherical coordinates and trigonometric functions', source: 'Scratchapixel', url: 'https://www.scratchapixel.com/lessons/mathematics-physics-for-computer-graphics/geometry/spherical-coordinates-and-trigonometric-functions.html' },
  links: [{ label: 'The Book of Shaders — Shaping functions (sin y cos en shaders)', url: 'https://thebookofshaders.com/05/' }],
})
