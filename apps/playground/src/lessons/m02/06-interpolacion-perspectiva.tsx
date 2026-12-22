'use client'
import { useState } from 'react'
import { mat4, vec4 } from '@pg/math'
import { clipPolygon, createFramebuffer, fan, interpolateLinear, interpolatePerspective, rasterize, toNDC, toScreen, type ClipVertex, type Framebuffer } from '@pg/gl/soft'
import { Dot, Plot2D, Polygon, Segment } from '@/components/viz/plot2d'
import { FramebufferCanvas } from '@/components/viz/pixels'
import { DemoNote, Eq, PanelSection, Slider, Toggle, V } from '@/components/viz/controls'
import { C, fmt } from '@/components/viz/colors'
import { defineLesson, type DemoProps } from '../types'

type S = { tilt: number; yaw: number; freq: number; edges: boolean; mid: boolean }
const initial: S = { tilt: 62, yaw: 18, freq: 6, edges: false, mid: false }

const FW = 128, FH = 96
const VP = { x: 0, y: 0, w: FW, h: FH }
const CORNERS = [[-1.5, -1.5, 0, 0], [1.5, -1.5, 1, 0], [1.5, 1.5, 1, 1], [-1.5, 1.5, 0, 1]] // x, y, u, v

function mvp(s: S) {
  const P = mat4.perspective(mat4.create(), (50 * Math.PI) / 180, FW / FH, 0.1, 50)
  const M = mat4.fromTranslation(mat4.create(), [0, 0.35, -4])
  mat4.multiply(M, M, mat4.fromRotationY(mat4.create(), (s.yaw * Math.PI) / 180))
  mat4.multiply(M, M, mat4.fromRotationX(mat4.create(), (-s.tilt * Math.PI) / 180))
  return mat4.multiply(mat4.create(), P, M)
}

export function vertices(s: S): ClipVertex[] {
  const m = mvp(s)
  return CORNERS.map((c) => ({ pos: Array.from(vec4.transformMat4([0, 0, 0, 0], [c[0], c[1], 0, 1], m)), attrs: [c[2], c[3]] }))
}

const LIGHT = [0.96, 0.94, 0.9], DARK = [0.24, 0.39, 0.87]
const checker = (uv: number[], n: number) => ((Math.floor(uv[0] * n) + Math.floor(uv[1] * n)) % 2 === 0 ? LIGHT : DARK)

/** Rasteriza el cuadrado (2 triángulos) e interpola la UV lineal en pantalla o con corrección de perspectiva. */
export function render(s: S, correct: boolean): Framebuffer {
  const fb = createFramebuffer(FW, FH)
  const v = vertices(s)
  for (const tri of [[v[0], v[1], v[2]], [v[0], v[2], v[3]]]) {
    for (const t of fan(clipPolygon(tri))) {
      const scr = t.map((x) => toScreen(toNDC(x.pos), VP))
      const attrs = t.map((x) => x.attrs)
      const ws = t.map((x) => x.pos[3])
      for (const f of rasterize(scr, FW, FH).fragments) {
        const uv = correct ? interpolatePerspective(f.bary, attrs, ws) : interpolateLinear(f.bary, attrs)
        const c = checker(uv.map((x) => Math.min(0.9999, Math.max(0, x))), s.freq)
        fb.color.set([c[0], c[1], c[2], 1], (f.y * FW + f.x) * 4)
      }
    }
  }
  return fb
}

/** Fracción de píxeles distintos entre las dos versiones. */
export function difference(s: S) {
  const a = render(s, false).color, b = render(s, true).color
  let d = 0
  for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) > 0.01 || Math.abs(a[i + 2] - b[i + 2]) > 0.01) d++
  return d / (FW * FH)
}

