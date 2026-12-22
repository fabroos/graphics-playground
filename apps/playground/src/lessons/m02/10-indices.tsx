'use client'
import { useState } from 'react'
import { Plot2D, Polygon, Text } from '@/components/viz/plot2d'
import { DemoNote, PanelSection, Segmented, Slider, Toggle } from '@/components/viz/controls'
import { C, fmt } from '@/components/viz/colors'
import { gridMesh, meshStateDiff, MeshStage, type Mesh, type MeshDef } from '@/components/viz/mesh'
import { clamp } from '@/lib/glsl'
import { defineLesson, type DemoProps } from '../types'

type Mode = 'arrays' | 'elements'
/**
 * n: la grilla es n×n cuadrados. tri: el triángulo cuyos índices se editan (−1: ninguno) y edit sus
 * tres índices. sel: el triángulo resaltado. hv: el vértice resaltado (−1: ninguno).
 */
type S = { n: number; mode: Mode; tri: number; edit: number[]; sel: number; hv: number; cache: boolean; focus: string }
const initial: S = { n: 2, mode: 'arrays', tri: -1, edit: [0, 0, 0], sel: 0, hv: -1, cache: false, focus: '' }
const ASPECT = 1.5
const X = 0.6, Y = 0.9
const N = (s: S) => Math.max(1, Math.round(s.n))
/** Los índices editados, enteros (el modo play anima arrays de números). */
const E = (s: S) => s.edit.map((v) => Math.max(0, Math.min((N(s) + 1) ** 2 - 1, Math.round(v))))

/** La grilla con el triángulo editado reemplazado. */
export function meshOf(s: S): Mesh {
  const g = gridMesh(N(s), N(s), [-X, X], [-Y, Y])
  const index = [...g.index]
  if (s.tri >= 0 && s.tri * 3 < index.length) index.splice(s.tri * 3, 3, ...E(s))
  return { ...g, key: `${g.key}:${index.join(',')}`, index }
}
const correct = (s: S, t: number) => gridMesh(N(s), N(s), [-X, X], [-Y, Y]).index.slice(t * 3, t * 3 + 3)

export const mesh: MeshDef<S> = {
  aspect: ASPECT,
  background: [0.98, 0.98, 0.97],
  mesh: meshOf,
  cull: () => true,
  vertex: () => `in vec2 aPos;
in vec2 aUv;
out vec2 vUv;
void main() {
  vUv = aUv;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`,
  fragment: () => `in vec2 vUv;
out vec4 outColor;
void main() {
  outColor = vec4(0.25 + 0.55 * vUv.x, 0.45 + 0.2 * vUv.y, 0.85 - 0.45 * vUv.y, 1.0);
}`,
  uniforms: () => ({}),
  twinVertex: (_s, attr) => ({ pos: [...attr('aPos'), 0, 1], out: attr('aUv') }),
  twinFragment: (_s, v) => [0.25 + 0.55 * v[0], 0.45 + 0.2 * v[1], 0.85 - 0.45 * v[1]],
}

/** 4 floats por vértice (aPos + aUv) = 16 bytes; índices Uint16 = 2 bytes. */
const VERT_BYTES = 16, INDEX_BYTES = 2
export function stats(n: number) {
  const unique = (n + 1) ** 2, tris = 2 * n * n, refs = 3 * tris
  const arraysBytes = refs * VERT_BYTES
  const elementsBytes = unique * VERT_BYTES + refs * INDEX_BYTES
  return { unique, tris, refs, arraysBytes, elementsBytes, savings: 1 - elementsBytes / arraysBytes }
}

const PAL = ['#2563eb', '#0d9488', '#d97706', '#db2777', '#7c3aed', '#16a34a', '#dc2626', '#0891b2', '#ca8a04', '#9333ea', '#ea580c', '#4f46e5']
const vcolor = (i: number) => PAL[i % PAL.length]
const signedArea = (m: Mesh, t: number) => {
  const p = (k: number) => m.attribs.aPos.data.slice(m.index[t * 3 + k] * 2, m.index[t * 3 + k] * 2 + 2)
  const a = p(0), b = p(1), c = p(2)
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
}

