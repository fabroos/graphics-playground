'use client'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import * as THREE from 'three'
import { Dot, Handle, Plot2D, Polygon, Segment, Text, usePlot } from '@/components/viz/plot2d'
import { DemoNote, PanelSection, Segmented, Slider, Toggle } from '@/components/viz/controls'
import { fmt } from '@/components/viz/colors'
import { defineLesson, type DemoProps } from '../types'

type Tool = 'vertex' | 'tri'
type Shading = 'smooth' | 'flat'
type Outline = '' | 'rect' | 'hex' | 'arrow'
/**
 * verts: x, y, z de cada vértice (z es la altura). tris: índices de a 3. pending: los vértices ya
 * elegidos del triángulo que se está armando. sel: el vértice seleccionado (−1: ninguno).
 */
type S = { verts: number[]; tris: number[]; pending: number[]; tool: Tool; sel: number; cull: boolean; shading: Shading; az: number; el: number; outline: Outline; focus: string }

const MAX_VERTS = 24
const EW = 360, EH = 288
const VIEW = { x: [-1.25, 1.25] as [number, number], y: [-1, 1] as [number, number] }
const SNAP = 0.05
const snap = (v: number) => Math.round(v / SNAP) * SNAP
const r2 = (v: number) => Math.round(v * 100) / 100

const SQUARE = [-0.6, -0.6, 0, 0.6, -0.6, 0, 0.6, 0.6, 0, -0.6, 0.6, 0]
const PYRAMID = [...SQUARE, 0, 0, 0.6]
const FAN = [0, 1, 4, 1, 2, 4, 2, 3, 4, 3, 0, 4]
const initial: S = { verts: PYRAMID, tris: FAN, pending: [], tool: 'vertex', sel: 4, cull: true, shading: 'smooth', az: 0.45, el: 0.75, outline: '', focus: '' }

/* ---------------- Cuentas ---------------- */

const nv = (s: S) => Math.floor(s.verts.length / 3)
const v2 = (s: S, k: number): [number, number] => [s.verts[k * 3], s.verts[k * 3 + 1]]
/** Triángulos completos (los índices fuera de rango se ignoran). */
export const triList = (s: S) => {
  const out: [number, number, number][] = []
  for (let t = 0; t + 2 < s.tris.length; t += 3) {
    const tri: [number, number, number] = [s.tris[t], s.tris[t + 1], s.tris[t + 2]]
    if (tri.every((k) => k < nv(s))) out.push(tri)
  }
  return out
}
/** Área con signo en el plano (visto desde arriba): positiva si es antihorario, o sea, de frente. */
export const signedArea = (s: S, [a, b, c]: number[]) => {
  const A = v2(s, a), B = v2(s, b), C = v2(s, c)
  return ((B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0])) / 2
}
const inTri = (p: [number, number], A: number[], B: number[], C: number[]) => {
  const e = (a: number[], b: number[]) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])
  return e(A, B) >= 0 && e(B, C) >= 0 && e(C, A) >= 0
}
const inPoly = (p: [number, number], poly: number[][]) => {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j]
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

/* ---------------- Contornos de los desafíos ---------------- */

const RECT_V = [-0.7, -0.45, 0, 0.7, -0.45, 0, 0.7, 0.45, 0, -0.7, 0.45, 0]
const HEX_V = Array.from({ length: 6 }, (_, i) => {
  const a = (i * Math.PI) / 3
  return [r2(0.72 * Math.cos(a)), r2(0.72 * Math.sin(a)), 0]
}).flat()
const ARROW_V = [-0.8, -0.2, 0, 0.2, -0.2, 0, 0.2, 0.2, 0, -0.8, 0.2, 0, 0.2, -0.5, 0, 0.8, 0, 0, 0.2, 0.5, 0]
const ARROW_TRIS = [0, 1, 2, 0, 2, 3, 4, 5, 6]
const pts = (flat: number[]) => Array.from({ length: flat.length / 3 }, (_, i) => [flat[i * 3], flat[i * 3 + 1]])
const OUTLINES: Record<Exclude<Outline, ''>, number[][]> = {
  rect: pts(RECT_V),
  hex: pts(HEX_V),
  arrow: [[-0.8, -0.2], [0.2, -0.2], [0.2, -0.5], [0.8, 0], [0.2, 0.5], [0.2, 0.2], [-0.8, 0.2]],
}
/** Muestras en una grilla un poco corrida (para no caer justo sobre los bordes). */
const SAMPLES: [number, number][] = (() => {
  const out: [number, number][] = []
  for (let j = 0; j < 90; j++) for (let i = 0; i < 110; i++) out.push([-1.1 + (i + 0.37) * 0.02, -0.9 + (j + 0.41) * 0.02])
  return out
})()
/** Intersección sobre unión entre lo que cubren los triángulos de frente y el contorno. */
export function iou(s: S, outline: Exclude<Outline, ''>) {
  const poly = OUTLINES[outline]
  const front = triList(s).filter((t) => signedArea(s, t) > 1e-6).map((t) => t.map((k) => v2(s, k)))
  let inter = 0, union = 0
  for (const p of SAMPLES) {
    const a = inPoly(p, poly), b = front.some(([A, B, C]) => inTri(p, A, B, C))
    if (a && b) inter++
    if (a || b) union++
  }
  return union ? inter / union : 0
}

