'use client'
import { Handle, Plot2D, Segment, Text } from '@/components/viz/plot2d'
import { DemoNote, PanelSection, Segmented, Slider, Toggle } from '@/components/viz/controls'
import { fmt } from '@/components/viz/colors'
import { LiveShader, ShaderCode, ShaderStage, stateDiff, targetState, type ShaderDef } from '@/components/viz/shader'
import { useState } from 'react'
import { mix3, smoothstep, step } from '@/lib/glsl'
import { defineLesson, type DemoProps } from '../types'

type Fn = 'linear' | 'step' | 'smooth'
type S = { fn: Fn; e0: number; e1: number; inv: boolean; focus: string }
const initial: S = { fn: 'smooth', e0: 0.3, e1: 0.7, inv: false, focus: '' }

const A = [0.1, 0.16, 0.42], B = [1, 0.72, 0.3]
const expr = (s: S) => {
  const e = s.fn === 'linear' ? 'x' : s.fn === 'step' ? 'step(uEdge0, x)' : 'smoothstep(uEdge0, uEdge1, x)'
  return s.inv ? `1.0 - ${e}` : e
}
export const f = (s: S, x: number) => {
  const v = s.fn === 'linear' ? x : s.fn === 'step' ? step(s.e0, x) : smoothstep(s.e0, s.e1, x)
  return s.inv ? 1 - v : v
}
const plot = (y: number, v: number) => 1 - smoothstep(0, 0.015, Math.abs(y - v))

export const shader: ShaderDef<S> = {
  aspect: 1.5,
  body: (s) => `
uniform float uEdge0;
uniform float uEdge1;

float plot(float y, float f) {  //@plot
  return 1.0 - smoothstep(0.0, 0.015, abs(y - f));  //@plot
}  //@plot

void main() {
  float x = vUv.x;
  float f = ${expr(s)};  //@f
  vec3 a = vec3(0.10, 0.16, 0.42);  //@mix
  vec3 b = vec3(1.00, 0.72, 0.30);  //@mix
  vec3 col = mix(a, b, f);  //@mix
  col = mix(col, vec3(1.0), plot(vUv.y, f));  //@plot
  outColor = vec4(col, 1.0);
}`,
  uniforms: (s) => ({ uEdge0: s.e0, uEdge1: s.e1 }),
  twin: (s) => (u, v) => mix3(mix3(A, B, f(s, u)), [1, 1, 1], plot(v, f(s, u))),
}

const clampEdges = (s: S, patch: Partial<S>): Partial<S> => {
  const n = { ...s, ...patch }
  const r = (x: number) => Math.round(Math.max(0, Math.min(1, x)) * 100) / 100
  let e0 = r(n.e0), e1 = r(n.e1)
  if (n.fn === 'smooth' && e1 <= e0) {
    if ('e0' in patch) e0 = Math.max(0, e1 - 0.01)
    else e1 = Math.min(1, e0 + 0.01)
  }
  return { ...patch, e0, e1 }
}

