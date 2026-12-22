'use client'
import { useId, useState } from 'react'
import { createBuffer, createProgram } from '@pg/gl'
import { GLCanvas } from '@/components/viz/glcanvas'
import { Handle, Plot2D, Polygon, Segment, Text, usePlot } from '@/components/viz/plot2d'
import { DemoNote, PanelSection, Segmented, Slider, Toggle } from '@/components/viz/controls'
import { C, fmt } from '@/components/viz/colors'
import { defineLesson, type DemoProps } from '../types'

type S = { v: number[]; vp: number[]; clear: number[]; interp: boolean; cull: boolean; front: 'ccw' | 'cw'; order: 'abc' | 'acb' }
const W = 720, H = 480
const initial: S = { v: [-0.6, -0.55, 0.65, -0.45, 0.05, 0.65], vp: [0, 0, W, H], clear: [0.96, 0.96, 0.95], interp: true, cull: false, front: 'ccw', order: 'abc' }

const VS = `#version 300 es
in vec2 aPos;
in vec3 aColor;
out vec3 vColor;
void main() {
  vColor = aColor;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`
const FS = `#version 300 es
precision mediump float;
in vec3 vColor;
out vec4 outColor;
void main() {
  outColor = vec4(vColor, 1.0);
}`
const COLORS = [[0.9, 0.28, 0.3], [0.18, 0.62, 0.42], [0.24, 0.39, 0.87]]
const VC = [C.a, C.r, C.b]

const ordered = (s: S) => (s.order === 'abc' ? [0, 1, 2] : [0, 2, 1])
/** Área con signo en NDC según el orden de dibujo: > 0 = antihorario. */
export function windingCCW(s: S) {
  const [i, j, k] = ordered(s)
  const p = (n: number) => [s.v[n * 2], s.v[n * 2 + 1]]
  const a = p(i), b = p(j), c = p(k)
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0
}
/** ¿La GPU va a dibujar el triángulo? */
export const visible = (s: S) => !s.cull || windingCCW(s) === (s.front === 'ccw')

function init(gl: WebGL2RenderingContext) {
  const prog = createProgram(gl, VS, FS)
  const vao = gl.createVertexArray()!
  gl.bindVertexArray(vao)
  const pos = createBuffer(gl, new Float32Array(6), gl.ARRAY_BUFFER, gl.DYNAMIC_DRAW)
  const lp = gl.getAttribLocation(prog, 'aPos')
  gl.enableVertexAttribArray(lp)
  gl.vertexAttribPointer(lp, 2, gl.FLOAT, false, 0, 0)
  const col = createBuffer(gl, new Float32Array(9), gl.ARRAY_BUFFER, gl.DYNAMIC_DRAW)
  const lc = gl.getAttribLocation(prog, 'aColor')
  gl.enableVertexAttribArray(lc)
  gl.vertexAttribPointer(lc, 3, gl.FLOAT, false, 0, 0)
  return { prog, vao, pos, col }
}

