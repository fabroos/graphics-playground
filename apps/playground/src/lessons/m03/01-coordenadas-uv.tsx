'use client'
import { Handle, Plot2D, Text } from '@/components/viz/plot2d'
import { PanelSection, Toggle } from '@/components/viz/controls'
import { fmt } from '@/components/viz/colors'
import { ShaderCode, ShaderStage, stateDiff, targetState, type ShaderDef } from '@/components/viz/shader'
import { length } from '@/lib/glsl'
import { defineLesson, type DemoProps } from '../types'

type S = { r: boolean; g: boolean; centered: boolean; aspect: boolean; circle: boolean; probe: number[]; focus: string }
const initial: S = { r: true, g: true, centered: false, aspect: false, circle: false, probe: [0.72, 0.64], focus: '' }
const ASPECT = 1.5

/** Lo que calcula el shader para un píxel: p (después de centrar/corregir) y el color. */
export function pixel(s: S, u: number, v: number, res: readonly [number, number]) {
  let x = u, y = v
  if (s.centered) (x = x * 2 - 1), (y = y * 2 - 1)
  if (s.aspect) x *= res[0] / res[1]
  let col = [s.r ? x : 0, s.g ? y : 0, 0]
  if (s.circle && length(x, y) < 0.5) col = [1, 1, 1]
  return { p: [x, y], col }
}

export const shader: ShaderDef<S> = {
  aspect: ASPECT,
  body: (s) => `
void main() {
  vec2 p = vUv;  //@uv
${s.centered ? '  p = p * 2.0 - 1.0;  //@center\n' : ''}${s.aspect ? '  p.x *= uResolution.x / uResolution.y;  //@aspect\n' : ''}  vec3 col = vec3(${s.r ? 'p.x' : '0.0'}, ${s.g ? 'p.y' : '0.0'}, 0.0);  //@color
${s.circle ? '  if (length(p) < 0.5) col = vec3(1.0);  //@circle\n' : ''}  outColor = vec4(col, 1.0);
}`,
  uniforms: () => ({}),
  twin: (s) => (u, v, res) => pixel(s, u, v, res).col,
}

const swatch = (c: number[]) => `rgb(${c.map((x) => Math.round(Math.max(0, Math.min(1, x)) * 255)).join(',')})`

function Demo({ state: s, set, challenge }: DemoProps<S>) {
  const target = targetState(challenge, initial)
  const { p, col } = pixel(s, s.probe[0], s.probe[1], [720, 480])
  const overlay = (
    <Plot2D view={{ x: [0, 1], y: [0, 1] }} width={720} height={480} grid={false} axes={false} transparent ariaLabel="Coordenadas UV">
      <Text at={[0, 0]} dx={8} dy={-10} color="#fff" halo="rgba(0,0,0,0.6)" size={12}>(0, 0)</Text>
      <Text at={[1, 0]} dx={-8} dy={-10} anchor="end" color="#fff" halo="rgba(0,0,0,0.6)" size={12}>(1, 0)</Text>
      <Text at={[0, 1]} dx={8} dy={20} color="#fff" halo="rgba(0,0,0,0.6)" size={12}>(0, 1)</Text>
      <Text at={[1, 1]} dx={-8} dy={20} anchor="end" color="#fff" halo="rgba(0,0,0,0.6)" size={12}>(1, 1)</Text>
      {!target && (
        <>
          <Text at={s.probe} dx={s.probe[0] > 0.6 ? -14 : 14} dy={-14} anchor={s.probe[0] > 0.6 ? 'end' : 'start'} color="#fff" halo="rgba(0,0,0,0.7)" size={12.5} weight={600}>
            vUv ({fmt(s.probe[0], 2)}, {fmt(s.probe[1], 2)}){s.centered || s.aspect ? ` → p (${fmt(p[0], 2)}, ${fmt(p[1], 2)})` : ''}
          </Text>
          <Handle at={s.probe} color="#18181b" r={8} onChange={(q) => set({ probe: [Math.max(0, Math.min(1, q[0])), Math.max(0, Math.min(1, q[1]))] })} />
        </>
      )}
    </Plot2D>
  )
  return <ShaderStage def={shader} s={s} target={target} overlay={overlay} />
}