function Demo({ state: s, set, challenge }: DemoProps<S>) {
  const target = challenge?.target?.state ? { ...initial, ...(challenge.target.state as Partial<S>) } : null
  const m = meshOf(s)
  const n = N(s)
  const pos = (i: number): [number, number] => [m.attribs.aPos.data[i * 2], m.attribs.aPos.data[i * 2 + 1]]
  const tris = m.index.length / 3
  const overlay = (
    <Plot2D view={{ x: [-1, 1], y: [-1, 1] }} width={720} height={480} grid={false} axes={false} transparent ariaLabel="Malla con sus índices">
      {Array.from({ length: tris }, (_, t) => {
        const ids = m.index.slice(t * 3, t * 3 + 3)
        const back = signedArea(m, t) < 0
        const hl = t === s.sel || t === s.tri
        return (
          <g key={t} onClick={() => set({ sel: t })} style={{ cursor: 'pointer' }}>
            <Polygon points={ids.map(pos)} fill={hl ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.001)'} stroke={back ? '#e11d48' : hl ? '#18181b' : 'rgba(24,24,27,0.35)'} width={hl ? 2.2 : 1} dashed={back} />
          </g>
        )
      })}
      {n <= 4 &&
        Array.from({ length: (n + 1) ** 2 }, (_, i) => (
          <g key={i}>
            <Text at={pos(i)} anchor="middle" dy={target ? 8 : 4} size={(n <= 2 ? 13 : 11) * (target ? 2 : 1)} weight={700} color={i === s.hv ? '#fff' : vcolor(i)} halo={i === s.hv ? vcolor(i) : 'white'}>
              {String(i)}
            </Text>
          </g>
        ))}
    </Plot2D>
  )
  return (
    <div>
      <MeshStage def={mesh} s={s} target={target} overlay={overlay} />
      <Memory s={s} m={m} />
    </div>
  )
}