/* ---------------- Vista 3D con three.js ---------------- */

function buildGeometry(s: S) {
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(s.verts), 3))
  geo.setIndex(triList(s).flat())
  if (s.shading === 'flat') {
    const flat = geo.toNonIndexed()
    geo.dispose()
    flat.computeVertexNormals()
    return flat
  }
  geo.computeVertexNormals()
  return geo
}

type Ctx3 = { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; front: THREE.Mesh; back: THREE.Mesh; wire: THREE.LineSegments }

function Preview({ s }: { s: S }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const ctx = useRef<Ctx3 | null>(null)
  const sRef = useRef(s)
  sRef.current = s

  const draw = () => {
    const c = ctx.current
    if (!c) return
    const st = sRef.current
    const geo = buildGeometry(st)
    const old = c.front.geometry
    c.front.geometry = geo
    c.back.geometry = geo
    old.dispose()
    c.back.visible = !st.cull
    c.wire.geometry.dispose()
    c.wire.geometry = new THREE.WireframeGeometry(geo)
    const d = 3.3
    c.camera.position.set(d * Math.cos(st.el) * Math.sin(st.az), -d * Math.cos(st.el) * Math.cos(st.az), d * Math.sin(st.el))
    c.camera.lookAt(0, 0, 0.1)
    c.renderer.render(c.scene, c.camera)
  }

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true })
    renderer.setClearColor(0x000000, 0)
    const camera = new THREE.PerspectiveCamera(38, EW / EH, 0.1, 20)
    camera.up.set(0, 0, 1)
    const scene = new THREE.Scene()
    scene.add(new THREE.AmbientLight(0xffffff, 0.9))
    const sun = new THREE.DirectionalLight(0xffffff, 2.2)
    sun.position.set(-1.2, -0.8, 2.2)
    scene.add(sun)
    const grid = new THREE.GridHelper(2.5, 10, 0xc4c4cc, 0xe4e4e7)
    grid.rotation.x = Math.PI / 2
    grid.position.z = -0.001
    scene.add(grid)
    const empty = new THREE.BufferGeometry()
    const front = new THREE.Mesh(empty, new THREE.MeshLambertMaterial({ color: 0x5b8def, side: THREE.FrontSide }))
    const back = new THREE.Mesh(empty, new THREE.MeshLambertMaterial({ color: 0xe0614f, side: THREE.BackSide }))
    const wire = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x18181b, transparent: true, opacity: 0.35 }))
    scene.add(front, back, wire)
    ctx.current = { renderer, scene, camera, front, back, wire }
    const resize = () => {
      const w = canvas.clientWidth || EW
      renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1))
      renderer.setSize(w, (w * EH) / EW, false)
      draw()
    }
    const ro = new ResizeObserver(resize)
    ro.observe(canvas)
    resize()
    return () => {
      ro.disconnect()
      front.geometry.dispose()
      wire.geometry.dispose()
      ;(front.material as THREE.Material).dispose()
      ;(back.material as THREE.Material).dispose()
      ;(wire.material as THREE.Material).dispose()
      grid.geometry.dispose()
      renderer.dispose()
      ctx.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(draw, [s])

  return <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" aria-label="La geometría en 3D, con three.js" />
}

/* ---------------- Editor 2D ---------------- */

