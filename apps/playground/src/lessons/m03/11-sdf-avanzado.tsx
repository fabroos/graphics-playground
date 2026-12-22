'use client'
import { FunctionPlot, Handle, Plot2D, Segment, Text } from '@/components/viz/plot2d'
import { DemoNote, PanelSection, Segmented, Slider } from '@/components/viz/controls'
import { fmt } from '@/components/viz/colors'
import { LiveShader, ShaderCode, ShaderStage, stateDiff, targetState, type ShaderDef } from '@/components/viz/shader'
import { mix3, smoothstep } from '@/lib/glsl'
import { useState } from 'react'
import { defineLesson, type DemoProps } from '../types'
import { sdBox, sdCircle } from './06-sdf-formas'

type Effect = 'fill' | 'outline' | 'glow'
type Op = 'min' | 'smin'
type S = { effect: Effect; op: Op; w: number; glow: number; k: number; c: number[]; focus: string }
const initial: S = { effect: 'fill', op: 'min', w: 0.03, glow: 6, k: 0.25, c: [0.6, 0.15], focus: '' }
const ASPECT = 1.5
const R = 0.38, BOX = [0.55, 0.3]

/** smooth min cuadrático (Íñigo Quílez): igual a min cuando a y b difieren en más de k. */
export const smin = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k
  return Math.min(a, b) - h * h * k * 0.25
}
export const sd = (s: S, x: number, y: number) => {
  const a = sdCircle(x - s.c[0], y - s.c[1], R), b = sdBox(x, y, BOX[0], BOX[1])
  return s.op === 'min' ? Math.min(a, b) : smin(a, b, s.k)
}
const BG = [0.96, 0.96, 0.95], INK = [0.15, 0.2, 0.5], DARK = [0.04, 0.05, 0.1], GLOW = [1.0, 0.55, 0.2]
/** Qué hace cada efecto con la distancia d (px = medio ancho del borde suave). */
export function shade(s: S, d: number, px: number) {
  if (s.effect === 'fill') return mix3(BG, INK, 1 - smoothstep(-px, px, d))
  if (s.effect === 'outline') return mix3(BG, INK, 1 - smoothstep(s.w - px, s.w + px, Math.abs(d)))
  const g = Math.exp(-s.glow * Math.max(d, 0))
  return mix3(DARK.map((c, i) => c + GLOW[i] * g), [1, 1, 1], 1 - smoothstep(-px, px, d))
}

const EFFECT: Record<Effect, string> = {
  fill: `  col = mix(vec3(0.96, 0.96, 0.95), vec3(0.15, 0.20, 0.50), 1.0 - smoothstep(-px, px, d));  //@fill`,
  outline: `  float edge = abs(d);  //@outline
  col = mix(vec3(0.96, 0.96, 0.95), vec3(0.15, 0.20, 0.50), 1.0 - smoothstep(uWidth - px, uWidth + px, edge));  //@outline`,
  glow: `  float g = exp(-uGlow * max(d, 0.0));  //@glow
  col = vec3(0.04, 0.05, 0.10) + vec3(1.0, 0.55, 0.20) * g;  //@glow
  col = mix(col, vec3(1.0), 1.0 - smoothstep(-px, px, d));  //@glow`,
}

export const shader: ShaderDef<S> = {
  aspect: ASPECT,
  body: (s) => `
uniform vec2 uCenter;
uniform float uK;
uniform float uWidth;
uniform float uGlow;

float sdCircle(vec2 p, float r) { return length(p) - r; }
float sdBox(vec2 p, vec2 b) {
  vec2 d = abs(p) - b;
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
}
float smin(float a, float b, float k) {  //@smin
  float h = max(k - abs(a - b), 0.0) / k;  //@smin
  return min(a, b) - h * h * k * 0.25;  //@smin
}  //@smin

void main() {
  float aspect = uResolution.x / uResolution.y;
  vec2 p = (vUv * 2.0 - 1.0) * vec2(aspect, 1.0);
  float a = sdCircle(p - uCenter, ${R.toFixed(2)});
  float b = sdBox(p, vec2(${BOX[0].toFixed(2)}, ${BOX[1].toFixed(2)}));
  float d = ${s.op === 'min' ? 'min(a, b)' : 'smin(a, b, uK)'};  //@op
  float px = 2.0 / uResolution.y;
  vec3 col;
${EFFECT[s.effect]}
  outColor = vec4(col, 1.0);
}`,
  uniforms: (s) => ({ uCenter: s.c, uK: s.k, uWidth: s.w, uGlow: s.glow }),
  twin: (s) => (u, v, res) => {
    const aspect = res[0] / res[1]
    return shade(s, sd(s, (u * 2 - 1) * aspect, v * 2 - 1), 2 / res[1])
  },
}

