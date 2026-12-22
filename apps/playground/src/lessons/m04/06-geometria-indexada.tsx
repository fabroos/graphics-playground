'use client'
import { mat4 } from '@pg/math'
import { MeshStage, meshStateDiff, type Mesh, type MeshDef } from '@/components/viz/mesh'
import { Plot2D, Segment, Dot } from '@/components/viz/plot2d'
import { DemoNote, Eq, PanelSection, Segmented, Slider } from '@/components/viz/controls'
import { fmt } from '@/components/viz/colors'
import { ShaderCode, targetState } from '@/components/viz/shader'
import { mulPoint } from '@/lib/meshes'
import { useState } from 'react'
import { defineLesson, type DemoProps } from '../types'

type Shape = 'cube' | 'cylinder'
/** Qué tienen que compartir dos esquinas de triángulo para fundirse en un solo vértice. */
type Weld = 'none' | 'pos' | 'posN' | 'all'
type S = { shape: Shape; segs: number; weld: Weld; rotY: number; rotX: number; focus: string }
const initial: S = { shape: 'cube', segs: 16, weld: 'none', rotY: 0.6, rotX: 0.45, focus: '' }

const ASPECT = 1.5
const EYE = [0, 0.6, 4]
const PV = mat4.multiply(mat4.create(), mat4.perspective(mat4.create(), (40 * Math.PI) / 180, ASPECT, 0.5, 20), mat4.lookAt(mat4.create(), EYE, [0, 0, 0], [0, 1, 0]))
type V3 = [number, number, number]
const unit = (v: number[]): V3 => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1
  return [v[0] / l, v[1] / l, v[2] / l]
}
const cross = (a: number[], b: number[]): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const sub = (a: number[], b: number[]): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const LIGHT = unit([-0.5, 0.7, 0.6])
export const modelOf = (s: S) => mat4.multiply(mat4.create(), mat4.fromRotationX(mat4.create(), s.rotX), mat4.fromRotationY(mat4.create(), s.rotY))
const rot = (m: ArrayLike<number>, v: ArrayLike<number>) => [m[0] * v[0] + m[4] * v[1] + m[8] * v[2], m[1] * v[0] + m[5] * v[1] + m[9] * v[2], m[2] * v[0] + m[6] * v[1] + m[10] * v[2]]

/* ---------------- Las esquinas de cada triángulo (la "sopa") ---------------- */

/** Una esquina de triángulo con todos sus atributos. */
export type Corner = { p: V3; n: V3; uv: [number, number] }
type Tri = [Corner, Corner, Corner]
/** Ordena las esquinas en sentido antihorario visto desde afuera (según sus normales). */
function orient(t: Tri): Tri {
  const f = cross(sub(t[1].p, t[0].p), sub(t[2].p, t[0].p))
  const n = [0, 1, 2].map((k) => t[0].n[k] + t[1].n[k] + t[2].n[k])
  return dot(f, n) >= 0 ? t : [t[0], t[2], t[1]]
}
const HALF = 0.6
function cubeTris(): Tri[] {
  const faces: [V3, V3][] = [
    [[1, 0, 0], [0, 1, 0]], [[-1, 0, 0], [0, 1, 0]], [[0, 0, 1], [0, 1, 0]], [[0, 0, -1], [0, 1, 0]], [[0, 1, 0], [0, 0, -1]], [[0, -1, 0], [0, 0, 1]],
  ]
  const tris: Tri[] = []
  for (const [n, v] of faces) {
    const u = cross(v, n)
    const at = (a: number, b: number): Corner => ({ p: [0, 1, 2].map((k) => (n[k] + u[k] * a + v[k] * b) * HALF) as V3, n, uv: [(a + 1) / 2, (b + 1) / 2] })
    const A = at(-1, -1), B = at(1, -1), C = at(1, 1), D = at(-1, 1)
    tris.push(orient([A, B, C]), orient([A, C, D]))
  }
  return tris
}
const R = 0.76, H = 1.45
/** Dónde está la costura (u = 0 y u = 1): un poco a la derecha del frente. */
const SEAM = 0.35
/** Escala de la textura: un cuadro mide lo mismo en el costado y en las tapas. */
const UV_SCALE = 1 / (2 * Math.PI * R)
function cylinderTris(n: number): Tri[] {
  const tris: Tri[] = []
  const side = (i: number, top: boolean): Corner => {
    const a = (2 * Math.PI * i) / n + SEAM
    return { p: [R * Math.sin(a), top ? H / 2 : -H / 2, R * Math.cos(a)], n: [Math.sin(a), 0, Math.cos(a)], uv: [i / n, ((top ? H : 0) * UV_SCALE)] }
  }
  for (let i = 0; i < n; i++) {
    const A = side(i, false), B = side(i + 1, false), C = side(i + 1, true), D = side(i, true)
    tris.push(orient([A, B, C]), orient([A, C, D]))
  }
  for (const top of [true, false]) {
    const y = top ? H / 2 : -H / 2
    const nn: V3 = [0, top ? 1 : -1, 0]
    const cap = (x: number, z: number): Corner => ({ p: [x, y, z], n: nn, uv: [0.5 + x * UV_SCALE, 0.5 + z * UV_SCALE] })
    for (let i = 0; i < n; i++) {
      const a0 = (2 * Math.PI * i) / n + SEAM, a1 = (2 * Math.PI * (i + 1)) / n + SEAM
      tris.push(orient([cap(0, 0), cap(R * Math.sin(a0), R * Math.cos(a0)), cap(R * Math.sin(a1), R * Math.cos(a1))]))
    }
  }
  return tris
}
export const SEGS = (s: S) => Math.max(3, Math.round(s.segs))

