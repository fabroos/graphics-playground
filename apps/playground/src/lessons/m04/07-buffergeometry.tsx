'use client'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import * as THREE from 'three'
import { Plot2D, Handle, Segment, Dot, Polygon, Text, TargetRing } from '@/components/viz/plot2d'
import { DemoNote, PanelSection, Segmented, Slider, Toggle } from '@/components/viz/controls'
import { fmt } from '@/components/viz/colors'
import { defineLesson, type DemoProps } from '../types'

/**
 * pos: el Float32Array en la CPU (x, y, z de 12 vértices). gpu: la copia que tiene la GPU (la última
 * subida). auto: marcar needsUpdate en cada cambio. range: setDrawRange(start, count).
 */
type S = {
  pos: number[]
  gpu: number[]
  itemSize: number
  normalized: boolean
  indexed: boolean
  rangeStart: number
  rangeCount: number
  auto: boolean
  sel: number
  focus: string
}

/* ---------------- Los datos ---------------- */

const COLS = 4, ROWS = 3
const NV = COLS * ROWS
/** Una grilla de 4 × 3 vértices, apenas torcida. */
export const P0: number[] = (() => {
  const out: number[] = []
  for (let j = 0; j < ROWS; j++)
    for (let i = 0; i < COLS; i++) out.push(-1.5 + i + 0.12 * Math.sin(i * 1.7 + j * 2.3), -0.7 + 0.7 * j + 0.08 * Math.cos(i * 2.1 + j), 0)
  return out.map((v) => Math.round(v * 100) / 100)
})()
/** Colores en bytes (Uint8Array), como vienen de un archivo. */
export const COLORS: number[] = [
  [232, 93, 62], [244, 162, 54], [246, 206, 80], [120, 190, 90],
  [64, 160, 140], [60, 120, 210], [110, 90, 200], [190, 80, 170],
  [230, 110, 130], [250, 180, 120], [140, 200, 220], [90, 110, 140],
].flat()
/** Dos triángulos por cuadrado, en sentido antihorario: la fila de abajo primero. */
export const INDEX: number[] = (() => {
  const out: number[] = []
  for (let j = 0; j < ROWS - 1; j++)
    for (let i = 0; i < COLS - 1; i++) {
      const a = j * COLS + i, b = a + 1, c = a + COLS + 1, d = a + COLS
      out.push(a, b, c, a, c, d)
    }
  return out
})()
const NI = INDEX.length

const initial: S = { pos: P0, gpu: P0, itemSize: 3, normalized: true, indexed: true, rangeStart: 0, rangeCount: NI, auto: true, sel: -1, focus: '' }

const IS = (s: S) => (Math.round(s.itemSize) === 2 ? 2 : 3)
const int = (v: number) => Math.max(0, Math.round(v))
/** Cuántos vértices ve three en el atributo de posición. */
export const vertexCount = (s: S) => Math.floor(s.gpu.length / IS(s))
/** El vértice k tal como lo lee la GPU (con el itemSize actual). */
export const gpuVertex = (s: S, k: number): [number, number] => [s.gpu[k * IS(s)], s.gpu[k * IS(s) + 1]]
const cpuVertex = (s: S, k: number): [number, number] => [s.pos[k * 3], s.pos[k * 3 + 1]]

/** Los triángulos que dibuja three, como ternas de vértices (lo mismo que hace con drawElements o drawArrays). */
export function drawnTriangles(s: S): number[][] {
  const total = s.indexed ? NI : vertexCount(s)
  const start = Math.min(int(s.rangeStart), total)
  const end = Math.min(total, start + int(s.rangeCount))
  const list = s.indexed ? INDEX : Array.from({ length: vertexCount(s) }, (_, i) => i)
  const out: number[][] = []
  for (let k = start; k + 2 < end; k += 3) out.push([list[k], list[k + 1], list[k + 2]])
  return out
}
const stale = (s: S) => s.pos.some((v, i) => Math.abs(v - s.gpu[i]) > 1e-6)
const byteColor = (s: S, k: number) => {
  const c = COLORS.slice(k * 3, k * 3 + 3).map((v) => (s.normalized ? v / 255 : Math.min(1, v)))
  return `rgb(${c.map((v) => Math.round(v * 255)).join(',')})`
}

/* ---------------- El render con three ---------------- */

const VIEW = { x: [-2.4, 2.4] as [number, number], y: [-1, 1] as [number, number] }
const W = 720, H = 300

