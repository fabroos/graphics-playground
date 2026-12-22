'use client'
import { Handle, Plot2D, Polygon, Segment, Text } from '@/components/viz/plot2d'
import { PanelSection, Slider, Toggle } from '@/components/viz/controls'
import { fmt } from '@/components/viz/colors'
import { ShaderCode, targetState } from '@/components/viz/shader'
import { MeshStage, meshStateDiff, type Mesh, type MeshDef } from '@/components/viz/mesh'
import { defineLesson, type DemoProps } from '../types'

type S = { offset: number[]; scale: number; bright: number; flat: boolean; probe: number[]; focus: string }
const initial: S = { offset: [0, 0], scale: 1, bright: 1, flat: false, probe: [0.03, -0.12], focus: '' }
const ASPECT = 1.5

const POS = [[-0.95, -0.6], [0.95, -0.5], [0.1, 0.75]]
const COL = [[0.92, 0.3, 0.32], [0.2, 0.7, 0.45], [0.27, 0.42, 0.92]]
const NAMES = ['A', 'B', 'C']
const TRI: Mesh = { key: 'tri', attribs: { aPos: { size: 2, data: POS.flat() }, aColor: { size: 3, data: COL.flat() } }, index: [0, 1, 2] }

/** Dónde queda cada vértice después del vertex shader (en unidades con y ∈ [−1, 1]). */
export const placed = (s: S) => POS.map(([x, y]) => [x * s.scale + s.offset[0], y * s.scale + s.offset[1]])
/** Pesos baricéntricos de la sonda respecto del triángulo ya ubicado. */
export function weights(s: S) {
  const [a, b, c] = placed(s), p = s.probe
  const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
  const wa = ((b[0] - p[0]) * (c[1] - p[1]) - (b[1] - p[1]) * (c[0] - p[0])) / area
  const wb = ((c[0] - p[0]) * (a[1] - p[1]) - (c[1] - p[1]) * (a[0] - p[0])) / area
  return [wa, wb, 1 - wa - wb]
}
export const inside = (w: number[]) => w.every((x) => x >= -1e-6)
/** El valor de vColor en la sonda (lo que recibe el fragment shader). */
export const varyingAt = (s: S) => {
  const w = weights(s)
  return s.flat ? COL[2] : [0, 1, 2].map((k) => w[0] * COL[0][k] + w[1] * COL[1][k] + w[2] * COL[2][k])
}

export const mesh: MeshDef<S> = {
  aspect: ASPECT,
  background: [0.97, 0.97, 0.96],
  mesh: () => TRI,
  flat: (s) => s.flat,
  vertex: (s) => `in vec2 aPos;  //@attr
in vec3 aColor;  //@attr
uniform vec2 uOffset;  //@uniform
uniform float uScale;  //@uniform
${s.flat ? 'flat ' : ''}out vec3 vColor;  //@varying

void main() {
  vec2 p = aPos * uScale + uOffset;  //@uniform
  vColor = aColor;  //@varying
  gl_Position = vec4(p.x * uResolution.y / uResolution.x, p.y, 0.0, 1.0);
}`,
  fragment: (s) => `${s.flat ? 'flat ' : ''}in vec3 vColor;  //@varying
uniform float uBrightness;  //@frag
out vec4 outColor;

void main() {
  outColor = vec4(vColor * uBrightness, 1.0);  //@frag
}`,
  uniforms: (s) => ({ uOffset: s.offset, uScale: s.scale, uBrightness: s.bright }),
  twinVertex: (s, a, res) => {
    const [x, y] = a('aPos')
    return { pos: [((x * s.scale + s.offset[0]) * res[1]) / res[0], y * s.scale + s.offset[1], 0, 1], out: a('aColor') }
  },
  twinFragment: (s, v) => v.map((c) => c * s.bright),
}

const swatch = (c: readonly number[]) => `rgb(${c.map((x) => Math.round(Math.max(0, Math.min(1, x)) * 255)).join(',')})`
const r2 = (v: number) => Math.round(v * 100) / 100

