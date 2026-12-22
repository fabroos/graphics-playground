'use client'
import { Plot2D, Text } from '@/components/viz/plot2d'
import { PanelSection, Segmented, Slider } from '@/components/viz/controls'
import { fmt } from '@/components/viz/colors'
import { ShaderCode, ShaderStage, stateDiff, targetState, type ShaderDef } from '@/components/viz/shader'
import { mix3, smoothstep } from '@/lib/glsl'
import { defineLesson, type DemoProps } from '../types'

type Fn = 'pow' | 'sin' | 'bump' | 'impulse'
type S = { fn: Fn; k: number; focus: string }
const initial: S = { fn: 'pow', k: 2.5, focus: '' }

const FNS: Record<Fn, { glsl: string; label: string; js: (x: number, k: number) => number; range: [number, number] }> = {
  pow: { glsl: 'pow(x, uK)', label: 'pow', js: (x, k) => Math.pow(x, k), range: [0.2, 5] },
  sin: { glsl: 'sin(x * uK * PI) * 0.5 + 0.5', label: 'sin', js: (x, k) => Math.sin(x * k * Math.PI) * 0.5 + 0.5, range: [0.5, 8] },
  bump: { glsl: '1.0 - pow(abs(2.0 * x - 1.0), uK)', label: 'loma', js: (x, k) => 1 - Math.pow(Math.abs(2 * x - 1), k), range: [0.2, 6] },
  impulse: { glsl: 'uK * x * exp(1.0 - uK * x)', label: 'impulso', js: (x, k) => k * x * Math.exp(1 - k * x), range: [1, 20] },
}
export const f = (s: S, x: number) => FNS[s.fn].js(x, s.k)

const A = [0.1, 0.16, 0.42], B = [1, 0.72, 0.3]
const plot = (y: number, v: number) => 1 - smoothstep(0, 0.015, Math.abs(y - v))

export const shader: ShaderDef<S> = {
  aspect: 1.5,
  body: (s) => `
#define PI 3.14159265
uniform float uK;

float plot(float y, float f) {
  return 1.0 - smoothstep(0.0, 0.015, abs(y - f));
}

void main() {
  float x = vUv.x;
  float f = ${FNS[s.fn].glsl};  //@f
  vec3 col = mix(vec3(0.10, 0.16, 0.42), vec3(1.00, 0.72, 0.30), f);  //@mix
  col = mix(col, vec3(1.0), plot(vUv.y, f));
  outColor = vec4(col, 1.0);
}`,
  uniforms: (s) => ({ uK: s.k }),
  twin: (s) => (u, v) => {
    const y = f(s, u)
    return mix3(mix3(A, B, y), [1, 1, 1], plot(v, y))
  },
}

function Demo({ state: s, challenge }: DemoProps<S>) {
  const target = targetState(challenge, initial)
  const overlay = (
    <Plot2D view={{ x: [0, 1], y: [0, 1] }} width={720} height={480} grid={false} axes={false} transparent ariaLabel="Shaping functions">
      <Text at={[0, 0]} dx={8} dy={-10} color="#fff" halo="rgba(0,0,0,0.6)" size={11.5}>0</Text>
      <Text at={[1, 0]} dx={-8} dy={-10} anchor="end" color="#fff" halo="rgba(0,0,0,0.6)" size={11.5}>x = 1</Text>
      <Text at={[0, 1]} dx={8} dy={18} color="#fff" halo="rgba(0,0,0,0.6)" size={11.5}>f = 1</Text>
      {!target && (
        <Text at={[0.5, 1]} dy={22} anchor="middle" color="#fff" halo="rgba(0,0,0,0.6)" size={13} weight={600}>
          f = {FNS[s.fn].glsl.replace(/uK/g, fmt(s.k, 2))}
        </Text>
      )}
    </Plot2D>
  )
  return <ShaderStage def={shader} s={s} target={target} overlay={overlay} />
}