/** Arma un BufferGeometry nuevo con lo que hay "en la GPU". Así se ve exactamente lo que three dibujaría. */
function buildGeometry(s: S) {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(s.gpu), IS(s)))
  geometry.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(COLORS), 3, s.normalized))
  if (s.indexed) geometry.setIndex(new THREE.BufferAttribute(new Uint16Array(INDEX), 1))
  geometry.setDrawRange(int(s.rangeStart), int(s.rangeCount))
  return geometry
}

function ThreeView({ s }: { s: S }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const ctx = useRef<{ renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.OrthographicCamera; mesh: THREE.Mesh } | null>(null)
  const sRef = useRef(s)
  sRef.current = s

  const draw = () => {
    const c = ctx.current
    if (!c) return
    const old = c.mesh.geometry
    c.mesh.geometry = buildGeometry(sRef.current)
    old.dispose()
    c.renderer.render(c.scene, c.camera)
  }

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true })
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace
    renderer.setClearColor(0x000000, 0)
    const camera = new THREE.OrthographicCamera(VIEW.x[0], VIEW.x[1], VIEW.y[1], VIEW.y[0], -10, 10)
    const scene = new THREE.Scene()
    const material = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })
    const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material)
    mesh.frustumCulled = false
    scene.add(mesh)
    ctx.current = { renderer, scene, camera, mesh }
    const resize = () => {
      const w = canvas.clientWidth || W
      renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1))
      renderer.setSize(w, (w * H) / W, false)
      draw()
    }
    const ro = new ResizeObserver(resize)
    ro.observe(canvas)
    resize()
    return () => {
      ro.disconnect()
      mesh.geometry.dispose()
      material.dispose()
      renderer.dispose()
      ctx.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(draw, [s])

  return <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" aria-label="Render con three.js" />
}

/* ---------------- Demo ---------------- */

function Overlay({ s, set, target }: { s: S; set: DemoProps<S>['set']; target: [number, number] | null }) {
  const tris = drawnTriangles(s)
  const n = vertexCount(s)
  const move = (k: number) => (p: [number, number]) => {
    const pos = [...s.pos]
    pos[k * 3] = Math.round(p[0] * 100) / 100
    pos[k * 3 + 1] = Math.round(p[1] * 100) / 100
    set(s.auto ? { pos, gpu: pos, sel: k, focus: 'update' } : { pos, sel: k, focus: 'update' })
  }
  return (
    <Plot2D view={VIEW} width={W} height={H} grid={false} axes={false} transparent ariaLabel="Vértices y triángulos">
      {tris.map((t, i) => {
        const pts = t.map((k) => (k < n ? gpuVertex(s, k) : null))
        if (pts.some((p) => !p || p.some((v) => !Number.isFinite(v)))) return null
        return <Polygon key={i} points={pts as [number, number][]} stroke="#18181b" width={0.9} opacity={0.45} />
      })}
      {target && <TargetRing at={target} r={0.12} />}
      {Array.from({ length: NV }, (_, k) => {
        const c = cpuVertex(s, k)
        const g = k < n ? gpuVertex(s, k) : null
        const moved = g && IS(s) === 3 && Math.hypot(c[0] - g[0], c[1] - g[1]) > 1e-3
        return (
          <g key={k}>
            {moved && <Segment a={g} b={c} color="#d97706" width={1.5} dashed />}
            {moved && <Dot at={g} r={3} color="#d97706" hollow />}
            <Text at={c} dx={9} dy={-9} size={11} color={k === s.sel ? '#b45309' : '#3f3f46'}>
              {k}
            </Text>
            <Handle at={c} onChange={move(k)} r={5} color={k === s.sel ? '#d97706' : '#18181b'} />
          </g>
        )
      })}
    </Plot2D>
  )
}

const cell = 'flex h-[22px] items-center justify-center rounded-[4px] font-mono text-[10.5px] tabular-nums'