/** Las dos memorias: el vertex buffer (único o duplicado) y el index buffer. */
function Memory({ s, m }: { s: S; m: Mesh }) {
  const st = stats(N(s))
  const sel = m.index.slice(s.sel * 3, s.sel * 3 + 3)
  const MAXC = 36, CW = 19
  const vertsShown = s.mode === 'arrays' ? m.index : Array.from({ length: st.unique }, (_, i) => i)
  const cellX = (k: number) => 14 + k * CW
  const vy = 30, iy = 88
  const selCells = s.mode === 'arrays' ? [s.sel * 3, s.sel * 3 + 1, s.sel * 3 + 2] : sel
  return (
    <svg viewBox="0 0 720 166" className="block w-full bg-[#fafaf9]" role="img" aria-label="Vertex buffer e index buffer">
      <text x={14} y={20} fontSize={11.5} fill="#3f3f46" fontWeight={600}>
        Vertex buffer · {vertsShown.length} vértices · {fmt(vertsShown.length * VERT_BYTES, 0)} B
      </text>
      {vertsShown.slice(0, MAXC).map((v, k) => {
        const hit = selCells.includes(k) || v === s.hv
        return (
          <g key={k}>
            <rect x={cellX(k)} y={vy} width={CW - 2} height={24} rx={4} fill={vcolor(v)} fillOpacity={hit ? 0.9 : 0.18} stroke={hit ? '#18181b' : 'none'} />
            <text x={cellX(k) + (CW - 2) / 2} y={vy + 16} fontSize={10} textAnchor="middle" fill={hit ? '#fff' : vcolor(v)} fontFamily="var(--font-mono)" fontWeight={700}>
              {v}
            </text>
          </g>
        )
      })}
      {vertsShown.length > MAXC && <text x={cellX(MAXC) + 4} y={vy + 16} fontSize={11} fill="#71717a">… +{vertsShown.length - MAXC}</text>}
      {s.mode === 'elements' ? (
        <>
          <text x={14} y={iy + 42} fontSize={11.5} fill="#3f3f46" fontWeight={600}>
            Index buffer (Uint16) · {m.index.length} índices · {fmt(m.index.length * INDEX_BYTES, 0)} B
          </text>
          {m.index.slice(0, MAXC).map((v, k) => {
            const inSel = Math.floor(k / 3) === s.sel
            const edited = Math.floor(k / 3) === s.tri
            return (
              <g key={k}>
                {inSel && v < MAXC && <line x1={cellX(k) + CW / 2 - 1} y1={iy} x2={cellX(v) + CW / 2 - 1} y2={vy + 24} stroke="#18181b" strokeWidth={1.2} />}
                <rect x={cellX(k)} y={iy} width={CW - 2} height={24} rx={4} fill={inSel ? '#18181b' : '#fff'} stroke={edited ? '#e11d48' : '#d4d4d8'} strokeWidth={edited ? 1.5 : 1} />
                <text x={cellX(k) + (CW - 2) / 2} y={iy + 16} fontSize={10} textAnchor="middle" fill={inSel ? '#fff' : '#3f3f46'} fontFamily="var(--font-mono)">
                  {v}
                </text>
                {k % 3 === 0 && <line x1={cellX(k) - 1} x2={cellX(k) - 1} y1={iy - 3} y2={iy + 27} stroke="#a1a1aa" />}
              </g>
            )
          })}
          {m.index.length > MAXC && <text x={cellX(MAXC) + 4} y={iy + 16} fontSize={11} fill="#71717a">… +{m.index.length - MAXC}</text>}
        </>
      ) : (
        <text x={14} y={iy + 14} fontSize={12} fill="#71717a">
          drawArrays: sin índices. Cada triángulo trae sus tres vértices, aunque se repitan.
        </text>
      )}
      <text x={14} y={159} fontSize={10.5} fill="#a1a1aa">
        Triángulo {s.sel} resaltado · tocá uno en la malla para verlo
      </text>
    </svg>
  )
}

function Stepper({ value, max, onChange }: { value: number; max: number; onChange: (v: number) => void }) {
  return (
    <div className="inline-flex items-center rounded-lg bg-zinc-100 p-0.5 ring-1 ring-inset ring-zinc-200/70">
      <button type="button" className="h-6 w-6 rounded-md text-zinc-600 hover:bg-white active:scale-95" onClick={() => onChange(Math.max(0, value - 1))} aria-label="Menos">
        −
      </button>
      <span className="w-7 text-center font-mono text-[13px] tabular-nums">{value}</span>
      <button type="button" className="h-6 w-6 rounded-md text-zinc-600 hover:bg-white active:scale-95" onClick={() => onChange(Math.min(max, value + 1))} aria-label="Más">
        +
      </button>
    </div>
  )
}