/** El punto medio en pantalla del eje central (de v = 0 a v = 1): qué v le toca con cada método. */
export function midpoint(s: S) {
  const m = mvp(s)
  const p0 = vec4.transformMat4([0, 0, 0, 0], [0, -1.5, 0, 1], m), p1 = vec4.transformMat4([0, 0, 0, 0], [0, 1.5, 0, 1], m)
  const a = toScreen(toNDC(p0), VP), b = toScreen(toNDC(p1), VP)
  return { screen: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as [number, number], w0: p0[3], w1: p1[3], vCorrect: p0[3] / (p0[3] + p1[3]) }
}

function Overlay({ s }: { s: S }) {
  const v = vertices(s).map((x) => toScreen(toNDC(x.pos), VP).slice(0, 2) as [number, number])
  const m = midpoint(s)
  return (
    <Plot2D view={{ x: [0, FW], y: [0, FH] }} width={480} height={360} grid={false} axes={false} transparent ariaLabel="Triángulos">
      {s.edges && (
        <>
          <Polygon points={v} stroke={C.a} width={2} />
          <Segment a={v[0]} b={v[2]} color={C.a} width={2} dashed />
        </>
      )}
      {s.mid && <Dot at={m.screen} r={6} color={C.d} />}
    </Plot2D>
  )
}

function View({ title, sub, fb, s }: { title: string; sub: string; fb: Framebuffer; s: S }) {
  return (
    <div>
      <div className="flex items-baseline justify-between px-4 pb-2 pt-3">
        <span className="text-[13.5px] font-semibold text-zinc-900">{title}</span>
        <span className="font-mono text-[11px] text-zinc-400">{sub}</span>
      </div>
      <div className="relative">
        <FramebufferCanvas fb={fb} />
        <div className="pointer-events-none absolute inset-0">
          <Overlay s={s} />
        </div>
      </div>
    </div>
  )
}

function Demo({ state: s }: DemoProps<S>) {
  return (
    <div className="grid grid-cols-2 gap-px bg-zinc-100">
      <div className="bg-white">
        <View title="Lineal en pantalla" sub="mix(uv) con baricéntricas" fb={render(s, false)} s={s} />
      </div>
      <div className="bg-white">
        <View title="Con corrección de perspectiva" sub="mix(uv/w) / mix(1/w)" fb={render(s, true)} s={s} />
      </div>
    </div>
  )
}

function Panel({ state: s, set }: DemoProps<S>) {
  const m = midpoint(s)
  return (
    <div className="space-y-4">
      <PanelSection title="El punto naranja (mitad en pantalla)">
        <Eq>
          lineal: v = <V c={C.a}>0.50</V>
        </Eq>
        <Eq>
          correcta: v = w₀ / (w₀ + w₁) = <V c={C.r}>{fmt(m.vCorrect, 2)}</V>
        </Eq>
        <p className="text-[12.5px] leading-snug text-zinc-600">
          w₀ = {fmt(m.w0, 2)} (cerca), w₁ = {fmt(m.w1, 2)} (lejos). La mitad de la pantalla <b>no</b> es la mitad de la superficie: lo lejano está comprimido.
        </p>
        <Toggle label="Mostrar el punto medio" value={s.mid} onChange={(mid) => set({ mid })} />
      </PanelSection>
      <PanelSection title="Orientación">
        <Slider label="inclinar" value={s.tilt} min={-80} max={80} step={1} format={(v) => `${v.toFixed(0)}°`} onChange={(tilt) => set({ tilt })} />
        <Slider label="girar" value={s.yaw} min={-70} max={70} step={1} format={(v) => `${v.toFixed(0)}°`} onChange={(yaw) => set({ yaw })} />
        <Slider label="cuadros" value={s.freq} min={2} max={12} step={1} format={(v) => v.toFixed(0)} onChange={(freq) => set({ freq })} />
        <Toggle label="Ver los 2 triángulos" value={s.edges} onChange={(edges) => set({ edges })} />
      </PanelSection>
      <PanelSection title="Diferencia">
        <Eq>{fmt(difference(s) * 100, 1)}% de los píxeles</Eq>
      </PanelSection>
    </div>
  )
}

/* ---------- ¿Dónde se usa? ---------- */

