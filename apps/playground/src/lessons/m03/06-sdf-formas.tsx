'use client'
import { Circle, Handle, Plot2D, Text } from '@/components/viz/plot2d'
import { DemoNote, PanelSection, Segmented, Slider } from '@/components/viz/controls'
import { fmt } from '@/components/viz/colors'
import { LiveShader, ShaderCode, ShaderStage, stateDiff, targetState, type ShaderDef } from '@/components/viz/shader'
import { useState } from 'react'
import { length, mix3, smoothstep } from '@/lib/glsl'
import { defineLesson, type DemoProps } from '../types'

type Shape = 'circle' | 'box' | 'union' | 'inter' | 'sub'
type View = 'field' | 'shape'
type S = { view: View; shape: Shape; c: number[]; r: number; b: number[]; probe: number[]; focus: string }
const initial: S = { view: 'field', shape: 'circle', c: [0, 0], r: 0.5, b: [0.6, 0.35], probe: [0.95, 0.45], focus: '' }
const ASPECT = 1.5

export const sdCircle = (x: number, y: number, r: number) => length(x, y) - r
export const sdBox = (x: number, y: number, bx: number, by: number) => {
  const dx = Math.abs(x) - bx, dy = Math.abs(y) - by
  return length(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0)
}
/** La distancia con signo a la forma elegida. */
export function sd(s: S, x: number, y: number) {
  const ci = () => sdCircle(x - s.c[0], y - s.c[1], s.r)
  const bo = () => sdBox(x, y, s.b[0], s.b[1])
  switch (s.shape) {
    case 'circle': return ci()
    case 'box': return bo()
    case 'union': return Math.min(ci(), bo())
    case 'inter': return Math.max(ci(), bo())
    case 'sub': return Math.max(bo(), -ci())
  }
}
const D_EXPR: Record<Shape, string> = {
  circle: 'sdCircle(p - uCenter, uRadius)',
  box: 'sdBox(p, uBox)',
  union: 'min(sdCircle(p - uCenter, uRadius), sdBox(p, uBox))',
  inter: 'max(sdCircle(p - uCenter, uRadius), sdBox(p, uBox))',
  sub: 'max(sdBox(p, uBox), -sdCircle(p - uCenter, uRadius))',
}
const OUT = [0.9, 0.6, 0.3], IN = [0.4, 0.7, 0.95], BG = [0.96, 0.96, 0.95], INK = [0.15, 0.2, 0.5]

