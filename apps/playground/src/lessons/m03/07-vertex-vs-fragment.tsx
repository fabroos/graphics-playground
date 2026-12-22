'use client'
import { Dot, Plot2D, Polyline } from '@/components/viz/plot2d'
import { DemoNote, PanelSection, Segmented, Slider, Toggle } from '@/components/viz/controls'
import { useState } from 'react'
import { fmt } from '@/components/viz/colors'
import { ShaderCode } from '@/components/viz/shader'
import { coveredPixels, gridMesh, MeshStage, meshStateDiff, twinVertices, type MeshDef } from '@/components/viz/mesh'
import { targetState } from '@/components/viz/shader'
import { mix3 } from '@/lib/glsl'
import { defineLesson, type DemoProps } from '../types'
import { useTime } from '@/components/viz/frames'

type Mode = 'vertex' | 'fragment'
type S = { mode: Mode; segs: number; amp: number; freq: number; wire: boolean; focus: string }
const initial: S = { mode: 'fragment', segs: 4, amp: 0, freq: 3, wire: true, focus: '' }
const ASPECT = 1.5
const A = [0.13, 0.2, 0.5], B = [0.98, 0.74, 0.33]

const cols = (s: S) => Math.max(1, Math.round(s.segs))
const rows = (s: S) => Math.max(1, Math.round(s.segs / 2))
export const vertexCount = (s: S) => (cols(s) + 1) * (rows(s) + 1)
export const stripes = (x: number, freq: number) => mix3(A, B, 0.5 + 0.5 * Math.sin(x * freq * 6.2832))

const STRIPES = `vec3 stripes(float x) {
  float t = 0.5 + 0.5 * sin(x * uFreq * 6.2832);
  return mix(vec3(0.13, 0.20, 0.50), vec3(0.98, 0.74, 0.33), t);
}`

export const mesh: MeshDef<S> = {
  aspect: ASPECT,
  background: [0.97, 0.97, 0.96],
  mesh: (s) => gridMesh(cols(s), rows(s), [-1.25, 1.25], [-0.5, 0.5]),
  vertex: (s) => `in vec2 aPos;
in vec2 aUv;
uniform float uAmp;
uniform float uFreq;
out vec2 vUv;
${s.mode === 'vertex' ? 'out vec3 vColor;  //@color\n\n' + STRIPES.split('\n').map((l) => l + '  //@color').join('\n') + '\n' : ''}
void main() {
  vec2 p = aPos;  //@pos
  p.y += uAmp * sin(aPos.x * 3.0);  //@wave
  vUv = aUv;
${s.mode === 'vertex' ? '  vColor = stripes(aUv.x);  //@color\n' : ''}  gl_Position = vec4(p.x * uResolution.y / uResolution.x, p.y, 0.0, 1.0);  //@pos
}`,
  fragment: (s) => `in vec2 vUv;
${s.mode === 'vertex' ? 'in vec3 vColor;  //@color' : 'uniform float uFreq;  //@frag\n\n' + STRIPES.split('\n').map((l) => l + '  //@frag').join('\n')}
out vec4 outColor;

void main() {
  outColor = vec4(${s.mode === 'vertex' ? 'vColor' : 'stripes(vUv.x)'}, 1.0);  //@${s.mode === 'vertex' ? 'color' : 'frag'}
}`,
  uniforms: (s) => ({ uAmp: s.amp, uFreq: s.freq }),
  twinVertex: (s, a, res) => {
    const [x, y] = a('aPos'), [u, v] = a('aUv')
    const py = y + s.amp * Math.sin(x * 3)
    return { pos: [(x * res[1]) / res[0], py, 0, 1], out: [u, v, ...(s.mode === 'vertex' ? stripes(u, s.freq) : [0, 0, 0])] }
  },
  twinFragment: (s, v) => (s.mode === 'vertex' ? v.slice(2, 5) : stripes(v[0], s.freq)),
}

function Wire({ s }: { s: S }) {
  const { verts } = twinVertices(mesh, s, [720, 480])
  const c = cols(s), r = rows(s)
  const P = (i: number, j: number) => verts[j * (c + 1) + i].pos.slice(0, 2)
  const lines: number[][][] = []
  for (let j = 0; j <= r; j++) lines.push(Array.from({ length: c + 1 }, (_, i) => P(i, j)))
  for (let i = 0; i <= c; i++) lines.push(Array.from({ length: r + 1 }, (_, j) => P(i, j)))
  for (let j = 0; j < r; j++) for (let i = 0; i < c; i++) lines.push([P(i, j), P(i + 1, j + 1)])
  return (
    <>
      {lines.map((l, k) => (
        <Polyline key={k} points={l} color="#18181b" width={0.9} opacity={0.55} />
      ))}
      {c <= 24 && verts.map((v, k) => <Dot key={k} at={v.pos.slice(0, 2)} r={3} color="#18181b" />)}
    </>
  )
}