const snap = (v: number) => Math.round(v * 20) / 20

function Demo({ state: s, set, challenge }: DemoProps<S>) {
  const target = targetState(challenge, initial)
  const overlay = (
    <Plot2D view={{ x: [-ASPECT, ASPECT], y: [-1, 1] }} width={720} height={480} grid={false} axes={false} transparent ariaLabel="Mover el círculo">
      <Handle at={s.c} color="#2563eb" r={7} snap={0.05} onChange={(q) => set({ c: [snap(Math.max(-1.3, Math.min(1.3, q[0]))), snap(Math.max(-0.85, Math.min(0.85, q[1])))], focus: 'op' })} />
    </Plot2D>
  )
  return <ShaderStage def={shader} s={s} target={target} overlay={overlay} />
}

/** El efecto como función de d: qué intensidad le toca a cada distancia. */
function Profile({ s }: { s: S }) {
  const px = 2 / 480
  const f = (d: number) => {
    if (s.effect === 'fill') return 1 - smoothstep(-px, px, d)
    if (s.effect === 'outline') return 1 - smoothstep(s.w - px, s.w + px, Math.abs(d))
    return d <= 0 ? 1 : Math.exp(-s.glow * d)
  }
  const label = s.effect === 'fill' ? 'relleno: d < 0' : s.effect === 'outline' ? `contorno: |d| < ${fmt(s.w, 2)}` : `glow: exp(−${fmt(s.glow, 0)}·d)`
  return (
    <Plot2D view={{ x: [-0.35, 0.65], y: [-0.18, 1.15] }} width={320} height={150} grid={false} axes={false} ariaLabel="Intensidad según la distancia">
      <Segment a={[-0.35, 0]} b={[0.65, 0]} color="#d4d4d8" width={1} />
      <Segment a={[0, -0.05]} b={[0, 1.1]} color="#a1a1aa" width={1} dashed />
      <FunctionPlot f={f} x0={-0.35} x1={0.65} n={400} color={s.effect === 'glow' ? '#ea580c' : '#1e3a8a'} />
      <Text at={[0, -0.16]} anchor="middle" size={10.5} color="#71717a" weight={400}>borde (d = 0)</Text>
      <Text at={[-0.33, 1.05]} size={10.5} color="#71717a" weight={400}>adentro</Text>
      <Text at={[0.63, 1.05]} anchor="end" size={10.5} color="#71717a" weight={400}>afuera</Text>
      <Text at={[0.63, 0.55]} anchor="end" size={11} weight={600}>{label}</Text>
    </Plot2D>
  )
}

/** min contra smin sobre dos rectas que se cruzan. */
function MinPlot({ s }: { s: S }) {
  const on = s.op === 'smin'
  return (
    <Plot2D view={{ x: [-0.8, 0.8], y: [-0.62, 0.42] }} width={320} height={130} grid={false} axes={false} ariaLabel="min contra smin">
      <FunctionPlot f={(x) => x} x0={-0.8} x1={0.8} color="#a1a1aa" width={1.25} dashed />
      <FunctionPlot f={(x) => -x} x0={-0.8} x1={0.8} color="#a1a1aa" width={1.25} dashed />
      <FunctionPlot f={(x) => Math.min(x, -x)} x0={-0.8} x1={0.8} n={201} color={on ? '#d4d4d8' : '#1e3a8a'} width={on ? 2 : 2.75} />
      {on && <FunctionPlot f={(x) => smin(x, -x, s.k)} x0={-0.8} x1={0.8} n={300} color="#ea580c" width={2.75} />}
      <Text at={[0.78, 0.32]} anchor="end" size={10.5} color="#71717a" weight={400}>a y b (punteadas)</Text>
      <Text at={[-0.78, -0.55]} size={11} weight={600} color={on ? '#ea580c' : '#1e3a8a'}>{on ? `smin(a, b, ${fmt(s.k, 2)})` : 'min(a, b): esquina'}</Text>
    </Plot2D>
  )
}