function Demo({ state: s, set }: DemoProps<S>) {
  const draw = (gl: WebGL2RenderingContext, g: ReturnType<typeof init>) => {
    const idx = ordered(s)
    gl.bindBuffer(gl.ARRAY_BUFFER, g.pos)
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Float32Array(idx.flatMap((i) => [s.v[i * 2], s.v[i * 2 + 1]])))
    gl.bindBuffer(gl.ARRAY_BUFFER, g.col)
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Float32Array(idx.flatMap((i) => (s.interp ? COLORS[i] : COLORS[0]))))
    gl.viewport(0, 0, W, H)
    gl.disable(gl.SCISSOR_TEST)
    gl.clearColor(0.86, 0.86, 0.88, 1) // fuera del viewport (para que se vea el rectángulo)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.viewport(s.vp[0], s.vp[1], s.vp[2], s.vp[3])
    gl.enable(gl.SCISSOR_TEST)
    gl.scissor(s.vp[0], s.vp[1], s.vp[2], s.vp[3])
    gl.clearColor(s.clear[0], s.clear[1], s.clear[2], 1)
    gl.clear(gl.COLOR_BUFFER_BIT)
    if (s.cull) gl.enable(gl.CULL_FACE)
    else gl.disable(gl.CULL_FACE)
    gl.frontFace(s.front === 'ccw' ? gl.CCW : gl.CW)
    gl.useProgram(g.prog)
    gl.bindVertexArray(g.vao)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  // NDC → píxeles del canvas (y hacia arriba, como GL)
  const toPx = (i: number): [number, number] => [s.vp[0] + (s.v[i * 2] * 0.5 + 0.5) * s.vp[2], s.vp[1] + (s.v[i * 2 + 1] * 0.5 + 0.5) * s.vp[3]]
  const toNdc = (p: readonly number[]) => [((p[0] - s.vp[0]) / s.vp[2]) * 2 - 1, ((p[1] - s.vp[1]) / s.vp[3]) * 2 - 1]
  const vis = visible(s)
  return (
    <GLCanvas width={W} height={H} init={init} draw={draw}>
      <Plot2D view={{ x: [0, W], y: [0, H] }} width={W} height={H} grid={false} axes={false} transparent ariaLabel="Triángulo en WebGL2">
        <Polygon points={[[s.vp[0], s.vp[1]], [s.vp[0] + s.vp[2], s.vp[1]], [s.vp[0] + s.vp[2], s.vp[1] + s.vp[3]], [s.vp[0], s.vp[1] + s.vp[3]]]} stroke={C.d} width={1.5} dashed />
        <Text at={[s.vp[0], s.vp[1]]} dx={6} dy={-8} color={C.d} size={11.5}>
          viewport ({fmt(s.vp[0], 0)}, {fmt(s.vp[1], 0)})
        </Text>
        {!vis && (
          <Text at={[W / 2, H / 2]} anchor="middle" color={C.a} weight={600} mono={false}>
            No se dibujó nada
          </Text>
        )}
        {[0, 1, 2].map((i) => (
          <g key={i}>
            <Text at={toPx(i)} dx={10} dy={i === 2 ? -10 : 18} color={VC[i]} weight={700} size={12}>
              {'ABC'[i]} ({fmt(s.v[i * 2], 2)}, {fmt(s.v[i * 2 + 1], 2)})
            </Text>
            <Handle at={toPx(i)} color={VC[i]} onChange={(p) => {
              const n = toNdc(p).map((x) => Math.round(Math.max(-1.5, Math.min(1.5, x)) * 100) / 100)
              const v = s.v.slice()
              v[i * 2] = n[0]
              v[i * 2 + 1] = n[1]
              set({ v })
            }} />
          </g>
        ))}
      </Plot2D>
    </GLCanvas>
  )
}