/**
 * Una ruta que se aleja: de w = 1 (abajo) a w = far (arriba). En pantalla, la distancia al horizonte y el
 * ancho van como 1/w. Las franjas están a distancias iguales sobre el piso (v = k/N).
 */
function Road({ far, correct, x0 }: { far: number; correct: boolean; x0: number }) {
  const HZ = 34, O = 196, HW = 118, N = 12
  const w = (v: number) => 1 + v * (far - 1)
  const off = (v: number) => (correct ? O / w(v) : O + v * (O / far - O)) // corrección: 1/w; lineal: mezcla en pantalla
  const half = (v: number) => (correct ? HW / w(v) : HW + v * (HW / far - HW))
  const y = (v: number) => HZ + off(v)
  const quad = (a: number, b: number, k: number) => {
    const ha = half(a) * k, hb = half(b) * k
    return `${x0 - ha},${y(a)} ${x0 + ha},${y(a)} ${x0 + hb},${y(b)} ${x0 - hb},${y(b)}`
  }
  const dashes = []
  for (let i = 0; i < N; i += 2) dashes.push(<polygon key={i} points={quad(i / N, (i + 1) / N, 0.06)} fill="#fff" />)
  const bands = []
  for (let i = 0; i < N; i++) bands.push(<polygon key={i} points={`${x0 - half(i / N) * 1.18},${y(i / N)} ${x0 - half(i / N)},${y(i / N)} ${x0 - half((i + 1) / N)},${y((i + 1) / N)} ${x0 - half((i + 1) / N) * 1.18},${y((i + 1) / N)}`} fill={i % 2 ? '#fff' : C.a} />)
  const bandsR = []
  for (let i = 0; i < N; i++) bandsR.push(<polygon key={i} points={`${x0 + half(i / N)},${y(i / N)} ${x0 + half(i / N) * 1.18},${y(i / N)} ${x0 + half((i + 1) / N) * 1.18},${y((i + 1) / N)} ${x0 + half((i + 1) / N)},${y((i + 1) / N)}`} fill={i % 2 ? '#fff' : C.a} />)
  return (
    <g>
      <polygon points={quad(0, 1, 1)} fill="#52525b" />
      {bands}
      {bandsR}
      {dashes}
    </g>
  )
}

/** Dos rutas iguales: una con la v interpolada lineal en pantalla (como la PS1) y otra con corrección. */
function RoadDemo() {
  const [far, setFar] = useState(6)
  return (
    <div>
      <svg viewBox="0 0 560 250" className="block w-full" role="img" aria-label="Una ruta con y sin corrección de perspectiva">
        <rect width={560} height={250} fill="#eef2f7" />
        <rect y={34} width={560} height={216} fill="#d9e8d4" />
        <Road far={far} correct={false} x0={140} />
        <Road far={far} correct x0={420} />
        <line x1={280} x2={280} y1={0} y2={250} stroke="#fff" strokeWidth={3} />
        <text x={140} y={20} textAnchor="middle" fontSize={12} fontWeight={600} fill="#3f3f46">lineal en pantalla (PS1)</text>
        <text x={420} y={20} textAnchor="middle" fontSize={12} fontWeight={600} fill="#3f3f46">con corrección (GPU)</text>
      </svg>
      <div className="px-4 pt-2">
        <Slider label="qué tan lejos llega la ruta (w del fondo / w de adelante)" value={far} min={1} max={10} step={0.1} format={(v) => `${fmt(v, 1)}×`} onChange={setFar} />
      </div>
      <DemoNote>mové el slider · las franjas miden lo mismo sobre el piso: con corrección se achican hacia el fondo; lineal, todas iguales en pantalla</DemoNote>
    </div>
  )
}