function Demo({ state: s, set, challenge }: DemoProps<S>) {
  const target = targetState(challenge, initial)
  const pts = placed(s)
  const w = weights(s)
  const inTri = inside(w)
  const overlay = target ? null : (
    <Plot2D view={{ x: [-ASPECT, ASPECT], y: [-1, 1] }} width={720} height={480} grid={false} axes={false} transparent ariaLabel="Atributos y varyings">
      <Polygon points={pts} stroke="#18181b" width={1} opacity={0.4} />
      {inTri && !s.flat && pts.map((p, k) => <Segment key={k} a={s.probe} b={p} color="#18181b" width={0.75 + 3 * Math.max(0, w[k])} opacity={0.55} />)}
      {pts.map((p, k) => (
        <Text key={k} at={p} dx={k === 0 ? -4 : k === 1 ? 4 : 0} dy={k === 2 ? -14 : 24} anchor={k === 0 ? 'start' : k === 1 ? 'end' : 'middle'} color="#18181b" size={12} weight={600}>
          {NAMES[k]} · aColor ({COL[k].map((c) => fmt(c, 2)).join(', ')})
        </Text>
      ))}
      <Text at={s.probe} dx={14} dy={-12} color="#fff" halo="rgba(0,0,0,0.7)" size={12} weight={600}>
        {inTri ? (s.flat ? 'flat: C' : `${fmt(w[0], 2)} A + ${fmt(w[1], 2)} B + ${fmt(w[2], 2)} C`) : 'fuera del triángulo'}
      </Text>
      <Handle at={s.probe} color="#18181b" r={7} onChange={(q) => set({ probe: [r2(Math.max(-ASPECT, Math.min(ASPECT, q[0]))), r2(Math.max(-1, Math.min(1, q[1])))], focus: 'varying' })} />
    </Plot2D>
  )
  return <MeshStage def={mesh} s={s} target={target} overlay={overlay} />
}

function Panel({ state: s, set }: DemoProps<S>) {
  const u = mesh.uniforms(s)
  const w = weights(s)
  const v = varyingAt(s)
  return (
    <div className="space-y-4">
      <PanelSection title="Vertex shader">
        <ShaderCode body={mesh.vertex(s)} focus={s.focus} uniforms={u} />
      </PanelSection>
      <PanelSection title="Fragment shader">
        <ShaderCode body={mesh.fragment(s)} focus={s.focus} uniforms={u} />
      </PanelSection>
      <PanelSection title="Qué recibe cada uno">
        <div className="space-y-1.5 text-[12.5px] leading-5 text-zinc-700">
          <p>
            <b>attribute</b>: uno por vértice (A, B y C tienen su aPos y su aColor).
          </p>
          <p>
            <b>uniform</b>: el mismo para todos los vértices y píxeles del dibujo.
          </p>
          <p>
            <b>varying</b>: lo escribe el vertex shader y le llega al fragment shader {s.flat ? 'sin interpolar (flat: el del último vértice).' : 'interpolado.'}
          </p>
        </div>
        {inside(w) ? (
          <div className="flex items-center gap-2 font-mono text-[12px] text-zinc-600">
            <span className="h-4 w-4 rounded ring-1 ring-black/10" style={{ background: swatch(v) }} />
            vColor en la sonda = ({v.map((c) => fmt(c, 2)).join(', ')})
          </div>
        ) : (
          <p className="text-[12px] text-zinc-500">La sonda está fuera del triángulo: ahí no corre el fragment shader.</p>
        )}
      </PanelSection>
      <PanelSection title="Uniforms">
        <Slider label="uOffset.x" value={s.offset[0]} min={-0.6} max={0.6} step={0.05} onChange={(x) => set({ offset: [x, s.offset[1]], focus: 'uniform' })} />
        <Slider label="uOffset.y" value={s.offset[1]} min={-0.4} max={0.4} step={0.05} onChange={(y) => set({ offset: [s.offset[0], y], focus: 'uniform' })} />
        <Slider label="uScale" value={s.scale} min={0.3} max={1.2} step={0.05} onChange={(scale) => set({ scale, focus: 'uniform' })} />
        <Slider label="uBrightness" value={s.bright} min={0} max={1} step={0.05} onChange={(bright) => set({ bright, focus: 'frag' })} />
        <Toggle label="flat (sin interpolar)" value={s.flat} onChange={(flat) => set({ flat, focus: 'varying' })} />
      </PanelSection>
    </div>
  )
}