function Panel({ state: s, set }: DemoProps<S>) {
  return (
    <div className="space-y-4">
      <PanelSection title="El fragment shader">
        <ShaderCode body={shader.body(s)} focus={s.focus} uniforms={shader.uniforms(s)} />
      </PanelSection>
      <PanelSection title="Qué se hace con d">
        <Segmented value={s.effect} onChange={(effect) => set({ effect, focus: effect })} size="sm" options={[{ value: 'fill', label: 'relleno' }, { value: 'outline', label: 'contorno' }, { value: 'glow', label: 'glow' }]} />
        <Profile s={s} />
        {s.effect === 'outline' && <Slider label="uWidth (medio grosor)" value={s.w} min={0.01} max={0.2} step={0.01} onChange={(w) => set({ w, focus: 'outline' })} />}
        {s.effect === 'glow' && <Slider label="uGlow (qué tan rápido cae)" value={s.glow} min={1} max={30} step={1} format={(v) => fmt(v, 0)} onChange={(glow) => set({ glow, focus: 'glow' })} />}
      </PanelSection>
      <PanelSection title="Cómo se combinan">
        <Segmented value={s.op} onChange={(op) => set({ op, focus: op === 'smin' ? 'smin op' : 'op' })} size="sm" options={[{ value: 'min', label: 'min' }, { value: 'smin', label: 'smin (suave)' }]} />
        <MinPlot s={s} />
        {s.op === 'smin' && (
          <p className="text-[12px] leading-relaxed text-zinc-500">
            <code>h = max(k − |a − b|, 0) / k</code>: si a y b difieren en k o más, h = 0 y smin da <b>exactamente min</b>. Solo cerca de donde se igualan resta algo y redondea.
          </p>
        )}
        {s.op === 'smin' && <Slider label="uK (radio de la mezcla)" value={s.k} min={0.02} max={0.6} step={0.02} onChange={(k) => set({ k, focus: 'smin' })} />}
      </PanelSection>
    </div>
  )
}

/* ---------- ¿Dónde se usa? ---------- */

const blobBody = (smooth: boolean) => `
uniform vec2 uMouse;
uniform float uK;
float smin(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.0) / k;
  return min(a, b) - h * h * k * 0.25;
}
float join(float a, float b) { return ${smooth ? 'smin(a, b, uK)' : 'min(a, b)'}; }
void main() {
  float aspect = uResolution.x / uResolution.y;
  vec2 p = (vUv * 2.0 - 1.0) * vec2(aspect, 1.0);
  float d = length(p - vec2(-1.25, 0.15)) - 0.42;
  d = join(d, length(p - vec2(-0.35, -0.35)) - 0.3);
  d = join(d, length(p - vec2(0.75, 0.3)) - 0.45);
  d = join(d, length(p - vec2(1.6, -0.45)) - 0.26);
  d = join(d, length(p - uMouse) - 0.3);
  float px = 2.0 / uResolution.y;
  vec3 bg = vec3(0.04, 0.05, 0.10) + vec3(1.0, 0.45, 0.2) * 0.55 * exp(-6.0 * max(d, 0.0));
  vec3 fill = mix(vec3(0.98, 0.35, 0.45), vec3(1.0, 0.72, 0.32), vUv.y);
  outColor = vec4(mix(bg, fill, 1.0 - smoothstep(-px, px, d)), 1.0);
}`
const BLOB_W = 560, BLOB_H = 260