function Pin({ at, label, color, ring, z, onDown, onDrag }: { at: [number, number]; label: string; color: string; ring?: boolean; z: number; onDown: () => boolean; onDrag: (p: [number, number]) => void }) {
  const { sx, sy, toWorld } = usePlot()
  const dragging = useRef(false)
  return (
    <g>
      {ring && <circle cx={sx(at[0])} cy={sy(at[1])} r={12} fill="none" stroke="#d97706" strokeWidth={2.5} pointerEvents="none" />}
      <circle
        cx={sx(at[0])}
        cy={sy(at[1])}
        r={7}
        fill={color}
        stroke="#fff"
        strokeWidth={2}
        style={{ cursor: 'pointer', touchAction: 'none' }}
        onPointerDown={(e) => {
          e.stopPropagation()
          if (onDown()) {
            dragging.current = true
            ;(e.target as Element).setPointerCapture(e.pointerId)
          }
        }}
        onPointerMove={(e) => dragging.current && onDrag(toWorld(e.clientX, e.clientY))}
        onPointerUp={() => (dragging.current = false)}
      />
      <text x={sx(at[0]) + 10} y={sy(at[1]) - 9} fontSize={11.5} fontFamily="var(--font-mono)" fontWeight={700} fill="#18181b" pointerEvents="none">
        {label}
        {Math.abs(z) > 1e-3 && <tspan fill="#7c3aed" fontWeight={500}>{` z ${fmt(z, 2)}`}</tspan>}
      </text>
    </g>
  )
}

function Editor({ s, set }: { s: S; set: DemoProps<S>['set'] }) {
  const tris = triList(s)
  const addVertex = (p: [number, number]) => {
    if (s.tool !== 'vertex' || nv(s) >= MAX_VERTS) return
    set({ verts: [...s.verts, r2(snap(p[0])), r2(snap(p[1])), 0], sel: nv(s), focus: 'pos' })
  }
  const tap = (k: number) => {
    if (s.tool === 'vertex') {
      set({ sel: k })
      return true
    }
    if (s.pending.includes(k)) {
      set({ pending: s.pending.filter((j) => j !== k) })
      return false
    }
    const pending = [...s.pending, k]
    if (pending.length === 3) set({ tris: [...s.tris, ...pending], pending: [], focus: 'idx' })
    else set({ pending })
    return false
  }
  const drag = (k: number) => (p: [number, number]) => {
    const verts = [...s.verts]
    verts[k * 3] = r2(Math.max(VIEW.x[0], Math.min(VIEW.x[1], snap(p[0]))))
    verts[k * 3 + 1] = r2(Math.max(VIEW.y[0], Math.min(VIEW.y[1], snap(p[1]))))
    set({ verts, focus: 'pos' })
  }
  return (
    <Plot2D view={VIEW} width={EW} height={EH} grid={0.25} axes={false} ticks={false} onBackgroundPointer={addVertex} ariaLabel="Editor de vértices y triángulos">
      {s.outline && (
        <g pointerEvents="none">
          <Polygon points={OUTLINES[s.outline]} stroke="#d97706" width={1.8} dashed />
        </g>
      )}
      {tris.map((t, i) => {
        const a = signedArea(s, t)
        const P = t.map((k) => v2(s, k))
        const c: [number, number] = [(P[0][0] + P[1][0] + P[2][0]) / 3, (P[0][1] + P[1][1] + P[2][1]) / 3]
        const color = a > 1e-6 ? '#3b82f6' : a < -1e-6 ? '#ef4444' : '#a1a1aa'
        return (
          <g key={i} pointerEvents="none">
            <Polygon points={P} fill={color} stroke={color} width={1.4} opacity={a < 0 && s.cull ? 0.12 : 0.28} dashed={a < 0} />
            <Text at={c} size={10.5} color={color} anchor="middle" dy={4}>{`t${i}`}</Text>
          </g>
        )
      })}
      {s.pending.length > 1 && <Segment a={v2(s, s.pending[0])} b={v2(s, s.pending[1])} color="#d97706" width={1.6} dashed />}
      {Array.from({ length: nv(s) }, (_, k) => (
        <Pin key={k} at={v2(s, k)} z={s.verts[k * 3 + 2]} label={String(k)} color={k === s.sel && s.tool === 'vertex' ? '#d97706' : '#18181b'} ring={s.pending.includes(k)} onDown={() => tap(k)} onDrag={drag(k)} />
      ))}
    </Plot2D>
  )
}

