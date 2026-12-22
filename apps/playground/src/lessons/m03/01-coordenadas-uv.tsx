'use client'
import { Handle, Plot2D, Text } from '@/components/viz/plot2d'
import { DemoNote, PanelSection, Slider, Toggle } from '@/components/viz/controls'
import { C, fmt } from '@/components/viz/colors'
import { LiveShader, ShaderCode, ShaderStage, stateDiff, targetState, type ShaderDef } from '@/components/viz/shader'
import { useState } from 'react'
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

/* ---------- ¿Dónde se usa? ---------- */

const GLOW = `
uniform vec2 uMouse;
uniform float uFix;

void main() {
  vec3 col = vec3(0.30, 0.12, 0.50) + (vec3(0.05, 0.06, 0.18) - vec3(0.30, 0.12, 0.50)) * vUv.y;
  vec2 d = vUv - uMouse;
  if (uFix > 0.5) d.x *= uResolution.x / uResolution.y;
  float glow = max(0.0, 1.0 - length(d) / 0.3);
  col += vec3(1.0, 0.55, 0.30) * glow * glow;
  outColor = vec4(col, 1.0);
}`

/** Fondo de hero: degradé con vUv.y y un brillo que sigue al cursor, con o sin corregir el aspecto. */
function HeroGlow() {
  const [m, setM] = useState<[number, number]>([0.62, 0.55])
  const [fix, setFix] = useState(true)
  return (
    <div>
      <div
        className="relative touch-none select-none"
        role="img"
        aria-label="Fondo con degradé y un brillo que sigue al cursor"
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          setM([Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), Math.max(0, Math.min(1, 1 - (e.clientY - r.top) / r.height))])
        }}
      >
        <LiveShader body={GLOW} uniforms={{ uMouse: m, uFix: fix ? 1 : 0 }} width={560} height={240} />
        <div className="pointer-events-none absolute left-5 top-1/2 -translate-y-1/2 text-white">
          <div className="text-[22px] font-semibold tracking-tight">Estudio Norte</div>
          <div className="text-[13px] text-white/70">Sitios con WebGL</div>
        </div>
      </div>
      <div className="px-4 pt-2">
        <Toggle label="Corregir el aspecto (x · ancho / alto)" value={fix} onChange={setFix} />
      </div>
      <DemoNote>
        mové el cursor · uMouse = ({fmt(m[0], 2)}, {fmt(m[1], 2)}) · {fix ? 'el brillo es redondo' : 'sin corregir sale ovalado: el lienzo es 2.3 veces más ancho que alto'}
      </DemoNote>
    </div>
  )
}

/** Una "foto" de 3:2 dibujada a mano, en coordenadas 0..300 × 0..200. */
function Photo() {
  return (
    <>
      <rect width={300} height={200} fill="#7dd3fc" />
      <rect y={110} width={300} height={90} fill="#bbf7d0" />
      <circle cx={210} cy={60} r={26} fill="#fde047" />
      <polygon points="0,140 70,60 130,130 180,80 260,150 300,120 300,200 0,200" fill="#4d7c0f" />
      <polygon points="0,170 300,160 300,200 0,200" fill="#365314" />
      <rect x={142} y={96} width={16} height={40} fill="#78350f" />
      <circle cx={150} cy={90} r={22} fill="#15803d" />
    </>
  )
}

