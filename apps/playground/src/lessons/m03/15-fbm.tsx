'use client'
import { FunctionPlot, Plot2D, Segment, Text } from '@/components/viz/plot2d'
import { DemoNote, PanelSection, Segmented, Slider } from '@/components/viz/controls'
import { fmt } from '@/components/viz/colors'
import { LiveShader, ShaderCode, ShaderStage, stateDiff, targetState, type ShaderDef } from '@/components/viz/shader'
import { clamp, mix3 } from '@/lib/glsl'
import { useRef, useState } from 'react'
import { defineLesson, type DemoProps } from '../types'
import { noise } from './14-ruido'
import { useVisibleFrames } from '@/components/viz/frames'

type View = 'gray' | 'terrain'
type S = { octaves: number; gain: number; lac: number; view: View; focus: string }
const initial: S = { octaves: 1, gain: 0.5, lac: 2, view: 'gray', focus: '' }
const ASPECT = 1.5
const SCALE = 3
const MAX_OCT = 8
const GN = { kind: 'gradient', interp: 'quintic' } as const

/** Cuánto pesa la octava i (la última, mientras se anima, entra de a poco). */
const weight = (s: S, i: number) => clamp(s.octaves - i, 0, 1)
/** Lo que aporta la octava i en (x, y): ruido centrado en 0, escalado por su amplitud. */
export const octave = (s: S, i: number, x: number, y: number) => {
  const f = s.lac ** i, a = s.gain ** i
  return a * (noise(GN, x * f + 17 * i, y * f + 31 * i) - 0.5)
}
export function fbm(s: S, x: number, y: number) {
  let v = 0.5
  for (let i = 0; i < MAX_OCT; i++) {
    const w = weight(s, i)
    if (w <= 0) break
    v += w * octave(s, i, x, y)
  }
  return v
}

const WATER0 = [0.05, 0.16, 0.36], WATER1 = [0.16, 0.42, 0.66], SAND = [0.86, 0.79, 0.58], GRASS0 = [0.3, 0.55, 0.25], GRASS1 = [0.17, 0.38, 0.18], ROCK = [0.45, 0.4, 0.36], SNOW = [0.96, 0.96, 0.97]
const LO = [0.06, 0.08, 0.16], HI = [0.98, 0.92, 0.8]
/** Altura → color de mapa. */
export function terrain(h: number) {
  if (h < 0.47) return mix3(WATER0, WATER1, clamp(h / 0.47, 0, 1))
  if (h < 0.5) return SAND
  if (h < 0.66) return mix3(GRASS0, GRASS1, (h - 0.5) / 0.16)
  if (h < 0.78) return ROCK
  return SNOW
}