function Demo({ state: s, set }: DemoProps<S>) {
  const tris = triList(s)
  const front = tris.filter((t) => signedArea(s, t) > 1e-6).length
  const back = tris.filter((t) => signedArea(s, t) < -1e-6).length
  return (
    <div>
      <div className="grid grid-cols-2 gap-px bg-zinc-200">
        <div className="relative bg-white">
          <Editor s={s} set={set} />
          <div className="pointer-events-none absolute left-2 top-2 rounded-md bg-white/90 px-2 py-0.5 text-[11px] text-zinc-500 ring-1 ring-zinc-200">
            {s.tool === 'vertex' ? 'tocá para poner un vértice · arrastrá para moverlo' : `tocá 3 vértices en orden${s.pending.length ? ` · ${s.pending.join(', ')}…` : ''}`}
          </div>
        </div>
        <div className="relative bg-[#fafaf9]" style={{ aspectRatio: `${EW} / ${EH}` }}>
          <Preview s={s} />
          <div className="pointer-events-none absolute left-2 top-2 rounded-md bg-white/90 px-2 py-0.5 text-[11px] text-zinc-500 ring-1 ring-zinc-200">three.js</div>
        </div>
      </div>
      <div className="flex flex-wrap gap-x-5 gap-y-1 border-t border-zinc-200 bg-white px-4 py-2 font-mono text-[12px] text-zinc-600">
        <span>
          <b className="text-zinc-900">{nv(s)}</b> {nv(s) === 1 ? 'vértice' : 'vértices'}
        </span>
        <span>
          <b className="text-zinc-900">{tris.length}</b> {tris.length === 1 ? 'triángulo' : 'triángulos'} (<span className="text-blue-600">{front} de frente</span>
          {back > 0 && <span className="text-red-600"> · {back} de espaldas</span>})
        </span>
        <span>
          {nv(s) * 12 + tris.length * 3 * 2} bytes ({nv(s) * 12} + {tris.length * 6})
        </span>
      </div>
    </div>
  )
}

/* ---------------- Panel ---------------- */

const pre = 'max-h-[300px] overflow-auto rounded-xl bg-zinc-50 p-3 font-mono text-[11px] leading-[1.6] text-zinc-800 ring-1 ring-inset ring-zinc-200/70'
function L({ on, children }: { on: boolean; children: ReactNode }) {
  return <span className={on ? 'rounded bg-amber-100 text-amber-950' : ''}>{children}</span>
}

function Code({ s }: { s: S }) {
  const tris = triList(s)
  return (
    <pre className={pre}>
      <L on={s.focus === 'pos'}>
        {'const positions = new Float32Array([\n'}
        {Array.from({ length: nv(s) }, (_, k) => `  ${s.verts.slice(k * 3, k * 3 + 3).map((v) => fmt(v, 2).replace('−', '-').padStart(5)).join(', ')},  // ${k}\n`).join('')}
        {'])'}
      </L>
      {'\n'}
      <L on={s.focus === 'idx'}>
        {tris.length <= 2
          ? `const indices = [${tris.map((t) => t.join(', ')).join(',  ')}]`
          : `const indices = [\n${Array.from({ length: Math.ceil(tris.length / 3) }, (_, r) => `  ${tris.slice(r * 3, r * 3 + 3).map((t) => t.join(', ')).join(',  ')},\n`).join('')}]`}
      </L>
      {'\n\nconst geo = new THREE.BufferGeometry()\ngeo.setAttribute(\'position\',\n  new THREE.BufferAttribute(positions, 3))\n'}
      <L on={s.focus === 'idx'}>{'geo.setIndex(indices)'}</L>
      {'\n'}
      <L on={s.focus === 'n'}>{s.shading === 'flat' ? 'const flat = geo.toNonIndexed()\nflat.computeVertexNormals()' : 'geo.computeVertexNormals()'}</L>
    </pre>
  )
}

