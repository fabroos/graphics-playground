'use client'
import { DemoNote, PanelSection, Segmented, Slider, Toggle } from '@/components/viz/controls'
import { fmt } from '@/components/viz/colors'
import { ShaderCode, ShaderStage, stateDiff, targetState, type ShaderDef } from '@/components/viz/shader'
import { f32, fract, mediump, mix3, smoothstep, ulp } from '@/lib/glsl'
import { useRef, useState } from 'react'
import { defineLesson, type DemoProps } from '../types'
import { useVisibleFrames } from '@/components/viz/frames'

type Prec = 'highp' | 'mediump'
/** t: el desplazamiento es 10^t ciclos (por ejemplo, el tiempo que lleva corriendo la app). */
type S = { prec: Prec; t: number; wrap: boolean; lock: boolean; focus: string }
const initial: S = { prec: 'highp', t: 0, wrap: false, lock: false, focus: '' }
const FREQ = 3
const TAU = 6.2831853

export const offsetOf = (s: S) => 10 ** s.t
/** Lo que la CPU (en double) manda como uOffset. */
export const sentOffset = (s: S) => (s.wrap ? fract(offsetOf(s)) : offsetOf(s))
const BG0 = [0.1, 0.12, 0.2], BG1 = [0.22, 0.45, 0.85]

export const shader: ShaderDef<S> = {
  aspect: 2,
  body: (s) =>
    `
uniform float uOffset;${s.wrap ? '  //@wrap' : ''}
uniform float uFreq;
${
  s.prec === 'mediump'
    ? `
// mediump emulado: 11 bits significativos  //@m
float m(float v) {  //@m
  uint b = floatBitsToUint(v);  //@m
  return uintBitsToFloat((b + 0x1000u) & 0xFFFFE000u);  //@m
}  //@m
`
    : ''
}
void main() {
  float x = ${s.prec === 'mediump' ? 'm(m(vUv.x * uFreq) + m(uOffset))' : 'vUv.x * uFreq + uOffset'};  //@x
  float c = 0.5 + 0.5 * cos(6.2831853 * fract(x));  //@wave
  vec3 col = mix(vec3(0.10, 0.12, 0.20), vec3(0.22, 0.45, 0.85), c);  //@wave
  float y = 0.15 + 0.7 * c;  //@wave
  float px = 1.0 / uResolution.y;
  float fill = 1.0 - smoothstep(y - px, y + px, vUv.y);  //@wave
  col = mix(col, vec3(0.96), 0.8 * fill);  //@wave
  outColor = vec4(col, 1.0);
}`,
  uniforms: (s) => ({ uOffset: sentOffset(s), uFreq: FREQ }),
  twin: (s) => {
    const off = f32(sentOffset(s))
    const m = s.prec === 'mediump'
    return (u, v, res) => {
      const uu = f32(u)
      const x = m ? mediump(f32(mediump(f32(uu * FREQ)) + mediump(off))) : f32(f32(uu * FREQ) + off)
      const c = 0.5 + 0.5 * Math.cos(TAU * fract(x))
      const y = 0.15 + 0.7 * c
      const px = 1 / res[1]
      const fill = 1 - smoothstep(y - px, y + px, v)
      return mix3(mix3(BG0, BG1, c), [0.96, 0.96, 0.96], 0.8 * fill)
    }
  },
}

const bitsOf = (p: Prec) => (p === 'mediump' ? 10 : 23)
/** Separación entre floats vecinos cerca de los x que usa el shader. */
export const spacing = (s: S) => ulp(f32(sentOffset(s)) + FREQ / 2, bitsOf(s.prec))
/** De qué tamaño son los escalones en pantalla (en px, para un lienzo de 720 px). */
export const stepPx = (s: S) => (spacing(s) / FREQ) * 720
const bigNum = (x: number) => (x >= 1e4 ? Math.round(x).toLocaleString('es-AR') : fmt(x, x < 10 ? 2 : 1))

function Demo({ state: s, challenge }: DemoProps<S>) {
  const target = targetState(challenge, initial)
  return <ShaderStage def={shader} s={s} target={target} />
}