/* ---------------- Fundir: la clave decide qué es "el mismo vértice" ---------------- */

const r4 = (x: number) => Math.round(x * 1e4)
const posKey = (c: Corner) => c.p.map(r4).join(',')
function keyOf(c: Corner, w: Weld) {
  if (w === 'pos') return posKey(c)
  if (w === 'posN') return `${posKey(c)}|${c.n.map(r4).join(',')}`
  return `${posKey(c)}|${c.n.map(r4).join(',')}|${c.uv.map(r4).join(',')}`
}
export type Welded = { verts: Corner[]; index: number[]; tris: number }
/**
 * Sin índices: cada esquina es un vértice. Con índices: las esquinas con la misma clave se funden en
 * uno. Si la clave no incluye la normal, el vértice fundido se queda con el promedio; si no incluye
 * la uv, con la primera que apareció.
 */
export function weld(tris: Tri[], w: Weld): Welded {
  const corners = tris.flat()
  if (w === 'none') return { verts: corners, index: corners.map((_, i) => i), tris: tris.length }
  const map = new Map<string, number>()
  const verts: Corner[] = [], sums: number[][] = [], index: number[] = []
  for (const c of corners) {
    const k = keyOf(c, w)
    let i = map.get(k)
    if (i === undefined) {
      i = verts.length
      map.set(k, i)
      verts.push({ ...c })
      sums.push([0, 0, 0])
    }
    for (let j = 0; j < 3; j++) sums[i][j] += c.n[j]
    index.push(i)
  }
  if (w === 'pos') verts.forEach((v, i) => (v.n = unit(sums[i])))
  return { verts, index, tris: tris.length }
}

const geoCache = new Map<string, Welded>()
export function geometry(s: Pick<S, 'shape' | 'segs' | 'weld'>) {
  const key = `${s.shape}:${s.shape === 'cube' ? 0 : SEGS(s as S)}:${s.weld}`
  let g = geoCache.get(key)
  if (!g) {
    g = weld(s.shape === 'cube' ? cubeTris() : cylinderTris(SEGS(s as S)), s.weld)
    if (geoCache.size > 60) geoCache.clear()
    geoCache.set(key, g)
  }
  return { ...g, key }
}
/** Bytes por vértice: posición (12) + normal (12) + uv (8). Índices de 2 bytes. */
const STRIDE = 32
export function stats(s: Pick<S, 'shape' | 'segs' | 'weld'>) {
  const g = geometry(s)
  const indices = s.weld === 'none' ? 0 : g.index.length
  return { tris: g.tris, verts: g.verts.length, indices, bytes: g.verts.length * STRIDE + indices * 2 }
}
/** ¿Se ve igual que la sopa? Solo si la clave incluye todo lo que cambia en ese lugar. */
export const looksRight = (s: Pick<S, 'shape' | 'weld'>) => s.weld === 'none' || s.weld === 'all' || (s.shape === 'cube' && s.weld === 'posN')

/* ---------------- Render ---------------- */

