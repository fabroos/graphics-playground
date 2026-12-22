'use client'
import { useId, useState } from 'react'
import { createFramebuffer, drawTriangles, type BlendMode, type ClipVertex, type Framebuffer } from '@pg/gl/soft'
import { Plot2D, Polygon, Text } from '@/components/viz/plot2d'
import { FramebufferCanvas } from '@/components/viz/pixels'
import { DemoNote, Eq, PanelSection, Segmented, Slider, Toggle } from '@/components/viz/controls'
import { C, fmt } from '@/components/viz/colors'
import { defineLesson, type DemoProps } from '../types'

type Order = 'b2f' | 'f2b'
type S = { mode: BlendMode; order: Order; depthTest: boolean; depthWrite: boolean; alpha: number; probe: boolean }
const initial: S = { mode: 'alpha', order: 'b2f', depthTest: true, depthWrite: true, alpha: 0.6, probe: false }

const FW = 120, FH = 80
/** Tres cuadrados en NDC: [x0, y0, x1, y1, z, color]. z menor = más cerca. */
const QUADS = [
  { name: 'rojo', rect: [-0.8, -0.75, 0.2, 0.3], z: -0.6, rgb: [0.9, 0.28, 0.3] },
  { name: 'verde', rect: [-0.45, -0.45, 0.55, 0.6], z: 0, rgb: [0.18, 0.62, 0.42] },
  { name: 'azul', rect: [-0.1, -0.2, 0.9, 0.85], z: 0.6, rgb: [0.24, 0.39, 0.87] },
] as const
const PROBE = [0.05, 0.05] // NDC: donde se superponen los tres
const probeIndex = () => {
  const x = Math.floor((PROBE[0] * 0.5 + 0.5) * FW), y = Math.floor((PROBE[1] * 0.5 + 0.5) * FH)
  return (y * FW + x) * 4
}

function quad(q: (typeof QUADS)[number], alpha: number): ClipVertex[] {
  const [x0, y0, x1, y1] = q.rect
  const c = [...q.rgb, alpha]
  const v = (x: number, y: number): ClipVertex => ({ pos: [x, y, q.z, 1], attrs: c })
  return [v(x0, y0), v(x1, y0), v(x1, y1), v(x0, y0), v(x1, y1), v(x0, y1)]
}

function background(fb: Framebuffer) {
  for (let y = 0; y < FH; y++)
    for (let x = 0; x < FW; x++) {
      const g = (Math.floor(x / 8) + Math.floor(y / 8)) % 2 ? 0.86 : 0.95
      fb.color.set([g, g, g, 1], (y * FW + x) * 4)
    }
}

export const drawOrder = (o: Order) => (o === 'b2f' ? [2, 1, 0] : [0, 1, 2])

/** Dibuja la escena; devuelve el framebuffer y el color del píxel de prueba después de cada dibujo. */
export function render(s: S) {
  const fb = createFramebuffer(FW, FH)
  background(fb)
  const i = probeIndex()
  const trace: { name: string; rgb: number[] }[] = [{ name: 'fondo', rgb: Array.from(fb.color.subarray(i, i + 3)) }]
  for (const k of drawOrder(s.order)) {
    drawTriangles(fb, quad(QUADS[k], s.mode === 'replace' ? 1 : s.alpha), { width: FW, height: FH, depth: s.depthTest ? 'less' : false, depthWrite: s.depthWrite, blend: s.mode })
    trace.push({ name: QUADS[k].name, rgb: Array.from(fb.color.subarray(i, i + 3)) })
  }
  return { fb, trace }
}

/** La referencia correcta para alpha blending: de atrás hacia adelante. */
export const reference = (s: S) => render({ ...s, mode: 'alpha', order: 'b2f', depthTest: true, depthWrite: false })
export function diff(a: Framebuffer, b: Framebuffer) {
  let d = 0
  for (let i = 0; i < a.color.length; i += 4) if (Math.abs(a.color[i] - b.color[i]) + Math.abs(a.color[i + 1] - b.color[i + 1]) + Math.abs(a.color[i + 2] - b.color[i + 2]) > 0.02) d++
  return d / (FW * FH)
}

const hex = (rgb: number[]) => `rgb(${rgb.map((v) => Math.round(Math.min(1, v) * 255)).join(',')})`

