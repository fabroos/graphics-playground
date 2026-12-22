'use client'
import { useState, type ReactNode } from 'react'
import { clipPolygon, createFramebuffer, drawTriangles, fan, rasterize, toScreen, type ClipVertex } from '@pg/gl/soft'
import { Arrow, Dot, Handle, Plot2D, Polygon, Segment, Text, usePlot } from '@/components/viz/plot2d'
import { PixelGrid, PixelImage, type PixelRect } from '@/components/viz/pixels'
import { DemoNote, Eq, PanelSection, Segmented, Slider, V } from '@/components/viz/controls'
import { C, fmt } from '@/components/viz/colors'
import { cn } from '@/lib/cn'
import { defineLesson, type DemoProps } from '../types'

export const STAGES = [
  { id: 'vertices', label: 'Vértices', short: 'datos' },
  { id: 'vs', label: 'Vertex shader', short: '1× por vértice' },
  { id: 'assembly', label: 'Ensamblado', short: 'de a 3' },
  { id: 'clip', label: 'Clipping', short: 'recortar' },
  { id: 'raster', label: 'Rasterización', short: '¿qué píxeles?' },
  { id: 'fs', label: 'Fragment shader', short: '1× por píxel' },
  { id: 'output', label: 'Depth, blend → framebuffer', short: 'salida' },
] as const
const CORRECT = STAGES.map((s) => s.id as string)

type S = { stage: number; rot: number; scale: number; tx: number; ty: number; flat: boolean; depth: boolean; order: string[] }
const initial: S = { stage: 6, rot: 15, scale: 1.3, tx: 0.45, ty: 0, flat: false, depth: true, order: CORRECT }

const MODEL = [[-0.6, -0.5], [0.7, -0.4], [0, 0.7]]
const COLORS = [[0.9, 0.28, 0.3], [0.18, 0.62, 0.42], [0.24, 0.39, 0.87]]
const NAMES = ['A', 'B', 'C']
const VCOL = [C.a, C.r, C.b]
const GRAY: ClipVertex[] = [
  { pos: [-0.95, -0.2, 0.5, 1], attrs: [0.78, 0.78, 0.8] },
  { pos: [0.3, -0.95, 0.5, 1], attrs: [0.78, 0.78, 0.8] },
  { pos: [0.95, 0.65, 0.5, 1], attrs: [0.78, 0.78, 0.8] },
]
const N = 20
const RECT: PixelRect = { x0: -1, y0: -1, x1: 1, y1: 1, cols: N, rows: N }
const VP = { x: 0, y: 0, w: N, h: N }

/** El "vertex shader" de la demo: rotar, escalar y mover. */
export function vertexShader(s: S, p: readonly number[]) {
  const a = (s.rot * Math.PI) / 180
  const x = p[0] * s.scale, y = p[1] * s.scale
  return [x * Math.cos(a) - y * Math.sin(a) + s.tx, x * Math.sin(a) + y * Math.cos(a) + s.ty]
}

/** Corre el pipeline completo para el estado de la demo. */
export function run(s: S) {
  const clip: ClipVertex[] = MODEL.map((p, i) => {
    const q = vertexShader(s, p)
    return { pos: [q[0], q[1], 0, 1], attrs: s.flat ? COLORS[0] : COLORS[i] }
  })
  const poly = clipPolygon(clip)
  const tris = fan(poly)
  const covered: [number, number][] = []
  for (const t of tris) for (const f of rasterize(t.map((v) => toScreen([v.pos[0], v.pos[1], 0], VP)), N, N).fragments) covered.push([f.x, f.y])
  const fbColor = createFramebuffer(N, N)
  drawTriangles(fbColor, clip, { width: N, height: N })
  const fbOut = createFramebuffer(N, N)
  drawTriangles(fbOut, [...clip, ...GRAY], { width: N, height: N, depth: s.depth ? 'less' : false })
  const original = clip.map((v) => v.pos)
  const added = poly.filter((v) => !original.includes(v.pos))
  return { clip, poly, tris, covered, fbColor, fbOut, added }
}