function Code({ s }: { s: S }) {
  const line = (code: string, note?: string, hl?: boolean) => (
    <div className={hl ? 'rounded bg-amber-50 px-1 -mx-1' : undefined}>
      <span className="text-zinc-800">{code}</span>
      {note && <span className="text-zinc-400"> // {note}</span>}
    </div>
  )
  const idx = ordered(s)
  return (
    <pre className="overflow-x-auto rounded-xl bg-zinc-50 p-3 font-mono text-[11.5px] leading-[1.65] ring-1 ring-inset ring-zinc-200/70">
      {line(`gl.viewport(${s.vp.map((v) => v.toFixed(0)).join(', ')})`, 'NDC → píxeles', true)}
      {line(`gl.clearColor(${s.clear.map((v) => v.toFixed(2)).join(', ')}, 1)`)}
      {line('gl.clear(gl.COLOR_BUFFER_BIT)')}
      {line(s.cull ? 'gl.enable(gl.CULL_FACE)' : 'gl.disable(gl.CULL_FACE)', undefined, s.cull)}
      {line(`gl.frontFace(gl.${s.front.toUpperCase()})`)}
      {line(`// vértices en orden ${idx.map((i) => 'ABC'[i]).join(', ')}`)}
      {line('gl.drawArrays(gl.TRIANGLES, 0, 3)')}
    </pre>
  )
}

function Panel({ state: s, set }: DemoProps<S>) {
  return (
    <div className="space-y-4">
      <PanelSection title="Lo que se ejecuta">
        <Code s={s} />
      </PanelSection>
      <PanelSection title="Viewport">
        <Slider label="x" value={s.vp[0]} min={0} max={W} step={1} format={(v) => v.toFixed(0)} onChange={(x) => set({ vp: [x, s.vp[1], s.vp[2], s.vp[3]] })} />
        <Slider label="y" value={s.vp[1]} min={0} max={H} step={1} format={(v) => v.toFixed(0)} onChange={(y) => set({ vp: [s.vp[0], y, s.vp[2], s.vp[3]] })} />
        <Slider label="ancho" value={s.vp[2]} min={20} max={W} step={1} format={(v) => v.toFixed(0)} onChange={(w) => set({ vp: [s.vp[0], s.vp[1], w, s.vp[3]] })} />
        <Slider label="alto" value={s.vp[3]} min={20} max={H} step={1} format={(v) => v.toFixed(0)} onChange={(h) => set({ vp: [s.vp[0], s.vp[1], s.vp[2], h] })} />
      </PanelSection>
      <PanelSection title="Estado">
        <Toggle label="CULL_FACE" value={s.cull} onChange={(cull) => set({ cull })} />
        <Segmented value={s.front} onChange={(front) => set({ front })} size="sm" options={[{ value: 'ccw', label: 'frontFace CCW' }, { value: 'cw', label: 'frontFace CW' }]} />
        <Segmented value={s.order} onChange={(order) => set({ order })} size="sm" options={[{ value: 'abc', label: 'Orden A, B, C' }, { value: 'acb', label: 'Orden A, C, B' }]} />
        <Toggle label="Interpolar colores" value={s.interp} onChange={(interp) => set({ interp })} />
      </PanelSection>
      <PanelSection title="Shaders">
        <details className="text-[12px]">
          <summary className="cursor-pointer text-zinc-600">Ver vertex y fragment shader</summary>
          <pre className="mt-2 overflow-x-auto rounded-xl bg-zinc-50 p-3 font-mono text-[11px] leading-[1.6] text-zinc-800 ring-1 ring-inset ring-zinc-200/70">{VS}</pre>
          <pre className="mt-2 overflow-x-auto rounded-xl bg-zinc-50 p-3 font-mono text-[11px] leading-[1.6] text-zinc-800 ring-1 ring-inset ring-zinc-200/70">{FS}</pre>
        </details>
      </PanelSection>
    </div>
  )
}

const vpErr = (s: S, t: number[]) => Math.max(...s.vp.map((v, i) => Math.abs(v - t[i])))

/* ---------- ¿Dónde se usa? ---------- */

const BIG_TRI = [[-1, -1], [3, -1], [-1, 3]]
const QUAD_TRIS = [[[-1, -1], [1, -1], [1, 1]], [[-1, -1], [1, 1], [-1, 1]]]
const inTri = (t: number[][], x: number, y: number) => {
  const e = (a: number[], b: number[]) => (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])
  const e0 = e(t[0], t[1]), e1 = e(t[1], t[2]), e2 = e(t[2], t[0])
  return (e0 >= 0 && e1 >= 0 && e2 >= 0) || (e0 <= 0 && e1 <= 0 && e2 <= 0)
}
/** Qué parte de la pantalla (NDC −1…1) cubren los triángulos, muestreando una grilla de 60×36. */
function screenCoverage(tris: number[][][]) {
  let n = 0
  for (let j = 0; j < 36; j++) for (let i = 0; i < 60; i++) if (tris.some((t) => inTri(t, -1 + (i + 0.5) / 30, -1 + (j + 0.5) / 18))) n++
  return n / (60 * 36)
}

/** El "shader de fondo": un degradé que solo se pinta donde hay triángulo y pantalla a la vez. */
function ShaderFill({ tris }: { tris: number[][][] }) {
  const { sx, sy } = usePlot()
  const id = `fs-${useId().replace(/:/g, '')}`
  return (
    <g pointerEvents="none">
      <defs>
        <linearGradient id={`${id}-g`} x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="#3e63dd" />
          <stop offset="0.55" stopColor="#8e4ec6" />
          <stop offset="1" stopColor="#d9822b" />
        </linearGradient>
        <clipPath id={`${id}-c`}>
          {tris.map((t, i) => (
            <polygon key={i} points={t.map((p) => `${sx(p[0])},${sy(p[1])}`).join(' ')} />
          ))}
        </clipPath>
      </defs>
      <rect x={sx(-1)} y={sy(1)} width={sx(1) - sx(-1)} height={sy(-1) - sy(1)} fill={`url(#${id}-g)`} clipPath={`url(#${id}-c)`} />
    </g>
  )
}