function Memory({ s }: { s: S }) {
  const is = IS(s)
  const range = drawnTriangles(s).length * 3
  const start = Math.min(int(s.rangeStart), s.indexed ? NI : vertexCount(s))
  return (
    <div className="space-y-2.5 border-t border-zinc-200/80 bg-white px-4 py-3">
      <div>
        <div className="mb-1 flex items-baseline justify-between text-[11.5px] text-zinc-500">
          <span>
            <b className="font-mono text-zinc-800">position</b> · Float32Array(36) · itemSize {is} → <b className="text-zinc-800">{vertexCount(s)} vértices</b>
          </span>
          {stale(s) && <span className="font-medium text-amber-700">la CPU cambió; la GPU todavía no</span>}
        </div>
        <div className="grid grid-cols-[repeat(18,minmax(0,1fr))] gap-[2px]">
          {s.pos.map((v, i) => {
            const vtx = Math.floor(i / is)
            const diff = Math.abs(v - s.gpu[i]) > 1e-6
            const hl = s.sel >= 0 && vtx === s.sel && is === 3
            return (
              <div key={i} className={`${cell} ${diff ? 'bg-amber-100 text-amber-900 ring-1 ring-amber-400' : hl ? 'bg-amber-50 text-zinc-900 ring-1 ring-amber-300' : vtx % 2 ? 'bg-sky-100 text-sky-950' : 'bg-zinc-100 text-zinc-700'}`} title={`vértice ${vtx}`}>
                {fmt(v, 2)}
              </div>
            )
          })}
        </div>
      </div>
      <div>
        <div className="mb-1 text-[11.5px] text-zinc-500">
          <b className="font-mono text-zinc-800">color</b> · Uint8Array(36) · itemSize 3 · normalized: <b className={s.normalized ? 'text-emerald-700' : 'text-red-600'}>{String(s.normalized)}</b>
        </div>
        <div className="grid grid-cols-[repeat(12,minmax(0,1fr))] gap-[2px]">
          {Array.from({ length: NV }, (_, k) => (
            <div key={k} className={`${cell} gap-1 bg-zinc-100 text-zinc-600`}>
              <span className="h-2.5 w-2.5 rounded-full ring-1 ring-black/10" style={{ background: byteColor(s, k) }} />
              {COLORS[k * 3]}
            </div>
          ))}
        </div>
      </div>
      <div>
        <div className="mb-1 text-[11.5px] text-zinc-500">
          <b className="font-mono text-zinc-800">index</b> · {s.indexed ? <>Uint16Array(36) · se dibujan <b className="text-zinc-800">{range}</b> desde el {start}</> : <>null → drawArrays, {range} vértices en orden desde el {start}</>}
        </div>
        <div className="grid grid-cols-[repeat(36,minmax(0,1fr))] gap-[2px]">
          {INDEX.map((v, i) => {
            const on = s.indexed && i >= start && i < start + range
            return (
              <div key={i} className={`${cell} ${!s.indexed ? 'bg-zinc-50 text-zinc-300 line-through' : on ? 'bg-zinc-800 text-white' : 'bg-zinc-100 text-zinc-400'}`}>
                {v}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

function Demo({ state: s, set, challenge }: DemoProps<S>) {
  const target = challenge?.id === 'upload' ? RING : null
  return (
    <div className="overflow-hidden">
      <div className="relative w-full bg-[#fafaf9]" style={{ aspectRatio: `${W} / ${H}` }}>
        <ThreeView s={s} />
        <div className="absolute inset-0">
          <Overlay s={s} set={set} target={target} />
        </div>
      </div>
      <Memory s={s} />
    </div>
  )
}

/* ---------------- Panel ---------------- */

const pre = 'overflow-x-auto rounded-xl bg-zinc-50 p-3 font-mono text-[11px] leading-[1.6] text-zinc-800 ring-1 ring-inset ring-zinc-200/70'
function L({ on, children }: { on: boolean; children: ReactNode }) {
  return <span className={on ? 'rounded bg-amber-100 text-amber-950' : ''}>{children}</span>
}
const C_ = ({ children }: { children: ReactNode }) => <span className="text-zinc-400">{children}</span>

function Code({ s }: { s: S }) {
  const f = s.focus
  const start = int(s.rangeStart), count = int(s.rangeCount)
  return (
    <div className="space-y-2">
      <div className="text-[11.5px] font-medium text-zinc-500">three.js</div>
      <pre className={pre}>
        {'const geo = new THREE.BufferGeometry()\n'}
        <L on={f === 'attr'}>{`geo.setAttribute('position',\n  new THREE.BufferAttribute(pos, ${IS(s)}))`}</L>
        {'\n'}
        <L on={f === 'norm'}>{`geo.setAttribute('color',\n  new THREE.BufferAttribute(col, 3, ${s.normalized}))`}</L>
        {'\n'}
        <L on={f === 'index'}>{s.indexed ? 'geo.setIndex(\n  new THREE.BufferAttribute(idx, 1))' : 'geo.setIndex(null)'}</L>
        {'\n'}
        <L on={f === 'range'}>{`geo.setDrawRange(${start}, ${count})`}</L>
        {'\n\n'}
        <C_>{'// al mover un vértice\n'}</C_>
        {'pos[k * 3] = x\n'}
        <L on={f === 'update'}>{s.auto ? 'geo.attributes.position\n  .needsUpdate = true' : '// sin needsUpdate: la GPU\n// no se entera'}</L>
      </pre>
      <div className="pt-1 text-[11.5px] font-medium text-zinc-500">lo mismo en WebGL, con @pg/gl</div>
      <pre className={pre}>
        <L on={f === 'attr'}>{`const vbo = createBuffer(gl, pos)\ngl.vertexAttribPointer(aPos, ${IS(s)},\n  gl.FLOAT, false, 0, 0)`}</L>
        {'\n'}
        <L on={f === 'norm'}>{`gl.vertexAttribPointer(aColor, 3,\n  gl.UNSIGNED_BYTE, ${s.normalized}, 0, 0)`}</L>
        {'\n'}
        <L on={f === 'index'}>{s.indexed ? 'createBuffer(gl, idx,\n  gl.ELEMENT_ARRAY_BUFFER)' : '// sin index buffer'}</L>
        {'\n'}
        <L on={f === 'range'}>{s.indexed ? `gl.drawElements(gl.TRIANGLES, ${count},\n  gl.UNSIGNED_SHORT, ${start} * 2)\n// el offset va en bytes` : `gl.drawArrays(gl.TRIANGLES,\n  ${start}, ${count})`}</L>
        {'\n\n'}
        <C_>{'// al mover un vértice\n'}</C_>
        <L on={f === 'update'}>{s.auto ? 'gl.bindBuffer(gl.ARRAY_BUFFER, vbo)\ngl.bufferSubData(gl.ARRAY_BUFFER,\n  0, pos)' : '// no se vuelve a subir nada'}</L>
      </pre>
    </div>
  )
}

function Panel({ state: s, set }: DemoProps<S>) {
  return (
    <div className="space-y-4">
      <PanelSection title="El código">
        <Code s={s} />
      </PanelSection>
      <PanelSection title="position">
        <Segmented value={String(IS(s)) as '2' | '3'} onChange={(v) => set({ itemSize: Number(v), focus: 'attr' })} size="sm" options={[{ value: '3', label: 'itemSize 3' }, { value: '2', label: 'itemSize 2' }]} />
        <Toggle label="needsUpdate al mover un vértice" value={s.auto} onChange={(auto) => set(auto ? { auto, gpu: s.pos, focus: 'update' } : { auto, focus: 'update' })} />
        {stale(s) && (
          <button type="button" onClick={() => set({ gpu: s.pos, focus: 'update' })} className="w-full rounded-lg bg-zinc-900 px-3 py-1.5 font-mono text-[12px] text-white transition active:scale-[0.98]">
            position.needsUpdate = true
          </button>
        )}
      </PanelSection>
      <PanelSection title="color">
        <Toggle label="normalized (0–255 → 0–1)" value={s.normalized} onChange={(normalized) => set({ normalized, focus: 'norm' })} />
      </PanelSection>
      <PanelSection title="index y drawRange">
        <Toggle label="setIndex(indices)" value={s.indexed} onChange={(indexed) => set({ indexed, focus: 'index' })} />
        <Slider label="start" value={s.rangeStart} min={0} max={NI} step={3} format={(v) => `${int(v)}`} onChange={(rangeStart) => set({ rangeStart, focus: 'range' })} />
        <Slider label="count" value={s.rangeCount} min={0} max={NI} step={3} format={(v) => `${int(v)}`} onChange={(rangeCount) => set({ rangeCount, focus: 'range' })} />
      </PanelSection>
    </div>
  )
}

/* ---------------- Desafíos ---------------- */

/** Vértice que hay que llevar al anillo, y dónde. */
const MOVE_K = 6
const RING: [number, number] = [0.55, 0.42]
const ringDist = (s: S) => Math.hypot(...[0, 1].map((i) => (IS(s) === 3 ? s.gpu[MOVE_K * 3 + i] : NaN) - RING[i]))
const MOVED = (() => {
  const p = [...P0]
  p[MOVE_K * 3] = RING[0]
  p[MOVE_K * 3 + 1] = RING[1]
  return p
})()
/** Los triángulos de la fila de arriba. */
const TOP = new Set(INDEX.slice(NI / 2).reduce<string[]>((acc, _, i, a) => (i % 3 ? acc : [...acc, a.slice(i, i + 3).join(',')]), []))
const topScore = (s: S) => {
  if (!s.indexed || IS(s) !== 3) return 0
  const drawn = new Set(drawnTriangles(s).map((t) => t.join(',')))
  const inter = [...drawn].filter((t) => TOP.has(t)).length
  const union = new Set([...drawn, ...TOP]).size
  return union ? inter / union : 0
}
/** El vértice 5 movido: para los pasos del modo play. */
const STEP_MOVE = (() => {
  const p = [...P0]
  p[5 * 3] = -0.15
  p[5 * 3 + 1] = 0.45
  return p
})()

/* ---------------- ¿Dónde se usa? ---------------- */

const PW = 560, PH = 240, NP = 320
/** Lugar de la partícula i en el tiempo t: un remolino que respira. Determinista. */
function particleAt(i: number, t: number, out: Float32Array) {
  const a0 = i * 2.39996, r0 = 18 + ((i * 37) % 97)
  const a = a0 + t * (0.35 + 22 / r0)
  const r = r0 * (1 + 0.12 * Math.sin(t * 1.3 + i * 0.7))
  out[i * 2] = PW / 2 + r * Math.cos(a) * 2.1
  out[i * 2 + 1] = PH / 2 + r * Math.sin(a) * 0.95
}

function ParticlesUpload() {
  const [upload, setUpload] = useState(true)
  const upRef = useRef(upload)
  upRef.current = upload
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const noteRef = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const cpu = new Float32Array(NP * 2), gpu = new Float32Array(NP * 2)
    for (let i = 0; i < NP; i++) particleAt(i, 0, cpu)
    gpu.set(cpu)
    let raf = 0, t = 0, frames = 0, uploads = 0, last = performance.now(), visible = true
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting))
    io.observe(canvas)
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop)
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      if (!visible) return
      t += dt
      frames++
      for (let i = 0; i < NP; i++) particleAt(i, t, cpu) // la CPU escribe el Float32Array
      if (upRef.current) {
        gpu.set(cpu) // needsUpdate = true: three lo vuelve a subir
        uploads++
      }
      ctx.setTransform(2, 0, 0, 2, 0, 0)
      ctx.clearRect(0, 0, PW, PH)
      for (let i = 0; i < NP; i++) {
        ctx.fillStyle = i % 3 === 0 ? C_PA : i % 3 === 1 ? C_PB : C_PC
        ctx.beginPath()
        ctx.arc(gpu[i * 2], gpu[i * 2 + 1], 2.2, 0, Math.PI * 2)
        ctx.fill()
      }
      if (noteRef.current && frames % 6 === 0) noteRef.current.textContent = `${frames} frames de la CPU · ${uploads} subidas a la GPU`
    }
    raf = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(raf)
      io.disconnect()
    }
  }, [])
  return (
    <div>
      <canvas ref={canvasRef} width={PW * 2} height={PH * 2} className="block w-full bg-[#0f0f12]" style={{ aspectRatio: `${PW} / ${PH}` }} aria-label="Partículas: un Float32Array que se sube a la GPU en cada frame" />
      <div className="px-4 pt-2">
        <Toggle label="position.needsUpdate = true en cada frame" value={upload} onChange={setUpload} />
      </div>
      <DemoNote>
        apagalo y las partículas se congelan: la CPU sigue escribiendo, la GPU dibuja su copia vieja · <span ref={noteRef} />
      </DemoNote>
    </div>
  )
}
const C_PA = '#fb923c', C_PB = '#facc15', C_PC = '#f472b6'