function Demo({ state: s, challenge }: DemoProps<S>) {
  const target = targetState(challenge, initial)
  const overlay = s.wire ? (
    <Plot2D view={{ x: [-1, 1], y: [-1, 1] }} width={720} height={480} grid={false} axes={false} transparent ariaLabel="Malla">
      <Wire s={s} />
    </Plot2D>
  ) : null
  return (
    <div className="relative">
      <MeshStage def={mesh} s={s} target={target} overlay={overlay} />
      {!target && (
        <div className="pointer-events-none absolute left-3 top-3 space-y-1 rounded-xl bg-white/90 px-3 py-2 font-mono text-[12px] text-zinc-700 ring-1 ring-zinc-200">
          <div>
            vertex shader: <b>{vertexCount(s).toLocaleString('es-AR')}</b> veces
          </div>
          <div>
            fragment shader: <b>~{(Math.round(coveredPixels(mesh, s, 720, 480) / 1000) * 1000).toLocaleString('es-AR')}</b> veces
          </div>
        </div>
      )}
    </div>
  )
}

function Panel({ state: s, set }: DemoProps<S>) {
  const u = mesh.uniforms(s)
  return (
    <div className="space-y-4">
      <PanelSection title="Vertex shader (una vez por vértice)">
        <ShaderCode body={mesh.vertex(s)} focus={s.focus} uniforms={u} />
      </PanelSection>
      <PanelSection title="Fragment shader (una vez por píxel)">
        <ShaderCode body={mesh.fragment(s)} focus={s.focus} uniforms={u} />
      </PanelSection>
      <PanelSection title="Controles">
        <Segmented value={s.mode} onChange={(mode) => set({ mode, focus: mode === 'vertex' ? 'color' : 'frag' })} size="sm" options={[{ value: 'vertex', label: 'Color por vértice' }, { value: 'fragment', label: 'Color por píxel' }]} />
        <Slider label="Segmentos de la malla" value={s.segs} min={1} max={40} step={1} format={(v) => `${Math.round(v)} × ${Math.max(1, Math.round(v / 2))}`} onChange={(segs) => set({ segs })} />
        <Slider label="uAmp (onda en el vertex shader)" value={s.amp} min={0} max={0.35} step={0.01} onChange={(amp) => set({ amp, focus: 'wave' })} />
        <Slider label="uFreq (rayas)" value={s.freq} min={1} max={8} step={0.5} onChange={(freq) => set({ freq })} />
        <Toggle label="Ver la malla" value={s.wire} onChange={(wire) => set({ wire })} />
      </PanelSection>
    </div>
  )
}

const diffTo = (t: Partial<S>) => (s: S) => meshStateDiff(mesh, s, { ...initial, ...t })
const pixelChallenge = (id: string, goal: React.ReactNode, setup: Partial<S>, t: Partial<S>, hints: string[], solution: Partial<S>) => ({
  id,
  goal,
  setup,
  target: { state: t },
  score: (s: S) => 1 - diffTo(t)(s),
  solved: (s: S) => diffTo(t)(s) < 0.03,
  readout: (s: S) => <>{fmt((1 - diffTo(t)(s)) * 100, 1)}% de los píxeles iguales · {vertexCount(s)} vértices</>,
  hints,
  solution,
})

/* ---------- ¿Dónde se usa? ---------- */


const FLAG_BANDS = ['#74acdf', '#ffffff', '#74acdf']

