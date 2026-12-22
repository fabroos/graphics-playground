'use client'
import { Plot2D, Text } from '@/components/viz/plot2d'
import { DemoNote, PanelSection, Segmented, Slider } from '@/components/viz/controls'
import { C, fmt } from '@/components/viz/colors'
import { LiveShader, ShaderCode, ShaderStage, stateDiff, targetState, type ShaderDef } from '@/components/viz/shader'
import { useState } from 'react'
import { mix3, smoothstep } from '@/lib/glsl'
import { defineLesson, type DemoProps } from '../types'
import { useTime } from '@/components/viz/frames'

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

/* ---------- ¿Dónde se usa? ---------- */


const GSAP_NAME: Record<number, string> = { 2: 'power1.in', 3: 'power2.in', 4: 'power3.in', 5: 'power4.in' }

/** Dos pelotas recorren lo mismo en el mismo tiempo: una con t, otra con pow(t, k). */
function EasingRace() {
  const time = useTime()
  const [k, setK] = useState(3)
  const t = Math.min(1, ((time / 2.4) % 1) * 1.3)
  const e = Math.pow(t, k)
  const G = { x: 24, y: 24, s: 150 }
  const gx = (x: number) => G.x + x * G.s, gy = (y: number) => G.y + G.s - y * G.s
  const curve = Array.from({ length: 41 }, (_, i) => `${gx(i / 40)},${gy(Math.pow(i / 40, k))}`).join(' ')
  const TX0 = 230, TX1 = 530
  const name = GSAP_NAME[Math.round(k * 10) / 10]
  return (
    <div>
      <svg viewBox="0 0 560 200" className="block w-full select-none" role="img" aria-label="Easing con pow: dos pelotas, una lineal y otra con curva">
        <rect width={560} height={200} fill="#fff" />
        <rect x={G.x} y={G.y} width={G.s} height={G.s} fill="none" stroke={C.faint} />
        <line x1={gx(0)} y1={gy(0)} x2={gx(1)} y2={gy(1)} stroke={C.muted} strokeDasharray="4 4" />
        <polyline points={curve} fill="none" stroke={C.b} strokeWidth={2.5} />
        <circle cx={gx(t)} cy={gy(e)} r={5} fill={C.b} />
        <text x={G.x} y={G.y + G.s + 18} fontSize={11} fill={C.muted} fontFamily="var(--font-mono)">t →</text>
        <text x={G.x + G.s} y={G.y + G.s + 18} fontSize={11} fill={C.b} textAnchor="end" fontFamily="var(--font-mono)">pow(t, {fmt(k, 1)})</text>
        {[
          { y: 70, v: t, c: C.muted, label: 'lineal: t' },
          { y: 140, v: e, c: C.b, label: `pow(t, ${fmt(k, 1)})${name ? ` = ${name}` : ''}` },
        ].map((r) => (
          <g key={r.y}>
            <line x1={TX0} x2={TX1} y1={r.y} y2={r.y} stroke={C.faint} strokeWidth={3} strokeLinecap="round" />
            <text x={TX0} y={r.y - 16} fontSize={11.5} fill={r.c === C.muted ? '#52525b' : r.c} fontFamily="var(--font-mono)">{r.label}</text>
            <circle cx={TX0 + r.v * (TX1 - TX0)} cy={r.y} r={10} fill={r.c} />
          </g>
        ))}
      </svg>
      <div className="px-4">
        <Slider label="Exponente k" value={k} min={0.3} max={5} step={0.1} format={(v) => fmt(v, 1)} onChange={setK} />
      </div>
      <DemoNote>mové k · las dos llegan juntas (pow(1, k) = 1); cambia cómo reparten el camino · k &lt; 1 arranca rápido y frena</DemoNote>
    </div>
  )
}

const PULSE = `
uniform float uTime;
uniform float uMode;

void main() {
  float aspect = uResolution.x / uResolution.y;
  vec2 p = (vUv * 2.0 - 1.0) * vec2(aspect, 1.0);
  float s;
  if (uMode < 0.5) {
    s = sin(uTime * 2.0) * 0.5 + 0.5;
  } else {
    float x = fract(uTime * 0.9);
    s = 10.0 * x * exp(1.0 - 10.0 * x);
  }
  float d = length(p) - (0.32 + 0.12 * s);
  vec3 col = vec3(0.06, 0.05, 0.10);
  col += vec3(1.0, 0.35, 0.45) * exp(-3.0 * max(d, 0.0)) * (0.2 + 0.5 * s);
  col = mix(col, vec3(1.0, 0.42, 0.52), 1.0 - smoothstep(-0.01, 0.01, d));
  outColor = vec4(col, 1.0);
}`

