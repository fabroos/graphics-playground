'use client'
import { Handle, Plot2D, Polygon, Segment, Text } from '@/components/viz/plot2d'
import { DemoNote, PanelSection, Slider, Toggle } from '@/components/viz/controls'
import { fmt } from '@/components/viz/colors'
import { LiveShader, ShaderCode, targetState } from '@/components/viz/shader'
import { useState } from 'react'
import { MeshStage, meshStateDiff, type Mesh, type MeshDef } from '@/components/viz/mesh'
import { defineLesson, type DemoProps } from '../types'
import { useTime } from '@/components/viz/frames'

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
            <b>uniform</b>: el mismo para todos los vértices y píxeles del dibujo. Lo setea JavaScript (acá, los sliders) y cambiarlo no toca los vértices.
          </p>
          <p>
            <b>varying</b>: lo escribe el vertex shader (no JavaScript) y le llega al fragment shader {s.flat ? 'sin interpolar (flat: el del último vértice).' : 'interpolado.'}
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

/* ---------- ¿Dónde se usa? ---------- */


const RIPPLE = `
uniform float uTime;
uniform vec2 uMouse;

void main() {
  float aspect = uResolution.x / uResolution.y;
  float d = length((vUv - uMouse) * vec2(aspect, 1.0));
  float w = (sin(d * 40.0 - uTime * 6.0) * 0.5 + 0.5) * exp(-3.0 * d);
  vec3 col = mix(vec3(0.04, 0.07, 0.14), vec3(0.35, 0.85, 0.95), w);
  outColor = vec4(col, 1.0);
}`

/** JavaScript manda dos uniforms por frame: el tiempo y el mouse. El shader hace el resto. */
function Ripples() {
  const t = useTime()
  const [m, setM] = useState<[number, number]>([0.35, 0.55])
  return (
    <div>
      <div
        role="img"
        aria-label="Ondas que salen del cursor, animadas con un uniform de tiempo"
        className="relative touch-none select-none"
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          setM([(e.clientX - r.left) / r.width, 1 - (e.clientY - r.top) / r.height])
        }}
      >
        <LiveShader body={RIPPLE} uniforms={{ uTime: t, uMouse: m }} width={560} height={240} />
        <div className="pointer-events-none absolute right-3 top-3 rounded-lg bg-black/50 px-2.5 py-1.5 font-mono text-[11.5px] leading-5 tabular-nums text-white">
          <div>uTime.value = {fmt(t, 2)}</div>
          <div>uMouse.value = ({fmt(m[0], 2)}, {fmt(m[1], 2)})</div>
        </div>
      </div>
      <DemoNote>mové el cursor · 2 uniforms por frame, iguales para los 134 400 píxeles</DemoNote>
    </div>
  )
}

const PALETTE = [[1, 0.42, 0.6], [1, 0.72, 0.3], [0.3, 0.5, 1], [0.6, 0.3, 0.92], [0.25, 0.85, 0.7], [0.08, 0.08, 0.15]]
const QW = 540, QH = 200, CELLS = [54, 32]