function Panel({ state: s, set }: DemoProps<S>) {
  const k = s.sel >= 0 && s.sel < nv(s) ? s.sel : -1
  const removeVertex = () => {
    const last = nv(s) - 1
    if (last < 0) return
    const keep: number[] = []
    for (const t of triList(s)) if (!t.includes(last)) keep.push(...t)
    set({ verts: s.verts.slice(0, last * 3), tris: keep, pending: s.pending.filter((j) => j !== last), sel: -1 })
  }
  const btn = 'rounded-lg px-2.5 py-1.5 text-[12px] font-medium ring-1 ring-inset ring-zinc-200 bg-white text-zinc-700 transition hover:bg-zinc-50 active:scale-[0.98] disabled:opacity-40'
  return (
    <div className="space-y-4">
      <PanelSection title="Herramienta">
        <Segmented value={s.tool} onChange={(tool) => set({ tool, pending: [] })} size="sm" options={[{ value: 'vertex', label: 'Poner vértices' }, { value: 'tri', label: 'Armar triángulos' }]} />
        <div className="flex flex-wrap gap-1.5">
          <button type="button" className={btn} disabled={!s.tris.length} onClick={() => set({ tris: s.tris.slice(0, Math.max(0, s.tris.length - 3)), pending: [] })}>
            Quitar el último triángulo
          </button>
          <button type="button" className={btn} disabled={!nv(s)} onClick={removeVertex}>
            Quitar el último vértice
          </button>
          <button type="button" className={btn} onClick={() => set({ verts: [], tris: [], pending: [], sel: -1, tool: 'vertex' })}>
            Empezar de cero
          </button>
        </div>
      </PanelSection>
      {k >= 0 && (
        <PanelSection title={`Vértice ${k}`}>
          <Slider
            label="altura (z)"
            value={s.verts[k * 3 + 2]}
            min={-0.8}
            max={0.8}
            step={0.05}
            color="#7c3aed"
            onChange={(z) => {
              const verts = [...s.verts]
              verts[k * 3 + 2] = r2(z)
              set({ verts, focus: 'pos' })
            }}
          />
        </PanelSection>
      )}
      <PanelSection title="El código">
        <Code s={s} />
      </PanelSection>
      <PanelSection title="Vista">
        <Segmented value={s.shading} onChange={(shading) => set({ shading, focus: 'n' })} size="sm" options={[{ value: 'smooth', label: 'Normales suaves' }, { value: 'flat', label: 'Facetas' }]} />
        <Toggle label="Culling (ocultar las caras de espaldas)" value={s.cull} onChange={(cull) => set({ cull })} />
        <Slider label="Girar" value={s.az} min={-3.14} max={3.14} step={0.01} onChange={(az) => set({ az })} />
        <Slider label="Elevación" value={s.el} min={0.15} max={1.5} step={0.01} onChange={(el) => set({ el })} />
      </PanelSection>
    </div>
  )
}

/* ---------------- Desafíos ---------------- */

const HEX_FAN = [0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5]
const fresh = { pending: [], tool: 'tri' as Tool, sel: -1, cull: true, shading: 'smooth' as Shading, az: 0, el: 1.5 }

/* ---------------- ¿Dónde se usa? ---------------- */

const RIB_SUB = 6
/** Catmull-Rom: una curva suave que pasa por los puntos de control. */
function smoothPath(ctrl: [number, number][]) {
  const out: [number, number][] = []
  const P = (i: number) => ctrl[Math.max(0, Math.min(ctrl.length - 1, i))]
  for (let i = 0; i < ctrl.length - 1; i++)
    for (let k = 0; k < RIB_SUB; k++) {
      const t = k / RIB_SUB, t2 = t * t, t3 = t2 * t
      const [a, b, c, d] = [P(i - 1), P(i), P(i + 1), P(i + 2)]
      out.push([0, 1].map((j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 + (-a[j] + 3 * b[j] - 3 * c[j] + d[j]) * t3)) as [number, number])
    }
  out.push(ctrl[ctrl.length - 1])
  return out
}
/** La cinta: dos vértices por punto (a cada lado, sobre la normal) y dos triángulos por tramo. */
export function ribbon(ctrl: [number, number][], width: number) {
  const path = smoothPath(ctrl)
  const verts: [number, number][] = []
  path.forEach((p, i) => {
    const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)]
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    const n = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]
    const w = (width / 2) * (0.15 + 0.85 * (i / (path.length - 1))) // se afina hacia la cola
    verts.push([p[0] + n[0] * w, p[1] + n[1] * w], [p[0] - n[0] * w, p[1] - n[1] * w])
  })
  const index: number[] = []
  for (let k = 0; k < path.length - 1; k++) {
    const a = 2 * k, b = a + 1, c = a + 2, d = a + 3
    index.push(a, b, d, a, d, c)
  }
  return { path, verts, index }
}