function Panel({ state: s, set }: DemoProps<S>) {
  const n = N(s)
  const st = stats(n)
  const invocations = s.mode === 'elements' && s.cache ? st.unique : st.refs
  const m = meshOf(s)
  const back = s.tri >= 0 && signedArea(m, s.tri) < 0
  const degenerate = s.tri >= 0 && new Set(E(s)).size < 3
  return (
    <div className="space-y-4">
      <PanelSection title="Cómo se dibuja">
        <Segmented value={s.mode} onChange={(mode) => set({ mode })} size="sm" options={[{ value: 'arrays', label: 'drawArrays' }, { value: 'elements', label: 'drawElements' }]} />
        <Slider label="Grilla (n × n cuadrados)" value={s.n} min={1} max={8} step={1} format={(v) => `${Math.round(v)} × ${Math.round(v)}`} onChange={(v) => set({ n: v, sel: 0, tri: -1, hv: -1 })} />
        <Toggle label="Cache de vértices transformados" value={s.cache} onChange={(cache) => set({ cache })} hint="La GPU recuerda los últimos vértices ya procesados y no los vuelve a calcular" />
      </PanelSection>
      <PanelSection title="Números">
        <table className="w-full font-mono text-[12px] tabular-nums">
          <thead>
            <tr className="text-left text-[11px] text-zinc-400">
              <th className="pb-1 font-normal" />
              <th className="pb-1 font-normal">drawArrays</th>
              <th className="pb-1 font-normal">drawElements</th>
            </tr>
          </thead>
          <tbody className="text-zinc-700">
            <tr>
              <td className="py-0.5 font-sans text-zinc-500">vértices guardados</td>
              <td>{st.refs}</td>
              <td>{st.unique}</td>
            </tr>
            <tr>
              <td className="py-0.5 font-sans text-zinc-500">bytes</td>
              <td>{st.arraysBytes}</td>
              <td>{st.elementsBytes}</td>
            </tr>
            <tr>
              <td className="py-0.5 font-sans text-zinc-500">vertex shader</td>
              <td>{st.refs}×</td>
              <td>{s.cache ? `≈ ${st.unique}×` : `${st.refs}×`}</td>
            </tr>
          </tbody>
        </table>
        <div className="text-[12.5px] text-zinc-600">
          Con índices se ahorra <b className="font-mono">{fmt(st.savings * 100, 1)}%</b> de memoria
          {s.mode === 'elements' && <> · el vertex shader corre <b className="font-mono">{invocations}</b> veces</>}.
        </div>
      </PanelSection>
      {s.tri >= 0 && (
        <PanelSection title={`Índices del triángulo ${s.tri}`}>
          <div className="flex items-center gap-2">
            {[0, 1, 2].map((k) => (
              <Stepper key={k} value={E(s)[k]} max={(n + 1) ** 2 - 1} onChange={(v) => set({ edit: E(s).map((e, j) => (j === k ? v : e)), sel: s.tri, focus: 'edit' })} />
            ))}
          </div>
          <div className={'text-[12.5px] ' + (degenerate || back ? 'text-rose-600' : 'text-emerald-700')}>
            {degenerate ? 'Repite un vértice: el triángulo no tiene área y no se dibuja.' : back ? 'Está en sentido horario: mira para atrás y el culling lo descarta.' : 'Antihorario: mira de frente, se dibuja.'}
          </div>
        </PanelSection>
      )}
    </div>
  )
}

/** Fracción de píxeles distintos respecto de la malla correcta, normalizada por el hueco de un triángulo. */
function fixScore(s: S) {
  const good = { ...s, tri: -1 }
  const hole = meshStateDiff(mesh, { ...s, edit: [0, 0, 0] }, good)
  const d = meshStateDiff(mesh, s, good)
  return hole > 0 ? clamp(1 - d / hole, 0, 1) : 1
}

/* ---------- ¿Dónde se usa? ---------- */

/** Arma la cinta: dos vértices por punto del camino (izquierda y derecha) y 6 índices por tramo. */
function ribbon(path: [number, number][], width: number) {
  const verts: [number, number][] = []
  const labels: [number, number][] = []
  path.forEach((p, i) => {
    const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)]
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1
    const w = width * (0.35 + 0.65 * (i / (path.length - 1)))
    verts.push([p[0] - (dy / l) * w, p[1] + (dx / l) * w], [p[0] + (dy / l) * w, p[1] - (dx / l) * w])
    labels.push([p[0] - (dy / l) * (w + 11), p[1] + (dx / l) * (w + 11)], [p[0] + (dy / l) * (w + 11), p[1] - (dx / l) * (w + 11)])
  })
  const index: number[] = []
  for (let i = 0; i < path.length - 1; i++) index.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2)
  return { verts, labels, index }
}
const initialTrail = (n: number): [number, number][] => Array.from({ length: n + 1 }, (_, i) => [40 + (i / n) * 440, 130 + Math.sin(i * 0.55) * 60])