export const shader: ShaderDef<S> = {
  aspect: ASPECT,
  body: (s) => `
uniform vec2 uCenter;
uniform float uRadius;
uniform vec2 uBox;

float sdCircle(vec2 p, float r) {  //@circle
  return length(p) - r;  //@circle
}  //@circle
float sdBox(vec2 p, vec2 b) {  //@box
  vec2 d = abs(p) - b;  //@box
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);  //@box
}  //@box

void main() {
  float aspect = uResolution.x / uResolution.y;
  vec2 p = (vUv * 2.0 - 1.0) * vec2(aspect, 1.0);
  float d = ${D_EXPR[s.shape]};  //@d
  vec3 col;
${
  s.view === 'field'
    ? `  col = d > 0.0 ? vec3(0.90, 0.60, 0.30) : vec3(0.40, 0.70, 0.95);  //@field
  col *= 1.0 - exp(-6.0 * abs(d));  //@field
  col *= 0.8 + 0.2 * cos(120.0 * d);  //@field
  col = mix(col, vec3(1.0), 1.0 - smoothstep(0.0, 0.01, abs(d)));  //@field`
    : `  float px = 2.0 / uResolution.y;  //@shape
  float fill = 1.0 - smoothstep(-px, px, d);  //@shape
  col = mix(vec3(0.96, 0.96, 0.95), vec3(0.15, 0.20, 0.50), fill);  //@shape`
}
  outColor = vec4(col, 1.0);
}`,
  uniforms: (s) => ({ uCenter: s.c, uRadius: s.r, uBox: s.b }),
  twin: (s) => (u, v, res) => {
    const aspect = res[0] / res[1]
    const x = (u * 2 - 1) * aspect, y = v * 2 - 1
    const d = sd(s, x, y)
    if (s.view === 'shape') {
      const px = 2 / res[1]
      return mix3(BG, INK, 1 - smoothstep(-px, px, d))
    }
    let col = (d > 0 ? OUT : IN).map((c) => c * (1 - Math.exp(-6 * Math.abs(d))) * (0.8 + 0.2 * Math.cos(120 * d)))
    col = mix3(col, [1, 1, 1], 1 - smoothstep(0, 0.01, Math.abs(d)))
    return col
  },
}

const usesCircle = (s: S) => s.shape !== 'box'
const usesBox = (s: S) => s.shape !== 'circle'
const snap = (v: number) => Math.round(v * 20) / 20

function Demo({ state: s, set, challenge }: DemoProps<S>) {
  const target = targetState(challenge, initial)
  const d = sd(s, s.probe[0], s.probe[1])
  const ink = s.view === 'field' ? '#fff' : '#18181b'
  const halo = s.view === 'field' ? 'rgba(0,0,0,0.65)' : 'white'
  const overlay = (
    <Plot2D view={{ x: [-ASPECT, ASPECT], y: [-1, 1] }} width={720} height={480} grid={false} axes={false} transparent ariaLabel="Campo de distancia">
      {!target && (
        <>
          {s.view === 'field' && <Circle c={s.probe} r={Math.abs(d)} color={ink} width={1.5} dashed />}
          <Text at={s.probe} dx={14} dy={-12} color={ink} halo={halo} size={12.5} weight={600}>
            d = {fmt(d, 2)}
          </Text>
          <Handle at={s.probe} color="#18181b" r={7} onChange={(q) => set({ probe: [Math.max(-ASPECT, Math.min(ASPECT, q[0])), Math.max(-1, Math.min(1, q[1]))] })} />
        </>
      )}
      {usesCircle(s) && <Handle at={s.c} color="#2563eb" r={6} snap={0.05} onChange={(q) => set({ c: [snap(q[0]), snap(q[1])], focus: 'circle d' })} />}
      {usesBox(s) && <Handle at={s.b} color="#c2410c" r={6} snap={0.05} onChange={(q) => set({ b: [Math.max(0.05, snap(Math.abs(q[0]))), Math.max(0.05, snap(Math.abs(q[1])))], focus: 'box d' })} />}
    </Plot2D>
  )
  return <ShaderStage def={shader} s={s} target={target} overlay={overlay} />
}

function Panel({ state: s, set }: DemoProps<S>) {
  return (
    <div className="space-y-4">
      <PanelSection title="El fragment shader">
        <ShaderCode body={shader.body(s)} focus={s.focus} uniforms={shader.uniforms(s)} />
      </PanelSection>
      <PanelSection title="Forma">
        <Segmented value={s.view} onChange={(view) => set({ view, focus: view })} size="sm" options={[{ value: 'field', label: 'Ver el campo' }, { value: 'shape', label: 'Ver la forma' }]} />
        <Segmented value={s.shape} onChange={(shape) => set({ shape, focus: 'd' })} size="sm" options={[{ value: 'circle', label: 'círculo' }, { value: 'box', label: 'caja' }, { value: 'union', label: 'min' }, { value: 'inter', label: 'max' }, { value: 'sub', label: 'resta' }]} />
        {usesCircle(s) && (
          <>
            <Slider label="uCenter.x" value={s.c[0]} min={-1.4} max={1.4} step={0.05} onChange={(x) => set({ c: [x, s.c[1]], focus: 'circle d' })} />
            <Slider label="uCenter.y" value={s.c[1]} min={-0.95} max={0.95} step={0.05} onChange={(y) => set({ c: [s.c[0], y], focus: 'circle d' })} />
            <Slider label="uRadius" value={s.r} min={0.05} max={0.95} step={0.05} onChange={(r) => set({ r, focus: 'circle d' })} />
          </>
        )}
        {usesBox(s) && (
          <>
            <Slider label="uBox.x (medio ancho)" value={s.b[0]} min={0.05} max={1.4} step={0.05} onChange={(x) => set({ b: [x, s.b[1]], focus: 'box d' })} />
            <Slider label="uBox.y (medio alto)" value={s.b[1]} min={0.05} max={0.95} step={0.05} onChange={(y) => set({ b: [s.b[0], y], focus: 'box d' })} />
          </>
        )}
      </PanelSection>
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

/* ---------- ¿Dónde se usa? ---------- */

const BTN = `
uniform float uRadius;
uniform float uBorder;
uniform float uGlow;
uniform float uHover;