export default defineLesson<S>({
  id: 'm02.06',
  module: 'm02',
  slug: 'interpolacion-perspectiva',
  number: '02.06',
  title: 'Interpolación con corrección de perspectiva',
  intro: (
    <>
      Las baricéntricas se calculan en <b>pantalla</b>, pero la textura vive en la <b>superficie</b>. Si un triángulo se aleja, interpolar la UV en línea recta en pantalla la deforma. La GPU lo corrige interpolando <code>uv/w</code> y <code>1/w</code>.
    </>
  ),
  initial,
  Demo,
  Panel,
  steps: [
    { caption: <>Un cuadrado con un damero, de frente. Izquierda: UV interpolada lineal en pantalla. Derecha: con corrección. Son idénticas.</>, state: { ...initial, tilt: 0, yaw: 0, edges: false, mid: false }, duration: 5 },
    { caption: <>Lo inclinamos hacia atrás…</>, state: { tilt: 62 }, duration: 4, tween: 3 },
    { caption: <>…y a la izquierda el damero se <b>dobla</b>. El cuadrado son 2 triángulos, y cada uno interpola por su cuenta: el quiebre está en la diagonal.</>, state: { edges: true }, duration: 6 },
    { caption: <>El punto naranja está en la mitad de la pantalla. Lineal le da v = 0.5, pero en la superficie está bastante más cerca del borde de adelante.</>, state: { edges: false, mid: true }, duration: 6 },
    { caption: <>Lo que sí varía en línea recta en pantalla es <b>uv/w</b> y <b>1/w</b>. La GPU interpola los dos y divide: <code>uv = mix(uv/w) / mix(1/w)</code>.</>, state: {}, duration: 6 },
    { caption: <>Girándolo, la versión sin corrección "baila". Así se veían las texturas en la primera PlayStation, que no la tenía.</>, state: { mid: false, yaw: -40 }, duration: 6, tween: 6 },
    { caption: <>De frente, todos los vértices tienen el mismo w: la corrección no cambia nada.</>, state: { tilt: 0, yaw: 0 }, duration: 4.5, tween: 2.5 },
  ],
  comparisons: [
    { id: 'tilt', label: 'Orientación', options: [{ label: 'De frente', state: { tilt: 0, yaw: 0 } }, { label: 'Inclinado', state: { tilt: 62, yaw: 18 } }, { label: 'Casi rasante', state: { tilt: 78, yaw: 0 } }] },
    { id: 'edges', label: 'Triángulos', options: [{ label: 'Ocultos', state: { edges: false } }, { label: 'Mostrar', state: { edges: true } }] },
  ],
  challenges: [
    {
      id: 'same',
      goal: <>Encontrá una orientación en la que las dos versiones <b>coincidan</b> (menos de 1% de píxeles distintos).</>,
      setup: { tilt: 62, yaw: 18, freq: 6, edges: false, mid: false },
      score: (s) => 1 - Math.min(1, difference(s) / 0.2),
      solved: (s) => difference(s) < 0.01,
      readout: (s) => <>diferencia: {fmt(difference(s) * 100, 1)}%</>,
      hints: ['La corrección importa cuando los vértices están a distintas distancias.', 'Ponelo de frente a la cámara: inclinar y girar en 0.'],
      solution: { tilt: 0, yaw: 0 },
    },
    {
      id: 'warp',
      goal: <>Hacé que <b>más del 12%</b> de los píxeles sean distintos entre las dos versiones.</>,
      setup: { tilt: 0, yaw: 0, freq: 6, edges: true, mid: false },
      score: (s) => Math.min(1, difference(s) / 0.12),
      solved: (s) => difference(s) > 0.12,
      readout: (s) => <>diferencia: {fmt(difference(s) * 100, 1)}%</>,
      hints: ['Cuanto más distintos sean los w de los vértices, peor la versión lineal.', 'Inclinalo bastante (pero no tanto que casi no ocupe píxeles) y probá con más cuadros.'],
      solution: { tilt: 40, yaw: 0, freq: 10 },
    },
  ],
  questions: [
    {
      id: 'why',
      prompt: '¿Por qué interpolar la UV en línea recta en pantalla deforma la textura?',
      step: 3,
      options: [
        { id: 'compress', label: 'Porque pasos iguales en pantalla no son pasos iguales sobre la superficie: lo lejano está comprimido', correct: true, why: 'Por eso la mitad de la pantalla no cae en v = 0.5.' },
        { id: 'res', label: 'Porque la textura tiene poca resolución', why: 'Pasa igual con una textura perfecta: es un error de interpolación.' },
        { id: 'tris', label: 'Porque hay dos triángulos en vez de uno', why: 'Con un solo triángulo también se deforma; los dos triángulos solo hacen visible el quiebre.' },
      ],
    },
    {
      id: 'how',
      prompt: '¿Qué interpola la GPU para corregirlo?',
      step: 4,
      options: [
        { id: 'w', label: 'uv/w y 1/w, y después divide', correct: true, why: 'Esas dos cantidades sí son lineales en pantalla.' },
        { id: 'z', label: 'La profundidad z del depth buffer', why: 'El depth no se usa para interpolar los datos de los vértices (color, uv).' },
        { id: 'more', label: 'Subdivide el triángulo en muchos más chicos', why: 'Eso era un truco de software viejo; la GPU lo resuelve exacto con 1/w.' },
      ],
    },
    {
      id: 'when',
      prompt: '¿Cuándo da lo mismo corregir o no?',
      step: 6,
      options: [
        { id: 'samew', label: 'Cuando todos los vértices tienen el mismo w (de frente a la cámara)', correct: true, why: 'Con w iguales, dividir por w no cambia los pesos.' },
        { id: 'small', label: 'Cuando el triángulo es chico en pantalla', why: 'Ayuda a que se note menos, pero sigue siendo distinto si los w difieren.' },
        { id: 'ortho', label: 'Nunca', why: 'De frente, o en una proyección ortográfica (sin perspectiva: lo lejano no se achica), dan exactamente igual.' },
      ],
    },
  ],
  uses: [
    {
      tag: 'Juegos',
      title: 'Pisos y rutas que se alejan',
      body: (
        <>
          Una ruta, un piso de baldosas, una pista: superficies que van de muy cerca a muy lejos, donde los w de los vértices difieren mucho. Sin corrección, las franjas quedan todas del mismo alto en pantalla y la textura se dobla en la diagonal de cada quad.
        </>
      ),
      Demo: RoadDemo,
    },
    {
      tag: 'Creative dev',
      title: 'Fotos en planos que se inclinan con el scroll',
      body: (
        <>
          En una galería WebGL, cada foto es un plano que se inclina según la velocidad del scroll. Las UV llegan al fragment shader como varyings y la GPU las corrige sola: la foto no se dobla. Si en cambio calculás la UV con <code>gl_FragCoord</code> (en pantalla), perdés esa corrección.
        </>
      ),
      code: "lenis.on('scroll', ({ velocity }) => {\n  plane.rotation.x = velocity * 0.01 // se inclina al scrollear\n})",
    },
    {
      tag: 'Juegos',
      title: 'El temblor de PS1, a propósito',
      body: (
        <>
          Los juegos con estética retro imitan las texturas que "bailan" de la PS1. En WebGL2 no hay forma de apagar la corrección, pero se puede deshacer: se multiplica la UV por w en el vertex shader y se divide en el fragment.
        </>
      ),
      code: '// vertex: la GPU va a dividir por w al interpolar\nvUvW = vec3(uv * gl_Position.w, gl_Position.w);\n// fragment: al dividir queda la mezcla lineal en pantalla\nvec2 uvAfin = vUvW.xy / vUvW.z;',
    },
  ],
  video: { title: 'Texture mapping: perspective correctness', source: 'Wikipedia (con la comparación clásica)', url: 'https://en.wikipedia.org/wiki/Texture_mapping#Perspective_correctness' },
  links: [{ label: 'A trip through the Graphics Pipeline, parte 5', url: 'https://fgiesen.wordpress.com/2011/07/05/a-trip-through-the-graphics-pipeline-2011-part-5/' }],
})