/** Una estela que sigue al cursor: una tira de quads con índices. */
function TrailDemo() {
  const [segs, setSegs] = useState(8)
  const [path, setPath] = useState<[number, number][]>(() => initialTrail(8))
  const { verts, labels, index } = ribbon(path, 26)
  const tris = index.length / 3
  return (
    <div>
      <svg
        viewBox="0 0 560 250"
        className="block w-full touch-none select-none"
        role="img"
        aria-label="Una cinta que sigue al cursor, hecha de triángulos con índices"
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          const p: [number, number] = [((e.clientX - r.left) / r.width) * 560, ((e.clientY - r.top) / r.height) * 250]
          const last = path[path.length - 1]
          if (Math.hypot(p[0] - last[0], p[1] - last[1]) > 18) setPath([...path.slice(1), p])
        }}
      >
        <rect width={560} height={250} fill="#fafaf9" />
        {Array.from({ length: tris }, (_, t) => {
          const ids = index.slice(t * 3, t * 3 + 3)
          return <polygon key={t} points={ids.map((k) => verts[k].join(',')).join(' ')} fill={t % 2 ? 'rgba(62,99,221,0.55)' : 'rgba(62,99,221,0.35)'} stroke="#fff" strokeWidth={1} strokeLinejoin="round" />
        })}
        {verts.map((v, k) => (
          <g key={k}>
            <circle cx={v[0]} cy={v[1]} r={2.5} fill={C.ink} />
            {segs <= 12 && (
              <text x={labels[k][0]} y={labels[k][1] + 3.5} fontSize={10} textAnchor="middle" fill="#52525b" fontFamily="var(--font-mono)">
                {k}
              </text>
            )}
          </g>
        ))}
      </svg>
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 pt-2">
        <div className="min-w-[220px] flex-1">
          <Slider label="tramos" value={segs} min={2} max={30} step={1} format={(v) => `${v}`} onChange={(v) => {
            setSegs(v)
            setPath(initialTrail(v))
          }} />
        </div>
        <span className="font-mono text-[12px] text-zinc-600">
          {verts.length} vértices + {index.length} índices · sin índices: {index.length} vértices
        </span>
      </div>
      <DemoNote>mové el cursor sobre la cinta · cada vértice del medio lo comparten 3 triángulos de dos tramos vecinos</DemoNote>
    </div>
  )
}