function Demo({ state: s, challenge }: DemoProps<S>) {
  const { fb } = render(s)
  const target = challenge?.id === 'pixel' ? TARGET : null
  return (
    <div className="relative">
      <FramebufferCanvas fb={fb} />
      <div className="pointer-events-none absolute inset-0">
        <Plot2D view={{ x: [-1, 1], y: [-1, 1] }} width={720} height={480} grid={false} axes={false} transparent ariaLabel="Blending">
          {QUADS.map((q) => (
            <Text key={q.name} at={[q.rect[0], q.rect[3]]} dx={6} dy={14} color="#18181b" size={11.5}>
              {q.name} · z = {fmt(q.z, 1)}
            </Text>
          ))}
          {(s.probe || target) && (
            <Polygon points={[[PROBE[0] - 0.035, PROBE[1] - 0.05], [PROBE[0] + 0.035, PROBE[1] - 0.05], [PROBE[0] + 0.035, PROBE[1] + 0.05], [PROBE[0] - 0.035, PROBE[1] + 0.05]]} stroke={C.ink} width={2} />
          )}
          <Text at={[-0.98, -0.95]} color="#52525b" size={11.5}>
            orden: {drawOrder(s.order).map((k) => QUADS[k].name).join(' → ')}
          </Text>
        </Plot2D>
      </div>
    </div>
  )
}

function Panel({ state: s, set }: DemoProps<S>) {
  const { trace } = render(s)
  return (
    <div className="space-y-4">
      <PanelSection title="El píxel del centro, dibujo a dibujo">
        <ol className="space-y-1">
          {trace.map((t, i) => (
            <li key={i} className="flex items-center gap-2 text-[12.5px]">
              <span className="h-5 w-5 shrink-0 rounded ring-1 ring-inset ring-black/10" style={{ background: hex(t.rgb) }} />
              <span className="w-12 text-zinc-500">{i === 0 ? 'inicio' : `+ ${t.name}`}</span>
              <span className="font-mono text-[11.5px] text-zinc-700">({t.rgb.map((v) => fmt(v, 2)).join(', ')})</span>
            </li>
          ))}
        </ol>
        <Eq className="text-[12.5px]">{s.mode === 'alpha' ? 'dst = src·α + dst·(1 − α)' : s.mode === 'additive' ? 'dst = src·α + dst' : 'dst = src'}</Eq>
        <Toggle label="Marcar el píxel" value={s.probe} onChange={(probe) => set({ probe })} />
      </PanelSection>
      <PanelSection title="Blending">
        <Segmented value={s.mode} onChange={(mode) => set({ mode })} size="sm" options={[{ value: 'replace', label: 'Sin blend' }, { value: 'alpha', label: 'Alpha' }, { value: 'additive', label: 'Aditivo' }]} />
        <Slider label="α" value={s.alpha} min={0.05} max={1} step={0.01} onChange={(alpha) => set({ alpha })} />
      </PanelSection>
      <PanelSection title="Orden y profundidad">
        <Segmented value={s.order} onChange={(order) => set({ order })} size="sm" options={[{ value: 'b2f', label: 'Atrás → adelante' }, { value: 'f2b', label: 'Adelante → atrás' }]} />
        <Toggle label="DEPTH_TEST" value={s.depthTest} onChange={(depthTest) => set({ depthTest })} />
        <Toggle label="depthMask (escribir profundidad)" value={s.depthWrite} onChange={(depthWrite) => set({ depthWrite })} />
      </PanelSection>
    </div>
  )
}

const TARGET_ALPHA = 0.35
const TARGET = render({ ...initial, alpha: TARGET_ALPHA }).trace.at(-1)!.rgb
const probeErr = (s: S) => {
  const c = render(s).trace.at(-1)!.rgb
  return Math.hypot(c[0] - TARGET[0], c[1] - TARGET[1], c[2] - TARGET[2])
}

/* ---------- ¿Dónde se usa? ---------- */

const SPARK_COLORS = ['#ffd84d', '#ff9a2e', '#ff4d2e']
const SPARKS = Array.from({ length: 46 }, (_, i) => {
  const t = i / 45
  return { dx: Math.sin(i * 1.7) * (8 + 60 * t), dy: -t * 150 + Math.cos(i * 2.3) * 10, r: 26 - 16 * t, c: Math.min(2, Math.floor(t * 3 + ((i * 0.37) % 1) * 0.6)) }
})