function Panel({ state: s, set }: DemoProps<S>) {
  const { p, col } = pixel(s, s.probe[0], s.probe[1], [720, 480])
  return (
    <div className="space-y-4">
      <PanelSection title="El fragment shader">
        <ShaderCode body={shader.body(s)} focus={s.focus} />
        <div className="flex items-center gap-2 font-mono text-[12px] text-zinc-600">
          <span className="h-4 w-4 rounded ring-1 ring-black/10" style={{ background: swatch(col) }} />
          p = ({fmt(p[0], 2)}, {fmt(p[1], 2)}) → col = ({col.map((c) => fmt(c, 2)).join(', ')})
        </div>
      </PanelSection>
      <PanelSection title="Líneas">
        <Toggle label="u → rojo" value={s.r} onChange={(r) => set({ r, focus: 'color' })} />
        <Toggle label="v → verde" value={s.g} onChange={(g) => set({ g, focus: 'color' })} />
        <Toggle label="Centrar: p * 2 − 1" value={s.centered} onChange={(centered) => set({ centered, focus: 'center' })} />
        <Toggle label="Corregir el aspecto" value={s.aspect} onChange={(aspect) => set({ aspect, focus: 'aspect' })} />
        <Toggle label="Círculo de radio 0.5" value={s.circle} onChange={(circle) => set({ circle, focus: 'circle' })} />
      </PanelSection>
    </div>
  )
}

const diffTo = (t: Partial<S>) => (s: S) => stateDiff(shader, s, { ...initial, ...t })

const T1: Partial<S> = { r: true, g: true, centered: true, aspect: false, circle: false }
const T2: Partial<S> = { r: false, g: true, centered: true, aspect: true, circle: true }