function Demo({ state: s }: DemoProps<S>) {
  const st = Math.round(s.stage)
  const r = run(s)
  const pos = r.clip.map((v) => [v.pos[0], v.pos[1]] as [number, number])
  const shown = st === 0 ? MODEL.map((p) => [p[0], p[1]] as [number, number]) : pos
  const geomOpacity = st >= 5 ? 0.35 : 1
  return (
    <Plot2D view={{ x: [-1.8, 1.8], y: [-1.2, 1.2] }} width={720} height={480} grid={false} axes={false} ariaLabel="El pipeline gráfico">
      {st >= 1 && <Polygon points={[[-1, -1], [1, -1], [1, 1], [-1, 1]]} fill="#fafafa" stroke="#a1a1aa" width={1.25} dashed={st < 3} />}
      {st >= 1 && <Text at={[-1, -1]} dy={16} color="#71717a" size={11.5}>pantalla: NDC de −1 a 1</Text>}
      {st >= 4 && <PixelGrid rect={RECT} highlight={st === 4 ? r.covered : undefined} centers={st === 4} />}
      {st === 5 && <PixelImage fb={r.fbColor} rect={RECT} />}
      {st >= 6 && <PixelImage fb={r.fbOut} rect={RECT} />}

      {/* geometría */}
      {st === 1 && MODEL.map((p, i) => <Arrow key={i} from={p as [number, number]} to={pos[i]} color="#a1a1aa" width={1.25} dashed />)}
      {st === 1 && MODEL.map((p, i) => <Dot key={i} at={p as [number, number]} r={3} color="#c4c4cc" />)}
      {st >= 2 && st < 6 && <Polygon points={pos} fill={st === 2 ? 'rgba(62,99,221,0.08)' : 'none'} stroke={C.ink} width={st >= 3 ? 1 : 2} dashed={st >= 3} opacity={geomOpacity} />}
      {st >= 3 && st < 6 && <Polygon points={r.poly.map((v) => [v.pos[0], v.pos[1]])} fill={st === 3 ? 'rgba(62,99,221,0.12)' : 'none'} stroke={C.b} width={2} opacity={geomOpacity} />}
      {st === 3 && r.tris.slice(1).map((t, i) => <Segment key={i} a={[t[0].pos[0], t[0].pos[1]]} b={[t[1].pos[0], t[1].pos[1]]} color={C.b} dashed width={1.25} />)}
      {st === 3 && r.added.map((v, i) => <Dot key={i} at={[v.pos[0], v.pos[1]]} r={5} color={C.d} hollow />)}
      {st < 5 &&
        shown.map((p, i) => (
          <g key={i}>
            <Dot at={p} r={5.5} color={VCOL[i]} />
            {st <= 2 && (
              <Text at={p} dx={9} dy={-9} color={VCOL[i]} size={12} weight={600}>
                {NAMES[i]} ({fmt(p[0], 2)}, {fmt(p[1], 2)})
              </Text>
            )}
          </g>
        ))}
      <Text at={[-1.75, 1.12]} color={C.ink} weight={600} mono={false} size={14}>
        {st + 1}/7 · {STAGES[st].label}
      </Text>
      {st === 3 && r.added.length > 0 && (
        <Text at={[-1.75, 1.0]} color={C.d} size={12}>
          {r.added.length} vértices nuevos → {r.tris.length} triángulos
        </Text>
      )}
      {st === 4 && <Text at={[-1.75, 1.0]} color={C.ink} size={12}>{r.covered.length} fragmentos</Text>}
    </Plot2D>
  )
}

function Reorder({ order, set }: { order: string[]; set: (p: Partial<S>) => void }) {
  const move = (i: number, d: number) => {
    const j = i + d
    if (j < 0 || j >= order.length) return
    const next = order.slice()
    ;[next[i], next[j]] = [next[j], next[i]]
    set({ order: next })
  }
  return (
    <ol className="space-y-1.5">
      {order.map((id, i) => {
        const st = STAGES.find((x) => x.id === id)!
        const ok = CORRECT[i] === id
        return (
          <li key={id} className={cn('flex items-center gap-2 rounded-lg px-2.5 py-1.5 ring-1 ring-inset transition-colors', ok ? 'bg-emerald-50 ring-emerald-200' : 'bg-white ring-zinc-200')}>
            <span className="w-4 font-mono text-[11.5px] text-zinc-400">{i + 1}</span>
            <span className="flex-1 text-[13px] font-medium text-zinc-800">{st.label}</span>
            <button type="button" aria-label="Subir" onClick={() => move(i, -1)} disabled={i === 0} className="grid h-6 w-6 place-items-center rounded-md text-zinc-500 hover:bg-zinc-100 disabled:opacity-30">↑</button>
            <button type="button" aria-label="Bajar" onClick={() => move(i, 1)} disabled={i === order.length - 1} className="grid h-6 w-6 place-items-center rounded-md text-zinc-500 hover:bg-zinc-100 disabled:opacity-30">↓</button>
          </li>
        )
      })}
    </ol>
  )
}