function Ribbon() {
  const [ctrl, setCtrl] = useState<[number, number][]>([[-2.3, -0.6], [-1.2, 0.7], [0.1, -0.3], [1.2, 0.6], [2.3, -0.2]])
  const [width, setWidth] = useState(0.55)
  const { path, verts, index } = ribbon(ctrl, width)
  return (
    <div>
      <Plot2D view={{ x: [-2.8, 2.8], y: [-1.3, 1.3] }} width={560} height={260} axes={false} grid={false} ariaLabel="Una cinta procedural armada con triángulos">
        {Array.from({ length: index.length / 3 }, (_, t) => (
          <Polygon key={t} points={[0, 1, 2].map((j) => verts[index[t * 3 + j]])} fill={t % 2 ? '#8e4ec6' : '#3e63dd'} stroke="#fff" width={0.75} opacity={0.8} />
        ))}
        {verts.map((v, i) => (
          <Dot key={i} at={v} r={1.8} color="#18181b" />
        ))}
        {ctrl.map((c, i) => (
          <Handle key={i} at={c} color="#d97706" r={6} onChange={(p) => setCtrl((cs) => cs.map((q, j) => (j === i ? [Math.max(-2.7, Math.min(2.7, p[0])), Math.max(-1.2, Math.min(1.2, p[1]))] : q)))} />
        ))}
      </Plot2D>
      <div className="px-4 pt-1">
        <Slider label="Ancho" value={width} min={0.1} max={1} step={0.01} onChange={setWidth} />
      </div>
      <DemoNote>
        arrastrá los puntos naranjas · {path.length} puntos → {verts.length} vértices, {index.length / 3} triángulos, {index.length} índices
      </DemoNote>
    </div>
  )
}