/** Los floats que existen entre uOffset y uOffset + 1 ciclo. */
function FloatLine({ s }: { s: S }) {
  const o = f32(sentOffset(s)) + FREQ / 2
  const gap = spacing(s)
  const n = Math.round(1 / gap)
  const ticks = n <= 64 ? Array.from({ length: n + 1 }, (_, i) => i / n) : null
  const X = (f: number) => 12 + f * 296
  return (
    <svg viewBox="0 0 320 74" className="block w-full" role="img" aria-label="Floats representables en un ciclo">
      <line x1={X(0)} x2={X(1)} y1={34} y2={34} stroke="#d4d4d8" strokeWidth={1.5} />
      {ticks ? ticks.map((f, i) => <line key={i} x1={X(f)} x2={X(f)} y1={24} y2={44} stroke="#2563eb" strokeWidth={n > 32 ? 1 : 2} />) : <rect x={X(0)} y={24} width={296} height={20} fill="#2563eb" opacity={0.85} />}
      <text x={X(0)} y={62} fontSize={10.5} fill="#71717a" fontFamily="var(--font-mono)">x ≈ {bigNum(o)}</text>
      <text x={X(1)} y={62} fontSize={10.5} fill="#71717a" textAnchor="end" fontFamily="var(--font-mono)">+1 ciclo</text>
      <text x={X(0.5)} y={14} fontSize={11} fill="#18181b" textAnchor="middle" fontWeight={600}>
        {n <= 1 ? 'un solo float (o ninguno) por ciclo' : `${n.toLocaleString('es-AR')} floats por ciclo`}
      </text>
    </svg>
  )
}

function Panel({ state: s, set }: DemoProps<S>) {
  const px = stepPx(s)
  return (
    <div className="space-y-4">
      <PanelSection title="El fragment shader">
        <ShaderCode body={shader.body(s)} focus={s.focus} uniforms={shader.uniforms(s)} />
      </PanelSection>
      <PanelSection title="Precisión">
        {s.lock ? (
          <div className="rounded-lg bg-amber-50 px-3 py-2 text-[12.5px] text-amber-800 ring-1 ring-amber-200">Este dispositivo solo tiene <b>mediump</b>.</div>
        ) : (
          <Segmented value={s.prec} onChange={(prec) => set({ prec, focus: prec === 'mediump' ? 'm x' : 'x' })} size="sm" options={[{ value: 'highp', label: 'highp (32 bits)' }, { value: 'mediump', label: 'mediump (16 bits, emulado)' }]} />
        )}
        <Slider label="Tiempo corriendo (ciclos)" value={s.t} min={0} max={7} step={0.1} format={(t) => bigNum(10 ** t)} onChange={(t) => set({ t, focus: 'x' })} hint="uOffset = 10^t: un número que crece con el tiempo" />
        <Toggle label={<>Acotar en la CPU: mandar <code>fract(t)</code></>} value={s.wrap} onChange={(wrap) => set({ wrap, focus: 'wrap x' })} hint="La CPU usa double; al shader le llega un número chico" />
      </PanelSection>
      <PanelSection title="Qué floats hay cerca de x">
        <FloatLine s={s} />
        <div className="font-mono text-[12px] leading-6 text-zinc-600">
          <div>vecinos a {gap(spacing(s))} ciclos</div>
          <Rule s={s} />
          <div className={px >= 2 ? 'text-rose-600' : ''}>escalones de {px >= 720 ? 'más que la pantalla' : `${fmt(px, px < 10 ? 2 : 0)} px`}</div>
        </div>
        <p className="text-[12px] leading-relaxed text-zinc-500">
          Entre dos potencias de 2 seguidas, los floats están parejos: {s.prec === 'mediump' ? 'mediump (11 bits significativos)' : 'highp (24 bits significativos)'} parte cada tramo en 2^{bitsOf(s.prec)} pedazos. Cada potencia de 2 más arriba, el doble de separados.
        </p>
        <p className="text-[12px] leading-relaxed text-zinc-500">
          Emulamos solo la mantisa de mediump: muchas GPU de escritorio lo corren igual en 32 bits, por eso el bug suele aparecer recién en un celular.
        </p>
      </PanelSection>
    </div>
  )
}
const p2 = (e: number) => (e >= 0 ? (2 ** e).toLocaleString('es-AR') : `1/${2 ** -e}`)
/** La regla: entre dos potencias de 2 consecutivas, los floats están parejos; hay 2^bits pedazos por tramo. */
function Rule({ s }: { s: S }) {
  const x = f32(sentOffset(s)) + FREQ / 2
  const e = Math.floor(Math.log2(x))
  const bits = bitsOf(s.prec)
  return (
    <div className="text-zinc-500">
      x entre {p2(e)} y {p2(e + 1)}: {p2(e)} / 2^{bits} = {gap(2 ** (e - bits))}
    </div>
  )
}
const gap = (g: number) => (g >= 1 ? String(g) : `1/${Math.round(1 / g).toLocaleString('es-AR')}`)