const diffTo = (t: Partial<S>) => (s: S) => meshStateDiff(mesh, s, { ...initial, ...t })
const halfErr = (s: S) => {
  const w = weights(s)
  return Math.abs(w[0] - 0.5) + Math.abs(w[1] - 0.5) + Math.abs(w[2])
}
const MID_AB = [(POS[0][0] + POS[1][0]) / 2, (POS[0][1] + POS[1][1]) / 2]

export default defineLesson<S>({
  id: 'm03.08',
  module: 'm03',
  slug: 'attributes-uniforms-varyings',
  number: '03.08',
  title: 'Attributes, uniforms y varyings',
  intro: (
    <>
      Los shaders reciben datos de tres formas: <b>attributes</b>, distintos para cada vértice; <b>uniforms</b>, iguales para todo el dibujo; y <b>varyings</b>, que el vertex shader escribe y la GPU <b>interpola</b> para cada píxel.
    </>
  ),
  initial,
  Demo,
  Panel,
  steps: [
    { caption: <>Cada vértice trae sus <b>atributos</b>: <code>aPos</code> y <code>aColor</code>. Son distintos para A, B y C.</>, state: { ...initial, focus: 'attr' }, duration: 5 },
    { caption: <>Un <b>uniform</b> es igual para todos: <code>uOffset</code> mueve los tres vértices juntos.</>, state: { offset: [0.3, 0.1], focus: 'uniform' }, duration: 5 },
    { caption: <><code>uScale</code> también: el triángulo entero se achica.</>, state: { scale: 0.65 }, duration: 4.5 },
    { caption: <><code>vColor</code> es un <b>varying</b>: se escribe en cada vértice y la GPU lo mezcla para cada píxel. Cerca de A, pesa casi todo A.</>, state: { offset: [0, 0], scale: 1, probe: [-0.6, -0.48], focus: 'varying' }, duration: 6 },
    { caption: <>En la mitad del lado AB: mitad A, mitad B, y C pesa 0. Los pesos son las coordenadas baricéntricas.</>, state: { probe: MID_AB }, duration: 5.5 },
    { caption: <>Con <code>flat</code> no se interpola: todo el triángulo toma el valor de un solo vértice, el último (C).</>, state: { flat: true }, duration: 5 },
    { caption: <>Los uniforms también llegan al fragment shader: <code>uBrightness</code> oscurece todos los píxeles por igual.</>, state: { flat: false, bright: 0.45, probe: [0.03, -0.12], focus: 'frag' }, duration: 5 },
  ],
  comparisons: [
    { id: 'flat', label: 'Varying', options: [{ label: 'Interpolado', state: { flat: false } }, { label: 'flat', state: { flat: true } }] },
    { id: 'uniform', label: 'Uniform', options: [{ label: 'uScale 1', state: { scale: 1 } }, { label: 'uScale 0.5', state: { scale: 0.5 } }] },
  ],
  challenges: [
    {
      id: 'half',
      goal: <>Llevá la sonda a un punto donde <code>vColor</code> sea <b>mitad A y mitad B</b>, sin nada de C.</>,
      setup: { offset: [0, 0], scale: 1, flat: false, probe: [0.03, -0.12] },
      score: (s) => 1 - Math.min(1, halfErr(s) / 1.2),
      solved: (s) => !s.flat && halfErr(s) < 0.1,
      readout: (s) => {
        const w = weights(s)
        return <>pesos: A {fmt(w[0], 2)} · B {fmt(w[1], 2)} · C {fmt(w[2], 2)}</>
      },
      hints: ['C pesa 0 sobre el lado opuesto a C.', 'Sobre el lado AB, buscá el punto del medio.'],
      solution: { probe: MID_AB },
    },
    {
      id: 'move',
      goal: <>Ubicá el triángulo <b>como en el objetivo</b>, usando solo uniforms.</>,
      setup: { offset: [0, 0], scale: 1, flat: false },
      target: { state: { offset: [0.4, -0.2], scale: 0.7 } },
      score: (s) => 1 - diffTo({ offset: [0.4, -0.2], scale: 0.7 })(s),
      solved: (s) => diffTo({ offset: [0.4, -0.2], scale: 0.7 })(s) < 0.03,
      readout: (s) => <>{fmt((1 - diffTo({ offset: [0.4, -0.2], scale: 0.7 })(s)) * 100, 1)}% de los píxeles iguales</>,
      hints: ['Es más chico y está corrido: uScale y uOffset.', 'Escala 0.7; corrido a la derecha (0.4) y un poco abajo (−0.2).'],
      solution: { offset: [0.4, -0.2], scale: 0.7 },
    },
    {
      id: 'flat',
      goal: <>El objetivo es de <b>un solo color</b>. Lográlo sin tocar los atributos.</>,
      setup: { offset: [0, 0], scale: 1, flat: false, bright: 1 },
      target: { state: { flat: true } },
      score: (s) => 1 - diffTo({ flat: true })(s),
      solved: (s) => diffTo({ flat: true })(s) < 0.03,
      readout: (s) => <>{fmt((1 - diffTo({ flat: true })(s)) * 100, 1)}% de los píxeles iguales</>,
      hints: ['El color es el de C en todo el triángulo: no hay mezcla.', 'Un varying flat no se interpola.'],
      solution: { flat: true },
    },
  ],
  questions: [
    {
      id: 'which',
      prompt: 'Querés mover todo el objeto con un slider. ¿Qué usás?',
      step: 1,
      options: [
        { id: 'u', label: 'Un uniform (por ejemplo uOffset)', correct: true, why: 'Es un valor para todo el dibujo: cambiarlo no requiere tocar los vértices.' },
        { id: 'a', label: 'Un attribute', why: 'Tendrías que reescribir el valor en cada vértice del buffer.' },
        { id: 'v', label: 'Un varying', why: 'Un varying va del vertex al fragment shader; no lo setea JavaScript.' },
      ],
    },
    {
      id: 'mid',
      prompt: 'En el punto medio del lado AB, ¿cuánto vale un varying que es 0 en A, 1 en B y 5 en C?',
      step: 4,
      options: [
        { id: 'ok', label: '0.5', correct: true, why: 'Pesos ½, ½ y 0: C no participa.' },
        { id: 'avg', label: '2.0', why: 'Ese es el promedio de los tres; en el lado AB, C pesa 0.' },
        { id: 'c', label: '5.0', why: 'Solo con flat (y si C es el último vértice).' },
      ],
    },
    {
      id: 'flat',
      prompt: '¿Qué hace la palabra flat delante de un varying?',
      step: 5,
      options: [
        { id: 'no', label: 'Que no se interpole: todo el triángulo usa el valor de un vértice', correct: true, why: 'En WebGL2 es el último vértice del triángulo, que se llama provoking vertex (el que "provoca" el valor).' },
        { id: 'z', label: 'Que el triángulo quede plano en z', why: 'No tiene que ver con la posición: solo con la interpolación.' },
        { id: 'fast', label: 'Que el shader corra una sola vez', why: 'El fragment shader sigue corriendo por cada píxel.' },
      ],
    },
  ],
  video: { title: 'Attributes, uniforms, varyings y texturas', source: 'WebGL2 Fundamentals (artículo)', url: 'https://webgl2fundamentals.org/webgl/lessons/webgl-shaders-and-glsl.html' },
  links: [{ label: 'WebGL2 Fundamentals: cómo funciona (varyings interpolados)', url: 'https://webgl2fundamentals.org/webgl/lessons/webgl-how-it-works.html' }],
})