export const shader: ShaderDef<S> = {
  aspect: ASPECT,
  body: (s) => `
uniform float uOctaves;
uniform float uGain;
uniform float uLacunarity;

// noise(p): el gradient noise de la lección anterior (quíntico), en [0, 1]
${NOISE_GLSL}

float fbm(vec2 p) {  //@fbm
  float v = 0.5;  //@fbm
  float amp = 1.0, freq = 1.0;  //@fbm
  for (int i = 0; i < ${MAX_OCT}; i++) {  //@fbm
    float w = clamp(uOctaves - float(i), 0.0, 1.0);  //@oct
    if (w <= 0.0) break;  //@oct
    vec2 q = p * freq + vec2(17.0, 31.0) * float(i);  //@fbm
    v += w * amp * (noise(q) - 0.5);  //@fbm
    amp *= uGain;  //@gain
    freq *= uLacunarity;  //@lac
  }  //@fbm
  return v;  //@fbm
}  //@fbm

void main() {
  float aspect = uResolution.x / uResolution.y;
  vec2 p = vUv * vec2(aspect, 1.0) * ${SCALE.toFixed(1)};
  float h = fbm(p);
${
  s.view === 'gray'
    ? `  vec3 col = mix(vec3(0.06, 0.08, 0.16), vec3(0.98, 0.92, 0.80), clamp(h, 0.0, 1.0));  //@view`
    : `  vec3 col;  //@view
  if (h < 0.47) col = mix(vec3(0.05, 0.16, 0.36), vec3(0.16, 0.42, 0.66), clamp(h / 0.47, 0.0, 1.0));  //@view
  else if (h < 0.50) col = vec3(0.86, 0.79, 0.58);  //@view
  else if (h < 0.66) col = mix(vec3(0.30, 0.55, 0.25), vec3(0.17, 0.38, 0.18), (h - 0.50) / 0.16);  //@view
  else if (h < 0.78) col = vec3(0.45, 0.40, 0.36);  //@view
  else col = vec3(0.96, 0.96, 0.97);  //@view`
}
  outColor = vec4(col, 1.0);
}`,
  uniforms: (s) => ({ uOctaves: s.octaves, uGain: s.gain, uLacunarity: s.lac }),
  twin: (s) => (u, v, res) => {
    const h = fbm(s, u * (res[0] / res[1]) * SCALE, v * SCALE)
    return s.view === 'gray' ? mix3(LO, HI, clamp(h, 0, 1)) : terrain(h)
  },
}
/** El gradient noise de 03.14, compacto (mismo resultado). */
const NOISE_GLSL = `uint lowbias32(uint x) {
  x ^= x >> 16; x *= 0x7feb352du;
  x ^= x >> 15; x *= 0x846ca68bu;
  x ^= x >> 16;
  return x;
}
float hash(vec2 i) {
  uvec2 q = uvec2(i);
  return float(lowbias32(q.x ^ lowbias32(q.y))) / 4294967295.0;
}
vec2 grad(vec2 i) {
  float a = 6.2831853 * hash(i);
  return vec2(cos(a), sin(a));
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = dot(grad(i), f);
  float b = dot(grad(i + vec2(1, 0)), f - vec2(1, 0));
  float c = dot(grad(i + vec2(0, 1)), f - vec2(0, 1));
  float d = dot(grad(i + vec2(1, 1)), f - vec2(1, 1));
  return 0.5 + 0.7071 * mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}`

function Demo({ state: s, challenge }: DemoProps<S>) {
  const target = targetState(challenge, initial)
  return <ShaderStage def={shader} s={s} target={target} />
}

const OCT_COLORS = ['#0f766e', '#0284c7', '#7c3aed', '#c026d3', '#e11d48', '#ea580c', '#ca8a04', '#65a30d']

/** Amplitud y frecuencia de cada octava. */
function Octaves({ s }: { s: S }) {
  return (
    <svg viewBox="0 0 320 96" className="block w-full" role="img" aria-label="Amplitud de cada octava">
      {Array.from({ length: MAX_OCT }, (_, i) => {
        const w = weight(s, i), a = s.gain ** i
        const x = 8 + i * 39, h = a * 60
        return (
          <g key={i} opacity={w > 0 ? 1 : 0.25}>
            <rect x={x} y={70 - h} width={30} height={h} rx={4} fill={OCT_COLORS[i]} opacity={0.25 + 0.75 * w} />
            <text x={x + 15} y={84} fontSize={10} textAnchor="middle" fill="#52525b" fontFamily="var(--font-mono)">×{fmt(s.lac ** i, s.lac ** i < 10 ? 1 : 0)}</text>
            <text x={x + 15} y={66 - h} fontSize={9.5} textAnchor="middle" fill="#71717a" fontFamily="var(--font-mono)">{fmt(a, 2)}</text>
          </g>
        )
      })}
      <text x={8} y={95} fontSize={9.5} fill="#a1a1aa">barra = amplitud · abajo = frecuencia</text>
    </svg>
  )
}

/** Un corte horizontal: cada octava (finas) y la suma (gruesa). */
function Slice({ s }: { s: S }) {
  const Y = 1.37, X = ASPECT * SCALE
  const n = Math.ceil(s.octaves)
  return (
    <Plot2D view={{ x: [0, X], y: [-0.5, 1.25] }} width={320} height={180} grid={false} axes={false} ariaLabel="Octavas y su suma en un corte">
      <Segment a={[0, 0.5]} b={[X, 0.5]} color="#e4e4e7" width={1} dashed />
      {Array.from({ length: n }, (_, i) => <FunctionPlot key={i} f={(x) => -0.2 + weight(s, i) * octave(s, i, x, Y)} x0={0} x1={X} n={500} color={OCT_COLORS[i]} width={1.25} opacity={0.85} />)}
      <FunctionPlot f={(x) => 0.18 + fbm(s, x, Y)} x0={0} x1={X} n={600} color="#0f172a" width={2.25} />
      <Text at={[0.05, 1.17]} size={10.5} color="#0f172a" weight={600}>suma (fbm)</Text>
      <Text at={[0.05, -0.46]} size={10.5} color="#71717a" weight={400}>cada octava</Text>
    </Plot2D>
  )
}

function Panel({ state: s, set }: DemoProps<S>) {
  return (
    <div className="space-y-4">
      <PanelSection title="El fragment shader">
        <ShaderCode body={shader.body(s)} focus={s.focus} uniforms={shader.uniforms(s)} />
      </PanelSection>
      <PanelSection title="Octavas">
        <Slider label="uOctaves" value={s.octaves} min={1} max={MAX_OCT} step={1} format={(v) => fmt(v, 0)} onChange={(octaves) => set({ octaves, focus: 'oct' })} />
        <Slider label="uGain (amplitud que queda por octava)" value={s.gain} min={0.2} max={0.8} step={0.05} onChange={(gain) => set({ gain, focus: 'gain' })} />
        <Slider label="uLacunarity (cuánto sube la frecuencia)" value={s.lac} min={1.5} max={3} step={0.1} onChange={(lac) => set({ lac, focus: 'lac' })} />
        <Octaves s={s} />
        <p className="font-mono text-[12px] text-zinc-600">
          costo: {Math.ceil(s.octaves)} {Math.ceil(s.octaves) === 1 ? 'evaluación' : 'evaluaciones'} de noise por píxel
        </p>
        <p className="text-[12px] leading-relaxed text-zinc-500">Cada vuelta del loop llama a noise() una vez: cada octava cuesta lo mismo, sea cual sea su frecuencia.</p>
      </PanelSection>
      <PanelSection title="Un corte">
        <Slice s={s} />
      </PanelSection>
      <PanelSection title="Cómo se lee">
        <Segmented value={s.view} onChange={(view) => set({ view, focus: 'view' })} size="sm" options={[{ value: 'gray', label: 'brillo' }, { value: 'terrain', label: 'altura (mapa)' }]} />
      </PanelSection>
    </div>
  )
}

/* ---------- ¿Dónde se usa? ---------- */

const LAYERS = [
  { y: 1.3, base: 80, amp: 120, col: '#c7d2fe', speed: 0.25 },
  { y: 4.1, base: 125, amp: 105, col: '#818cf8', speed: 0.5 },
  { y: 7.7, base: 170, amp: 80, col: '#3730a3', speed: 1 },
]

/** Montañas en capas: cada silueta es un fbm 1D; el scroll las corre a distinta velocidad (parallax). */
function FbmMountains() {
  const [oct, setOct] = useState(5)
  const [scroll, setScroll] = useState(0.4)
  const W = 560, H = 240
  const st: S = { octaves: oct, gain: 0.5, lac: 2, view: 'gray', focus: '' }
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" role="img" aria-label="Montañas en capas hechas con fBm">
        <rect width={W} height={H} fill="#fdf2f8" />
        <circle cx={420} cy={70} r={30} fill="#fbcfe8" />
        {LAYERS.map((l, j) => {
          const pts: string[] = []
          for (let i = 0; i <= 200; i++) {
            const x = (i / 200) * 4 + scroll * 4 * l.speed
            const h = fbm(st, x + 3, l.y)
            pts.push(`${((i / 200) * W).toFixed(1)},${(l.base + (0.5 - h) * l.amp + 40).toFixed(1)}`)
          }
          return <polygon key={j} points={`0,${H} ${pts.join(' ')} ${W},${H}`} fill={l.col} />
        })}
      </svg>
      <div className="grid gap-3 px-4 pt-3 sm:grid-cols-2">
        <Slider label="Octavas" value={oct} min={1} max={MAX_OCT} step={1} format={(v) => fmt(v, 0)} onChange={(v) => setOct(Math.round(v))} />
        <Slider label="Scroll" value={scroll} min={0} max={3} step={0.01} onChange={setScroll} />
      </div>
      <DemoNote>con 1 octava son lomas; desde 4 o 5 aparecen los picos · el scroll corre cada capa a otra velocidad</DemoNote>
    </div>
  )
}


const CLOUDS_BODY = `
uniform float uOctaves;
uniform float uTime;
${NOISE_GLSL}
float fbm(vec2 p) {
  float v = 0.5, amp = 1.0, freq = 1.0;
  for (int i = 0; i < 8; i++) {
    if (float(i) >= uOctaves) break;
    v += amp * (noise(p * freq + vec2(17.0, 31.0) * float(i)) - 0.5);
    amp *= 0.5;
    freq *= 2.0;
  }
  return v;
}
void main() {
  float aspect = uResolution.x / uResolution.y;
  vec2 p = vUv * vec2(aspect, 1.0) * 2.5 + vec2(10.0 + uTime * 0.12, 10.0);
  float n = fbm(p);
  float cloud = smoothstep(0.45, 0.75, n);
  vec3 sky = mix(vec3(0.98, 0.72, 0.55), vec3(0.32, 0.50, 0.85), vUv.y);
  outColor = vec4(mix(sky, vec3(1.0, 0.97, 0.94), cloud), 1.0);
}`
const CW = 560, CH = 250

/** Nubes que pasan: fbm con el tiempo sumado a la coordenada. */
function FbmClouds() {
  const ref = useRef<HTMLDivElement>(null)
  const [t, setT] = useState(0)
  const [oct, setOct] = useState(6)
  useVisibleFrames(ref, setT)
  const millions = (oct * CW * CH) / 1e6
  return (
    <div ref={ref}>
      <div role="img" aria-label="Nubes de fBm que se mueven">
        <LiveShader body={CLOUDS_BODY} uniforms={{ uOctaves: oct, uTime: t }} width={CW} height={CH} />
      </div>
      <div className="px-4 pt-3">
        <Slider label="uOctaves" value={oct} min={1} max={MAX_OCT} step={1} format={(v) => fmt(v, 0)} onChange={(v) => setOct(Math.round(v))} />
      </div>
      <DemoNote>
        con 1 octava son manchas; con 6, nubes · costo: {oct} noise × {CW * CH / 1000}k píxeles = {fmt(millions, 1)} millones por frame
      </DemoNote>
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
  id: 'm03.15',
  module: 'm03',
  slug: 'fbm',
  number: '03.15',
  title: 'fBm: ruido en octavas',
  intro: (
    <>
      Una sola capa de ruido tiene manchas de un solo tamaño. <b>fBm</b> (fractional Brownian motion) suma varias <b>octavas</b>: cada una al doble de frecuencia y a la mitad de amplitud. Así aparece detalle a todas las escalas, como en una costa o una nube.
    </>
  ),
  initial,
  Demo,
  Panel,
  steps: [
    { caption: <>Una octava: el gradient noise de la lección anterior. Manchas suaves, todas del mismo tamaño.</>, state: { ...initial, focus: 'fbm' }, duration: 5 },
    { caption: <>Sumamos otra octava con el <b>doble de frecuencia</b> (lacunaridad 2) y la <b>mitad de amplitud</b> (ganancia 0.5).</>, state: { octaves: 2, focus: 'gain lac' }, duration: 6, tween: 2 },
    { caption: <>Cada octava agrega detalle más fino y más débil. En el corte: las finas son cada octava, la gruesa es la suma. Cada octava es un <code>noise()</code> más por píxel: 6 octavas cuestan 6 veces una.</>, state: { octaves: 6, focus: 'oct' }, duration: 8, tween: 4 },
    { caption: <>Leído como altura, con un color por rango, es un mapa: la primera octava hace los continentes, las demás, la costa.</>, state: { view: 'terrain', focus: 'view' }, duration: 6.5 },
    { caption: <>Con ganancia alta las octavas finas pesan casi lo mismo que las gruesas: terreno áspero, costa enredada.</>, state: { gain: 0.72, focus: 'gain' }, duration: 6, tween: 2 },
    { caption: <>Con ganancia baja casi solo queda la primera: liso.</>, state: { gain: 0.3 }, duration: 5, tween: 2 },
    { caption: <>La lacunaridad separa más o menos las escalas. Con 2 y 0.5, cada octava es "la mitad de todo": el clásico.</>, state: { gain: 0.5, lac: 2, focus: 'lac' }, duration: 5.5 },
  ],
  comparisons: [
    { id: 'oct', label: 'Octavas', options: [{ label: '1', state: { octaves: 1 } }, { label: '3', state: { octaves: 3 } }, { label: '6', state: { octaves: 6 } }] },
    { id: 'view', label: 'Lectura', options: [{ label: 'Brillo', state: { view: 'gray' } }, { label: 'Mapa', state: { view: 'terrain' } }] },
  ],
  challenges: [
    pixelChallenge('detail', <>Mismo mapa, más detalle. <b>¿Cuántas octavas</b> tiene el objetivo?</>, { octaves: 1, view: 'terrain' }, { octaves: 5, view: 'terrain' }, ['Subí de a una y mirá la costa.', 'Son 5.'], { octaves: 5 }),
    pixelChallenge('rough', <>El objetivo es más <b>áspero</b>, con las mismas octavas.</>, { octaves: 6, gain: 0.4 }, { octaves: 6, gain: 0.7 }, ['Áspero = las octavas finas pesan más.', 'Subí la ganancia a 0.7.'], { gain: 0.7 }),
    pixelChallenge('lac', <>Mismo número de octavas y misma ganancia: cambió <b>cuánto sube la frecuencia</b>.</>, { octaves: 4, lac: 2, view: 'terrain' }, { octaves: 4, lac: 3, view: 'terrain' }, ['Es la lacunaridad.', 'Cada octava triplica la frecuencia: 3.'], { lac: 3 }),
  ],
  questions: [
    {
      id: 'third',
      prompt: 'Con lacunaridad 2 y ganancia 0.5, ¿cómo es la tercera octava respecto de la primera?',
      step: 2,
      options: [
        { id: 'ok', label: 'Frecuencia ×4, amplitud ×0.25', correct: true, why: 'Dos pasos: 2·2 = 4 y 0.5·0.5 = 0.25.' },
        { id: 'x3', label: 'Frecuencia ×3, amplitud ×0.33', why: 'No se suma: se multiplica en cada octava.' },
        { id: 'x8', label: 'Frecuencia ×8, amplitud ×0.125', why: 'Esa sería la cuarta.' },
      ],
    },
    {
      id: 'gain',
      prompt: '¿Qué pasa al subir la ganancia?',
      step: 4,
      options: [
        { id: 'rough', label: 'El resultado queda más áspero: el detalle fino pesa más', correct: true, why: 'La ganancia es cuánta amplitud le queda a cada octava siguiente.' },
        { id: 'big', label: 'Las manchas se agrandan', why: 'El tamaño lo marca la frecuencia de la primera octava, que no cambia.' },
        { id: 'more', label: 'Se agregan octavas', why: 'Las octavas son otro parámetro; la ganancia cambia cuánto pesa cada una.' },
      ],
    },
    {
      id: 'cost',
      prompt: '¿Cuánto cuesta cada octava en un fragment shader?',
      step: 2,
      options: [
        { id: 'one', label: 'Una evaluación de ruido más por píxel', correct: true, why: '8 octavas cuestan unas 8 veces una sola: por eso se usa la menor cantidad que se note.' },
        { id: 'free', label: 'Nada: se calculan todas juntas', why: 'El loop evalúa noise una vez por octava.' },
        { id: 'double', label: 'El doble que la anterior', why: 'Cada octava cuesta lo mismo; la frecuencia no cambia el costo.' },
      ],
    },
  ],
  uses: [
    {
      tag: 'Creative dev',
      title: 'Montañas en capas para un hero',
      body: (
        <>
          Las siluetas de montañas con parallax de muchas landings son fbm en una dimensión: cada capa lee otra fila del ruido y se corre a otra velocidad con el scroll. Con una octava parecen lomas; los picos salen de las octavas finas.
        </>
      ),
      Demo: FbmMountains,
    },
    {
      tag: 'Web',
      title: 'Nubes y humo de fondo',
      body: (
        <>
          Cielos, humo o niebla animados en un fondo WebGL son fbm con el tiempo sumado a la coordenada. Cada octava es un noise más por píxel y en pantalla completa son millones por frame: en celulares se bajan las octavas.
        </>
      ),
      code: 'vec2 p = vUv * 2.5 + vec2(uTime * 0.12, 0.0);\nfloat cloud = smoothstep(0.45, 0.75, fbm(p));\nvec3 col = mix(sky, vec3(1.0), cloud);',
      Demo: FbmClouds,
    },
    {
      tag: 'Motores 3D',
      title: 'El terreno de un mundo abierto',
      body: (
        <>
          Un terreno generado sube cada vértice de un plano según un fbm: la primera octava da las montañas, las finas la rugosidad. Después se recalculan las normales para que la luz siga el relieve.
        </>
      ),
      code: 'const pos = geometry.attributes.position\nfor (let i = 0; i < pos.count; i++)\n  pos.setZ(i, 40 * fbm(pos.getX(i), pos.getY(i)))\ngeometry.computeVertexNormals()',
    },
  ],
  video: { title: 'Fractal Brownian Motion', source: 'The Book of Shaders, cap. 13 (en inglés)', url: 'https://thebookofshaders.com/13/' },
  links: [{ label: 'Íñigo Quílez: fBm (en inglés)', url: 'https://iquilezles.org/articles/fbm/' }],
})