function Panel({ state: s, set, challenge }: DemoProps<S>) {
  const st = Math.round(s.stage)
  const r = run(s)
  if (challenge?.id === 'order')
    return (
      <PanelSection title="Ordená las etapas">
        <Reorder order={s.order} set={set} />
      </PanelSection>
    )
  const code: Record<number, ReactNode> = {
    1: <>gl_Position = vec4(R·S·pos + t, 0, 1);</>,
    5: <>outColor = vColor; // ya interpolado</>,
  }
  return (
    <div className="space-y-4">
      <PanelSection title="Etapas">
        <ol className="space-y-0.5">
          {STAGES.map((x, i) => (
            <li key={x.id}>
              <button type="button" onClick={() => set({ stage: i })} className={cn('flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left text-[13px] transition-colors', i === st ? 'bg-zinc-900 text-white' : i < st ? 'text-zinc-700 hover:bg-zinc-100' : 'text-zinc-400 hover:bg-zinc-100')}>
                <span className="w-4 font-mono text-[11px] opacity-60">{i + 1}</span>
                <span className="flex-1 font-medium">{x.label}</span>
                <span className="text-[11px] opacity-60">{x.short}</span>
              </button>
            </li>
          ))}
        </ol>
      </PanelSection>
      {code[st] && (
        <PanelSection title="Código">
          <Eq className="rounded-lg bg-zinc-50 px-3 py-1.5 text-[12.5px]">{code[st]}</Eq>
        </PanelSection>
      )}
      <PanelSection title="Vertex shader">
        <Slider label="rotar" value={s.rot} min={-180} max={180} step={1} format={(v) => `${v.toFixed(0)}°`} onChange={(rot) => set({ rot })} />
        <Slider label="escalar" value={s.scale} min={0.3} max={2.5} step={0.01} onChange={(scale) => set({ scale })} />
        <Slider label={<V c={C.a}>mover x</V>} value={s.tx} min={-1.2} max={1.2} step={0.01} color={C.a} onChange={(tx) => set({ tx })} />
        <Slider label={<V c={C.r}>mover y</V>} value={s.ty} min={-1.2} max={1.2} step={0.01} color={C.r} onChange={(ty) => set({ ty })} />
      </PanelSection>
      <PanelSection title="Cuentas">
        <Eq>
          vertex shader: 3× · triángulos: {r.tris.length} · fragment shader: {r.covered.length}×
        </Eq>
      </PanelSection>
    </div>
  )
}

const fullyInside = (s: S) => MODEL.every((p) => vertexShader(s, p).every((v) => Math.abs(v) <= 1))

/* ---------- ¿Dónde se usa? ---------- */

const CSS_W = 28, CSS_H = 12
/** ¿(x, y) cae adentro del triángulo? Los tres bordes tienen que dar el mismo signo. */
function insideTri(t: number[][], x: number, y: number) {
  const e = (a: number[], b: number[]) => (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])
  const e0 = e(t[0], t[1]), e1 = e(t[1], t[2]), e2 = e(t[2], t[0])
  return (e0 >= 0 && e1 >= 0 && e2 >= 0) || (e0 <= 0 && e1 <= 0 && e2 <= 0)
}

function Cells({ cells, k }: { cells: [number, number][]; k: number }) {
  const { sx, sy } = usePlot()
  const w = sx(1 / k) - sx(0)
  return (
    <g pointerEvents="none">
      {cells.map(([i, j]) => (
        <rect key={`${i},${j}`} x={sx(i / k) + 0.5} y={sy((j + 1) / k) + 0.5} width={w - 1} height={w - 1} fill={C.b} fillOpacity={0.5} />
      ))}
    </g>
  )
}