function Panel({ state: s, set }: DemoProps<S>) {
  const [lo, hi] = FNS[s.fn].range
  return (
    <div className="space-y-4">
      <PanelSection title="El fragment shader">
        <ShaderCode body={shader.body(s)} focus={s.focus} uniforms={shader.uniforms(s)} />
      </PanelSection>
      <PanelSection title="Función">
        <Segmented value={s.fn} onChange={(fn) => set({ fn, k: Math.max(FNS[fn].range[0], Math.min(FNS[fn].range[1], s.k)), focus: 'f' })} size="sm" options={(Object.keys(FNS) as Fn[]).map((k) => ({ value: k, label: FNS[k].label }))} />
        <Slider label="uK" value={s.k} min={lo} max={hi} step={0.05} onChange={(k) => set({ k, focus: 'f' })} />
        <div className="font-mono text-[12px] leading-6 text-zinc-700">
          {[0.25, 0.5, 0.75].map((x) => (
            <div key={x}>
              f({fmt(x, 2)}) = {fmt(f(s, x), 3)}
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

export default defineLesson<S>({
  id: 'm03.05',
  module: 'm03',
  slug: 'shaping-functions',
  number: '03.05',
  title: 'Shaping functions',
  intro: (
    <>
      Una <b>shaping function</b> toma un número entre 0 y 1 y lo devuelve "doblado": más lento al principio, en ondas, en una loma. Aplicada a un degradé, decide <b>dónde caen los colores</b>; aplicada al tiempo, cómo se mueve algo.
    </>
  ),
  initial,
  Demo,
  Panel,
  steps: [
    { caption: <><code>pow(x, 1.0)</code> es x: la recta de siempre, y el degradé reparte los colores parejo.</>, state: { fn: 'pow', k: 1, focus: 'f' }, duration: 5 },
    { caption: <>Con exponente mayor que 1, la curva arranca lenta y termina rápido: el degradé se queda más tiempo en azul.</>, state: { k: 3 }, duration: 5.5 },
    { caption: <>Con exponente menor que 1, al revés: sube rápido y se frena.</>, state: { k: 0.35 }, duration: 5 },
    { caption: <><code>sin(x · k · π) · 0.5 + 0.5</code> lleva el seno (de −1 a 1) al rango de 0 a 1: ondas.</>, state: { fn: 'sin', k: 2 }, duration: 5.5 },
    { caption: <>El parámetro es la frecuencia: más ondas en el mismo espacio.</>, state: { k: 6 }, duration: 4.5 },
    { caption: <><code>1.0 − pow(abs(2x − 1), k)</code> sube y baja: una loma. Con k = 1 es un triángulo.</>, state: { fn: 'bump', k: 1 }, duration: 5.5 },
    { caption: <>Con k más alto la loma se ensancha y se aplana arriba.</>, state: { k: 4 }, duration: 4.5 },
    { caption: <><code>k · x · exp(1 − k · x)</code> es un impulso: llega a 1 en x = 1/k y se apaga. Sirve para golpes, rebotes y destellos.</>, state: { fn: 'impulse', k: 8 }, duration: 6 },
  ],
  comparisons: [
    { id: 'pow', label: 'Exponente', options: [{ label: 'k = 0.35', state: { fn: 'pow', k: 0.35 } }, { label: 'k = 1', state: { fn: 'pow', k: 1 } }, { label: 'k = 3', state: { fn: 'pow', k: 3 } }] },
    { id: 'fn', label: 'Función', options: (Object.keys(FNS) as Fn[]).map((fn) => ({ label: FNS[fn].label, state: { fn } })) },
  ],
  challenges: [
    pixelChallenge('pow', <>Reproducí la curva del objetivo con <code>pow</code>: ¿qué exponente es?</>, { fn: 'pow', k: 1 }, { fn: 'pow', k: 2.5 }, ['La curva queda por debajo de la recta: el exponente es mayor que 1.', 'En x = 0.5 el objetivo vale cerca de 0.18; pow(0.5, k) = 0.18 con k entre 2 y 3.'], { k: 2.5 }),
    pixelChallenge('waves', <>Reproducí las <b>ondas</b> del objetivo.</>, { fn: 'sin', k: 1 }, { fn: 'sin', k: 4 }, ['Contá cuántas crestas hay.', 'Con k = 2 hay una cresta entera; el objetivo tiene dos.'], { k: 4 }),
    pixelChallenge('bump', <>El objetivo es una <b>loma puntiaguda</b>. Elegí la función y su parámetro.</>, { fn: 'pow', k: 2 }, { fn: 'bump', k: 0.5 }, ['Sube y baja simétrica: es la loma.', 'Con k = 1 es un triángulo; para que sea más puntiaguda, k tiene que ser menor que 1.'], { fn: 'bump', k: 0.5 }),
  ],
  questions: [
    {
      id: 'pow',
      prompt: '¿Cuánto vale pow(0.5, 2.0)?',
      step: 1,
      options: [
        { id: 'q', label: '0.25', correct: true, why: '0.5 · 0.5. Por eso con exponente 2 la curva queda por debajo de la recta.' },
        { id: 'one', label: '1.0', why: 'Eso sería 0.5 · 2.' },
        { id: 'half', label: '0.5', why: 'Solo con exponente 1 queda igual.' },
      ],
    },
    {
      id: 'range',
      prompt: '¿Por qué se escribe sin(x) * 0.5 + 0.5?',
      step: 3,
      options: [
        { id: 'range', label: 'Para llevar el seno de [−1, 1] a [0, 1], el rango de un color', correct: true, why: 'Multiplicar por 0.5 lo deja en [−0.5, 0.5] y sumar 0.5 lo sube a [0, 1].' },
        { id: 'freq', label: 'Para hacer las ondas más lentas', why: 'La frecuencia está adentro del seno; esto cambia la altura.' },
        { id: 'abs', label: 'Para que no tenga valores repetidos', why: 'Sigue repitiéndose: solo cambia de rango.' },
      ],
    },
    {
      id: 'what',
      prompt: 'Aplicar una shaping function al degradé…',
      step: 1,
      options: [
        { id: 'redis', label: 'Cambia dónde caen los colores, con los mismos extremos', correct: true, why: 'Si f(0) = 0 y f(1) = 1, los extremos no cambian: cambia el camino.' },
        { id: 'new', label: 'Agrega colores nuevos', why: 'mix(a, b, f) solo puede dar mezclas de a y b.' },
        { id: 'pix', label: 'Cambia la resolución', why: 'La resolución es la del lienzo; esto es solo matemática por píxel.' },
      ],
    },
  ],
  video: { title: 'Shaping functions', source: 'The Book of Shaders, cap. 5 (en español)', url: 'https://thebookofshaders.com/05/?lan=es' },
  links: [{ label: 'Íñigo Quílez: funciones útiles (impulse, parabola, pcurve)', url: 'https://iquilezles.org/articles/functions/' }],
})