/** Un plano de 4 vértices con un color cada uno: el degradé del medio lo interpola la GPU. */
function VertexColors() {
  const [pick, setPick] = useState([0, 1, 3, 2]) // arriba izq, arriba der, abajo izq, abajo der
  const c = pick.map((k) => PALETTE[k])
  const css = (v: number[]) => `rgb(${v.map((x) => Math.round(x * 255)).join(',')})`
  const cw = QW / CELLS[0], ch = QH / CELLS[1]
  const cells = []
  for (let j = 0; j < CELLS[1]; j++)
    for (let i = 0; i < CELLS[0]; i++) {
      const u = (i + 0.5) / CELLS[0], v = (j + 0.5) / CELLS[1]
      // dos triángulos (como PlaneGeometry): 0-2-1 arriba a la izquierda de la diagonal, 2-3-1 abajo a la derecha
      const w = u + v <= 1 ? [1 - u - v, u, v, 0] : [0, 1 - v, 1 - u, u + v - 1]
      cells.push(<rect key={`${i}.${j}`} x={i * cw} y={j * ch} width={cw + 0.6} height={ch + 0.6} fill={css([0, 1, 2].map((k) => w[0] * c[0][k] + w[1] * c[1][k] + w[2] * c[2][k] + w[3] * c[3][k]))} />)
    }
  const corners: [number, number][] = [[0, 0], [QW, 0], [0, QH], [QW, QH]]
  return (
    <div>
      <svg viewBox={`-20 -20 ${QW + 40} ${QH + 40}`} className="block w-full select-none" role="img" aria-label="Un plano con un color por vértice">
        {cells}
        <line x1={QW} y1={0} x2={0} y2={QH} stroke="#fff" strokeOpacity={0.35} strokeDasharray="5 5" />
        {corners.map(([x, y], k) => (
          <g key={k} className="cursor-pointer" onClick={() => setPick(pick.map((p, i) => (i === k ? (p + 1) % PALETTE.length : p)))}>
            <circle cx={x} cy={y} r={12} fill={css(c[k])} stroke="#fff" strokeWidth={3} />
            <circle cx={x} cy={y} r={15} fill="none" stroke="#18181b" strokeWidth={1} opacity={0.4} />
          </g>
        ))}
      </svg>
      <DemoNote>tocá un vértice para cambiarle el color · el atributo tiene 4 colores; todo el medio es interpolación (punteada: el borde entre los dos triángulos)</DemoNote>
    </div>
  )
}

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
    { caption: <>Un <b>uniform</b> es igual para todos y lo pone JavaScript antes de dibujar (acá, los sliders del panel): <code>uOffset</code> mueve los tres vértices juntos, sin tocar el buffer.</>, state: { offset: [0.3, 0.1], focus: 'uniform' }, duration: 6 },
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
  uses: [
    {
      tag: 'Creative dev',
      title: 'Pasarle el tiempo y el mouse al shader',
      body: <>Casi todo shader animado de un sitio recibe lo mismo: <code>uTime</code> y <code>uMouse</code>. JavaScript los actualiza una vez por frame y el mismo valor les llega a todos los píxeles; las ondas las calcula cada píxel por su cuenta.</>,
      code: 'const uniforms = { uTime: { value: 0 }, uMouse: { value: new THREE.Vector2() } }\nnew THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader })\nrenderer.setAnimationLoop((ms) => (uniforms.uTime.value = ms / 1000))',
      Demo: Ripples,
    },
    {
      tag: 'Web',
      title: 'Un degradé con colores por vértice',
      body: <>Un fondo de degradé puede ser un plano de 4 vértices con un <b>atributo</b> de color cada uno: la GPU interpola el resto gratis, sin textura. Con más vértices (y moviéndolos) salen los "mesh gradients" animados de muchos heros.</>,
      code: "geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))\nconst mat = new THREE.MeshBasicMaterial({ vertexColors: true })",
      Demo: VertexColors,
    },
    {
      tag: 'Motores 3D',
      title: 'El vUv de todo el módulo es un varying',
      body: <>Cada vértice trae su <code>uv</code> como atributo; el vertex shader la copia a <code>vUv</code> y la GPU la interpola. Por eso el fragment shader puede leer la textura en el lugar justo de cada píxel: es exactamente el mecanismo de esta lección.</>,
      code: 'out vec2 vUv;   // vertex shader\nvUv = uv;\nin vec2 vUv;    // fragment shader\noutColor = texture(uMap, vUv);',
    },
  ],
  video: { title: 'Attributes, uniforms, varyings y texturas', source: 'WebGL2 Fundamentals (artículo)', url: 'https://webgl2fundamentals.org/webgl/lessons/webgl-shaders-and-glsl.html' },
  links: [{ label: 'WebGL2 Fundamentals: cómo funciona (varyings interpolados)', url: 'https://webgl2fundamentals.org/webgl/lessons/webgl-how-it-works.html' }],
})