/** Un fondo a pantalla completa: un triángulo gigante (o un quad de dos) en NDC. */
function FullscreenTriangle() {
  const [mode, setMode] = useState<'tri' | 'quad'>('tri')
  const [tri, setTri] = useState<number[][]>(BIG_TRI)
  const tris = mode === 'tri' ? [tri] : QUAD_TRIS
  const cov = screenCoverage(tris)
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 pb-2 pt-3">
        <Segmented size="sm" value={mode} onChange={setMode} options={[{ value: 'tri', label: '1 triángulo grande' }, { value: 'quad', label: 'quad (2 triángulos)' }]} />
        <span className="font-mono text-[12px] text-zinc-600">
          pantalla cubierta: <b className={cov > 0.999 ? 'text-emerald-700' : 'text-rose-600'}>{fmt(cov * 100, 0)}%</b>
        </span>
      </div>
      <Plot2D view={{ x: [-1.6, 4.3], y: [-1.45, 3.35] }} width={560} height={260} grid={false} axes={false} ariaLabel="Un triángulo que cubre la pantalla en NDC">
        <Polygon points={[[-1, -1], [1, -1], [1, 1], [-1, 1]]} fill="#f4f4f5" stroke="none" width={0} />
        <ShaderFill tris={tris} />
        <Polygon points={[[-1, -1], [1, -1], [1, 1], [-1, 1]]} stroke={C.ink} width={1.5} />
        <Text at={[-1, 1]} dy={-7} size={11} color={C.ink} mono={false} weight={600}>la pantalla: NDC de −1 a 1</Text>
        {tris.map((t, i) => (
          <Polygon key={i} points={t} stroke={C.muted} width={1.25} dashed />
        ))}
        {mode === 'quad' && <Segment a={[-1, -1]} b={[1, 1]} color={C.ink} width={1.5} dashed />}
        {mode === 'tri' &&
          tri.map((p, i) => (
            <g key={i}>
              <Text at={p} dx={10} dy={i === 2 ? 4 : 16} size={11} color={C.muted}>
                ({fmt(p[0], 1)}, {fmt(p[1], 1)})
              </Text>
              <Handle at={p} color={C.e} r={5} snap={0.1} onChange={(q) => setTri(tri.map((v, j) => (j === i ? [Math.max(-2, Math.min(3.8, q[0])), Math.max(-1.4, Math.min(3.3, q[1]))] : v)))} />
            </g>
          ))}
      </Plot2D>
      <DemoNote>
        {mode === 'tri' ? 'arrastrá los vértices · con (−1, −1), (3, −1), (−1, 3) cubre todo: lo que sobra lo recorta el clipping' : '6 vértices y una diagonal que corta la pantalla; el triángulo grande hace lo mismo con 3'}
      </DemoNote>
    </div>
  )
}