/** Metaballs: cinco círculos unidos con smin; uno sigue al cursor. */
function Metaballs() {
  const [m, setM] = useState<[number, number]>([0.12, 0.05])
  const [smooth, setSmooth] = useState(true)
  const [k, setK] = useState(0.45)
  const aspect = BLOB_W / BLOB_H
  return (
    <div>
      <div
        className="touch-none select-none"
        role="img"
        aria-label="Gotas que se funden al acercarse al cursor"
        onPointerMove={(e) => {
          if (e.pointerType !== 'mouse' && !e.buttons) return
          const r = e.currentTarget.getBoundingClientRect()
          setM([((e.clientX - r.left) / r.width * 2 - 1) * aspect, -((e.clientY - r.top) / r.height * 2 - 1)])
        }}
      >
        <LiveShader body={blobBody(smooth)} uniforms={{ uMouse: m, uK: k }} width={BLOB_W} height={BLOB_H} />
      </div>
      <div className="flex flex-wrap items-center gap-4 px-4 pt-3">
        <Segmented value={smooth ? 'smin' : 'min'} onChange={(v) => setSmooth(v === 'smin')} size="sm" options={[{ value: 'min', label: 'min' }, { value: 'smin', label: 'smin' }]} />
        {smooth && (
          <div className="min-w-40 flex-1">
            <Slider label="k" value={k} min={0.05} max={0.9} step={0.05} onChange={setK} />
          </div>
        )}
      </div>
      <DemoNote>mové el cursor sobre las gotas · con min se tocan en esquinas; con smin se estiran y se funden</DemoNote>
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
  id: 'm03.11',
  module: 'm03',
  slug: 'sdf-avanzado',
  number: '03.11',
  title: 'SDF: contornos, glow y smooth min',
  intro: (
    <>
      Con la distancia al borde se puede hacer mucho más que rellenar: <code>abs(d)</code> da un <b>contorno</b>, una exponencial de d da un <b>glow</b>, y <code>smin</code> mezcla dos formas como si fueran gotas.
    </>
  ),
  initial,
  Demo,
  Panel,
  steps: [
    { caption: <>Un círculo y una caja unidos con <code>min</code>. Hasta ahora, con el signo de d rellenábamos.</>, state: { ...initial, focus: 'fill' }, duration: 5 },
    { caption: <><code>abs(d)</code> es la distancia al borde sin importar de qué lado estés. Pintar donde <code>abs(d) &lt; w</code> da un <b>contorno</b> de grosor 2w.</>, state: { effect: 'outline', w: 0.03, focus: 'outline' }, duration: 6.5 },
    { caption: <>Más w, más grueso: crece lo mismo hacia afuera que hacia adentro, porque es simétrico en d.</>, state: { w: 0.12 }, duration: 5, tween: 3 },
    { caption: <><b>Glow</b>: afuera, un brillo que cae con la distancia: <code>exp(−k · d)</code>. Mirá la curva: vale 1 en el borde y se apaga.</>, state: { effect: 'glow', glow: 6, focus: 'glow' }, duration: 6.5 },
    { caption: <>Con k más grande el brillo cae más rápido y queda pegado a la forma.</>, state: { glow: 20 }, duration: 5, tween: 3 },
    { caption: <><code>min</code> deja una esquina donde se tocan las formas. <code>smin</code> la redondea: cuando a y b están a menos de k, las mezcla. Si difieren en k o más, h vale 0 y da exactamente min.</>, state: { effect: 'fill', op: 'smin', k: 0.25, focus: 'smin op' }, duration: 8 },
    { caption: <>Al separarlas, smin las estira una hacia la otra, como dos gotas que se juntan.</>, state: { c: [1.05, 0.5], focus: 'op' }, duration: 6, tween: 4 },
    { caption: <>Y se combina todo: el contorno de la mezcla.</>, state: { effect: 'outline', w: 0.03, focus: 'outline' }, duration: 5 },
  ],
  comparisons: [
    { id: 'effect', label: 'Efecto', options: [{ label: 'Relleno', state: { effect: 'fill' } }, { label: 'Contorno', state: { effect: 'outline' } }, { label: 'Glow', state: { effect: 'glow' } }] },
    { id: 'op', label: 'Combinar', options: [{ label: 'min', state: { op: 'min' } }, { label: 'smin', state: { op: 'smin' } }] },
  ],
  challenges: [
    pixelChallenge('ring', <>Reproducí el <b>contorno</b> del objetivo.</>, { effect: 'fill' }, { effect: 'outline', w: 0.06 }, ['Contorno es abs(d) < w.', 'El trazo tiene 0.12 de grosor: w es la mitad.'], { effect: 'outline', w: 0.06 }),
    pixelChallenge('blob', <>Las formas del objetivo se <b>funden</b>. Mismo lugar, otra combinación.</>, { op: 'min', k: 0.1 }, { op: 'smin', k: 0.4 }, ['La esquina entre las formas desapareció: eso es smin.', 'La mezcla es ancha: k cerca de 0.4.'], { op: 'smin', k: 0.4 }),
    pixelChallenge('neon', <>Hacé el <b>glow</b> del objetivo: ni más ancho ni más angosto.</>, { effect: 'fill', glow: 3 }, { effect: 'glow', glow: 12 }, ['Primero el efecto: brillo que cae afuera.', 'Cae bastante rápido: uGlow = 12.'], { effect: 'glow', glow: 12 }),
  ],
  questions: [
    {
      id: 'abs',
      prompt: '¿Qué dibuja pintar donde abs(d) < 0.05?',
      step: 1,
      options: [
        { id: 'ring', label: 'Un contorno de 0.1 de grosor, centrado en el borde', correct: true, why: '0.05 hacia afuera y 0.05 hacia adentro.' },
        { id: 'fill', label: 'La forma rellena', why: 'El relleno es d < 0; abs(d) olvida el lado.' },
        { id: 'out', label: 'Un contorno solo por afuera', why: 'abs(d) es simétrico: también pinta adentro.' },
      ],
    },
    {
      id: 'far',
      prompt: 'Si a y b difieren en más de k, ¿qué da smin(a, b, k)?',
      step: 5,
      options: [
        { id: 'min', label: 'Exactamente min(a, b)', correct: true, why: 'h = max(k − |a − b|, 0) / k vale 0: no hay corrección.' },
        { id: 'avg', label: 'El promedio de a y b', why: 'smin solo mezcla cerca de donde a y b se igualan.' },
        { id: 'round', label: 'Algo más chico que min, siempre', why: 'Solo resta algo donde |a − b| < k.' },
      ],
    },
    {
      id: 'glow',
      prompt: 'En exp(−k · d), ¿qué pasa al subir k?',
      step: 4,
      options: [
        { id: 'tight', label: 'El brillo cae más rápido y queda más pegado', correct: true, why: 'La exponencial llega antes a casi 0.' },
        { id: 'wide', label: 'El brillo llega más lejos', why: 'Al revés: con k chico cae lento y llega lejos.' },
        { id: 'bright', label: 'El borde brilla más', why: 'En el borde d = 0 y exp(0) = 1 siempre.' },
      ],
    },
  ],
  uses: [
    {
      tag: 'Creative dev',
      title: 'Blobs líquidos en un hero',
      body: (
        <>
          Las gotas que se funden con el cursor (metaballs) de tantas landings son círculos unidos con <code>smin</code>. Todo es un solo fragment shader: k decide desde qué distancia empiezan a estirarse una hacia la otra.
        </>
      ),
      code: 'float d = length(p - uMouse) - 0.3;\nd = smin(d, length(p - uBlob) - 0.4, 0.45);',
      Demo: Metaballs,
    },
    {
      tag: 'Web',
      title: 'Texto MSDF con contorno gratis',
      body: (
        <>
          El texto MSDF (fuentes generadas con msdfgen) guarda en una textura la <b>distancia al borde</b> de cada letra. El shader la reconstruye y con la misma d hace relleno, contorno (<code>abs(d)</code>) o glow, nítido a cualquier zoom. Ojo: acá d crece hacia adentro de la letra.
        </>
      ),
      code: '// msd: el texel de la textura MSDF\nfloat d = median(msd.r, msd.g, msd.b) - 0.5; // > 0: adentro\nfloat fill = clamp(d / fwidth(d) + 0.5, 0.0, 1.0);\nfloat outline = clamp((uWidth - abs(d)) / fwidth(d), 0.0, 1.0);',
    },
    {
      tag: 'Juegos',
      title: 'El anillo de selección',
      body: (
        <>
          El círculo bajo la unidad elegida en un juego de estrategia es un quad en el piso con un SDF: <code>abs(d) &lt; w</code> da el anillo y una exponencial de d, el brillo que se apaga hacia afuera.
        </>
      ),
      code: 'float d = length(vUv - 0.5) - 0.4;\nfloat ring = 1.0 - smoothstep(0.02, 0.03, abs(d));\nfloat glow = exp(-12.0 * max(d, 0.0));',
    },
  ],
  video: { title: 'Smooth minimum', source: 'Íñigo Quílez (artículo, en inglés)', url: 'https://iquilezles.org/articles/smin/' },
  links: [{ label: 'The Book of Shaders: formas (en español)', url: 'https://thebookofshaders.com/07/?lan=es' }],
})