float sdRoundBox(vec2 p, vec2 b, float r) {
  vec2 d = abs(p) - b + r;
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r;
}

void main() {
  float aspect = uResolution.x / uResolution.y;
  vec2 p = (vUv * 2.0 - 1.0) * vec2(aspect, 1.0);
  float d = sdRoundBox(p, vec2(1.1, 0.42), uRadius);
  if (uBorder > 0.0) d = abs(d) - uBorder;
  float px = 2.0 / uResolution.y;
  vec3 ink = mix(vec3(0.36, 0.42, 0.98), vec3(0.62, 0.68, 1.0), uHover);
  vec3 col = vec3(0.07, 0.07, 0.10);
  col += ink * uGlow * exp(-5.0 * max(d, 0.0)) * (0.5 + 0.5 * uHover);
  col = mix(col, ink, 1.0 - smoothstep(-px, px, d));
  outColor = vec4(col, 1.0);
}`
const BTN_ASPECT = 560 / 220

/** Un botón dibujado con una SDF: esquinas, borde, glow y hover salen de la misma distancia. */
function ShaderButton() {
  const [radius, setRadius] = useState(0.22)
  const [border, setBorder] = useState(0)
  const [glow, setGlow] = useState(0.8)
  const [m, setM] = useState<[number, number]>([0, 0])
  // la misma SDF en JS: ¿el cursor está adentro del botón?
  const dx = Math.abs(m[0]) - 1.1 + radius, dy = Math.abs(m[1]) - 0.42 + radius
  const d = length(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - radius
  const hover = d < 0 ? 1 : 0
  return (
    <div>
      <div
        role="img"
        aria-label="Botón redondeado dibujado con una SDF"
        className="relative touch-none select-none"
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          setM([(((e.clientX - r.left) / r.width) * 2 - 1) * BTN_ASPECT, -(((e.clientY - r.top) / r.height) * 2 - 1)])
        }}
        onPointerLeave={() => setM([9, 9])}
      >
        <LiveShader body={BTN} uniforms={{ uRadius: radius, uBorder: border, uGlow: glow, uHover: hover }} width={560} height={220} />
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-[18px] font-semibold tracking-tight text-white">Empezar</div>
      </div>
      <div className="grid gap-3 px-4 pt-3 sm:grid-cols-3">
        <Slider label="Radio r" value={radius} min={0} max={0.42} step={0.01} onChange={setRadius} />
        <Slider label="Borde w" value={border} min={0} max={0.08} step={0.005} format={(v) => (v ? fmt(v, 3) : 'relleno')} onChange={setBorder} />
        <Slider label="Glow" value={glow} min={0} max={1.5} step={0.05} onChange={setGlow} />
      </div>
      <DemoNote>pasá el cursor por el botón · borde: abs(d) − w · glow: exp(−5d) · d en el cursor = {Math.abs(m[0]) > 5 ? '—' : fmt(d, 2)} {hover ? '(adentro: hover)' : '(afuera)'}</DemoNote>
    </div>
  )
}

export default defineLesson<S>({
  id: 'm03.06',
  module: 'm03',
  slug: 'sdf-formas-basicas',
  number: '03.06',
  title: 'SDF: formas básicas',
  intro: (
    <>
      Una <b>función de distancia con signo</b> (SDF) le dice a cada píxel a qué distancia está del borde de una forma: positiva afuera, negativa adentro, cero justo en el borde. Con eso se dibuja, se suaviza y se combinan formas con <code>min</code> y <code>max</code>.
    </>
  ),
  initial,
  Demo,
  Panel,
  steps: [
    { caption: <>Para cada punto, <code>sdCircle</code> da la distancia al borde del círculo: <code>length(p) − r</code>, la distancia al centro menos el radio. Afuera es positiva (naranja). El círculo punteado es justo esa distancia: el más grande que entra sin cruzar el borde.</>, state: { ...initial, focus: 'circle d', probe: [0.95, 0.45] }, duration: 8 },
    { caption: <>Adentro, d es <b>negativa</b>: menos la distancia al borde. En el centro vale −r.</>, state: { probe: [0.1, -0.1] }, duration: 5 },
    { caption: <>Las bandas son curvas de igual distancia. La línea blanca es d = 0: el borde de la forma. Se pinta donde <code>abs(d)</code> es chico, así que sale de regalo un <b>contorno</b> (el borde sin relleno).</>, state: { focus: 'field' }, duration: 6.5 },
    { caption: <>Para dibujar la forma alcanza con el signo. <code>smoothstep(−px, px, d)</code> además deja un borde suave de un píxel.</>, state: { view: 'shape', focus: 'shape' }, duration: 6 },
    { caption: <><code>sdBox</code> mide hasta un rectángulo. Afuera, cerca de las esquinas, las curvas se redondean: ahí lo más cercano es la esquina.</>, state: { view: 'field', shape: 'box', focus: 'box d', probe: [0.95, 0.65] }, duration: 6.5 },
    { caption: <><code>min(a, b)</code>: la distancia a la forma más cercana. Es la <b>unión</b>.</>, state: { shape: 'union', c: [0.55, 0.25], r: 0.4, focus: 'd' }, duration: 5.5 },
    { caption: <><code>max(a, b)</code>: adentro solo si estás adentro de las dos. Es la <b>intersección</b>.</>, state: { shape: 'inter' }, duration: 5 },
    { caption: <><code>max(a, −b)</code> invierte el círculo y se queda con la caja <b>menos</b> el círculo.</>, state: { shape: 'sub', view: 'shape' }, duration: 5.5 },
  ],
  comparisons: [
    { id: 'view', label: 'Vista', options: [{ label: 'Campo', state: { view: 'field' } }, { label: 'Forma', state: { view: 'shape' } }] },
    { id: 'op', label: 'Operación', options: [{ label: 'min (unión)', state: { shape: 'union' } }, { label: 'max (intersección)', state: { shape: 'inter' } }, { label: 'max(a, −b) (resta)', state: { shape: 'sub' } }] },
  ],
  challenges: [
    pixelChallenge('place', <>Poné el círculo <b>en el lugar y del tamaño</b> del objetivo.</>, { view: 'shape', shape: 'circle', c: [-0.6, -0.3], r: 0.3 }, { view: 'shape', shape: 'circle', c: [0.5, 0.2], r: 0.45 }, ['Arrastrá el punto azul (el centro) o usá los sliders.', 'El centro está a la derecha y un poco arriba: (0.5, 0.2). El radio es casi media altura.'], { c: [0.5, 0.2], r: 0.45 }),
    pixelChallenge('box', <>Ajustá la <b>caja</b> para que coincida con el objetivo.</>, { view: 'shape', shape: 'box', b: [0.4, 0.4] }, { view: 'shape', shape: 'box', b: [1.0, 0.25] }, ['uBox es la mitad del ancho y la mitad del alto.', 'Es ancha y bajita: medio ancho 1.0, medio alto 0.25.'], { b: [1.0, 0.25] }),
    pixelChallenge('carve', <>Con las mismas dos formas, <b>calá</b> el círculo en la caja como en el objetivo.</>, { view: 'shape', shape: 'union', c: [0.55, 0.25], r: 0.4, b: [0.6, 0.35] }, { view: 'shape', shape: 'sub', c: [0.55, 0.25], r: 0.4, b: [0.6, 0.35] }, ['No hace falta mover nada: cambiá cómo se combinan.', 'Restar es quedarse con la caja donde NO está el círculo: max(caja, −círculo).'], { shape: 'sub' }),
  ],
  questions: [
    {
      id: 'val',
      prompt: 'sdCircle(p, 0.5) en p = (0.8, 0.6), ¿cuánto da?',
      step: 0,
      options: [
        { id: 'ok', label: '0.5 (afuera)', correct: true, why: 'length(p) = 1.0 y 1.0 − 0.5 = 0.5.' },
        { id: 'in', label: '−0.5 (adentro)', why: 'El punto está a distancia 1 del centro: afuera de un círculo de radio 0.5.' },
        { id: 'one', label: '1.0', why: 'Esa es la distancia al centro; falta restar el radio.' },
      ],
    },
    {
      id: 'center',
      prompt: '¿Cuánto vale la SDF de un círculo de radio 0.3 en su centro?',
      step: 1,
      options: [
        { id: 'neg', label: '−0.3', correct: true, why: 'Adentro es negativa, y el borde está a 0.3.' },
        { id: 'zero', label: '0', why: 'Cero es en el borde, no en el centro.' },
        { id: 'pos', label: '0.3', why: 'Positiva sería afuera.' },
      ],
    },
    {
      id: 'union',
      prompt: '¿Cómo se unen dos formas dadas por sus SDF a y b?',
      step: 5,
      options: [
        { id: 'min', label: 'min(a, b)', correct: true, why: 'La distancia a la unión es la distancia a la más cercana.' },
        { id: 'max', label: 'max(a, b)', why: 'Eso es la intersección.' },
        { id: 'sum', label: 'a + b', why: 'Sumar distancias no da la distancia a ninguna forma.' },
      ],
    },
    {
      id: 'why',
      prompt: '¿Qué ganás con una SDF frente a solo preguntar "¿estoy adentro?"',
      step: 3,
      options: [
        { id: 'dist', label: 'Sabés cuánto falta para el borde: sirve para suavizar, hacer contornos y combinar formas', correct: true, why: 'Con la distancia, abs(d) < w es un contorno, smoothstep suaviza y min/max combinan.' },
        { id: 'fast', label: 'Es siempre más rápido', why: 'Puede costar parecido; lo que gana es información.' },
        { id: 'tex', label: 'No necesita uniforms', why: 'Una SDF puede tener tantos parámetros como quieras.' },
      ],
    },
  ],
  uses: [
    {
      tag: 'Web',
      title: 'Un botón hecho de distancia',
      body: <>Botones, tarjetas y anillos dibujados en un shader: la caja con esquinas redondeadas es <code>sdBox</code> achicada y "inflada" r. Con la misma <code>d</code> salen el borde (<code>abs(d) − w</code>), el glow (<code>exp(−k·d)</code>) y hasta el hover (<code>d &lt; 0</code> en el cursor).</>,
      code: 'float d = sdBox(p, b - r) - r;      // esquinas redondeadas\nfloat ring = abs(d) - 0.02;         // solo el borde\nfloat glow = exp(-5.0 * max(d, 0.0)); // brillo alrededor',
      Demo: ShaderButton,
    },
    {
      tag: 'Creative dev',
      title: 'Texto nítido a cualquier tamaño (MSDF)',
      body: <>troika-three-text y las fuentes MSDF guardan en una textura chica la <b>distancia al borde</b> de cada letra, no los píxeles. El shader corta en d = 0 con un smoothstep de un píxel: el texto queda nítido aunque lo acerques 10 veces.</>,
      code: "const label = new Text() // troika-three-text\nlabel.text = 'Hola'\nlabel.fontSize = 0.2\nlabel.sync()",
    },
    {
      tag: 'Juegos',
      title: 'Mundos enteros sin triángulos',
      body: <>Con una SDF de la escena, un rayo puede avanzar <code>d</code> sin chocar con nada (el círculo punteado de la demo de arriba). Salta una y otra vez hasta que d ≈ 0: tocó algo. Así se dibujan las escenas de Shadertoy y juegos como Claybook o Dreams.</>,
      code: 'for (int i = 0; i < 64; i++) {\n  float d = sceneSDF(ro + rd * t);\n  if (d < 0.001) break; // tocó\n  t += d; }',
    },
  ],
  video: { title: 'Shapes: distance fields', source: 'The Book of Shaders, cap. 7 (en inglés)', url: 'https://thebookofshaders.com/07/' },
  links: [{ label: 'Íñigo Quílez: funciones de distancia 2D', url: 'https://iquilezles.org/articles/distfunctions2d/' }],
})