/** object-fit: cover en un shader: qué pedazo de la textura (en uv) cae en el plano. */
function CoverImage() {
  const [aspect, setAspect] = useState(2.4)
  const [cover, setCover] = useState(true)
  const IA = 1.5
  const sc = [Math.min(aspect / IA, 1), Math.min(IA / aspect, 1)]
  const H = 150, PW = Math.min(330, H * aspect), PH = PW / aspect
  // ventana de uv sobre la textura (miniatura de 150 × 100)
  const TW = 150, TH = 100
  const win = cover ? { x: (0.5 - sc[0] / 2) * TW, y: (0.5 - sc[1] / 2) * TH, w: sc[0] * TW, h: sc[1] * TH } : { x: 0, y: 0, w: TW, h: TH }
  return (
    <div>
      <svg viewBox="0 0 560 210" className="block w-full select-none" role="img" aria-label="Una imagen mapeada en un plano, estirada o con cover">
        <rect width={560} height={210} fill="#fff" />
        <text x={20} y={30} fontSize={11.5} fill={C.muted} fontFamily="var(--font-mono)">textura (uv 0..1)</text>
        <svg x={20} y={50} width={TW} height={TH} viewBox="0 0 300 200" preserveAspectRatio="none">
          <Photo />
        </svg>
        <rect x={20 + win.x} y={50 + win.y} width={win.w} height={win.h} fill="none" stroke={C.a} strokeWidth={2} />
        <text x={20} y={170} fontSize={11.5} fill={C.ink} fontFamily="var(--font-mono)">uv usada: {fmt(cover ? sc[0] : 1, 2)} × {fmt(cover ? sc[1] : 1, 2)}</text>
        <text x={210} y={30} fontSize={11.5} fill={C.muted} fontFamily="var(--font-mono)">plano {fmt(aspect, 2)} : 1</text>
        <svg x={210 + (330 - PW) / 2} y={45 + (H - PH) / 2} width={PW} height={PH} viewBox="0 0 300 200" preserveAspectRatio={cover ? 'xMidYMid slice' : 'none'}>
          <Photo />
        </svg>
        <rect x={210 + (330 - PW) / 2} y={45 + (H - PH) / 2} width={PW} height={PH} fill="none" stroke={C.ink} strokeWidth={1.5} />
      </svg>
      <div className="grid items-center gap-3 px-4 sm:grid-cols-2">
        <Slider label="Ancho / alto del plano" value={aspect} min={0.6} max={3} step={0.05} onChange={setAspect} />
        <Toggle label="cover (recortar uv)" value={cover} onChange={setCover} />
      </div>
      <DemoNote>{cover ? 'el sol sigue redondo: se usa solo el pedazo de uv del recuadro rojo' : 'uv 0..1 entera sobre un plano de otra proporción: la foto se estira'}</DemoNote>
    </div>
  )
}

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
    { caption: <>Cada píxel recibe su <code>vUv</code>, con (0, 0) <b>abajo a la izquierda</b> (así en WebGL y en three.js). Pintamos <b>u en el rojo</b>: negro a la izquierda (u = 0), rojo a la derecha (u = 1).</>, state: { ...initial, r: true, g: false, focus: 'uv color', probe: [0.25, 0.5] }, duration: 5 },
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
  uses: [
    {
      tag: 'Web',
      title: 'El brillo que sigue al cursor',
      body: <>El fondo de un hero: un degradé con <code>vUv.y</code> y un brillo alrededor del mouse. El mouse llega en píxeles del DOM, con y hacia abajo: hay que pasarlo a uv (0..1, y hacia arriba) y corregir el aspecto, o el brillo sale ovalado.</>,
      code: 'uMouse.value.set(e.clientX / innerWidth, 1 - e.clientY / innerHeight)\n// en el fragment shader:\nvec2 d = (vUv - uMouse) * vec2(uResolution.x / uResolution.y, 1.0);\nfloat glow = 1.0 - length(d) / 0.3;',
      Demo: HeroGlow,
    },
    {
      tag: 'Creative dev',
      title: 'Imágenes en WebGL con cover',
      body: <>En una galería con WebGL cada foto es un plano con su textura. Si el plano y la foto tienen otra proporción, uv de 0 a 1 la estira. Achicar el rango de uv alrededor del centro hace lo mismo que <code>object-fit: cover</code> en CSS.</>,
      code: 'vec2 s = vec2(min(uPlane / uImage, 1.0), min(uImage / uPlane, 1.0));\nvec2 uv = (vUv - 0.5) * s + 0.5;\noutColor = texture(uMap, uv);',
      Demo: CoverImage,
    },
    {
      tag: 'Motores 3D',
      title: 'Las uv de un modelo',
      body: <>En un plano, uv sale sola. En un modelo 3D, el artista "despliega" la malla en Blender y cada vértice guarda su uv: así la textura de una cara cae en su lugar. three.js la lee del atributo <code>uv</code> y el shader recibe <code>vUv</code> ya interpolado.</>,
      code: 'geometry.attributes.uv // 2 números por vértice\nmaterial.map = texture // three.js la muestrea con esas uv',
    },
  ],
  video: { title: 'Uniforms y gl_FragCoord', source: 'The Book of Shaders, cap. 3 (en español)', url: 'https://thebookofshaders.com/03/?lan=es' },
  links: [{ label: 'WebGL2 Fundamentals: cómo funciona', url: 'https://webgl2fundamentals.org/webgl/lessons/webgl-how-it-works.html' }],
})