export default defineLesson<S>({
  id: 'm02.03',
  module: 'm02',
  slug: 'triangulo-webgl2',
  number: '02.03',
  title: 'Un triángulo en WebGL2',
  intro: (
    <>
      Ahora con la GPU de verdad. Esto es <b>WebGL2 crudo</b>: un buffer con 3 vértices, dos shaders mínimos y <code>drawArrays</code>. Arrastrá los vértices y tocá el estado: cada cambio es una llamada real a la GPU.
    </>
  ),
  initial,
  Demo,
  Panel,
  steps: [
    { caption: <>Este triángulo lo dibuja tu GPU: 3 vértices, un color por vértice, <code>gl.drawArrays</code>.</>, state: { ...initial }, duration: 4.5 },
    { caption: <><code>gl.clear</code> pinta todo con <code>clearColor</code> antes de dibujar.</>, state: { clear: [0.13, 0.13, 0.16] }, duration: 3.5, tween: 1 },
    { caption: <>Las posiciones están en <b>NDC</b>: de −1 a 1 en los dos ejes, sin importar el tamaño del canvas.</>, state: { clear: initial.clear, v: [-1, -1, 1, -1, 0, 1] }, duration: 4.5, tween: 2 },
    { caption: <><code>gl.viewport</code> decide en qué rectángulo de píxeles cae ese −1…1. Lo achicamos a la mitad: queda <b>abajo a la izquierda</b>, porque en GL el (0, 0) de la ventana está abajo, no arriba como en el DOM.</>, state: { v: initial.v, vp: [0, 0, 360, 240] }, duration: 4.5, tween: 2 },
    { caption: <>Para subirlo hay que <b>aumentar y</b>. Con (360, 240) va al cuarto superior derecho.</>, state: { vp: [360, 240, 360, 240] }, duration: 4.5, tween: 2 },
    { caption: <>Los colores de los vértices se <b>interpolan</b> en cada píxel. Sin interpolar, todo toma el color del primer vértice.</>, state: { vp: initial.vp, interp: false }, duration: 4.5, tween: 1 },
    { caption: <>Activamos <code>CULL_FACE</code> e invertimos el orden de los vértices: el triángulo queda de espaldas y la GPU lo descarta.</>, state: { interp: true, cull: true, order: 'acb' }, duration: 5 },
    { caption: <>Si le decimos a GL que el frente es horario (<code>gl.frontFace(gl.CW)</code>), vuelve.</>, state: { front: 'cw' }, duration: 4.5 },
  ],
  comparisons: [
    { id: 'vp', label: 'Viewport', options: [{ label: 'Completo', state: { vp: [0, 0, W, H] } }, { label: 'Mitad', state: { vp: [0, 0, 360, 240] } }, { label: 'Deformado', state: { vp: [0, 0, W, 160] } }] },
    { id: 'interp', label: 'Colores', options: [{ label: 'Interpolados', state: { interp: true } }, { label: 'Del primer vértice', state: { interp: false } }] },
  ],
  challenges: [
    {
      id: 'fill',
      goal: <>El triángulo quedó en un rincón. Ajustá <code>gl.viewport</code> para que el −1…1 ocupe <b>todo el canvas</b>.</>,
      setup: { vp: [40, 30, 300, 200], v: [-1, -1, 1, -1, 0, 1], cull: false, order: 'abc', front: 'ccw' },
      score: (s) => 1 - Math.min(1, vpErr(s, [0, 0, W, H]) / 400),
      solved: (s) => vpErr(s, [0, 0, W, H]) <= 4,
      readout: (s) => <>viewport({s.vp.map((v) => v.toFixed(0)).join(', ')})</>,
      hints: ['x e y son la esquina de abajo a la izquierda.', 'El canvas mide 720 × 480.'],
      solution: { vp: [0, 0, W, H] },
    },
    {
      id: 'corner',
      goal: <>Usando solo el viewport, mandá el triángulo al <b>cuarto superior derecho</b> del canvas.</>,
      setup: { vp: [0, 0, W, H], v: [-1, -1, 1, -1, 0, 1], cull: false, order: 'abc', front: 'ccw' },
      score: (s) => 1 - Math.min(1, vpErr(s, [360, 240, 360, 240]) / 400),
      solved: (s) => vpErr(s, [360, 240, 360, 240]) <= 4,
      readout: (s) => <>viewport({s.vp.map((v) => v.toFixed(0)).join(', ')})</>,
      hints: ['Primero achicalo a la mitad en ancho y alto.', 'Recordá: en GL la y crece hacia arriba.'],
      solution: { vp: [360, 240, 360, 240] },
    },
    {
      id: 'fix',
      goal: <>No se ve nada. <b>Arreglalo con el estado de GL</b>, sin cambiar el orden de los vértices ni apagar el culling.</>,
      setup: { vp: [0, 0, W, H], v: initial.v, cull: true, order: 'acb', front: 'ccw' },
      score: (s) => (s.order !== 'acb' || !s.cull ? 0.3 : visible(s) ? 1 : 0.1),
      solved: (s) => s.order === 'acb' && s.cull && visible(s),
      readout: (s) => <>{visible(s) ? 'se dibuja' : 'descartado'}</>,
      hints: ['El triángulo está de espaldas: sus vértices van en sentido horario.', 'Hay una llamada que le dice a GL qué sentido es "de frente".'],
      solution: { front: 'cw' },
    },
  ],
  questions: [
    {
      id: 'origin',
      prompt: '¿Dónde está el (0, 0) de gl.viewport?',
      step: 3,
      options: [
        { id: 'bl', label: 'Abajo a la izquierda del canvas', correct: true, why: 'GL usa y hacia arriba; el DOM, y hacia abajo.' },
        { id: 'tl', label: 'Arriba a la izquierda, como en el DOM', why: 'Ese es el origen de CSS y del canvas 2D, no de GL.' },
        { id: 'c', label: 'En el centro del canvas', why: 'El centro es el (0, 0) de NDC, no de la ventana.' },
      ],
    },
    {
      id: 'ndc',
      prompt: 'Si el canvas pasa de 720×480 a 1440×960 (y el viewport lo sigue), las posiciones de los vértices…',
      step: 2,
      options: [
        { id: 'same', label: 'no cambian: están en NDC, de −1 a 1', correct: true, why: 'El viewport traduce NDC a píxeles; los vértices no saben del tamaño.' },
        { id: 'double', label: 'hay que duplicarlas', why: 'Eso sería si estuvieran en píxeles.' },
        { id: 'half', label: 'hay que dividirlas por 2', why: 'NDC no depende de la resolución.' },
      ],
    },
    {
      id: 'cull',
      prompt: 'Activás CULL_FACE y el triángulo desaparece. ¿Lo más probable?',
      step: 6,
      options: [
        { id: 'cw', label: 'Sus vértices están en sentido horario y GL lo toma como de espaldas', correct: true, why: 'Con frontFace CCW (por defecto), lo horario se descarta.' },
        { id: 'vp', label: 'Quedó fuera del viewport', why: 'El culling no mira la posición, solo el sentido.' },
        { id: 'depth', label: 'Falló el depth test', why: 'Acá no hay depth test activo.' },
      ],
    },
  ],
  uses: [
    {
      tag: 'Web',
      title: 'Un shader de fondo a pantalla completa',
      body: (
        <>
          El degradé animado de un hero es un fragment shader que tiene que correr en cada píxel del canvas. Como las posiciones están en NDC, un solo triángulo con vértices (−1, −1), (3, −1) y (−1, 3) tapa la pantalla de cualquier tamaño: ni siquiera hace falta un buffer.
        </>
      ),
      code: '// vertex shader: gl_VertexID = 0, 1, 2 → (−1,−1), (3,−1), (−1,3)\nvec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);\ngl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);\n// JS: gl.drawArrays(gl.TRIANGLES, 0, 3)',
      Demo: FullscreenTriangle,
    },
    {
      tag: 'Web',
      title: 'Un canvas nítido en pantallas retina',
      body: (
        <>
          Si el canvas mide 800×450 en CSS y la pantalla tiene pixel ratio 2, hay que darle 1600×900 píxeles reales y avisarle a GL con el viewport. Si no, el −1…1 se estira sobre pocos píxeles y todo se ve borroso.
        </>
      ),
      code: 'canvas.width = canvas.clientWidth * devicePixelRatio\ncanvas.height = canvas.clientHeight * devicePixelRatio\ngl.viewport(0, 0, canvas.width, canvas.height)',
    },
    {
      tag: 'Juegos',
      title: 'Pantalla dividida y minimapa',
      body: (
        <>
          Un multijugador local dibuja la escena dos veces por frame, cada vez con otra cámara y otro <b>viewport</b>: la mitad izquierda y la derecha. Un minimapa es un viewport chico en una esquina.
        </>
      ),
      code: 'renderer.setScissorTest(true)\nrenderer.setViewport(0, 0, w / 2, h)\nrenderer.setScissor(0, 0, w / 2, h)\nrenderer.render(scene, cameraJugador1)',
    },
  ],
  video: { title: 'WebGL2 Fundamentals', source: 'webgl2fundamentals.org (interactivo)', url: 'https://webgl2fundamentals.org/webgl/lessons/webgl-fundamentals.html' },
  links: [{ label: 'WebGL2 Fundamentals — cómo funciona', url: 'https://webgl2fundamentals.org/webgl/lessons/webgl-how-it-works.html' }],
})