/** Chispas: cada partícula es un círculo semitransparente; en aditivo, donde se apilan se suman. */
function SparksDemo() {
  const [mode, setMode] = useState<'alpha' | 'add'>('add')
  const [reversed, setReversed] = useState(false)
  const [e, setE] = useState<[number, number]>([280, 215])
  const id = `sp-${useId().replace(/:/g, '')}`
  const list = reversed ? SPARKS.slice().reverse() : SPARKS
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 pb-2 pt-3">
        <Segmented size="sm" value={mode} onChange={setMode} options={[{ value: 'alpha', label: 'NormalBlending (alpha)' }, { value: 'add', label: 'AdditiveBlending' }]} />
        <Segmented size="sm" value={reversed ? 'r' : 'n'} onChange={(v) => setReversed(v === 'r')} options={[{ value: 'n', label: 'orden A' }, { value: 'r', label: 'orden B' }]} />
      </div>
      <svg
        viewBox="0 0 560 260"
        className="block w-full touch-none select-none"
        role="img"
        aria-label="Partículas de fuego con blending alpha o aditivo"
        onPointerMove={(ev) => {
          const r = ev.currentTarget.getBoundingClientRect()
          setE([Math.max(60, Math.min(500, ((ev.clientX - r.left) / r.width) * 560)), Math.max(170, Math.min(250, ((ev.clientY - r.top) / r.height) * 260))])
        }}
      >
        <defs>
          {SPARK_COLORS.map((c, k) => (
            <radialGradient key={k} id={`${id}-${k}`}>
              <stop offset="0" stopColor={c} stopOpacity={0.85} />
              <stop offset="0.55" stopColor={c} stopOpacity={0.45} />
              <stop offset="1" stopColor={c} stopOpacity={0} />
            </radialGradient>
          ))}
        </defs>
        <g style={{ isolation: 'isolate' }}>
          <rect width={560} height={260} fill="#0f0d0c" />
          {list.map((p, i) => (
            <circle key={i} cx={e[0] + p.dx} cy={e[1] + p.dy} r={p.r} fill={`url(#${id}-${p.c})`} style={{ mixBlendMode: mode === 'add' ? 'plus-lighter' : 'normal' }} />
          ))}
        </g>
      </svg>
      <DemoNote>mové el cursor y cambiá el orden · aditivo: donde se apilan se suman hacia el blanco, y el orden no cambia nada</DemoNote>
    </div>
  )
}