const FRAG = `in vec3 vNormal;
in vec2 vUv;
uniform vec3 uLight;
out vec4 outColor;

void main() {
  vec3 n = normalize(vNormal);  //@n
  // cuadros suaves: 3 por unidad de uv
  vec2 w = sin(vUv * 6.2831853 * 3.0);  //@uv
  float c = smoothstep(-0.3, 0.3, w.x * w.y);  //@uv
  vec3 base = mix(vec3(0.95, 0.66, 0.3), vec3(0.3, 0.5, 0.88), c);
  float diff = max(dot(n, uLight), 0.0);  //@n
  outColor = vec4(base * (0.25 + 0.75 * diff), 1.0);
}`
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const meshCache = new Map<string, Mesh>()
export const mesh: MeshDef<S> = {
  aspect: ASPECT,
  background: [0.98, 0.98, 0.97],
  mesh: (s) => {
    const g = geometry(s)
    let m = meshCache.get(g.key)
    if (!m) {
      m = {
        key: g.key,
        attribs: { aPos: { size: 3, data: g.verts.flatMap((v) => v.p) }, aNormal: { size: 3, data: g.verts.flatMap((v) => v.n) }, aUv: { size: 2, data: g.verts.flatMap((v) => v.uv) } },
        index: g.index,
      }
      if (meshCache.size > 60) meshCache.clear()
      meshCache.set(g.key, m)
    }
    return m
  },
  cull: () => true,
  depth: () => true,
  vertex: () => `in vec3 aPos;
in vec3 aNormal;
in vec2 aUv;
uniform mat4 uModel;
uniform mat4 uViewProj;
out vec3 vNormal;
out vec2 vUv;

void main() {
  vNormal = mat3(uModel) * aNormal;
  vUv = aUv;
  gl_Position = uViewProj * uModel * vec4(aPos, 1.0);
}`,
  fragment: () => FRAG,
  uniforms: (s) => ({ uModel: Array.from(modelOf(s)), uViewProj: Array.from(PV), uLight: LIGHT }),
  twinVertex: (s, a) => {
    const M = modelOf(s)
    return { pos: mulPoint(PV, mulPoint(M, a('aPos'))), out: [...rot(M, a('aNormal')), ...a('aUv')] }
  },
  twinFragment: (_s, v) => {
    const n = unit(v)
    const wx = Math.sin(v[3] * 2 * Math.PI * 3), wy = Math.sin(v[4] * 2 * Math.PI * 3)
    const c = smooth(-0.3, 0.3, wx * wy)
    const a = [0.95, 0.66, 0.3], b = [0.3, 0.5, 0.88]
    const diff = Math.max(dot(n, LIGHT), 0)
    return a.map((x, k) => (x + (b[k] - x) * c) * (0.25 + 0.75 * diff))
  },
}

/* ---------------- El punto marcado ---------------- */

const toNdc = (p: number[]): [number, number] => {
  const c = mulPoint(PV, p)
  return [c[0] / c[3], c[1] / c[3]]
}
/** En el cubo, la esquina más cercana a la cámara; en el cilindro, el borde de arriba en la costura. */
export function markPoint(s: S): V3 {
  if (s.shape === 'cylinder') return [R * Math.sin(SEAM), H / 2, R * Math.cos(SEAM)]
  const M = modelOf(s)
  let best: V3 = [HALF, HALF, HALF], bd = Infinity
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
    const p: V3 = [x * HALF, y * HALF, z * HALF]
    const d = Math.hypot(...sub(mulPoint(M, p), EYE))
    if (d < bd) [bd, best] = [d, p]
  }
  return best
}
/** Los vértices guardados en el punto marcado, agrupados si son idénticos. */
export function atMark(s: S) {
  const g = geometry(s)
  const k = posKey({ p: markPoint(s), n: [0, 0, 0], uv: [0, 0] })
  const groups = new Map<string, { v: Corner; count: number }>()
  for (const v of g.verts) {
    if (posKey(v) !== k) continue
    const key = keyOf(v, 'all')
    const e = groups.get(key)
    if (e) e.count++
    else groups.set(key, { v, count: 1 })
  }
  const list = [...groups.values()]
  return { stored: list.reduce((a, e) => a + e.count, 0), distinct: list }
}

function Overlay({ s }: { s: S }) {
  const M = modelOf(s)
  const P = mulPoint(M, markPoint(s)).slice(0, 3)
  const { distinct } = atMark(s)
  const at = toNdc(P)
  const arrows = distinct
    .map((e) => unit(rot(M, e.v.n)))
    .filter((n, i, all) => all.findIndex((m) => dot(m, n) > 0.999) === i)
    .map((n) => toNdc([P[0] + n[0] * 0.45, P[1] + n[1] * 0.45, P[2] + n[2] * 0.45]))
  return (
    <Plot2D view={{ x: [-1, 1], y: [-1, 1] }} width={720} height={480} grid={false} axes={false} transparent ariaLabel="Vértices en el punto marcado">
      {arrows.map((b, i) => (
        <Segment key={i} a={at} b={b} color="#7c3aed" width={2.2} />
      ))}
      {arrows.map((b, i) => (
        <Dot key={`d${i}`} at={b} r={2.6} color="#7c3aed" />
      ))}
      <Dot at={at} r={6} color="#facc15" />
      <Dot at={at} r={3} color="#18181b" />
    </Plot2D>
  )
}