const NM = 60
/** Dos formas con la MISMA cantidad de vértices, en el mismo orden: un círculo y una estrella. */
const SHAPE_A = Array.from({ length: NM }, (_, i) => {
  const a = Math.PI / 2 + (i / NM) * Math.PI * 2
  return [1.05 * Math.cos(a), 1.05 * Math.sin(a)]
})
const SHAPE_B = Array.from({ length: NM }, (_, i) => {
  // la estrella, recorrida a velocidad pareja por sus 10 lados
  const f = (i / NM) * 10, k = Math.floor(f), u = f - k
  const corner = (j: number) => {
    const a = Math.PI / 2 + (j / 10) * Math.PI * 2, r = j % 2 ? 0.5 : 1.25
    return [r * Math.cos(a), r * Math.sin(a)]
  }
  const p = corner(k), q = corner(k + 1)
  return [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u]
})

function MorphShapes() {
  const [t, setT] = useState(0.4)
  const pts = SHAPE_A.map((a, i) => [a[0] + (SHAPE_B[i][0] - a[0]) * t, a[1] + (SHAPE_B[i][1] - a[1]) * t])
  const mark = [0, 9]
  return (
    <div>
      <Plot2D view={{ x: [-2.8, 2.8], y: [-1.4, 1.4] }} width={560} height={280} axes={false} grid={false} ariaLabel="Morph de un círculo a una estrella">
        <Polygon points={SHAPE_A} stroke="#a1a1aa" width={1} dashed />
        <Polygon points={SHAPE_B} stroke="#a1a1aa" width={1} dashed />
        <Polygon points={pts} fill="#3e63dd" stroke="#3e63dd" width={2} opacity={0.85} />
        {mark.map((i) => (
          <g key={i}>
            <Segment a={SHAPE_A[i]} b={SHAPE_B[i]} color="#d97706" width={1.25} dashed />
            <Dot at={pts[i]} r={4.5} color="#d97706" />
            <Text at={pts[i]} dx={8} dy={-6} size={11} color="#b45309">{`v${i}`}</Text>
          </g>
        ))}
        <Text at={[-2.7, 1.2]} size={11.5} color="#52525b">
          {`${NM} vértices en las dos formas`}
        </Text>
        <Text at={[-2.7, -1.25]} size={11.5} color="#52525b">
          {`morphTargetInfluences[0] = ${fmt(t, 2)}`}
        </Text>
      </Plot2D>
      <div className="px-4 pt-1">
        <Slider label="Progreso del scroll" value={t} min={0} max={1} step={0.01} onChange={setT} />
      </div>
      <DemoNote>mové el progreso · cada vértice va en línea recta de su lugar en el círculo a su lugar en la estrella (un lerp por vértice)</DemoNote>
    </div>
  )
}