export default defineLesson<S>({
  id: 'm02.07',
  module: 'm02',
  slug: 'blending',
  number: '02.07',
  title: 'Blending y transparencia',
  intro: (
    <>
      Con <b>blending</b>, el color nuevo se mezcla con el que ya estaba en el framebuffer en vez de pisarlo. La mezcla "alpha" no es conmutativa: <b>el orden de dibujo importa</b>, y se lleva mal con el depth buffer.
    </>
  ),
  initial,
  Demo,
  Panel,
  steps: [
    { caption: <>Tres cuadrados a distintas profundidades, sobre un damero. Sin blending, el color nuevo reemplaza al viejo.</>, state: { ...initial, mode: 'replace', probe: false }, duration: 4.5 },
    { caption: <>Con blending alpha: <code>src·α + dst·(1 − α)</code>. Ahora se ve lo que hay detrás.</>, state: { mode: 'alpha' }, duration: 4.5 },
    { caption: <>En el píxel marcado se apilan los tres. Cada dibujo mezcla sobre el resultado anterior (mirá el panel).</>, state: { probe: true }, duration: 5.5 },
    { caption: <>Al revés (de adelante hacia atrás) y sin depth test, el azul, que está atrás, queda <b>encima</b>. La mezcla no es conmutativa.</>, state: { order: 'f2b', depthTest: false }, duration: 5.5 },
    { caption: <>Con depth test, el rojo transparente escribe su profundidad y los de atrás se descartan: <b>desaparecen</b>. Es el bug clásico de la transparencia.</>, state: { depthTest: true, depthWrite: true }, duration: 6 },
    { caption: <>Dejar de escribir profundidad (<code>depthMask(false)</code>) evita que desaparezcan… pero el orden sigue mal.</>, state: { depthWrite: false }, duration: 5 },
    { caption: <>La solución de verdad: <b>ordenar los transparentes de atrás hacia adelante</b>.</>, state: { order: 'b2f' }, duration: 4.5 },
    { caption: <>El modo <b>aditivo</b> suma, y la suma es conmutativa: el orden no importa. Por eso se usa para luces, fuego y partículas.</>, state: { mode: 'additive', order: 'f2b' }, duration: 5.5 },
  ],
  comparisons: [
    { id: 'order', label: 'Rompelo', options: [{ label: 'Atrás → adelante', state: { order: 'b2f', mode: 'alpha' } }, { label: 'Adelante → atrás', state: { order: 'f2b', mode: 'alpha' } }] },
    { id: 'mode', label: 'Modo', options: [{ label: 'Sin blend', state: { mode: 'replace' } }, { label: 'Alpha', state: { mode: 'alpha' } }, { label: 'Aditivo', state: { mode: 'additive' } }] },
  ],
  challenges: [
    {
      id: 'fix',
      goal: <>Los cuadrados de atrás desaparecen detrás del rojo. <b>Hacé que la imagen quede correcta</b> sin cambiar el modo de blending ni α.</>,
      setup: { mode: 'alpha', order: 'f2b', depthTest: true, depthWrite: true, alpha: 0.6, probe: false },
      score: (s) => (s.mode !== 'alpha' ? 0 : 1 - Math.min(1, diff(render(s).fb, reference(s).fb) / 0.25)),
      solved: (s) => s.mode === 'alpha' && Math.abs(s.alpha - 0.6) < 0.005 && diff(render(s).fb, reference(s).fb) < 0.005,
      readout: (s) => <>píxeles distintos a la referencia: {fmt(diff(render(s).fb, reference(s).fb) * 100, 1)}%</>,
      hints: ['Hay dos problemas: el depth buffer y el orden.', 'Con los transparentes ordenados de atrás hacia adelante, el depth test ya no descarta nada.'],
      solution: { order: 'b2f' },
    },
    {
      id: 'commute',
      goal: <>Dibujando de adelante hacia atrás y sin depth test, hacé que el resultado sea <b>el mismo que en el orden inverso</b>.</>,
      setup: { mode: 'alpha', order: 'f2b', depthTest: false, depthWrite: true, alpha: 0.6 },
      score: (s) => (s.order !== 'f2b' || s.depthTest ? 0 : 1 - Math.min(1, diff(render(s).fb, render({ ...s, order: 'b2f' }).fb) / 0.25)),
      solved: (s) => s.order === 'f2b' && !s.depthTest && diff(render(s).fb, render({ ...s, order: 'b2f' }).fb) < 0.005,
      readout: (s) => <>diferencia con el otro orden: {fmt(diff(render(s).fb, render({ ...s, order: 'b2f' }).fb) * 100, 1)}%</>,
      hints: ['Necesitás una operación de mezcla en la que el orden no importe.', 'La suma es conmutativa.'],
      solution: { mode: 'additive' },
    },
    {
      id: 'pixel',
      goal: <>Ajustá <b>α</b> para que el píxel marcado quede del color objetivo (orden atrás → adelante, blend alpha).</>,
      setup: { mode: 'alpha', order: 'b2f', depthTest: true, depthWrite: true, alpha: 0.9, probe: true },
      target: { rgb: TARGET },
      score: (s) => 1 - Math.min(1, probeErr(s) / 0.5),
      solved: (s) => s.mode === 'alpha' && s.order === 'b2f' && probeErr(s) < 0.015,
      readout: (s) => (
        <span className="inline-flex items-center gap-2">
          objetivo <span className="inline-block h-3.5 w-3.5 rounded ring-1 ring-black/10" style={{ background: hex(TARGET) }} /> actual{' '}
          <span className="inline-block h-3.5 w-3.5 rounded ring-1 ring-black/10" style={{ background: hex(render(s).trace.at(-1)!.rgb) }} />
        </span>
      ),
      hints: ['Con α chico, el damero del fondo pesa más.', 'Es un valor entre 0.3 y 0.4.'],
      solution: { alpha: TARGET_ALPHA },
    },
  ],
  questions: [
    {
      id: 'order',
      prompt: 'Con blending alpha, ¿por qué importa el orden de dibujo?',
      step: 3,
      options: [
        { id: 'over', label: 'Porque la mezcla "src sobre dst" no es conmutativa: lo último dibujado queda arriba', correct: true, why: 'a sobre b ≠ b sobre a.' },
        { id: 'depth', label: 'Porque el depth test se apaga solo', why: 'El depth test no cambia según el orden.' },
        { id: 'gpu', label: 'Porque la GPU dibuja en paralelo y el resultado es aleatorio', why: 'La GPU garantiza que el blending respete el orden de envío.' },
      ],
    },
    {
      id: 'vanish',
      prompt: 'Dibujás transparentes de adelante hacia atrás con depth test y depth write. ¿Qué pasa?',
      step: 4,
      options: [
        { id: 'gone', label: 'Lo que está detrás de un transparente no se dibuja: desaparece', correct: true, why: 'El de adelante escribió su profundidad y los de atrás no pasan el test.' },
        { id: 'fine', label: 'Se ve bien: el depth test lo resuelve', why: 'El depth test es para opacos; con transparentes descarta cosas que deberían verse.' },
        { id: 'dark', label: 'Se ve todo más oscuro', why: 'El problema no es el color: es que faltan fragmentos.' },
      ],
    },
    {
      id: 'additive',
      prompt: '¿Qué modo de blending da el mismo resultado en cualquier orden?',
      step: 7,
      options: [
        { id: 'add', label: 'Aditivo (src + dst)', correct: true, why: 'La suma es conmutativa. Ideal para luces y partículas.' },
        { id: 'alpha', label: 'Alpha (src·α + dst·(1 − α))', why: 'Es justamente el que depende del orden.' },
        { id: 'replace', label: 'Sin blending', why: 'Sin blending gana el último dibujado: depende del orden.' },
      ],
    },
  ],
  uses: [
    {
      tag: 'Creative dev',
      title: 'Fuego, chispas y glow: partículas aditivas',
      body: (
        <>
          Miles de partículas semitransparentes que se superponen en cualquier orden. Con blending aditivo no hace falta ordenarlas (la suma es conmutativa) y donde se apilan el color sube solo hacia el blanco: parece que brillan. Se apaga la escritura de profundidad para que no se tapen entre ellas.
        </>
      ),
      code: 'const material = new THREE.PointsMaterial({\n  size: 0.1, transparent: true, depthWrite: false,\n  blending: THREE.AdditiveBlending,\n})',
      Demo: SparksDemo,
    },
    {
      tag: 'Web',
      title: 'Vidrio y el orden de dibujo',
      body: (
        <>
          three.js dibuja primero los opacos y después los transparentes, ordenados de atrás hacia adelante por la distancia de su centro a la cámara. Dos paneles de vidrio que se cruzan no tienen un orden correcto: uno siempre queda mal. Se parte la geometría o se fuerza el orden a mano.
        </>
      ),
      code: 'glass.material.transparent = true\nglass.material.depthWrite = false // no tapa lo de atrás\nglass.renderOrder = 1 // fuerza el orden',
    },
    {
      tag: 'Web',
      title: 'Bordes oscuros: premultiplied alpha',
      body: (
        <>
          Si el color de una textura no viene multiplicado por α, al filtrar un borde transparente se mezcla con el negro de los píxeles invisibles y aparece un halo oscuro. Con <b>premultiplied alpha</b> el color ya trae α adentro y la mezcla queda <code>src + dst·(1 − α)</code>. Así compone el canvas de WebGL con la página.
        </>
      ),
      code: "// premultipliedAlpha: true es el default del canvas\nconst gl = canvas.getContext('webgl2', { premultipliedAlpha: true })\ngl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)",
    },
  ],
  video: { title: 'Blending', source: 'LearnOpenGL (artículo)', url: 'https://learnopengl.com/Advanced-OpenGL/Blending' },
  links: [{ label: 'WebGL2 Fundamentals — transparencia y blending', url: 'https://webgl2fundamentals.org/webgl/lessons/webgl-text-texture.html' }],
})