export default defineLesson<S>({
  id: 'm03.01',
  module: 'm03',
  slug: 'coordenadas-uv',
  number: '03.01',
  title: 'Coordenadas UV',
  intro: (
    <>
      Un fragment shader corre <b>una vez por píxel</b>, y lo único que sabe es dónde está: su coordenada <b>uv</b>, de (0, 0) abajo a la izquierda a (1, 1) arriba a la derecha. Todo dibujo procedural arranca de ahí.
    </>
  ),
  initial,
  Demo,
  Panel,
  steps: [
    { caption: <>Cada píxel recibe su <code>vUv</code>. Pintamos <b>u en el rojo</b>: negro a la izquierda (u = 0), rojo a la derecha (u = 1).</>, state: { ...initial, r: true, g: false, focus: 'uv color', probe: [0.25, 0.5] }, duration: 5 },
    { caption: <>Ahora <b>v en el verde</b>: sube de abajo hacia arriba.</>, state: { r: false, g: true, focus: 'color', probe: [0.5, 0.8] }, duration: 4.5 },
    { caption: <>Los dos a la vez: el gradiente clásico. Arriba a la derecha, rojo + verde = amarillo.</>, state: { r: true, g: true, probe: [0.9, 0.9] }, duration: 4.5 },
    { caption: <><code>p * 2.0 − 1.0</code> lleva el origen al centro: ahora va de −1 a 1. Los valores negativos se ven negros, porque el color se recorta a 0.</>, state: { centered: true, focus: 'center', probe: [0.3, 0.35] }, duration: 6 },
    { caption: <>Un círculo es "los píxeles a menos de 0.5 del centro". Pero sale <b>ovalado</b>: el lienzo es más ancho que alto y u, v van de −1 a 1 igual.</>, state: { circle: true, focus: 'circle', probe: [0.5, 0.5] }, duration: 6 },
    { caption: <>Multiplicar x por ancho / alto lo arregla: una unidad en x mide lo mismo que en y. Ahora es redondo.</>, state: { aspect: true, focus: 'aspect' }, duration: 5 },
  ],
  comparisons: [
    { id: 'aspect', label: 'Rompelo', options: [{ label: 'Con aspecto', state: { centered: true, circle: true, aspect: true } }, { label: 'Sin aspecto', state: { centered: true, circle: true, aspect: false } }] },
    { id: 'origin', label: 'Origen', options: [{ label: 'Esquina (uv)', state: { centered: false } }, { label: 'Centro (uv·2 − 1)', state: { centered: true } }] },
  ],
  challenges: [
    {
      id: 'center',
      goal: <>Reproducí el <b>objetivo</b>: el mismo gradiente, pero con el origen en otro lugar.</>,
      setup: { r: true, g: true, centered: false, aspect: false, circle: false },
      target: { state: T1 },
      score: (s) => 1 - diffTo(T1)(s),
      solved: (s) => diffTo(T1)(s) < 0.02,
      readout: (s) => <>{fmt((1 - diffTo(T1)(s)) * 100, 1)}% de los píxeles iguales</>,
      hints: ['¿Dónde está el negro en el objetivo? ¿Y el amarillo?', 'El negro ocupa todo un cuarto: ahí x e y son negativos. Centrá las coordenadas.'],
      solution: { centered: true },
    },
    {
      id: 'circle',
      goal: <>Reproducí el objetivo: un círculo <b>redondo</b> en el centro, sobre un gradiente que solo usa un canal.</>,
      setup: { r: true, g: true, centered: false, aspect: false, circle: false },
      target: { state: T2 },
      score: (s) => 1 - diffTo(T2)(s),
      solved: (s) => diffTo(T2)(s) < 0.02,
      readout: (s) => <>{fmt((1 - diffTo(T2)(s)) * 100, 1)}% de los píxeles iguales</>,
      hints: ['El fondo es verde y negro: ¿qué canal sobra?', 'Para que el círculo quede en el centro, primero centrá. Para que sea redondo, corregí el aspecto.'],
      solution: { r: false, centered: true, aspect: true, circle: true },
    },
  ],
  questions: [
    {
      id: 'origin',
      prompt: '¿Dónde está uv = (0, 0) en WebGL (y en three.js)?',
      step: 0,
      options: [
        { id: 'bl', label: 'Abajo a la izquierda', correct: true, why: 'Como en matemática: y crece hacia arriba.' },
        { id: 'tl', label: 'Arriba a la izquierda', why: 'Esa es la convención del DOM y de Canvas 2D, no la de GL.' },
        { id: 'c', label: 'En el centro', why: 'Solo si lo centrás vos con uv * 2 − 1.' },
      ],
    },
    {
      id: 'color',
      prompt: 'Con col = vec3(uv.x, uv.y, 0.0), ¿de qué color sale el píxel con uv = (1, 0)?',
      step: 2,
      options: [
        { id: 'red', label: 'Rojo', correct: true, why: 'r = 1, g = 0, b = 0.' },
        { id: 'green', label: 'Verde', why: 'El verde es uv.y, que acá vale 0.' },
        { id: 'yellow', label: 'Amarillo', why: 'Amarillo sería (1, 1): la esquina de arriba a la derecha.' },
        { id: 'black', label: 'Negro', why: 'Negro es (0, 0): la esquina de abajo a la izquierda.' },
      ],
    },
    {
      id: 'oval',
      prompt: 'El círculo salía ovalado. ¿Por qué?',
      step: 4,
      options: [
        { id: 'aspect', label: 'Porque u y v van de 0 a 1 aunque el lienzo es más ancho que alto', correct: true, why: 'Una unidad en x ocupa más píxeles que una en y. Se corrige multiplicando x por ancho / alto.' },
        { id: 'length', label: 'Porque length() no es exacta en la GPU', why: 'length es exacta; el problema son las unidades de x y de y.' },
        { id: 'center', label: 'Porque faltaba centrar', why: 'Centrar mueve el círculo, no lo deforma.' },
      ],
    },
  ],
  video: { title: 'Uniforms y gl_FragCoord', source: 'The Book of Shaders, cap. 3 (en español)', url: 'https://thebookofshaders.com/03/?lan=es' },
  links: [{ label: 'WebGL2 Fundamentals: cómo funciona', url: 'https://webgl2fundamentals.org/webgl/lessons/webgl-how-it-works.html' }],
})