/** Una bandera: el vertex shader mueve cada columna de vértices; entre vértices, el borde es recto. */
function Flag() {
  const t = useTime()
  const [segs, setSegs] = useState(5)
  const [wire, setWire] = useState(true)
  const X0 = 96, FW = 380, Y0 = 50, FH = 132, AMP = 22
  const col = Array.from({ length: segs + 1 }, (_, i) => {
    const u = i / segs
    return { x: X0 + u * FW, dy: AMP * Math.sin(u * 2 * Math.PI * 1.2 - t * 3) * u }
  })
  const at = (i: number, v: number): [number, number] => [col[i].x, Y0 + v * FH + col[i].dy]
  const band = (k: number) => {
    const top = col.map((_, i) => at(i, k / 3)), bottom = col.map((_, i) => at(i, (k + 1) / 3)).reverse()
    return [...top, ...bottom].map((p) => p.join(',')).join(' ')
  }
  return (
    <div>
      <svg viewBox="0 0 560 230" className="block w-full select-none" role="img" aria-label="Una bandera que flamea, deformada en el vertex shader">
        <rect width={560} height={230} fill="#eef4fb" />
        <rect x={X0 - 8} y={30} width={6} height={195} rx={3} fill="#52525b" />
        {[0, 1, 2].map((k) => (
          <polygon key={k} points={band(k)} fill={FLAG_BANDS[k]} stroke={FLAG_BANDS[k]} strokeWidth={0.5} />
        ))}
        {wire && (
          <g>
            {col.map((_, i) => (
              <line key={`c${i}`} x1={at(i, 0)[0]} y1={at(i, 0)[1]} x2={at(i, 1)[0]} y2={at(i, 1)[1]} stroke="#18181b" strokeWidth={0.8} opacity={0.5} />
            ))}
            {[0, 1].map((v) => (
              <polyline key={`r${v}`} points={col.map((_, i) => at(i, v).join(',')).join(' ')} fill="none" stroke="#18181b" strokeWidth={0.8} opacity={0.5} />
            ))}
            {col.flatMap((_, i) => [0, 1].map((v) => <circle key={`${i}.${v}`} cx={at(i, v)[0]} cy={at(i, v)[1]} r={3} fill="#18181b" />))}
          </g>
        )}
      </svg>
      <div className="grid items-center gap-3 px-4 pt-3 sm:grid-cols-2">
        <Slider label="Segmentos a lo ancho" value={segs} min={1} max={40} step={1} format={(v) => fmt(v, 0)} onChange={setSegs} />
        <Toggle label="Ver la malla" value={wire} onChange={setWire} />
      </div>
      <DemoNote>
        {(segs + 1) * 2} vértices → el vertex shader corre {(segs + 1) * 2} veces por frame · {segs < 10 ? 'con pocos segmentos la onda sale quebrada' : 'con muchos, la curva sale suave'}
      </DemoNote>
    </div>
  )
}