export default defineLesson<S>({
  id: 'm04.07',
  module: 'm04',
  slug: 'buffergeometry',
  number: '04.07',
  title: 'BufferGeometry y BufferAttribute',
  intro: (
    <>
      Llega <b>three.js</b>. Un <code>BufferGeometry</code> es lo mismo que ya armaste a mano: arrays tipados, cuántos números son un vértice y un index buffer. Cada llamada de three tiene su equivalente en WebGL.
    </>
  ),
  initial,
  Demo,
  Panel,
  steps: [
    { caption: <>Una malla de 12 vértices y 12 triángulos, dibujada con <b>three.js</b>. Abajo están sus arrays: exactamente lo que three manda a la GPU.</>, state: { ...initial }, duration: 6 },
    { caption: <><code>BufferAttribute(positions, 3)</code>: cada 3 números son un vértice. Es el <code>vertexAttribPointer(aPos, 3, gl.FLOAT…)</code> de siempre.</>, state: { focus: 'attr', sel: 5 }, duration: 6 },
    { caption: <>Con <b>itemSize 2</b>, los mismos 36 números se leen de a 2: hay 18 "vértices" y la malla se desarma. El array no cambió; cambió cómo se lee.</>, state: { itemSize: 2, sel: -1 }, duration: 6.5 },
    { caption: <>Los colores son bytes (<code>Uint8Array</code>, de 0 a 255). Sin <b>normalized</b>, la GPU recibe 232 en lugar de 0.91: todo lo que pasa de 1 satura, y el color queda blanco.</>, state: { itemSize: 3, normalized: false, focus: 'norm' }, duration: 6.5 },
    { caption: <>Con <code>normalized: true</code>, 255 pasa a ser 1.0. Es el cuarto argumento de <code>vertexAttribPointer</code>.</>, state: { normalized: true }, duration: 5 },
    { caption: <><code>setIndex(null)</code>: sin índices, three usa <code>drawArrays</code> y lee los vértices de a 3, en orden. Con 12 vértices salen 4 triángulos sin sentido.</>, state: { indexed: false, focus: 'index' }, duration: 6.5 },
    { caption: <><code>setDrawRange(18, 18)</code>: 18 índices desde el 18, la fila de arriba. Son el count y el offset de <code>drawElements</code> (el offset, en bytes).</>, state: { indexed: true, rangeStart: 18, rangeCount: 18, focus: 'range' }, duration: 6.5, tween: 1.5 },
    { caption: <>Mover un vértice cambia el array en la CPU… pero la GPU tiene su propia copia. Sin <code>needsUpdate</code>, en pantalla no pasa nada.</>, state: { rangeStart: 0, rangeCount: NI, auto: false, pos: STEP_MOVE, sel: 5, focus: 'update' }, duration: 7, tween: 1.5 },
    { caption: <><code>needsUpdate = true</code>: en el próximo render three vuelve a subir el buffer (<code>bufferSubData</code>) y la GPU se entera.</>, state: { auto: true, gpu: STEP_MOVE }, duration: 6, tween: 1 },
  ],
  comparisons: [
    { id: 'item', label: 'itemSize', options: [{ label: '3 (bien)', state: { itemSize: 3, focus: 'attr' } }, { label: '2', state: { itemSize: 2, focus: 'attr' } }] },
    { id: 'norm', label: 'normalized', options: [{ label: 'true', state: { normalized: true, focus: 'norm' } }, { label: 'false', state: { normalized: false, focus: 'norm' } }] },
    { id: 'index', label: 'Índices', options: [{ label: 'setIndex', state: { indexed: true, focus: 'index' } }, { label: 'null', state: { indexed: false, focus: 'index' } }] },
  ],
  challenges: [
    {
      id: 'upload',
      goal: <>Llevá el <b>vértice {MOVE_K}</b> al anillo y hacé que se vea en pantalla. El <code>needsUpdate</code> automático está apagado.</>,
      setup: { ...initial, auto: false },
      score: (s) => (IS(s) !== 3 ? 0 : Math.max(0, 1 - ringDist(s) / ringDist(initial))),
      solved: (s) => IS(s) === 3 && ringDist(s) < 0.08,
      readout: (s) => <>la GPU ve el vértice {MOVE_K} a {fmt(ringDist(s), 2)} del anillo{stale(s) ? ' · hay cambios sin subir' : ''}</>,
      hints: ['Arrastrá el vértice: el array cambia (se pinta de ámbar).', 'La GPU no se entera sola: falta avisarle que el atributo cambió.', 'Tocá position.needsUpdate = true (o prendé el automático).'],
      solution: { pos: MOVED, gpu: MOVED },
    },
    {
      id: 'range',
      goal: <>Con <code>setDrawRange</code>, dibujá <b>solo la fila de arriba</b> de cuadrados (y nada más).</>,
      setup: { ...initial },
      score: topScore,
      solved: (s) => topScore(s) > 0.999,
      readout: (s) => <>{drawnTriangles(s).length} triángulos dibujados · {fmt(topScore(s) * 100, 0)}% de coincidencia</>,
      hints: ['Cada cuadrado son 2 triángulos: 6 índices.', 'La fila de abajo usa los primeros 18 índices.', 'start 18, count 18.'],
      solution: { rangeStart: 18, rangeCount: 18 },
    },
    {
      id: 'fix',
      goal: <>Alguien cargó la malla mal: está desarmada y los colores salen quemados. <b>Arreglá los dos atributos</b>.</>,
      setup: { ...initial, itemSize: 2, normalized: false },
      score: (s) => (IS(s) === 3 ? 0.5 : 0) + (s.normalized ? 0.5 : 0),
      solved: (s) => IS(s) === 3 && s.normalized,
      readout: (s) => <>position: {IS(s) === 3 ? 'bien' : 'mal'} · color: {s.normalized ? 'bien' : 'mal'}</>,
      hints: ['Mirá la tira de position: ¿de a cuántos números está agrupando?', 'Los colores vienen en bytes, de 0 a 255.', 'itemSize 3 y normalized: true.'],
      solution: { itemSize: 3, normalized: true },
    },
  ],
  questions: [
    {
      id: 'needs',
      prompt: 'Cambiaste positions[7] de un BufferAttribute ya dibujado. ¿Qué falta para que se vea?',
      step: 8,
      options: [
        { id: 'flag', label: 'Marcar attribute.needsUpdate = true', correct: true, why: 'La GPU tiene su copia; three la vuelve a subir solo si se lo pedís.' },
        { id: 'nothing', label: 'Nada: three lee el array en cada frame', why: 'Leerlo y subirlo cada frame sería carísimo: three solo sube cuando hace falta.' },
        { id: 'new', label: 'Crear un BufferGeometry nuevo', why: 'Funciona, pero tira todo y vuelve a crear los buffers. needsUpdate sube solo el atributo.' },
      ],
    },
    {
      id: 'item',
      prompt: 'Un Float32Array de 36 números con itemSize 3. ¿Cuántos vértices tiene el atributo?',
      step: 1,
      options: [
        { id: '12', label: '12', correct: true, why: 'count = array.length / itemSize = 36 / 3.' },
        { id: '36', label: '36', why: 'Esos son los números, no los vértices.' },
        { id: '108', label: '108', why: 'Sería multiplicar en lugar de dividir.' },
      ],
    },
    {
      id: 'range',
      prompt: 'En una geometría con índices, ¿qué cuentan start y count de setDrawRange?',
      step: 6,
      options: [
        { id: 'idx', label: 'Índices del index buffer', correct: true, why: 'Con índices, el rango es sobre el index buffer: lo mismo que count y offset de drawElements.' },
        { id: 'tri', label: 'Triángulos', why: 'Son índices: un triángulo son 3.' },
        { id: 'vtx', label: 'Vértices del atributo position', why: 'Eso es sin índices (drawArrays).' },
      ],
    },
    {
      id: 'norm',
      prompt: '¿Para qué sirve normalized: true en un atributo Uint8Array?',
      step: 3,
      options: [
        { id: 'map', label: 'Para que 0–255 llegue al shader como 0–1', correct: true, why: 'La GPU divide por 255 al leer: el shader recibe floats entre 0 y 1.' },
        { id: 'unit', label: 'Para que los vectores tengan largo 1', why: 'No normaliza vectores: convierte enteros a un rango.' },
        { id: 'fast', label: 'Para que ocupe menos memoria', why: 'La memoria es la del Uint8Array, con o sin normalized.' },
      ],
    },
  ],
  uses: [
    {
      tag: 'Creative dev',
      title: 'Partículas propias',
      body: <>Un sistema de partículas para un hero es un <code>BufferGeometry</code> con un Float32Array de posiciones que se reescribe en cada frame. Sin <code>needsUpdate</code>, la GPU sigue dibujando su copia: el error más común con partículas.</>,
      code: 'for (let i = 0; i < n; i++)\n  pos.array[i * 3 + 1] += vy[i] * dt\npos.needsUpdate = true // si no, la GPU no se entera',
      Demo: ParticlesUpload,
    },
    {
      tag: 'Web',
      title: 'Un morph de formas con el scroll',
      body: <>El logo que se convierte en otra forma al scrollear: dos arrays de posiciones con la <b>misma cantidad de vértices, en el mismo orden</b>. three.js guarda el segundo como morph target, el <code>onUpdate</code> de un ScrollTrigger mueve la influencia y la GPU hace el lerp por vértice.</>,
      code: 'const target = new THREE.Float32BufferAttribute(star, 3)\ngeometry.morphAttributes.position = [target]\nmesh.updateMorphTargets()\nmesh.morphTargetInfluences[0] = self.progress',
      Demo: MorphShapes,
    },
    {
      tag: 'Juegos',
      title: 'Una estela que crece con setDrawRange',
      body: <>La estela de un proyectil reserva el buffer entero una vez (por ejemplo, 64 puntos) y en cada frame corre los puntos un lugar. Mientras se llena, <code>setDrawRange</code> dibuja solo los que ya existen: nada de crear geometrías nuevas.</>,
      code: 'pos.array.copyWithin(3, 0, (MAX - 1) * 3) // corre la cola\npos.array.set([head.x, head.y, head.z], 0)\npos.needsUpdate = true\ngeometry.setDrawRange(0, Math.min(++count, MAX))',
    },
  ],
  video: { title: 'Custom BufferGeometry', source: 'three.js manual (en inglés)', url: 'https://threejs.org/manual/#custom-buffergeometry' },
  links: [
    { label: 'three.js — BufferGeometry (en inglés)', url: 'https://threejs.org/docs/pages/BufferGeometry.html' },
    { label: 'three.js — BufferAttribute (en inglés)', url: 'https://threejs.org/docs/pages/BufferAttribute.html' },
  ],
})