/* ---------- ¿Dónde se usa? ---------- */


const UPTIMES = [
  { label: '1 minuto', s: 60 },
  { label: '1 hora', s: 3600 },
  { label: '1 día', s: 86400 },
  { label: '1 semana', s: 604800 },
  { label: '1 mes', s: 2592000 },
]

/** Una onda animada con uTime en segundos (highp, float de 32 bits): después de días se traba. */
function KioskWave() {
  const ref = useRef<HTMLDivElement>(null)
  const [up, setUp] = useState(3)
  const [wrap, setWrap] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  useVisibleFrames(ref, setElapsed)
  const time = UPTIMES[up].s + elapsed
  // la CPU (double) acota; al shader le llega un float de 32 bits
  const uTime = f32(wrap ? time % 1 : time)
  const W = 560, H = 200, N = 280
  const pts: string[] = []
  for (let i = 0; i <= N; i++) {
    const u = i / N
    const x = f32(f32(u * 3) + uTime) // en ciclos: 3 ondas en pantalla, 1 ciclo por segundo
    const y = 0.5 + 0.38 * Math.sin(6.2831853 * x)
    pts.push(`${(u * W).toFixed(1)},${(H - 14 - y * (H - 28)).toFixed(1)}`)
  }
  const g = ulp(uTime, 23)
  return (
    <div ref={ref}>
      <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" role="img" aria-label="Onda animada con uTime grande">
        <rect width={W} height={H} fill="#0b1020" />
        <polyline points={pts.join(' ')} fill="none" stroke={g >= 1 / 64 ? '#fb7185' : '#7dd3fc'} strokeWidth={3} strokeLinejoin="round" />
        <text x={12} y={22} fontSize={12} fill="#cbd5e1" fontFamily="var(--font-mono)">
          uTime = {Math.floor(uTime).toLocaleString('es-AR')}{wrap ? '.' + String(Math.floor((uTime % 1) * 100)).padStart(2, '0') : ''} s
        </text>
        <text x={W - 12} y={22} fontSize={12} textAnchor="end" fill={g >= 1 / 64 ? '#fda4af' : '#94a3b8'} fontFamily="var(--font-mono)">
          vecinos a {g >= 1 ? fmt(g, 0) : `1/${Math.round(1 / g).toLocaleString('es-AR')}`} s
        </text>
      </svg>
      <div className="space-y-2 px-4 pt-3">
        <Slider label="Tiempo que lleva abierta la página" value={up} min={0} max={UPTIMES.length - 1} step={1} format={(v) => UPTIMES[Math.round(v)].label} onChange={(v) => setUp(Math.round(v))} />
        <Toggle label={<>Mandar <code>tiempo % 1.0</code> desde la CPU</>} value={wrap} onChange={setWrap} />
      </div>
      <DemoNote>mové el tiempo · a la semana la onda va a saltos de 1/16 de ciclo; al mes, de 1/4 · con el % vuelve a ir lisa</DemoNote>
    </div>
  )
}

const diffTo = (t: Partial<S>) => (s: S) => stateDiff(shader, s, { ...initial, ...t })
const pixelChallenge = (id: string, goal: React.ReactNode, setup: Partial<S>, t: Partial<S>, hints: string[], solution: Partial<S>) => ({
  id,
  goal,
  setup,
  target: { state: t },
  score: (s: S) => 1 - diffTo(t)(s),
  solved: (s: S) => diffTo(t)(s) < 0.02,
  readout: (s: S) => <>{fmt((1 - diffTo(t)(s)) * 100, 1)}% de los píxeles iguales</>,
  hints,
  solution,
})