export default defineLesson<S>({
  id: 'm02.10',
  module: 'm02',
  slug: 'indices',
  number: '02.10',
  title: 'Índices y element buffers',
  intro: (
    <>
      En una malla, cada vértice lo comparten varios triángulos. Con un <b>index buffer</b> se guarda cada vértice una vez y los triángulos son ternas de números que apuntan a ellos: menos memoria y, con la cache de la GPU, menos trabajo para el vertex shader.
    </>
  ),
  initial,
  Demo,
  Panel,
  steps: [
    { caption: <>Una grilla de 2 × 2 cuadrados: 8 triángulos, 9 puntos distintos. Con <code>drawArrays</code> cada triángulo trae sus 3 vértices: 24 en memoria.</>, state: { ...initial }, duration: 6.5 },
    { caption: <>El vértice 4, el del centro, está repetido 6 veces: lo comparten 6 triángulos.</>, state: { hv: 4 }, duration: 5.5 },
    { caption: <>Con <code>drawElements</code>: 9 vértices únicos y un <b>index buffer</b> de 24 números de 2 bytes. Cada terna es un triángulo.</>, state: { mode: 'elements', hv: -1 }, duration: 6.5 },
    { caption: <>El triángulo 5 son tres índices; las líneas muestran a qué vértice apunta cada uno.</>, state: { sel: 5 }, duration: 5.5 },
    { caption: <>Una grilla de n × n cuadrados tiene <b>(n + 1)²</b> puntos y 2n² triángulos. Con 6 × 6: 49 vértices únicos contra 216 de drawArrays. Cada vértice interior está en 6 triángulos y el ahorro de memoria pasa del 60%.</>, state: { n: 6, sel: 0 }, duration: 7, tween: 3 },
    { caption: <>El vertex shader corre una vez por índice… salvo que la GPU recuerde los vértices ya procesados (<b>post-transform cache</b>): entonces corre casi una vez por vértice único.</>, state: { cache: true }, duration: 7 },
    { caption: <>El orden de los índices es el <b>winding</b>. Al revés, el triángulo mira para atrás y con culling desaparece.</>, state: { n: 2, tri: 3, edit: [1, 4, 5], sel: 3, focus: 'edit' }, duration: 6.5 },
  ],
  comparisons: [
    { id: 'mode', label: 'Dibujar con', options: [{ label: 'drawArrays', state: { mode: 'arrays' } }, { label: 'drawElements', state: { mode: 'elements' } }] },
    { id: 'cache', label: 'Cache', options: [{ label: 'Sin cache', state: { cache: false } }, { label: 'Con cache', state: { cache: true } }] },
  ],
  challenges: [
    {
      id: 'quad',
      goal: <>Un cuadrado con solo 4 vértices: completá los <b>índices del segundo triángulo</b>.</>,
      setup: { n: 1, mode: 'elements', tri: 1, edit: [0, 0, 0], sel: 1, hv: -1 },
      target: { state: { n: 1, mode: 'elements', tri: -1 } },
      score: fixScore,
      solved: (s: S) => fixScore(s) > 0.99,
      readout: (s: S) => <>{fmt(fixScore(s) * 100, 0)}% del hueco cubierto</>,
      hints: ['El primer triángulo es 0, 1, 3. El que falta usa la otra mitad: 0, 3 y 2.', 'El orden importa: tiene que ir en sentido antihorario.'],
      solution: { edit: [0, 3, 2] },
    },
    {
      id: 'winding',
      goal: <>Un triángulo quedó <b>al revés</b> y el culling lo borró. Arreglá el orden de sus índices.</>,
      setup: { n: 2, mode: 'elements', tri: 3, edit: [1, 4, 5], sel: 3, hv: -1 },
      target: { state: { n: 2, mode: 'elements', tri: -1 } },
      score: fixScore,
      solved: (s: S) => fixScore(s) > 0.99,
      readout: (s: S) => <>{fmt(fixScore(s) * 100, 0)}% del hueco cubierto</>,
      hints: ['Los vértices son los correctos: solo el orden está mal.', 'Intercambiá dos índices: 1, 5, 4 (o 4, 1, 5) es antihorario.'],
      solution: { edit: [1, 5, 4] },
    },
    {
      id: 'memory',
      goal: <>¿Cuál es la grilla <b>más chica</b> en la que los índices ahorran al menos el 60% de la memoria?</>,
      setup: { n: 1, mode: 'elements', tri: -1, hv: -1 },
      score: (s: S) => clamp(stats(N(s)).savings / 0.6, 0, 1) - (N(s) > 4 ? 0.1 * (N(s) - 4) : 0),
      solved: (s: S) => N(s) === 4,
      readout: (s: S) => <>{N(s)} × {N(s)}: ahorra {fmt(stats(N(s)).savings * 100, 1)}%</>,
      hints: ['Mirá el porcentaje en "Números" mientras subís la grilla.', '3 × 3 ahorra 57.9%; el siguiente pasa el 60%.'],
      solution: { n: 4 },
    },
  ],
  questions: [
    {
      id: 'count',
      prompt: 'Una grilla de 10 × 10 cuadrados, ¿cuántos vértices únicos tiene?',
      step: 4,
      options: [
        { id: 'ok', label: '121', correct: true, why: '11 columnas por 11 filas de puntos.' },
        { id: '600', label: '600', why: 'Esos son los vértices que guarda drawArrays: 200 triángulos × 3.' },
        { id: '100', label: '100', why: 'Esos son los cuadrados; los puntos son uno más por lado.' },
      ],
    },
    {
      id: 'tri',
      prompt: 'En un index buffer, ¿qué es un triángulo?',
      step: 3,
      options: [
        { id: 'three', label: 'Tres índices seguidos que apuntan a vértices del vertex buffer', correct: true, why: 'Con gl.TRIANGLES, cada terna de índices es un triángulo.' },
        { id: 'pos', label: 'Tres posiciones copiadas', why: 'Eso es drawArrays; con índices no se copia nada.' },
        { id: 'one', label: 'Un índice por triángulo', why: 'Un número no alcanza para saber cuáles son sus tres esquinas.' },
      ],
    },
    {
      id: 'order',
      prompt: 'Si invertís el orden de los tres índices de un triángulo, ¿qué cambia?',
      step: 6,
      options: [
        { id: 'face', label: 'Su cara mira para el otro lado: con culling, desaparece', correct: true, why: 'El winding (horario o antihorario en pantalla) define el frente.' },
        { id: 'none', label: 'Nada: son los mismos vértices', why: 'Mismos vértices, pero otro sentido de giro.' },
        { id: 'color', label: 'Se invierten los colores', why: 'Los atributos siguen con su vértice; lo que cambia es el frente.' },
      ],
    },
  ],
  uses: [
    {
      tag: 'Creative dev',
      title: 'Una estela que sigue al cursor',
      body: (
        <>
          Estelas, líneas gruesas, cintas que flotan: son tiras de quads donde cada par de vértices lo comparten dos tramos. Con un index buffer cada punto se escribe una vez y, al mover la estela, se actualizan solo las posiciones; los índices no cambian nunca.
        </>
      ),
      code: "const geometry = new THREE.BufferGeometry()\ngeometry.setAttribute('position', new THREE.BufferAttribute(p, 3))\ngeometry.setIndex(indices) // [0, 1, 2,  1, 3, 2,  2, 3, 4, ...]",
      Demo: TrailDemo,
    },
    {
      tag: 'Motores 3D',
      title: 'Un cubo tiene 24 vértices, no 8',
      body: (
        <>
          Compartir solo sirve si el vértice es idéntico en <b>todo</b>: posición, normal, UV. En cada esquina de un cubo se juntan 3 caras con normales distintas, así que se guardan 3 copias: <code>BoxGeometry</code> tiene 24 vértices (4 por cara) y 36 índices.
        </>
      ),
      code: 'const box = new THREE.BoxGeometry()\nbox.attributes.position.count // 24\nbox.index.count // 36',
    },
    {
      tag: 'Web',
      title: 'Más de 65 535 vértices: índices Uint32',
      body: (
        <>
          Un índice Uint16 llega hasta 65 535. Un modelo escaneado de 300 000 vértices necesita índices Uint32 (4 bytes cada uno). WebGL2 los acepta siempre y three.js elige el tipo solo cuando le pasás un array común a <code>setIndex</code>.
        </>
      ),
      code: '// índices en un Uint32Array\ngl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, 0)',
    },
  ],
  video: { title: 'Indexed vertices (EBO)', source: 'LearnOpenGL: Hello Triangle, sección Element Buffer Objects (en inglés)', url: 'https://learnopengl.com/Getting-started/Hello-Triangle' },
  links: [{ label: 'WebGL2 Fundamentals: indexed vertices (en inglés)', url: 'https://webgl2fundamentals.org/webgl/lessons/webgl-indexed-vertices.html' }],
})