type Pulse = 'breathe' | 'beat'

/** Un botón que respira (seno) o late (impulso): la misma forma, otra shaping function del tiempo. */
function Breathe() {
  const time = useTime()
  const [mode, setMode] = useState<Pulse>('beat')
  const x = time * 0.9 - Math.floor(time * 0.9)
  const sv = mode === 'breathe' ? Math.sin(time * 2) * 0.5 + 0.5 : 10 * x * Math.exp(1 - 10 * x)
  return (
    <div>
      <div role="img" aria-label="Un círculo que respira o late">
        <LiveShader body={PULSE} uniforms={{ uTime: time, uMode: mode === 'beat' ? 1 : 0 }} width={560} height={220} />
      </div>
      <div className="flex items-center gap-3 px-4 pt-3">
        <Segmented value={mode} onChange={setMode} size="sm" options={[{ value: 'breathe', label: 'respirar: sin' }, { value: 'beat', label: 'latir: impulso' }]} />
        <span className="font-mono text-[12px] tabular-nums text-zinc-600">s = {fmt(sv, 2)}</span>
      </div>
      <DemoNote>{mode === 'beat' ? 'x = fract(uTime · 0.9): el impulso k·x·exp(1 − k·x) se repite, sube de golpe y se apaga' : 'sin(uTime · 2) · 0.5 + 0.5: va y viene parejo, como una respiración'}</DemoNote>
    </div>
  )
}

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
    { caption: <>Con exponente mayor que 1, la curva arranca lenta y termina rápido: el degradé se queda más tiempo en azul. Los extremos no se mueven (pow(0, 3) = 0 y pow(1, 3) = 1): cambia <b>dónde</b> caen los colores, no cuáles son.</>, state: { k: 3 }, duration: 7 },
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
  uses: [
    {
      tag: 'Web',
      title: 'El easing, adentro del shader',
      body: <>Las curvas de GSAP son shaping functions: <code>power2.in</code> es pow(t, 3). Si la animación vive en el shader (un reveal, una distorsión), GSAP lleva el progreso de 0 a 1 en línea recta y el shader le aplica la curva, o al revés.</>,
      code: "gsap.to(uniforms.uProgress, { value: 1, ease: 'none' })\n// fragment shader:\nfloat t = pow(uProgress, 3.0); // = power2.in",
      Demo: EasingRace,
    },
    {
      tag: 'Creative dev',
      title: 'Respirar y latir',
      body: <>Un botón que llama la atención, un punto de "en vivo", un logo que late: es el tiempo pasado por una shaping function. El seno da un ir y venir parejo; el impulso, un golpe que se apaga. Con <code>fract</code> el impulso se repite.</>,
      code: 'float x = fract(uTime * 0.9);\nfloat beat = 10.0 * x * exp(1.0 - 10.0 * x);\nfloat r = 0.32 + 0.12 * beat;',
      Demo: Breathe,
    },
    {
      tag: 'Juegos',
      title: 'El destello al recibir un golpe',
      body: <>Cuando un enemigo recibe daño, se pone blanco y se apaga en una fracción de segundo. El juego pasa el tiempo desde el golpe y un impulso decide cuánto blanco mezclar: llega a 1 en t = 1/k y se desvanece solo.</>,
      code: 'float t = uTime - uHitTime;\nfloat flash = 12.0 * t * exp(1.0 - 12.0 * t);\ncol = mix(col, vec3(1.0), clamp(flash, 0.0, 1.0));',
    },
  ],
  video: { title: 'Shaping functions', source: 'The Book of Shaders, cap. 5 (en español)', url: 'https://thebookofshaders.com/05/?lan=es' },
  links: [{ label: 'Íñigo Quílez: funciones útiles (impulse, parabola, pcurve)', url: 'https://iquilezles.org/articles/functions/' }],
})