/** El mismo triángulo con pixel ratio 1, 2 o 3: los vértices no cambian, los fragmentos se multiplican por k². */
function PixelRatioCost() {
  const [ratio, setRatio] = useState<'1' | '2' | '3'>('2')
  const [tri, setTri] = useState<number[][]>([[2.5, 1.5], [24.5, 3.2], [10.5, 10.6]])
  const k = Number(ratio)
  const cells: [number, number][] = []
  for (let j = 0; j < CSS_H * k; j++) for (let i = 0; i < CSS_W * k; i++) if (insideTri(tri, (i + 0.5) / k, (j + 0.5) / k)) cells.push([i, j])
  const full = (1920 * 1080 * k * k) / 1e6
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 pb-2 pt-3">
        <Segmented size="sm" value={ratio} onChange={setRatio} options={[{ value: '1', label: 'pixel ratio 1' }, { value: '2', label: '2' }, { value: '3', label: '3' }]} />
        <span className="font-mono text-[12px] text-zinc-600">
          vertex shader: 3× · fragment shader: <b className="text-zinc-900">{cells.length}×</b>
        </span>
      </div>
      <Plot2D view={{ x: [0, CSS_W], y: [0, CSS_H] }} width={560} height={240} grid={false} axes={false} ariaLabel="Un triángulo rasterizado con distintos pixel ratio">
        <PixelGrid rect={{ x0: 0, y0: 0, x1: CSS_W, y1: CSS_H, cols: CSS_W * k, rows: CSS_H * k }} color="#ececef" />
        <Cells cells={cells} k={k} />
        <Polygon points={tri} stroke={C.ink} width={1.5} />
        {tri.map((p, i) => (
          <Handle key={i} at={p} color={C.ink} r={5} snap={0.1} onChange={(q) => setTri(tri.map((v, j) => (j === i ? [Math.max(0, Math.min(CSS_W, q[0])), Math.max(0, Math.min(CSS_H, q[1]))] : v)))} />
        ))}
      </Plot2D>
      <DemoNote>
        arrastrá los vértices · siempre 3 vértices; 1920×1080 con ratio {k} = {fmt(full, 1)} M de fragmentos por frame
      </DemoNote>
    </div>
  )
}