function Demo({ state: s, set, challenge }: DemoProps<S>) {
  const target = targetState(challenge, initial)
  const edges = s.fn === 'linear' ? [] : s.fn === 'step' ? [0] : [0, 1]
  const overlay = (
    <Plot2D view={{ x: [0, 1], y: [0, 1] }} width={720} height={480} grid={false} axes={false} transparent ariaLabel="step y smoothstep">
      <Text at={[0, 0]} dx={8} dy={-10} color="#fff" halo="rgba(0,0,0,0.6)" size={11.5}>0</Text>
      <Text at={[1, 0]} dx={-8} dy={-10} anchor="end" color="#fff" halo="rgba(0,0,0,0.6)" size={11.5}>x = 1</Text>
      <Text at={[0, 1]} dx={8} dy={18} color="#fff" halo="rgba(0,0,0,0.6)" size={11.5}>f = 1</Text>
      {!target &&
        edges.map((k) => {
          const e = k ? s.e1 : s.e0
          return (
            <g key={k}>
              <Segment a={[e, 0]} b={[e, 1]} color="#fff" width={1.25} dashed opacity={0.75} />
              <Text at={[e, 0.06]} dx={10} dy={4} color="#fff" halo="rgba(0,0,0,0.6)" size={11.5}>
                {k ? 'uEdge1' : 'uEdge0'} = {fmt(e, 2)}
              </Text>
              <Handle at={[e, 0.06]} color="#ffffff" r={8} constrain={(p) => [p[0], 0.06]} onChange={(p) => set(clampEdges(s, k ? { e1: p[0], focus: 'f' } : { e0: p[0], focus: 'f' }))} />
            </g>
          )
        })}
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
      <PanelSection title="f(x)">
        <Segmented value={s.fn} onChange={(fn) => set(clampEdges(s, { fn, focus: 'f' }))} size="sm" options={[{ value: 'linear', label: 'x' }, { value: 'step', label: 'step' }, { value: 'smooth', label: 'smoothstep' }]} />
        {s.fn !== 'linear' && <Slider label="uEdge0" value={s.e0} min={0} max={1} step={0.01} onChange={(e0) => set(clampEdges(s, { e0, focus: 'f' }))} />}
        {s.fn === 'smooth' && <Slider label="uEdge1" value={s.e1} min={0} max={1} step={0.01} onChange={(e1) => set(clampEdges(s, { e1, focus: 'f' }))} />}
        <Toggle label="Invertir: 1.0 − f" value={s.inv} onChange={(inv) => set({ inv, focus: 'f' })} />
      </PanelSection>
      <PanelSection title="Valores">
        <div className="font-mono text-[12px] leading-6 text-zinc-700">
          {[0.1, 0.3, 0.5, 0.7, 0.9].map((x) => (
            <div key={x}>
              f({fmt(x, 1)}) = {fmt(f(s, x), 3)}
            </div>
          ))}
        </div>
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

const REVEAL = `
uniform float uProgress;
uniform float uSoft;

vec3 imageA(vec2 uv) {
  float r = length((uv - vec2(0.7, 0.6)) * vec2(2.3, 1.0));
  return mix(vec3(1.0, 0.62, 0.30), vec3(0.55, 0.12, 0.25), smoothstep(0.1, 0.9, r));
}
vec3 imageB(vec2 uv) {
  float rings = 0.5 + 0.5 * sin(length((uv - vec2(0.3, 0.4)) * vec2(2.3, 1.0)) * 28.0);
  return mix(vec3(0.05, 0.10, 0.25), vec3(0.20, 0.55, 0.90), rings * (1.0 - uv.y * 0.6));
}

void main() {
  float x = (vUv.x + vUv.y * 0.25) / 1.25;
  float p = mix(-uSoft, 1.0 + uSoft, uProgress);
  float m = 1.0 - smoothstep(p - uSoft, p + uSoft, x);
  outColor = vec4(mix(imageA(vUv), imageB(vUv), m), 1.0);
}`

/** Transición entre dos imágenes: el progreso del scroll mueve el borde de un smoothstep. */
function ScrollReveal() {
  const [progress, setProgress] = useState(0.45)
  const [soft, setSoft] = useState(0.08)
  return (
    <div>
      <div role="img" aria-label="Transición entre dos imágenes con un borde de smoothstep">
        <LiveShader body={REVEAL} uniforms={{ uProgress: progress, uSoft: soft }} width={560} height={240} />
      </div>
      <div className="grid gap-3 px-4 pt-3 sm:grid-cols-2">
        <Slider label="Progreso del scroll" value={progress} min={0} max={1} step={0.01} onChange={setProgress} />
        <Slider label="uSoft (ancho del borde)" value={soft} min={0} max={0.3} step={0.01} onChange={setSoft} />
      </div>
      <DemoNote>m = 1 − smoothstep(p − uSoft, p + uSoft, x) · mix(A, B, m) · con uSoft = 0 es un step: corte duro</DemoNote>
    </div>
  )
}

const FOG = [0.86, 0.89, 0.93]
const PILLAR = [0.15, 0.22, 0.45]
const DEPTHS = [3, 5, 7, 10, 14, 19, 26]

/** Niebla como en three.js: cada objeto se mezcla con el color de la niebla según su profundidad. */
function FogDemo() {
  const [near, setNear] = useState(4)
  const [far, setFar] = useState(24)
  const W = 560, H = 220, HORIZON = 70, F = 170, GROUND = 175
  const css = (c: number[]) => `rgb(${c.map((x) => Math.round(x * 255)).join(',')})`
  const factor = (z: number) => smoothstep(near, Math.max(near + 0.01, far), z)
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="block w-full select-none" role="img" aria-label="Un pasillo de columnas que se pierde en la niebla según la distancia">
        <rect width={W} height={GROUND} fill={css(FOG)} />
        <polygon points={`0,${GROUND} ${W},${GROUND} ${W / 2 + 4},${HORIZON} ${W / 2 - 4},${HORIZON}`} fill={css(mix3([0.55, 0.6, 0.55], FOG, 0.45))} />
        {[...DEPTHS].reverse().map((z) => {
          const k = F / z, w = 0.55 * k
          const col = css(mix3(PILLAR, FOG, factor(z)))
          return [-1, 1].map((side) => (
            <rect key={`${z}${side}`} x={W / 2 + side * 2.6 * k - w / 2} y={HORIZON - 1.1 * k} width={w} height={2.2 * k} rx={w * 0.12} fill={col} />
          ))
        })}
        <rect y={GROUND} width={W} height={H - GROUND} fill="#fff" />
        {DEPTHS.map((z, i) => {
          const x = 10 + i * 79
          return (
            <g key={z} fontFamily="var(--font-mono)" fontSize={10.5}>
              <rect x={x} y={GROUND + 13} width={12} height={12} rx={2} fill={css(mix3(PILLAR, FOG, factor(z)))} stroke="#d4d4d8" />
              <text x={x + 17} y={GROUND + 23} fill="#3f3f46">{z} → {fmt(factor(z), 2)}</text>
            </g>
          )
        })}
      </svg>
      <div className="grid gap-3 px-4 pt-3 sm:grid-cols-2">
        <Slider label="fog.near" value={near} min={0} max={20} step={0.5} format={(v) => fmt(v, 1)} onChange={(v) => setNear(Math.min(v, far - 0.5))} />
        <Slider label="fog.far" value={far} min={4} max={40} step={0.5} format={(v) => fmt(v, 1)} onChange={(v) => setFar(Math.max(v, near + 0.5))} />
      </div>
      <DemoNote>mové near y far · abajo, profundidad z → smoothstep(near, far, z): 0 = sin niebla, 1 = se pierde</DemoNote>
    </div>
  )
}

export default defineLesson<S>({
  id: 'm03.03',
  module: 'm03',
  slug: 'step-smoothstep-mix',
  number: '03.03',
  title: 'step, smoothstep y mix',
  intro: (
    <>
      <code>step</code> corta en un borde, <code>smoothstep</code> hace la transición suave entre dos bordes y <code>mix</code> usa ese número para mezclar. Con estas tres funciones se dibuja casi todo: bordes, máscaras y degradés.
    </>
  ),
  initial,
  Demo,
  Panel,
  steps: [
    { caption: <><code>f = x</code> sube en línea recta de 0 a 1. La línea blanca es el gráfico de f; el fondo se pinta con ese mismo f.</>, state: { ...initial, fn: 'linear', focus: 'f plot' }, duration: 5.5 },
    { caption: <><code>mix(a, b, f)</code> = a·(1 − f) + b·f. Con f = 0 sale a (azul); con f = 1 sale b (naranja); en el medio, la mezcla.</>, state: { focus: 'mix' }, duration: 5.5 },
    { caption: <><code>step(0.5, x)</code> vale 0 antes del borde y 1 después. Un corte duro, sin intermedios.</>, state: { fn: 'step', e0: 0.5, focus: 'f' }, duration: 5 },
    { caption: <>Mover el borde mueve el corte.</>, state: { e0: 0.25 }, duration: 3.5 },
    { caption: <><code>smoothstep(0.3, 0.7, x)</code>: 0 antes de 0.3, 1 después de 0.7 y una curva suave en el medio. La curva es <b>simétrica</b>: justo a mitad de camino entre los bordes (x = 0.5) vale 0.5 (mirá los valores en el panel).</>, state: { fn: 'smooth', e0: 0.3, e1: 0.7 }, duration: 7 },
    { caption: <>Con los bordes muy juntos se parece a step, pero sin escalones: así se suavizan los bordes de las formas (antialiasing).</>, state: { e0: 0.47, e1: 0.53 }, duration: 5.5 },
    { caption: <><code>1.0 − smoothstep(...)</code> la da vuelta. Poner uEdge0 &gt; uEdge1 para lograrlo <b>no está definido</b> en GLSL: cada GPU puede dar otra cosa.</>, state: { e0: 0.3, e1: 0.7, inv: true }, duration: 6.5 },
  ],
  comparisons: [
    { id: 'fn', label: 'Función', options: [{ label: 'x', state: { fn: 'linear' } }, { label: 'step', state: { fn: 'step' } }, { label: 'smoothstep', state: { fn: 'smooth' } }] },
    { id: 'aa', label: 'Borde', options: [{ label: 'Duro (step)', state: { fn: 'step', e0: 0.5 } }, { label: 'Suave (smoothstep)', state: { fn: 'smooth', e0: 0.47, e1: 0.53 } }] },
  ],
  challenges: [
    pixelChallenge('cut', <>Reproducí el objetivo: un <b>corte duro</b> en el lugar justo.</>, { fn: 'linear', e0: 0.5, e1: 0.6, inv: false }, { fn: 'step', e0: 0.7 }, ['Sin intermedios: es un step.', 'Arrastrá el borde hasta donde cambia el color del objetivo.'], { fn: 'step', e0: 0.7 }),
    pixelChallenge('soft', <>Reproducí la <b>transición suave</b> del objetivo: dónde empieza y dónde termina.</>, { fn: 'step', e0: 0.5, e1: 0.6, inv: false }, { fn: 'smooth', e0: 0.2, e1: 0.6 }, ['Necesitás dos bordes: smoothstep.', 'Arranca a subir en 0.2 y llega a 1 en 0.6.'], { fn: 'smooth', e0: 0.2, e1: 0.6 }),
    pixelChallenge('invert', <>El objetivo va de naranja a azul: <b>al revés</b>. Dalo vuelta sin tocar los bordes.</>, { fn: 'smooth', e0: 0.4, e1: 0.6, inv: false }, { fn: 'smooth', e0: 0.4, e1: 0.6, inv: true }, ['Si f va de 0 a 1, ¿qué va de 1 a 0?', '1.0 − f.'], { inv: true }),
  ],
  questions: [
    {
      id: 'step',
      prompt: '¿Cuánto vale step(0.5, 0.7)?',
      step: 2,
      options: [
        { id: 'one', label: '1.0', correct: true, why: '0.7 ya pasó el borde 0.5.' },
        { id: 'zero', label: '0.0', why: 'step da 0 solo si x es menor que el borde.' },
        { id: 'x', label: '0.7', why: 'step no devuelve x: devuelve 0 o 1.' },
        { id: 'swap', label: '0.5', why: 'Ojo con el orden: primero el borde, después x.' },
      ],
    },
    {
      id: 'smooth',
      prompt: '¿Cuánto vale smoothstep(0.2, 0.4, 0.3)?',
      step: 4,
      options: [
        { id: 'half', label: '0.5', correct: true, why: '0.3 está justo en la mitad entre 0.2 y 0.4, y la curva es simétrica.' },
        { id: 'x', label: '0.3', why: 'smoothstep reescala x entre los dos bordes: no devuelve x.' },
        { id: 'one', label: '1.0', why: 'Daría 1 recién desde 0.4.' },
      ],
    },
    {
      id: 'mix',
      prompt: 'mix(a, b, 0.25) es…',
      step: 1,
      options: [
        { id: 'ok', label: '75% de a y 25% de b', correct: true, why: 'a·(1 − 0.25) + b·0.25.' },
        { id: 'rev', label: '25% de a y 75% de b', why: 't es cuánto de b: con 0.25 domina a.' },
        { id: 'half', label: 'El promedio de a y b', why: 'Eso sería mix(a, b, 0.5).' },
      ],
    },
    {
      id: 'aa',
      prompt: '¿Por qué los bordes de las formas se dibujan con smoothstep y no con step?',
      step: 5,
      options: [
        { id: 'aa', label: 'Porque una transición de uno o dos píxeles evita los escalones (aliasing)', correct: true, why: 'Es antialiasing barato: el borde se mezcla con el fondo.' },
        { id: 'fast', label: 'Porque smoothstep es más rápida', why: 'Es un poco más cara que step; se usa por cómo se ve.' },
        { id: 'req', label: 'Porque step no funciona en WebGL', why: 'step funciona perfecto: el problema es el borde serruchado.' },
      ],
    },
  ],
  uses: [
    {
      tag: 'Web',
      title: 'Transiciones que siguen al scroll',
      body: <>Una imagen que se revela sobre otra mientras scrolleás: ScrollTrigger da el progreso (0 a 1), el shader lo usa como borde de un <code>smoothstep</code> y <code>mix</code> elige qué imagen se ve en cada píxel. El ancho del borde decide si el corte es duro o un fundido.</>,
      code: "ScrollTrigger.create({ trigger: '.hero',\n  onUpdate: (self) => (uniforms.uProgress.value = self.progress) })\nfloat m = 1.0 - smoothstep(uProgress - uSoft, uProgress + uSoft, vUv.x);\noutColor = mix(texture(uA, vUv), texture(uB, vUv), m);",
      Demo: ScrollReveal,
    },
    {
      tag: 'Motores 3D',
      title: 'La niebla de three.js',
      body: <>Con <code>scene.fog = new THREE.Fog(color, near, far)</code>, cada píxel calcula cuánta niebla le toca con un smoothstep entre near y far, y la mezcla con mix. Lo de antes de near queda intacto; lo de después de far, del color de la niebla.</>,
      code: '// three.js, fog_fragment (por dentro):\nfloat fogFactor = smoothstep(fogNear, fogFar, vFogDepth);\ngl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor);',
      Demo: FogDemo,
    },
    {
      tag: 'Juegos',
      title: 'La barra de vida que se pone roja',
      body: <>La barra va de verde a rojo según la vida: <code>mix(rojo, verde, vida)</code>. Con un <code>step</code> se recorta el largo de la barra, y con <code>smoothstep</code> el borde del relleno queda suave en vez de serruchado.</>,
      code: 'vec3 col = mix(vec3(0.9, 0.2, 0.2), vec3(0.2, 0.8, 0.3), uHealth);\nfloat fill = 1.0 - step(uHealth, vUv.x);',
    },
  ],
  video: { title: 'Shaping functions: step, smoothstep, mix', source: 'The Book of Shaders, cap. 5 (en español)', url: 'https://thebookofshaders.com/05/?lan=es' },
  links: [{ label: 'The Book of Shaders, cap. 6: mix y colores', url: 'https://thebookofshaders.com/06/?lan=es' }],
})
