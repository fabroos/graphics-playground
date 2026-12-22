'use client'
import { createBuffer, createProgram } from '@pg/gl'
import { GLCanvas } from '@/components/viz/glcanvas'
import { Handle, Plot2D, Polygon, Text } from '@/components/viz/plot2d'
import { PanelSection, Segmented, Slider, Toggle } from '@/components/viz/controls'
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
      step: 4,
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
  video: { title: 'WebGL2 Fundamentals', source: 'webgl2fundamentals.org (interactivo)', url: 'https://webgl2fundamentals.org/webgl/lessons/webgl-fundamentals.html' },
  links: [{ label: 'WebGL2 Fundamentals — cómo funciona', url: 'https://webgl2fundamentals.org/webgl/lessons/webgl-how-it-works.html' }],
})