function Demo({ state: s, challenge }: DemoProps<S>) {
  const target = targetState(challenge, initial)
  const st = stats(s)
  const { stored, distinct } = atMark(s)
  return (
    <div className="relative">
      <MeshStage def={mesh} s={s} target={target} overlay={target ? null : <Overlay s={s} />} />
      {!target && (
        <div className="pointer-events-none absolute bottom-3 left-3 space-y-0.5 rounded-xl bg-white/90 px-3 py-1.5 font-mono text-[11.5px] text-zinc-600 ring-1 ring-zinc-200">
          <div>
            {st.tris} triángulos · <b className="text-zinc-900">{st.verts} vértices</b> · {st.indices ? `${st.indices} índices` : 'sin índices'}
          </div>
          <div>
            <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-yellow-400 ring-2 ring-zinc-900" />
            el punto: {stored} guardado{stored === 1 ? '' : 's'} · <b className="text-zinc-900">{distinct.length} distinto{distinct.length === 1 ? '' : 's'}</b>
          </div>
        </div>
      )}
    </div>
  )
}

/* ---------------- Panel ---------------- */

const WELDS: { value: Weld; label: string; long: string }[] = [
  { value: 'none', label: 'Sin índices', long: 'sin índices' },
  { value: 'pos', label: 'Posición', long: 'posición' },
  { value: 'posN', label: '+ normal', long: 'posición + normal' },
  { value: 'all', label: '+ uv', long: 'posición + normal + uv' },
]
const KEY_LINE: Record<Exclude<Weld, 'none'>, string> = {
  pos: 'const key = String(c.pos)',
  posN: 'const key = String([c.pos, c.normal])',
  all: 'const key = String([c.pos, c.normal, c.uv])',
}

function Code({ s }: { s: S }) {
  if (s.weld === 'none')
    return (
      <pre className="overflow-x-auto rounded-xl bg-zinc-50 p-3 font-mono text-[11.5px] leading-[1.65] text-zinc-800 ring-1 ring-inset ring-zinc-200/70">
        <span className="text-zinc-400">{'// sin índices: cada esquina es un vértice\n'}</span>
        {'for (const c of corners) vertices.push(c)\n\n'}
        {'gl.drawArrays(gl.TRIANGLES, 0, vertices.length)'}
      </pre>
    )
  return (
    <pre className="overflow-x-auto rounded-xl bg-zinc-50 p-3 font-mono text-[11.5px] leading-[1.65] text-zinc-800 ring-1 ring-inset ring-zinc-200/70">
      {'const seen = new Map()\nfor (const c of corners) {\n  '}
      <span className="rounded bg-amber-100 px-0.5 text-amber-900">{KEY_LINE[s.weld]}</span>
      {'\n  let i = seen.get(key)\n  if (i === undefined) {\n    i = vertices.length\n    vertices.push(c)\n    seen.set(key, i)\n  }\n  indices.push(i)\n}\n\n'}
      {'gl.drawElements(gl.TRIANGLES, indices.length,\n  gl.UNSIGNED_SHORT, 0)'}
    </pre>
  )
}

const f2 = (v: readonly number[]) => v.map((x) => fmt(Math.abs(x) < 5e-4 ? 0 : x, 2)).join(', ')