export default defineLesson<S>({
  id: 'm04.09',
  module: 'm04',
  slug: 'construir-una-geometria',
  number: '04.09',
  title: 'Construir una geometría desde cero',
  intro: (
    <>
      Todo lo del módulo, junto: ponés <b>vértices</b>, armás <b>triángulos</b> con sus índices y three.js los dibuja. A la izquierda, el plano visto desde arriba; a la derecha, la malla en 3D.
    </>
  ),
  initial,
  Demo,
  Panel,
  steps: [
    { caption: <>Una geometría son dos listas: <b>posiciones</b> e <b>índices</b>. Empezamos sin nada.</>, state: { ...initial, verts: [], tris: [], sel: -1, az: 0.45, el: 0.75 }, duration: 4.5 },
    { caption: <>Cuatro vértices: 12 números en el <code>Float32Array</code>. Todavía no se ve nada: sin índices no hay triángulos.</>, state: { verts: SQUARE, focus: 'pos' }, duration: 6 },
    { caption: <>Un triángulo son tres índices: <b>0, 1, 2</b>, en sentido antihorario visto desde arriba. Queda de frente (azul).</>, state: { tris: [0, 1, 2], focus: 'idx' }, duration: 6 },
    { caption: <>Otro: <b>0, 2, 3</b>. Reutiliza los vértices 0 y 2; con índices, no se repiten.</>, state: { tris: [0, 1, 2, 0, 2, 3] }, duration: 5.5 },
    { caption: <>¿Y con más lados? Un polígono convexo de <b>n</b> lados se cubre con <b>n − 2</b> triángulos: un abanico desde un vértice. El cuadrado: 4 − 2 = 2. Este hexágono: 6 − 2 = 4, todos desde el vértice 0.</>, state: { verts: HEX_V, tris: HEX_FAN, focus: 'idx' }, duration: 6.5 },
    { caption: <>De vuelta al cuadrado. Con el orden al revés (<b>0, 3, 2</b>) el triángulo queda de espaldas. Sin culling se ve su cara de atrás (rojo; acá, cada triángulo con su propia normal)…</>, state: { verts: SQUARE, tris: [0, 1, 2, 0, 3, 2], cull: false, shading: 'flat' }, duration: 6 },
    { caption: <>…y con culling desaparece. El orden de los índices decide de qué lado está el frente.</>, state: { cull: true }, duration: 5 },
    { caption: <>Un vértice en el medio, con altura <b>z = 0.6</b>, y cuatro triángulos alrededor: la malla ya es 3D. <code>computeVertexNormals()</code> calcula las normales para la luz.</>, state: { verts: PYRAMID, tris: FAN, sel: 4, cull: true, shading: 'smooth', focus: 'n' }, duration: 7 },
    { caption: <>Con índices, cada vértice compartido promedia las caras: se ve suave. Para <b>facetas</b>, <code>toNonIndexed()</code> primero: cada triángulo con sus propios vértices.</>, state: { shading: 'flat', az: 1.2 }, duration: 7, tween: 3 },
  ],
  comparisons: [
    { id: 'shading', label: 'Normales', options: [{ label: 'Suaves (indexada)', state: { shading: 'smooth' as Shading } }, { label: 'Facetas (no indexada)', state: { shading: 'flat' as Shading } }] },
    { id: 'cull', label: 'Culling', options: [{ label: 'Sí', state: { cull: true } }, { label: 'No', state: { cull: false } }] },
  ],
  challenges: [
    {
      id: 'rect',
      goal: <>Los 4 vértices ya están. Cubrí el rectángulo con <b>2 triángulos de frente</b>.</>,
      setup: { ...initial, ...fresh, verts: RECT_V, tris: [], outline: 'rect' },
      score: (s) => iou(s, 'rect') * (triList(s).length <= 2 ? 1 : 0.8),
      solved: (s) => iou(s, 'rect') > 0.99 && triList(s).length === 2,
      readout: (s) => <>{fmt(iou(s, 'rect') * 100, 0)}% cubierto · {triList(s).length} triángulos</>,
      hints: ['Usá "Armar triángulos" y tocá 3 vértices.', 'De frente = antihorario: 0 → 1 → 2 va hacia la derecha y después hacia arriba.', '0, 1, 2 y 0, 2, 3.'],
      solution: { tris: [0, 1, 2, 0, 2, 3] },
    },
    {
      id: 'hex',
      goal: <>Cubrí el hexágono usando <b>solo 4 triángulos</b>, todos de frente.</>,
      setup: { ...initial, ...fresh, verts: HEX_V, tris: [], outline: 'hex' },
      score: (s) => iou(s, 'hex') * (triList(s).length <= 4 ? 1 : 0.8),
      solved: (s) => iou(s, 'hex') > 0.99 && triList(s).length <= 4,
      readout: (s) => <>{fmt(iou(s, 'hex') * 100, 0)}% cubierto · {triList(s).length} de 4 triángulos</>,
      hints: ['No hace falta un vértice en el centro.', 'Un polígono convexo de n lados se cubre con n − 2 triángulos: un abanico desde un vértice.', '0, 1, 2 · 0, 2, 3 · 0, 3, 4 · 0, 4, 5.'],
      solution: { tris: HEX_FAN },
    },
    {
      id: 'arrow',
      goal: <>Desde cero: construí la <b>flecha</b> del contorno con vértices y triángulos de frente.</>,
      setup: { ...initial, ...fresh, tool: 'vertex', verts: [], tris: [], outline: 'arrow' },
      score: (s) => iou(s, 'arrow'),
      solved: (s) => iou(s, 'arrow') > 0.97,
      readout: (s) => <>{fmt(iou(s, 'arrow') * 100, 0)}% de coincidencia · {nv(s)} vértices · {triList(s).length} triángulos</>,
      hints: ['Los vértices se pegan a una grilla de 0.05: las esquinas del contorno caen justo.', 'Es un rectángulo (2 triángulos) más una punta (1 triángulo).', 'Siete vértices: (−0.8, −0.2), (0.2, −0.2), (0.2, 0.2), (−0.8, 0.2) y la punta (0.2, −0.5), (0.8, 0), (0.2, 0.5).'],
      solution: { verts: ARROW_V, tris: ARROW_TRIS },
    },
  ],
  questions: [
    {
      id: 'ngon',
      prompt: '¿Cuántos triángulos hacen falta, como mínimo, para un polígono convexo de 8 lados?',
      step: 4,
      options: [
        { id: '6', label: '6', correct: true, why: 'n − 2: un abanico desde un vértice hacia todos los demás.' },
        { id: '8', label: '8', why: 'Eso es con un vértice extra en el centro: un triángulo por lado.' },
        { id: '4', label: '4', why: 'Con 4 triángulos se cubre un hexágono, no un octógono.' },
      ],
    },
    {
      id: 'gone',
      prompt: 'Agregaste el triángulo 0, 3, 2 y no aparece. ¿Qué pasa?',
      step: 6,
      options: [
        { id: 'wind', label: 'Está de espaldas y el culling lo descarta', correct: true, why: 'Visto desde la cámara gira en sentido horario: es la cara de atrás.' },
        { id: 'dup', label: 'Los índices repetidos no se pueden usar', why: 'Repetir índices es justamente la idea: comparten vértices.' },
        { id: 'z', label: 'Falta darle altura a algún vértice', why: 'Un triángulo plano se dibuja igual si está de frente.' },
      ],
    },
    {
      id: 'quad',
      prompt: 'Un cuadrado con índices: ¿cuántos vértices e índices?',
      step: 3,
      options: [
        { id: '4-6', label: '4 vértices y 6 índices', correct: true, why: 'Dos triángulos de 3 índices, que comparten 2 de los 4 vértices.' },
        { id: '6-6', label: '6 vértices y 6 índices', why: 'Eso es sin compartir: con índices, alcanzan 4.' },
        { id: '4-4', label: '4 vértices y 4 índices', why: 'Los índices van de a 3 por triángulo: 2 triángulos son 6.' },
      ],
    },
    {
      id: 'normals',
      prompt: '¿Qué hace computeVertexNormals() en una geometría con índices?',
      step: 8,
      options: [
        { id: 'avg', label: 'Calcula la normal de cada cara y las promedia en cada vértice', correct: true, why: 'Por eso la malla indexada se ve suave; sin índices, cada triángulo queda con su normal.' },
        { id: 'unit', label: 'Normaliza las posiciones', why: 'No toca las posiciones: crea el atributo normal.' },
        { id: 'flip', label: 'Da vuelta los triángulos de espaldas', why: 'El winding no cambia: lo decide el orden de los índices.' },
      ],
    },
  ],
  uses: [
    {
      tag: 'Creative dev',
      title: 'Una cinta procedural (líneas gruesas, estelas)',
      body: <>Las líneas de WebGL miden 1 píxel, así que una línea gruesa, la estela del cursor o una cinta que flota en un hero se arman a mano: por cada punto del camino, dos vértices a los costados (sobre la normal) y por cada tramo, dos triángulos.</>,
      Demo: Ribbon,
    },
    {
      tag: 'Juegos',
      title: 'Un terreno a partir de un plano',
      body: <><code>PlaneGeometry</code> ya trae la grilla de vértices e índices; con 128 × 128 cuadrados son 129² vértices. Solo falta subir cada uno según una altura <code>h(x, y)</code> (ruido, un heightmap) y recalcular las normales para la luz.</>,
      code: 'const geo = new THREE.PlaneGeometry(10, 10, 128, 128)\nconst p = geo.attributes.position\nfor (let i = 0; i < p.count; i++) p.setZ(i, h(p.getX(i), p.getY(i)))\ngeo.computeVertexNormals()',
    },
    {
      tag: 'Web',
      title: 'Un logo extruido',
      body: <>Un logo en SVG se convierte en malla: <code>SVGLoader.createShapes</code> da los contornos, y <code>ExtrudeGeometry</code> los triangula (como la flecha del desafío) y les agrega las paredes del costado.</>,
      code: 'const shape = new THREE.Shape()\nshape.moveTo(0, 0).lineTo(2, 0).lineTo(1, 1.6)\nconst opts = { depth: 0.3, bevelEnabled: false }\nconst geo = new THREE.ExtrudeGeometry(shape, opts)',
    },
  ],
  video: { title: '3D Geometry: Lathe', source: 'WebGL2 Fundamentals (artículo en inglés)', url: 'https://webgl2fundamentals.org/webgl/lessons/webgl-3d-geometry-lathe.html' },
  links: [{ label: 'three.js — BufferGeometry: setIndex, toNonIndexed, computeVertexNormals (en inglés)', url: 'https://threejs.org/docs/pages/BufferGeometry.html' }],
})