export default defineLesson<S>({
  id: 'm03.10',
  module: 'm03',
  slug: 'precision',
  number: '03.10',
  title: 'Precisión: highp y mediump',
  intro: (
    <>
      Un float no tiene precisión pareja: cuanto más grande el número, más separados están los valores que puede representar. Por eso un <code>uTime</code> que crece sin parar termina escalonando un shader, antes en <b>mediump</b> (16 bits) que en <b>highp</b> (32).
    </>
  ),
  initial,
  Demo,
  Panel,
  steps: [
    { caption: <>Una onda: <code>x = vUv.x · 3 + uOffset</code>, en ciclos. uOffset es algo que crece con el tiempo, como <code>uTime</code>.</>, state: { ...initial, focus: 'x' }, duration: 5.5 },
    { caption: <>Con <b>highp</b> (float de 32 bits) desplazar 100 ciclos se ve igual de liso.</>, state: { t: 2 }, duration: 5 },
    { caption: <>Ahora en <b>mediump</b>: 16 bits, 11 significativos. Lo emulamos redondeando los bits, porque tu GPU de escritorio probablemente lo corre en 32.</>, state: { prec: 'mediump', t: 1, focus: 'm x' }, duration: 7 },
    { caption: <>Al crecer el tiempo aparecen <b>escalones</b>: cerca de 100, los floats vecinos están a 1/16 de ciclo y no hay valores en el medio.</>, state: { t: 2, focus: 'x' }, duration: 7, tween: 4 },
    { caption: <>La regla: entre dos potencias de 2 los floats están parejos, y 11 bits significativos parten cada tramo en 2¹⁰ = 1024. 1000 está entre 512 y 1024: vecinos a 512 / 1024 = <b>medio ciclo</b>. La onda se rompe.</>, state: { t: 3 }, duration: 8.5, tween: 3 },
    { caption: <><b>highp</b> aguanta mucho más, pero no para siempre: cerca de un millón también se escalona.</>, state: { prec: 'highp', t: 6 }, duration: 6.5, tween: 3.5 },
    { caption: <>El arreglo es que el número no crezca: la CPU, que usa double, calcula <code>fract(t)</code> y manda eso. Mismo dibujo, sin escalones.</>, state: { wrap: true, focus: 'wrap x' }, duration: 7 },
    { caption: <>Con el desplazamiento acotado, hasta mediump alcanza.</>, state: { prec: 'mediump', focus: 'm x' }, duration: 5 },
  ],
  comparisons: [
    { id: 'prec', label: 'Precisión', options: [{ label: 'highp', state: { prec: 'highp' } }, { label: 'mediump', state: { prec: 'mediump' } }] },
    { id: 'wrap', label: 'Rompelo', options: [{ label: 'uOffset acotado', state: { wrap: true } }, { label: 'uOffset creciendo', state: { wrap: false } }] },
  ],
  challenges: [
    pixelChallenge('fix', <>Después de 1000 ciclos la onda se rompió. Arreglala <b>sin cambiar el tiempo</b>.</>, { prec: 'mediump', t: 3 }, { prec: 'highp', t: 3 }, ['Dos caminos: más bits, o un número más chico.', 'Pasá a highp, o mandá fract(t) desde la CPU.'], { prec: 'highp' }),
    pixelChallenge('mobile', <>Este celular <b>solo tiene mediump</b>. Que la onda se vea bien después de 10 000 ciclos.</>, { prec: 'mediump', lock: true, t: 4 }, { prec: 'highp', t: 4 }, ['Más bits no hay: tiene que llegarle al shader un número chico.', 'Activá "Acotar en la CPU": la onda se repite cada ciclo, así que fract(t) da el mismo dibujo.'], { wrap: true }),
    pixelChallenge('when', <>El objetivo es la misma onda en mediump después de un rato. <b>¿Cuánto tiempo pasó?</b></>, { prec: 'mediump', t: 1 }, { prec: 'mediump', t: 2 }, ['Mirá el tamaño de los escalones: 1/16 de ciclo.', 'Con 11 bits significativos, los vecinos están a 1/16 entre 64 y 128. Es una potencia de 10.'], { t: 2 }),
  ],
  questions: [
    {
      id: 'dense',
      prompt: '¿Dónde están más juntos los floats representables?',
      step: 3,
      options: [
        { id: 'zero', label: 'Cerca de 0', correct: true, why: 'La mantisa tiene bits fijos: el espacio entre vecinos crece con el número.' },
        { id: 'even', label: 'Igual de juntos en todos lados', why: 'Eso sería punto fijo. El float "flota": la separación escala con la magnitud.' },
        { id: 'big', label: 'Cerca de los números grandes', why: 'Al revés: cerca de 1000 están mucho más separados que cerca de 1.' },
      ],
    },
    {
      id: 'half',
      prompt: 'Con 11 bits significativos (mediump), ¿a qué distancia están los floats vecinos cerca de 1000?',
      step: 4,
      options: [
        { id: 'h', label: '0.5', correct: true, why: '1000 está entre 512 y 1024: 512 / 2¹⁰ = 0.5.' },
        { id: 'tiny', label: '0.001', why: 'Así de cerca estarían con muchos más bits, no con 11.' },
        { id: 'one', label: '1', why: 'Eso es entre 1024 y 2048.' },
      ],
    },
    {
      id: 'fix',
      prompt: 'Un shader usa sin(uTime) y después de horas se ve escalonado. ¿Qué conviene hacer?',
      step: 6,
      options: [
        { id: 'wrap', label: 'Acotar uTime en la CPU (mod del período) antes de mandarlo', correct: true, why: 'La CPU tiene double; al shader le llega un número chico con toda la precisión.' },
        { id: 'med', label: 'Pasar a mediump para que sea más rápido', why: 'mediump tiene menos bits: se rompe antes.' },
        { id: 'scale', label: 'Multiplicar uTime por 1000', why: 'Lo agranda: los vecinos se separan todavía más.' },
      ],
    },
    {
      id: 'desk',
      prompt: '¿Por qué un bug de mediump puede no verse en tu compu y sí en un celular?',
      step: 2,
      options: [
        { id: 'fp32', label: 'Muchas GPU de escritorio corren mediump con 32 bits', correct: true, why: 'La spec fija el mínimo; el escritorio suele dar más, el celular no.' },
        { id: 'rand', label: 'Porque la precisión es aleatoria', why: 'Es determinista: depende del hardware.' },
        { id: 'res', label: 'Porque el celular tiene menos píxeles', why: 'La resolución no cambia cuántos bits tiene cada float.' },
      ],
    },
  ],
  uses: [
    {
      tag: 'Web',
      title: 'La pantalla de un kiosco que se traba',
      body: (
        <>
          Un sitio en un tótem o una instalación queda abierto semanas. Si el shader recibe los segundos desde que cargó, a la semana uTime pasa 600 000 y los floats vecinos están a <b>1/16 s</b>: la animación avanza a saltos. Se acota en la CPU con el período del loop.
        </>
      ),
      code: 'const LOOP = 1 // período de la animación, en segundos\nuniforms.uTime.value = (performance.now() / 1000) % LOOP',
      Demo: KioskWave,
    },
    {
      tag: 'Juegos',
      title: 'Lejos del origen, todo tiembla',
      body: (
        <>
          Las posiciones son floats de 32 bits. A 100 km del origen los vecinos están a unos <b>8 mm</b> y a 10 000 km, a 1 m: la cámara y los personajes vibran. Los juegos de mundos enormes (Kerbal Space Program, por ejemplo) mueven todo el mundo para que la cámara quede siempre cerca del 0.
        </>
      ),
    },
    {
      tag: 'Web',
      title: 'mediump en el celular',
      body: (
        <>
          Un piso de 4000 unidades calculado en un fragment shader <b>mediump</b> tiene vecinos a 2 unidades: la textura tiembla y se pixela en un celular, y en la compu se ve perfecto. Se trabaja con coordenadas chicas o se pide highp; three.js dice cuál consiguió.
        </>
      ),
      code: "precision highp float; // al principio del fragment shader\nrenderer.capabilities.precision // 'highp' o 'mediump'",
    },
  ],
  video: { title: 'Problemas de precisión en WebGL2', source: 'WebGL2 Fundamentals (artículo, en inglés)', url: 'https://webgl2fundamentals.org/webgl/lessons/webgl-precision-issues.html' },
  links: [{ label: 'Bruce Dawson: Don’t store that in a float (el tiempo como float)', url: 'https://randomascii.wordpress.com/2012/02/13/dont-store-that-in-a-float/' }],
})