function Panel({ state: s, set }: DemoProps<S>) {
  const { distinct } = atMark(s)
  return (
    <div className="space-y-4">
      <PanelSection title="Qué es un vértice">
        <Eq className="text-[12px]">vértice = (posición, normal, uv)</Eq>
        <p className="text-[12.5px] leading-5 text-zinc-500">Dos esquinas de triángulo son el mismo vértice solo si coinciden en lo que dice la clave.</p>
        <Segmented value={s.weld} onChange={(weld) => set({ weld, focus: weld === 'none' ? '' : 'key' })} size="sm" options={WELDS.map(({ value, label }) => ({ value, label }))} />
      </PanelSection>
      <PanelSection title="El código">
        <Code s={s} />
      </PanelSection>
      <PanelSection title="En el punto marcado">
        <table className="w-full font-mono text-[11.5px] tabular-nums">
          <thead>
            <tr className="text-left text-[11px] text-zinc-400">
              <th className="pb-1 font-normal">veces</th>
              <th className="pb-1 font-normal">normal</th>
              <th className="pb-1 font-normal">uv</th>
            </tr>
          </thead>
          <tbody className="text-zinc-700">
            {distinct.map((e, i) => (
              <tr key={i}>
                <td className="py-0.5">×{e.count}</td>
                <td className="py-0.5 text-violet-700">({f2(e.v.n)})</td>
                <td className="py-0.5">({f2(e.v.uv)})</td>
              </tr>
            ))}
          </tbody>
        </table>
      </PanelSection>
      <PanelSection title="Memoria (32 bytes por vértice, 2 por índice)">
        <table className="w-full font-mono text-[11.5px] tabular-nums">
          <thead>
            <tr className="text-left text-[11px] text-zinc-400">
              <th className="pb-1 font-normal">clave</th>
              <th className="pb-1 font-normal">vértices</th>
              <th className="pb-1 font-normal">bytes</th>
              <th className="pb-1 font-normal" />
            </tr>
          </thead>
          <tbody>
            {WELDS.map((w) => {
              const st = stats({ ...s, weld: w.value })
              const ok = looksRight({ shape: s.shape, weld: w.value })
              return (
                <tr key={w.value} className={w.value === s.weld ? 'bg-amber-50 text-zinc-900' : 'text-zinc-600'}>
                  <td className="py-0.5 pl-1 font-sans text-[12px]">{w.long}</td>
                  <td>{st.verts}</td>
                  <td>{st.bytes.toLocaleString('es-AR')}</td>
                  <td className={`font-sans text-[11.5px] ${ok ? 'text-emerald-700' : 'text-red-600'}`}>{ok ? 'bien' : 'roto'}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </PanelSection>
      <PanelSection title="Fragment shader">
        <ShaderCode body={FRAG} focus={s.focus} uniforms={{}} />
      </PanelSection>
      <PanelSection title="Malla">
        <Segmented value={s.shape} onChange={(shape) => set({ shape })} size="sm" options={[{ value: 'cube', label: 'Cubo' }, { value: 'cylinder', label: 'Cilindro' }]} />
        {s.shape === 'cylinder' && <Slider label="Lados" value={s.segs} min={6} max={40} step={1} format={(v) => `${Math.round(v)}`} onChange={(segs) => set({ segs })} />}
        <Slider label="Girar (y)" value={s.rotY} min={-3.14} max={3.14} step={0.01} onChange={(rotY) => set({ rotY })} />
        <Slider label="Inclinar (x)" value={s.rotX} min={-1.57} max={1.57} step={0.01} onChange={(rotX) => set({ rotX })} />
      </PanelSection>
    </div>
  )
}

/* ---------------- Desafíos ---------------- */

const diffTo = (t: Partial<S>) => (s: S) => meshStateDiff(mesh, s, { ...initial, ...t })
const CUBE: Partial<S> = { shape: 'cube', weld: 'all', rotY: 0.6, rotX: 0.45 }
const CUBE_MIN = stats({ shape: 'cube', segs: 16, weld: 'posN' }).bytes
const CYL: Partial<S> = { shape: 'cylinder', segs: 16, weld: 'all', rotY: 0, rotX: 0.35 }
const COUNT_GOAL = 100
const cylVerts = (s: S) => stats({ ...s, shape: 'cylinder', weld: 'all' }).verts
const LAST_U = 1 - 1 / 16

/* ---------------- ¿Dónde se usa? ---------------- */

const kb = (b: number) => (b >= 1048576 ? `${fmt(b / 1048576, 1)} MB` : `${fmt(b / 1024, 0)} KB`)
const int = (n: number) => n.toLocaleString('es-AR')
/** Un plano de n × n cuadrados (terreno, fondo ondulado): 32 bytes por vértice. */
function gridStats(n: number) {
  const tris = 2 * n * n
  const soup = 6 * n * n
  const verts = (n + 1) * (n + 1)
  const big = verts > 65535
  return { tris, soup, verts, big, soupBytes: soup * STRIDE, idxBytes: verts * STRIDE + soup * (big ? 4 : 2) }
}

function TerrainMemory() {
  const [k, setK] = useState(7)
  const n = 2 ** k
  const g = gridStats(n)
  const BW = 290
  const bar = (b: number) => Math.max(2, (b / g.soupBytes) * BW)
  const lines = Math.min(n, 16)
  return (
    <div>
      <svg viewBox="0 0 560 210" className="block w-full select-none" role="img" aria-label="Memoria de un plano con y sin índices">
        <rect width={560} height={210} fill="#fff" />
        <g transform="translate(24 26)">
          <rect width={150} height={150} fill="#f4f4f5" stroke="#a1a1aa" />
          {Array.from({ length: lines - 1 }, (_, i) => {
            const p = ((i + 1) / lines) * 150
            return (
              <g key={i} stroke="#a1a1aa" strokeWidth={0.75}>
                <line x1={p} x2={p} y1={0} y2={150} />
                <line y1={p} y2={p} x1={0} x2={150} />
              </g>
            )
          })}
          {Array.from({ length: 2 * lines - 1 }, (_, i) => {
            // diagonales de cada cuadrado: y = x + c (en celdas), recortadas al plano
            const c = i - (lines - 1), u = 150 / lines
            const x0 = Math.max(0, -c), x1 = Math.min(lines, lines - c)
            return <line key={`d${i}`} x1={x0 * u} y1={150 - (x0 + c) * u} x2={x1 * u} y2={150 - (x1 + c) * u} stroke="#a1a1aa" strokeWidth={0.75} />
          })}
          <text x={75} y={170} fontSize={11.5} textAnchor="middle" className="font-mono" fill="#52525b">
            {n} × {n}
          </text>
        </g>
        <g transform="translate(200 34)" className="font-mono" fontSize={11.5}>
          <text y={0} fill="#52525b">sin índices · {int(g.soup)} vértices</text>
          <rect y={8} width={bar(g.soupBytes)} height={18} rx={4} fill={C_SOUP} />
          <text x={bar(g.soupBytes) + 6} y={21} fill="#18181b" fontWeight={600}>{kb(g.soupBytes)}</text>
          <text y={62} fill="#52525b">con índices · {int(g.verts)} vértices + {int(g.soup)} índices</text>
          <rect y={70} width={bar(g.idxBytes)} height={18} rx={4} fill={C_IDX} />
          <text x={bar(g.idxBytes) + 6} y={83} fill="#18181b" fontWeight={600}>{kb(g.idxBytes)}</text>
          <text y={122} fill={g.big ? '#b45309' : '#52525b'}>
            índices en {g.big ? 'Uint32Array (4 bytes): más de 65 535 vértices' : 'Uint16Array (2 bytes)'}
          </text>
          <text y={144} fill="#18181b">
            con índices ocupa {fmt(g.soupBytes / g.idxBytes, 1)}× menos
          </text>
        </g>
      </svg>
      <div className="px-4">
        <Slider label="Resolución del plano" value={k} min={2} max={9} step={1} format={(v) => `${2 ** v} × ${2 ** v} cuadrados`} onChange={setK} />
      </div>
      <DemoNote>mové la resolución · {int(g.tris)} triángulos · 32 bytes por vértice (posición, normal, uv)</DemoNote>
    </div>
  )
}
const C_SOUP = '#e5484d', C_IDX = '#2f9e6b'

export default defineLesson<S>({
  id: 'm04.06',
  module: 'm04',
  slug: 'geometria-indexada',
  number: '04.06',
  title: 'Geometría indexada y no indexada',
  intro: (
    <>
      Con índices, los triángulos comparten vértices. Pero un vértice no es solo un punto: es la <b>tupla entera</b> (posición, normal, uv). Si cambia cualquiera de esas cosas, es otro vértice.
    </>
  ),
  initial,
  Demo,
  Panel,
  steps: [
    { caption: <>Un cubo <b>sin índices</b>: cada uno de sus 12 triángulos trae sus 3 vértices, 36 en total. La esquina marcada está guardada varias veces.</>, state: { ...initial }, duration: 6 },
    { caption: <>Fundir todo lo que está en la misma <b>posición</b>: quedan 8 vértices. Pero la esquina tiene ahora <b>una sola normal</b> (el promedio de las 3 caras) y una sola uv: la luz se mancha y la textura se estira.</>, state: { weld: 'pos', focus: 'key' }, duration: 7 },
    { caption: <>La clave tiene que incluir la <b>normal</b>: en cada esquina quedan 3 vértices distintos, 24 en total. El cubo vuelve a verse bien, con índices y un tercio menos de vértices.</>, state: { weld: 'posN' }, duration: 6.5 },
    { caption: <>Un cilindro con costados suaves. Con posición + normal se ve casi bien… salvo una franja: la <b>costura</b> de la textura, donde u vuelve a empezar.</>, state: { shape: 'cylinder', segs: 16, rotY: 0, rotX: 0.35 }, duration: 6.5, tween: 1 },
    { caption: <>En la costura hay dos esquinas con la misma posición y la misma normal, pero una tiene u = 0 y la otra u = 1. Fundidas, la última franja va de u = {fmt(LAST_U, 2)} a u = 0: recorre la textura entera, al revés, apretada.</>, state: { focus: 'uv' }, duration: 7.5 },
    { caption: <>Con la uv en la clave, la costura queda <b>partida</b>: dos vértices en el mismo lugar. Esa es la regla: si cambia cualquier atributo, es otro vértice.</>, state: { weld: 'all', focus: 'key' }, duration: 6.5 },
    { caption: <>Fundiendo solo por posición, además, el borde de la tapa se funde con el costado: la normal queda inclinada y el borde se ve redondeado.</>, state: { weld: 'pos', focus: 'n' }, duration: 6.5 },
    { caption: <>Sin índices todo se ve bien, pero cada vértice se guarda (y se procesa) una vez por triángulo. Compará los bytes en la tabla de memoria: con la clave completa solo se duplican la costura y el borde de la tapa, y cada vértice del costado lo comparten 3 triángulos (en una malla suave típica, hasta 6).</>, state: { weld: 'none', focus: '' }, duration: 6.5 },
  ],
  comparisons: [
    { id: 'weld', label: 'Clave', options: WELDS.map((w) => ({ label: w.label, state: { weld: w.value } })) },
    { id: 'shape', label: 'Malla', options: [{ label: 'Cubo', state: { shape: 'cube' as Shape } }, { label: 'Cilindro', state: { shape: 'cylinder' as Shape } }] },
  ],
  challenges: [
    {
      id: 'cube',
      goal: <>El cubo se ve manchado. Hacé que se vea como el objetivo <b>usando la menor memoria posible</b>.</>,
      setup: { ...initial, ...CUBE, weld: 'pos' },
      target: { state: CUBE },
      score: (s) => {
        const d = diffTo(CUBE)(s), d0 = diffTo(CUBE)({ ...initial, ...CUBE, weld: 'pos' })
        if (d > 0.005) return 0.7 * Math.max(0, 1 - d / d0)
        return stats(s).bytes <= CUBE_MIN ? 1 : 0.7
      },
      solved: (s) => diffTo(CUBE)(s) < 0.005 && stats(s).bytes <= CUBE_MIN,
      readout: (s) => <>{fmt((1 - diffTo(CUBE)(s)) * 100, 1)}% de los píxeles iguales · {stats(s).bytes.toLocaleString('es-AR')} bytes</>,
      hints: ['Mirá la tabla de memoria: cuáles se ven bien y cuánto ocupan.', 'Sin índices se ve bien, pero ocupa más.', 'En el cubo, las caras ya tienen uv propias: alcanza con posición + normal.'],
      solution: { weld: 'posN' },
    },
    {
      id: 'seam',
      goal: <>Arreglá la franja rara del cilindro <b>sin dejar de usar índices</b>.</>,
      setup: { ...initial, ...CYL, weld: 'posN' },
      target: { state: CYL },
      score: (s) => Math.max(0, 1 - diffTo(CYL)(s) / diffTo(CYL)({ ...initial, ...CYL, weld: 'posN' })),
      solved: (s) => s.weld !== 'none' && diffTo(CYL)(s) < 0.005,
      readout: (s) => <>{fmt((1 - diffTo(CYL)(s)) * 100, 1)}% de los píxeles iguales{s.weld === 'none' ? ' · ¡sin índices!' : ''}</>,
      hints: ['La franja está en la costura de la textura.', 'Las dos esquinas de la costura difieren en una sola cosa.', 'Agregá la uv a la clave.'],
      solution: { weld: 'all' },
    },
    {
      id: 'count',
      goal: <>Con la clave completa (posición + normal + uv), elegí cuántos lados tiene que tener el cilindro para ocupar <b>exactamente {COUNT_GOAL} vértices</b>.</>,
      setup: { ...initial, ...CYL, segs: 12 },
      score: (s) => (s.shape !== 'cylinder' || s.weld !== 'all' ? 0 : Math.max(0, 1 - Math.abs(cylVerts(s) - COUNT_GOAL) / Math.abs(cylVerts({ ...initial, segs: 12 }) - COUNT_GOAL))),
      solved: (s) => s.shape === 'cylinder' && s.weld === 'all' && cylVerts(s) === COUNT_GOAL,
      readout: (s) => <>{SEGS(s)} lados → {cylVerts(s)} vértices</>,
      hints: ['Contá por partes: el costado y cada tapa.', 'El costado tiene n + 1 columnas de 2 vértices (la costura se repite). Cada tapa: el centro y n en el borde.', '(n + 1)·2 + 2·(n + 1) = 4n + 4 = 100.'],
      solution: { segs: 24 },
    },
  ],
  questions: [
    {
      id: 'same',
      prompt: '¿Cuándo dos esquinas de triángulos pueden ser el mismo vértice en el index buffer?',
      step: 5,
      options: [
        { id: 'all', label: 'Cuando coinciden en todos sus atributos', correct: true, why: 'El vertex shader recibe la tupla entera: si cambia la normal o la uv, el resultado es otro.' },
        { id: 'pos', label: 'Cuando están en la misma posición', why: 'Así se pierden las normales de los bordes duros y las costuras de uv.' },
        { id: 'tri', label: 'Cuando pertenecen al mismo triángulo', why: 'Las esquinas de un mismo triángulo son siempre tres vértices distintos.' },
      ],
    },
    {
      id: 'cube24',
      prompt: '¿Cuántos vértices tiene un cubo bien hecho con índices (normales de cara)?',
      step: 2,
      options: [
        { id: '24', label: '24', correct: true, why: '8 esquinas × 3 caras con normales distintas.' },
        { id: '8', label: '8', why: 'Con 8, cada esquina tiene una sola normal: las caras se ven curvas.' },
        { id: '36', label: '36', why: 'Eso es sin índices: 12 triángulos × 3.' },
        { id: '12', label: '12', why: '12 son los triángulos.' },
      ],
    },
    {
      id: 'seam',
      prompt: 'En un cilindro, ¿qué pasa si se funden los vértices de la costura de uv?',
      step: 4,
      options: [
        { id: 'stripe', label: 'La última franja recorre toda la textura al revés', correct: true, why: 'Sus vértices pasan a tener u ≈ 1 y u = 0: se interpola todo el rango en una franja.' },
        { id: 'hole', label: 'Aparece un agujero', why: 'La geometría sigue cerrada: lo que se rompe es la uv.' },
        { id: 'light', label: 'Se ve una arista de luz', why: 'La normal es la misma a los dos lados; la luz no cambia.' },
      ],
    },
    {
      id: 'why',
      prompt: 'Si hay que duplicar vértices en los bordes, ¿para qué sirven los índices?',
      step: 7,
      options: [
        { id: 'share', label: 'Para compartir los que sí son idénticos, que en mallas suaves son la mayoría', correct: true, why: 'Solo se duplican bordes duros y costuras; el resto se comparte entre 4 a 6 triángulos.' },
        { id: 'order', label: 'Para dibujar los triángulos en otro orden', why: 'Pueden reordenar, pero el punto es no repetir vértices.' },
        { id: 'nothing', label: 'Para nada: sin índices es igual', why: 'Sin índices se guarda y se procesa cada vértice una vez por triángulo.' },
      ],
    },
  ],
  uses: [
    {
      tag: 'Web',
      title: 'Cuánto pesa un terreno',
      body: <>Un plano de 256 × 256 para un terreno o un fondo que ondula: sin índices, cada vértice interior se repite 6 veces. Con índices se guarda una vez, y la GPU puede reusar lo que el vertex shader ya calculó para ese índice.</>,
      Demo: TerrainMemory,
    },
    {
      tag: 'Motores 3D',
      title: 'Blender dice 8 vértices, three.js dice 24',
      body: <>Al exportar a glTF, cada esquina con normales distintas (un borde duro) o con dos uv (una costura) se parte en varios vértices. Por eso el conteo en el motor casi siempre es más alto que en el programa de modelado.</>,
      code: 'mesh.geometry.attributes.position.count // 24, no 8\nmesh.geometry.index.count               // 36',
    },
    {
      tag: 'Web',
      title: 'mergeVertices funde solo lo idéntico',
      body: <>Un STL llega sin índices y con una normal por cara. <code>mergeVertices</code> usa la tupla entera como clave: con esas normales no funde nada en los bordes. Se borra la normal, se funde por posición y se recalcula: queda suave. (Está en <code>three/addons/utils/BufferGeometryUtils.js</code>.)</>,
      code: "geometry.deleteAttribute('normal')\ngeometry = mergeVertices(geometry)\ngeometry.computeVertexNormals()",
    },
  ],
  video: { title: 'Tutorial 9: VBO Indexing', source: 'opengl-tutorial.org (artículo en inglés)', url: 'https://www.opengl-tutorial.org/intermediate-tutorials/tutorial-9-vbo-indexing/' },
  links: [{ label: 'WebGL2 Fundamentals — vértices indexados (en inglés)', url: 'https://webgl2fundamentals.org/webgl/lessons/webgl-indexed-vertices.html' }],
})