export default defineLesson<S>({
  id: 'm03.07',
  module: 'm03',
  slug: 'vertex-vs-fragment',
  number: '03.07',
  title: 'Vertex shader vs fragment shader',
  intro: (
    <>
      Un dibujo usa dos programas: el <b>vertex shader</b> corre una vez por vértice y decide dónde va; el <b>fragment shader</b> corre una vez por píxel cubierto y decide de qué color es. Entre los dos, la GPU interpola.
    </>
  ),
  initial,
  Demo,
  Panel,
  steps: [
    { caption: <>Una malla de 5 × 3 vértices. El vertex shader corre <b>una vez por vértice</b>: 15 veces. Solo calcula dónde cae cada uno.</>, state: { ...initial, focus: 'pos' }, duration: 5.5 },
    { caption: <>El fragment shader corre <b>una vez por píxel cubierto</b>: decenas de miles de veces. Las rayas salen de acá, por eso son nítidas.</>, state: { focus: 'frag' }, duration: 5.5 },
    { caption: <>Si el color se calcula en el vertex shader, solo hay color en los 15 vértices y en el medio se interpola. Las rayas desaparecen.</>, state: { mode: 'vertex', focus: 'color' }, duration: 6 },
    { caption: <>Con muchos más vértices vuelve a parecerse, pero el vertex shader corre cientos de veces y sigue siendo una aproximación.</>, state: { segs: 32, wire: false }, duration: 5.5 },
    { caption: <>La <b>forma</b> sí se decide en el vertex shader: mover vértices (lo que se escribe en <code>gl_Position</code>) dobla la malla. El fragment shader no puede: recibe un píxel ya ubicado. Con pocos vértices, la onda sale quebrada.</>, state: { mode: 'fragment', segs: 4, amp: 0.25, wire: true, focus: 'wave' }, duration: 7.5 },
    { caption: <>Una curva necesita vértices. La regla: la geometría vive en los vértices; el detalle de color, en los píxeles.</>, state: { segs: 32 }, duration: 5.5 },
  ],
  comparisons: [
    { id: 'where', label: 'Rompelo', options: [{ label: 'Color por píxel', state: { mode: 'fragment' } }, { label: 'Color por vértice', state: { mode: 'vertex' } }] },
    { id: 'segs', label: 'Vértices', options: [{ label: '5 × 3', state: { segs: 4 } }, { label: '17 × 9', state: { segs: 16 } }, { label: '41 × 21', state: { segs: 40 } }] },
  ],
  challenges: [
    pixelChallenge('crisp', <>Las rayas se ven lavadas. Hacé que queden <b>como en el objetivo</b> (con la misma frecuencia).</>, { mode: 'vertex', segs: 4, amp: 0, freq: 3, wire: false }, { mode: 'fragment', segs: 4, amp: 0, freq: 3 }, ['¿Dónde se está calculando el color?', 'En el vertex shader solo hay 15 muestras del patrón. Pasalo al fragment shader.'], { mode: 'fragment' }),
    pixelChallenge('wave', <>Hacé que la onda sea <b>curva</b> como la del objetivo, sin cambiar su altura.</>, { mode: 'fragment', segs: 3, amp: 0.25, freq: 3, wire: true }, { mode: 'fragment', segs: 40, amp: 0.25, freq: 3 }, ['La forma la calcula el vertex shader. ¿Cuántas veces corre?', 'Entre dos vértices el borde es recto: hacen falta más segmentos.'], { segs: 40 }),
  ],
  questions: [
    {
      id: 'count',
      prompt: 'Una malla de 100 vértices cubre 50 000 píxeles. ¿Cuántas veces corre cada shader?',
      step: 1,
      options: [
        { id: 'ok', label: 'Vertex: ~100 · fragment: ~50 000', correct: true, why: 'Uno por vértice y uno por píxel cubierto.' },
        { id: 'same', label: 'Los dos 100 veces', why: 'El fragment shader corre por píxel, no por vértice.' },
        { id: 'rev', label: 'Vertex: ~50 000 · fragment: ~100', why: 'Al revés: los píxeles son muchos más que los vértices.' },
      ],
    },
    {
      id: 'lost',
      prompt: 'Con el color calculado por vértice, ¿por qué desaparecen las rayas finas?',
      step: 2,
      options: [
        { id: 'interp', label: 'Porque solo se calcula en los vértices y en el medio se interpola en línea recta', correct: true, why: 'Una raya más angosta que la distancia entre vértices no tiene dónde aparecer.' },
        { id: 'prec', label: 'Por falta de precisión en el vertex shader', why: 'La precisión es la misma; el problema es cuántas muestras hay.' },
        { id: 'bug', label: 'Porque sin() no anda en el vertex shader', why: 'sin() anda igual en los dos shaders.' },
      ],
    },
    {
      id: 'shape',
      prompt: '¿Qué shader puede cambiar la forma (dónde cae cada triángulo)?',
      step: 4,
      options: [
        { id: 'v', label: 'El vertex shader, con gl_Position', correct: true, why: 'Es el que decide la posición de cada vértice.' },
        { id: 'f', label: 'El fragment shader', why: 'El fragment shader recibe un píxel que ya está decidido: solo elige su color (o lo descarta).' },
        { id: 'both', label: 'Cualquiera de los dos', why: 'El fragment shader no puede mover el píxel que le tocó.' },
      ],
    },
  ],
  uses: [
    {
      tag: 'Creative dev',
      title: 'Una bandera que flamea',
      body: <>La tela es un plano subdividido. En el vertex shader cada vértice se corre con una onda que avanza con el tiempo, más fuerte lejos del mástil. Los colores los pone el fragment shader. Con pocos segmentos la onda sale quebrada: la forma solo existe en los vértices.</>,
      code: 'const geo = new THREE.PlaneGeometry(3, 2, 32, 1) // 33 × 2 vértices\n// vertex shader:\npos.z += sin(pos.x * 4.0 - uTime * 3.0) * 0.15 * uv.x;',
      Demo: Flag,
    },
    {
      tag: 'Web',
      title: 'Imágenes que se doblan al scrollear',
      body: <>En muchos sitios con WebGL las fotos de una galería se curvan cuando scrolleás rápido y se enderezan al frenar. Lenis da la velocidad del scroll y el vertex shader dobla el plano con ella. El fragment shader solo lee la foto: el doblez es pura geometría.</>,
      code: "lenis.on('scroll', ({ velocity }) => {\n  uniforms.uVelocity.value = velocity\n})\npos.y += sin(uv.x * 3.1416) * uVelocity * 0.01; // vertex shader",
    },
    {
      tag: 'Juegos',
      title: 'Pasto con viento',
      body: <>Miles de hojas de pasto se mueven sin que la CPU toque un vértice: el vertex shader inclina cada hoja con un seno del tiempo, multiplicado por la altura (<code>uv.y</code>) para que la base quede quieta y se mueva la punta.</>,
      code: 'pos.x += sin(uTime * 2.0 + worldPos.z) * 0.2 * uv.y;',
    },
  ],
  video: { title: 'Shaders: vertex y fragment, cómo funciona', source: 'WebGL2 Fundamentals (artículo)', url: 'https://webgl2fundamentals.org/webgl/lessons/webgl-how-it-works.html' },
  links: [{ label: 'WebGL2 Fundamentals: shaders y GLSL', url: 'https://webgl2fundamentals.org/webgl/lessons/webgl-shaders-and-glsl.html' }],
})