export default defineLesson<S>({
  id: 'm02.01',
  module: 'm02',
  slug: 'el-pipeline',
  number: '02.01',
  title: 'El pipeline, paso a paso',
  intro: (
    <>
      Para dibujar un triángulo, la GPU hace siempre lo mismo: transforma los <b>vértices</b>, los arma en triángulos, recorta lo que no se ve, decide qué <b>píxeles</b> cubre y pinta cada uno. Acá lo hacemos en cámara lenta, sobre una pantalla de 20×20.
    </>
  ),
  initial,
  Demo,
  Panel,
  steps: [
    { caption: <>Todo empieza con <b>datos</b>: 3 vértices, cada uno con una posición y un color.</>, state: { ...initial, stage: 0, rot: 0, scale: 1, tx: 0, ty: 0 }, duration: 4.5 },
    { caption: <>El <b>vertex shader</b> corre una vez por vértice y lo ubica en pantalla. Acá: rotar, escalar y mover.</>, state: { stage: 1, rot: 15, scale: 1.3, tx: 0.45 }, duration: 5.5, tween: 3 },
    { caption: <><b>Ensamblado</b>: cada 3 vértices forman un triángulo.</>, state: { stage: 2 }, duration: 3.5 },
    { caption: <><b>Clipping</b>: lo que sale de la pantalla se corta. Acá un vértice sale por un borde: se cambia por <b>2 vértices nuevos</b> (naranja) sobre ese borde, el triángulo pasa a ser un cuadrilátero y se vuelve a partir en 2 triángulos.</>, state: { stage: 3 }, duration: 6.5 },
    { caption: <><b>Rasterización</b>: ¿qué centros de píxel caen adentro? Cada píxel cubierto es un <b>fragmento</b>.</>, state: { stage: 4 }, duration: 5.5 },
    { caption: <>El <b>fragment shader</b> corre una vez por fragmento. El color sale de <b>interpolar</b> los colores de los 3 vértices.</>, state: { stage: 5 }, duration: 5.5 },
    { caption: <><b>Salida</b>: el depth test compara con lo que ya había (el triángulo gris está atrás) y el resultado queda en el framebuffer.</>, state: { stage: 6 }, duration: 5.5 },
    { caption: <>Si el vertex shader cambia, todo el pipeline vuelve a correr. En un juego, 60 veces por segundo.</>, state: { rot: -25, tx: -0.15, ty: 0.1 }, duration: 5, tween: 3.5 },
  ],
  comparisons: [
    { id: 'interp', label: 'Color de los fragmentos', options: [{ label: 'Interpolado', state: { flat: false, stage: 5 } }, { label: 'Un solo color', state: { flat: true, stage: 5 } }] },
    { id: 'depth', label: 'Depth test', options: [{ label: 'Activado', state: { depth: true, stage: 6 } }, { label: 'Rompelo', state: { depth: false, stage: 6 } }] },
  ],
  challenges: [
    {
      id: 'order',
      goal: <>Las etapas del pipeline se mezclaron. <b>Ordenalas</b> de la primera a la última.</>,
      setup: { order: ['raster', 'vs', 'output', 'clip', 'vertices', 'fs', 'assembly'] },
      score: (s) => s.order.filter((id, i) => CORRECT[i] === id).length / CORRECT.length,
      solved: (s) => s.order.every((id, i) => CORRECT[i] === id),
      readout: (s) => <>{s.order.filter((id, i) => CORRECT[i] === id).length} de 7 en su lugar</>,
      hints: ['Los shaders van en orden de "cantidad": primero el que corre por vértice, después el que corre por píxel.', 'Antes de saber qué píxeles cubre un triángulo, hay que armarlo y recortarlo.'],
      solution: { order: CORRECT },
    },
    {
      id: 'inside',
      goal: <>Ajustá el vertex shader para que <b>no haya que recortar nada</b> y el triángulo cubra <b>al menos 120 píxeles</b>.</>,
      setup: { stage: 4, rot: 15, scale: 1.3, tx: 0.45, ty: 0 },
      score: (s) => {
        const r = run(s)
        return (fullyInside(s) ? 0.5 : 0) + 0.5 * Math.min(1, r.covered.length / 120)
      },
      solved: (s) => fullyInside(s) && run(s).covered.length >= 120,
      readout: (s) => <>{fullyInside(s) ? 'adentro' : 'se sale'} · {run(s).covered.length} fragmentos</>,
      hints: ['Mirá qué vértice queda fuera del recuadro y traelo con "mover x".', 'Centralo con mover x y después agrandalo con escalar hasta justo antes de que se salga.'],
      solution: { tx: -0.1, ty: 0, scale: 1.3 },
    },
    {
      id: 'pent',
      goal: <>Hacé que el clipping genere un <b>pentágono</b>: 5 vértices, que se parten en 3 triángulos.</>,
      setup: { stage: 3, rot: 0, scale: 1, tx: 0, ty: 0 },
      score: (s) => {
        const n = run(s).poly.length
        return n === 5 ? 1 : n === 4 ? 0.6 : n > 5 ? 0.7 : 0.2
      },
      solved: (s) => run(s).poly.length === 5,
      readout: (s) => <>{run(s).poly.length} vértices tras recortar</>,
      hints: ['Si un vértice sale por un borde, aparecen 4. Necesitás uno más.', 'Sacá un vértice por una esquina (que cruce dos bordes), o dos vértices por bordes distintos.'],
      solution: { scale: 1.6, tx: 0.5, ty: 0.4 },
    },
  ],
  questions: [
    {
      id: 'vs',
      prompt: '¿Cuántas veces corre el vertex shader para este triángulo?',
      step: 1,
      options: [
        { id: '3', label: '3 veces: una por vértice', correct: true, why: 'Cada vértice pasa por el vertex shader de forma independiente.' },
        { id: 'px', label: 'Una vez por píxel cubierto', why: 'Ese es el fragment shader.' },
        { id: '1', label: 'Una vez por triángulo', why: 'El vertex shader no ve triángulos: solo ve un vértice a la vez.' },
      ],
    },
    {
      id: 'clip',
      prompt: '¿Qué pasa con un triángulo que se sale en parte de la pantalla?',
      step: 3,
      options: [
        { id: 'cut', label: 'Se recorta: aparecen vértices nuevos sobre el borde', correct: true, why: 'El polígono recortado se vuelve a partir en triángulos.' },
        { id: 'drop', label: 'Se descarta entero', why: 'Solo se descarta si queda completamente afuera.' },
        { id: 'shrink', label: 'Se achica hasta que entra', why: 'No se deforma: se corta por el borde.' },
      ],
    },
    {
      id: 'raster',
      prompt: '¿Qué etapa decide qué píxeles cubre un triángulo?',
      step: 4,
      options: [
        { id: 'raster', label: 'La rasterización', correct: true, why: 'Prueba el centro de cada píxel contra los bordes del triángulo.' },
        { id: 'fs', label: 'El fragment shader', why: 'El fragment shader decide el color de un píxel que ya se sabe cubierto.' },
        { id: 'vs', label: 'El vertex shader', why: 'El vertex shader solo ubica los vértices.' },
      ],
    },
    {
      id: 'interp',
      prompt: 'Los colores de los píxeles del medio, ¿de dónde salen?',
      step: 5,
      options: [
        { id: 'bary', label: 'De interpolar los colores de los 3 vértices', correct: true, why: 'Cada fragmento recibe una mezcla pesada por su distancia a cada vértice (baricéntricas).' },
        { id: 'nearest', label: 'Del vértice más cercano', why: 'Eso daría 3 manchas de color plano, no un degradé.' },
        { id: 'random', label: 'El fragment shader los elige al azar', why: 'El fragment shader recibe valores interpolados; acá solo los devuelve.' },
      ],
    },
  ],
  uses: [
    {
      tag: 'Web',
      title: 'El costo de un hero 3D está en los píxeles',
      body: (
        <>
          Un modelo de 20 000 vértices corre el vertex shader 20 000 veces; el fragment shader corre una vez <b>por píxel cubierto</b>. Con pixel ratio 2 (una notebook retina), un hero a pantalla completa en 1920×1080 son más de 8 millones de fragmentos por frame: 4 veces más que con ratio 1. Por eso se limita el pixel ratio.
        </>
      ),
      code: 'renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))',
      Demo: PixelRatioCost,
    },
    {
      tag: 'Creative dev',
      title: 'Cada pase de postprocesado pinta toda la pantalla',
      body: (
        <>
          Bloom, grano, aberración cromática: cada pase dibuja un triángulo que tapa la pantalla y corre su fragment shader en <b>todos</b> los píxeles. Tres pases a 1080p suman unos 6 millones de fragmentos por frame, aunque la geometría sea de 3 vértices.
        </>
      ),
      code: 'const composer = new EffectComposer(renderer)\ncomposer.addPass(new RenderPass(scene, camera))\ncomposer.addPass(new UnrealBloomPass(resolution, 1.2, 0.4, 0.85))',
    },
    {
      tag: 'Juegos',
      title: 'Pasto que se mueve sin tocar la CPU',
      body: (
        <>
          Cien mil hojas de pasto con viento: moverlas desde JS sería recorrer 100 000 objetos por frame. El vertex shader ya corre una vez por vértice: desplaza la punta según el tiempo y la CPU solo actualiza un número (un uniform) por frame.
        </>
      ),
      code: 'uniform float uTime;\n// vertex shader: la base (y = 0) queda quieta, la punta se mece\npos.x += sin(uTime * 2.0 + pos.z) * 0.15 * pos.y;',
    },
  ],
  video: { title: 'How do Video Game Graphics Work?', source: 'Branch Education', url: 'https://www.youtube.com/watch?v=C8YtdC8mxTU', youtubeId: 'C8YtdC8mxTU' },
  links: [{ label: 'WebGL2 Fundamentals — cómo funciona', url: 'https://webgl2fundamentals.org/webgl/lessons/webgl-how-it-works.html' }],
})
