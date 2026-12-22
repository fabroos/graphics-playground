'use client'
import { useEffect, useRef, useState } from 'react'
import { createProgram } from '@pg/gl'
import { createFramebuffer, drawTriangles, type ClipVertex } from '@pg/gl/soft'
import { Plot2D, Polygon } from '@/components/viz/plot2d'
import { FramebufferCanvas } from '@/components/viz/pixels'
import { Big, DemoNote, PanelSection, Segmented, Slider } from '@/components/viz/controls'
import { C, fmt } from '@/components/viz/colors'
import { defineLesson, type DemoProps } from '../types'

type View = 'buffer' | 'draws'
type Mode = 'individual' | 'batched'
type S = { view: View; posStride: number; colStride: number; colOffset: number; mode: Mode; objects: number; materials: number; t: number }
const initial: S = { view: 'buffer', posStride: 20, colStride: 20, colOffset: 8, mode: 'individual', objects: 2000, materials: 4, t: 40 }

/* ------------------------------------------------------------------ buffer */

/** El buffer intercalado: [x y r g b] × 3 vértices = 15 floats = 60 bytes. */
export const BUF = [-0.7, -0.6, 0.9, 0.28, 0.3, 0.7, -0.5, 0.18, 0.62, 0.42, 0, 0.75, 0.24, 0.39, 0.87]
const BYTES = BUF.length * 4

/** Lo que hace la GPU con vertexAttribPointer(loc, size, FLOAT, false, stride, offset). */
export function readAttr(size: number, stride: number, offset: number) {
  const step = stride === 0 ? size * 4 : stride
  const out: { start: number; values: number[] | null }[] = []
  for (let i = 0; i < 3; i++) {
    const start = offset + i * step
    out.push({ start, values: start + size * 4 <= BYTES ? BUF.slice(start / 4, start / 4 + size) : null })
  }
  return out
}
export function decode(s: S) {
  const pos = readAttr(2, s.posStride, 0)
  const col = readAttr(3, s.colStride, s.colOffset)
  const inRange = pos.every((p) => p.values) && col.every((c) => c.values)
  return { pos, col, inRange }
}
/** Fracción de floats leídos que coinciden con lo que se quería leer. */
export function readScore(s: S) {
  const { pos, col } = decode(s)
  let ok = 0
  for (let i = 0; i < 3; i++) {
    for (let k = 0; k < 2; k++) if (pos[i].values?.[k] === BUF[i * 5 + k]) ok++
    for (let k = 0; k < 3; k++) if (col[i].values?.[k] === BUF[i * 5 + 2 + k]) ok++
  }
  return ok / 15
}

const TW = 150, TH = 140
function triangleImage(s: S) {
  const fb = createFramebuffer(TW, TH)
  const { pos, col, inRange } = decode(s)
  if (!inRange) return fb
  // NDC con aspecto TW:TH, el triángulo en x ∈ [-1, 1]
  const verts: ClipVertex[] = [0, 1, 2].map((i) => ({ pos: [pos[i].values![0], (pos[i].values![1] * TW) / TH, 0, 1], attrs: col[i].values! }))
  drawTriangles(fb, verts, { width: TW, height: TH })
  return fb
}

const CW = 46, X0 = 12
const bx = (byte: number) => X0 + (byte / 4) * CW
const swatch = (rgb: number[]) => `rgb(${rgb.map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255)).join(',')})`

function Reads({ reads, size, y, color, label }: { reads: ReturnType<typeof readAttr>; size: number; y: number; color: string; label: string }) {
  return (
    <g>
      <text x={X0} y={y - 6} fontSize={11.5} fill={color} fontFamily="var(--font-mono)" fontWeight={600}>
        {label}
      </text>
      {reads.map((r, i) => {
        const x0 = bx(r.start), x1 = bx(r.start + size * 4)
        const bad = !r.values
        return (
          <g key={i}>
            <rect x={x0 + 2} y={y} width={Math.max(0, Math.min(x1, 716) - x0 - 4)} height={16} rx={4} fill={bad ? '#fee2e2' : color} fillOpacity={bad ? 1 : 0.16} stroke={bad ? C.a : color} strokeDasharray={bad ? '4 3' : undefined} />
            <text x={Math.min(x0 + 8, 690)} y={y + 12} fontSize={10.5} fill={bad ? C.a : color} fontFamily="var(--font-mono)">
              v{i}
              {bad ? ' fuera' : ''}
            </text>
          </g>
        )
      })}
    </g>
  )
}

function BufferView({ s }: { s: S }) {
  const { pos, col, inRange } = decode(s)
  const fb = triangleImage(s)
  const ok = readScore(s) === 1
  return (
    <div className="bg-[#fafaf9]">
      <svg viewBox="0 0 720 196" className="block w-full" role="img" aria-label="Memoria del buffer">
        <Reads reads={pos} size={2} y={22} color={C.b} label={`aPos · size 2 · stride ${s.posStride} · offset 0`} />
        {BUF.map((v, k) => {
          const isPos = k % 5 < 2
          return (
            <g key={k}>
              <rect x={X0 + k * CW + 1} y={58} width={CW - 2} height={46} rx={5} fill={isPos ? '#eef2f7' : swatch([BUF[k - (k % 5) + 2], BUF[k - (k % 5) + 3], BUF[k - (k % 5) + 4]])} fillOpacity={isPos ? 1 : 0.28} stroke="#d4d4d8" />
              <text x={X0 + k * CW + CW / 2} y={78} textAnchor="middle" fontSize={11} fill="#3f3f46" fontFamily="var(--font-mono)">
                {'xyrgb'[k % 5]}
                {Math.floor(k / 5)}
              </text>
              <text x={X0 + k * CW + CW / 2} y={95} textAnchor="middle" fontSize={10.5} fill="#71717a" fontFamily="var(--font-mono)">
                {fmt(v, 2)}
              </text>
              {k % 5 === 0 && <line x1={X0 + k * CW} x2={X0 + k * CW} y1={54} y2={124} stroke="#a1a1aa" strokeWidth={k ? 1.5 : 0} />}
              <text x={X0 + k * CW + 2} y={118} fontSize={9.5} fill="#a1a1aa" fontFamily="var(--font-mono)">
                {k * 4}
              </text>
            </g>
          )
        })}
        <text x={bx(60) - 2} y={118} fontSize={9.5} fill="#a1a1aa" textAnchor="end" fontFamily="var(--font-mono)">
          60 B
        </text>
        <Reads reads={col} size={3} y={150} color={C.d} label={`aColor · size 3 · stride ${s.colStride} · offset ${s.colOffset}`} />
      </svg>
      <div className="grid grid-cols-[300px_1fr] items-center gap-6 border-t border-zinc-200/70 px-4 py-4">
        <div className="relative h-[280px] w-[300px] overflow-hidden rounded-xl bg-white ring-1 ring-inset ring-zinc-200">
          <FramebufferCanvas fb={fb} background={[255, 255, 255]} className="h-full w-full" />
          <div className="pointer-events-none absolute inset-0">
            <Plot2D view={{ x: [-1, 1], y: [-TH / TW, TH / TW] }} width={300} height={280} grid={false} axes={false} transparent ariaLabel="Triángulo esperado">
              <Polygon points={[0, 1, 2].map((i) => [BUF[i * 5], BUF[i * 5 + 1]])} stroke="#71717a" width={1.25} dashed />
            </Plot2D>
          </div>
          {!inRange && <div className="absolute inset-x-3 top-1/2 -translate-y-1/2 rounded-lg bg-red-50 px-3 py-2 text-center text-[12.5px] font-medium text-red-700 ring-1 ring-red-200">INVALID_OPERATION: un atributo lee fuera del buffer. No se dibuja nada.</div>}
        </div>
        <div className="space-y-2 text-[12.5px]">
          <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-zinc-400">Lo que recibe el vertex shader</div>
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex items-center gap-3 font-mono">
              <span className="w-6 text-zinc-400">v{i}</span>
              <span style={{ color: C.b }}>aPos {pos[i].values ? `(${pos[i].values!.map((v) => fmt(v, 2)).join(', ')})` : '—'}</span>
              <span className="inline-block h-4 w-4 rounded ring-1 ring-black/10" style={{ background: col[i].values ? swatch(col[i].values!) : 'transparent' }} />
              <span style={{ color: C.d }}>{col[i].values ? `(${col[i].values!.map((v) => fmt(v, 2)).join(', ')})` : '—'}</span>
            </div>
          ))}
          <div className={ok ? 'pt-1 text-emerald-700' : 'pt-1 text-red-600'}>{ok ? 'Cada atributo lee lo que tiene que leer.' : 'Algún atributo lee bytes que no son suyos.'}</div>
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ draw calls */

/** Modelo de costo (ilustrativo): CPU por draw call, incluyendo cambiar uniforms/estado. */
export const CALL_MS = 0.012
export const BUDGET_MS = 1000 / 60
const TIMELINE_MS = 40
export const drawCalls = (s: Pick<S, 'mode' | 'objects' | 'materials'>) => (s.mode === 'individual' ? Math.round(s.objects) : Math.min(Math.round(s.materials), Math.round(s.objects)))
export const cpuMs = (s: Pick<S, 'mode' | 'objects' | 'materials'>) => drawCalls(s) * CALL_MS
/** Cuántos objetos ya están dibujados en el instante t (ms). */
export function issued(s: S) {
  const calls = Math.min(drawCalls(s), Math.floor(s.t / CALL_MS + 1e-9))
  if (s.mode === 'individual') return { calls, objects: calls, isDrawn: (k: number) => k < calls }
  const per = (m: number) => Math.floor((s.objects - 1 - m) / s.materials) + 1
  let objects = 0
  for (let m = 0; m < calls; m++) objects += per(m)
  return { calls, objects, isDrawn: (k: number) => k % s.materials < calls }
}
const matColor = (m: number) => `hsl(${(m * 137.5 + 12) % 360} 52% 56%)`

function Scene({ s }: { s: S }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const cv = ref.current, ctx = cv?.getContext('2d')
    if (!cv || !ctx) return
    const W = cv.width, H = cv.height
    ctx.fillStyle = '#fafaf9'
    ctx.fillRect(0, 0, W, H)
    const cols = Math.ceil(Math.sqrt((s.objects * W) / H)), cell = W / cols
    const size = Math.max(1, cell * 0.72)
    const { isDrawn } = issued(s)
    for (let k = 0; k < s.objects; k++) {
      const x = (k % cols) * cell + (cell - size) / 2, y = Math.floor(k / cols) * cell + (cell - size) / 2
      if (isDrawn(k)) {
        ctx.fillStyle = matColor(k % s.materials)
        ctx.fillRect(x, y, size, size)
      } else {
        ctx.fillStyle = '#e4e4e7'
        ctx.fillRect(x, y, size, size)
      }
    }
  })
  return <canvas ref={ref} width={1440} height={560} className="block h-[280px] w-full" aria-label="Objetos de la escena" />
}

function Timeline({ s }: { s: S }) {
  const x = (ms: number) => 24 + (Math.min(ms, TIMELINE_MS) / TIMELINE_MS) * 672
  const total = cpuMs(s)
  const done = Math.min(total, s.t)
  return (
    <svg viewBox="0 0 720 112" className="block w-full" role="img" aria-label="Tiempo de CPU del frame">
      {[0, 10, 20, 30, 40].map((ms) => (
        <g key={ms}>
          <line x1={x(ms)} x2={x(ms)} y1={24} y2={78} stroke="#e4e4e7" />
          <text x={x(ms)} y={94} fontSize={10.5} textAnchor="middle" fill="#a1a1aa" fontFamily="var(--font-mono)">
            {ms} ms
          </text>
        </g>
      ))}
      <text x={24} y={16} fontSize={11.5} fill="#52525b" fontFamily="var(--font-mono)">
        CPU enviando comandos: {fmt(total, total < 1 ? 2 : 1)} ms
      </text>
      <rect x={x(0)} y={34} width={Math.max(1.5, x(total) - x(0))} height={26} rx={4} fill={C.a} fillOpacity={0.14} />
      <rect x={x(0)} y={34} width={Math.max(done > 0 ? 1.5 : 0, x(done) - x(0))} height={26} rx={4} fill="#3f3f46" />
      {done > BUDGET_MS && <rect x={x(BUDGET_MS)} y={34} width={x(done) - x(BUDGET_MS)} height={26} rx={2} fill={C.a} />}
      {total > TIMELINE_MS && (
        <text x={700} y={52} fontSize={11} textAnchor="end" fill={C.a} fontFamily="var(--font-mono)" fontWeight={600}>
          → {fmt(total, 0)} ms
        </text>
      )}
      <line x1={x(BUDGET_MS)} x2={x(BUDGET_MS)} y1={26} y2={70} stroke={C.ink} strokeWidth={1.5} strokeDasharray="5 3" />
      <text x={x(BUDGET_MS) + 5} y={76} fontSize={10.5} fill={C.ink} fontFamily="var(--font-mono)">
        16.7 ms = 60 fps
      </text>
      <line x1={x(s.t)} x2={x(s.t)} y1={22} y2={64} stroke="#18181b" strokeWidth={2} />
      <circle cx={x(s.t)} cy={22} r={3.5} fill="#18181b" />
    </svg>
  )
}

function DrawsView({ s }: { s: S }) {
  const { calls } = issued(s)
  return (
    <div className="bg-[#fafaf9]">
      <div className="relative">
        <Scene s={s} />
        <div className="absolute left-3 top-3 rounded-xl bg-white/90 px-3 py-2 ring-1 ring-zinc-200 backdrop-blur">
          <div className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-zinc-400">draw calls</div>
          <Big>
            {calls.toLocaleString('es-AR')}
            <span className="text-[15px] text-zinc-400"> / {drawCalls(s).toLocaleString('es-AR')}</span>
          </Big>
        </div>
      </div>
      <div className="border-t border-zinc-200/70 px-1 pt-2">
        <Timeline s={s} />
      </div>
    </div>
  )
}

/** En el modo play los enteros se interpolan: los redondeamos para dibujar. */
const whole = (s: S): S => ({ ...s, objects: Math.round(s.objects), materials: Math.round(s.materials), posStride: Math.round(s.posStride / 4) * 4, colStride: Math.round(s.colStride / 4) * 4, colOffset: Math.round(s.colOffset / 4) * 4 })

function Demo({ state }: DemoProps<S>) {
  const s = whole(state)
  return s.view === 'buffer' ? <BufferView s={s} /> : <DrawsView s={s} />
}

/* ------------------------------------------------------------------ medición real */

const MVS = `#version 300 es
in vec2 aPos;
uniform vec2 uOff;
void main() { gl_Position = vec4(aPos * 0.02 + uOff, 0.0, 1.0); }`
const MFS = `#version 300 es
precision mediump float;
uniform vec4 uColor;
out vec4 o;
void main() { o = uColor; }`

/** Mide en esta GPU: N draw calls (un quad cada uno) contra un draw call por material. ms por frame. */
function measure(n: number, materials: number) {
  const cv = document.createElement('canvas')
  cv.width = cv.height = 256
  const gl = cv.getContext('webgl2')
  if (!gl) return null
  const prog = createProgram(gl, MVS, MFS)
  gl.useProgram(prog)
  const aPos = gl.getAttribLocation(prog, 'aPos')
  const uOff = gl.getUniformLocation(prog, 'uOff'), uColor = gl.getUniformLocation(prog, 'uColor')
  const quad = [0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1]
  const vao = (data: Float32Array) => {
    const v = gl.createVertexArray()!
    gl.bindVertexArray(v)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW)
    gl.enableVertexAttribArray(aPos)
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0)
    return v
  }
  const one = vao(new Float32Array(quad))
  const at = (k: number) => [((k * 0.618) % 1) * 1.8 - 0.9, ((k * 0.377) % 1) * 1.8 - 0.9]
  const groups = Array.from({ length: materials }, (_, m) => {
    const data: number[] = []
    for (let k = m; k < n; k += materials) {
      const [ox, oy] = at(k)
      for (let j = 0; j < 12; j += 2) data.push(quad[j] + ox / 0.02, quad[j + 1] + oy / 0.02)
    }
    return { vao: vao(new Float32Array(data)), count: data.length / 2 }
  })
  const px = new Uint8Array(4)
  const run = (fn: () => void) => {
    fn()
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px)
    const t0 = performance.now()
    for (let r = 0; r < 5; r++) fn()
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px)
    return (performance.now() - t0) / 5
  }
  const individual = run(() => {
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.bindVertexArray(one)
    for (let k = 0; k < n; k++) {
      const [ox, oy] = at(k)
      gl.uniform2f(uOff, ox, oy)
      gl.uniform4f(uColor, (k % materials) / materials, 0.5, 0.5, 1)
      gl.drawArrays(gl.TRIANGLES, 0, 6)
    }
  })
  const batched = run(() => {
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.uniform2f(uOff, 0, 0)
    groups.forEach((g, m) => {
      gl.uniform4f(uColor, m / materials, 0.5, 0.5, 1)
      gl.bindVertexArray(g.vao)
      gl.drawArrays(gl.TRIANGLES, 0, g.count)
    })
  })
  gl.getExtension('WEBGL_lose_context')?.loseContext()
  return { individual, batched }
}

function Measure({ s }: { s: S }) {
  const [res, setRes] = useState<{ n: number; m: number; individual: number; batched: number } | null | 'busy' | 'fail'>(null)
  return (
    <div className="space-y-2">
      <button
        type="button"
        className="rounded-lg bg-zinc-900 px-3 py-1.5 text-[12.5px] font-medium text-white active:scale-[0.98] disabled:opacity-50"
        disabled={res === 'busy'}
        onClick={() => {
          setRes('busy')
          setTimeout(() => {
            const r = measure(s.objects, s.materials)
            setRes(r ? { n: s.objects, m: s.materials, ...r } : 'fail')
          }, 30)
        }}
      >
        {res === 'busy' ? 'Midiendo…' : `Medir ${s.objects.toLocaleString('es-AR')} objetos en este navegador`}
      </button>
      {res === 'fail' && <p className="text-[12px] text-red-600">No hay WebGL2 acá.</p>}
      {res && typeof res === 'object' && (
        <div className="font-mono text-[12px] leading-6 text-zinc-700">
          <div>
            {res.n.toLocaleString('es-AR')} draw calls: <b>{fmt(res.individual, 2)} ms</b>
          </div>
          <div>
            {res.m} draw calls: <b>{fmt(res.batched, 2)} ms</b> ({fmt(res.individual / Math.max(res.batched, 0.001), 0)}× menos)
          </div>
          <p className="font-sans text-[11.5px] leading-5 text-zinc-500">Medición real: tiempo de CPU + GPU hasta que el frame termina, promedio de 5.</p>
        </div>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ panel */

function Code({ s }: { s: S }) {
  const num = (v: number, good: number) => <span className={v === good ? 'text-emerald-700' : 'rounded bg-red-50 px-0.5 text-red-600'}>{v}</span>
  if (s.view === 'buffer')
    return (
      <pre className="overflow-x-auto rounded-xl bg-zinc-50 p-3 font-mono text-[11.5px] leading-[1.65] text-zinc-800 ring-1 ring-inset ring-zinc-200/70">
        <span className="text-zinc-400">{'// una vez, al cargar\n'}</span>
        {'const vao = gl.createVertexArray()\ngl.bindVertexArray(vao)\ngl.bindBuffer(gl.ARRAY_BUFFER, vbo)\n'}
        {'gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false,\n  '}
        {num(s.posStride, 20)}
        {', 0)  '}
        <span className="text-zinc-400">{'// stride, offset\n'}</span>
        {'gl.vertexAttribPointer(aColor, 3, gl.FLOAT, false,\n  '}
        {num(s.colStride, 20)}
        {', '}
        {num(s.colOffset, 8)}
        {')\n'}
        <span className="text-zinc-400">{'\n// cada frame\n'}</span>
        {'gl.bindVertexArray(vao)\ngl.drawArrays(gl.TRIANGLES, 0, 3)'}
      </pre>
    )
  return (
    <pre className="overflow-x-auto rounded-xl bg-zinc-50 p-3 font-mono text-[11.5px] leading-[1.65] text-zinc-800 ring-1 ring-inset ring-zinc-200/70">
      {s.mode === 'individual' ? (
        <>
          <span className="text-zinc-400">{`// ${s.objects.toLocaleString('es-AR')} vueltas\n`}</span>
          {'for (const obj of objects) {\n  gl.useProgram(obj.material.program)\n  gl.uniform2f(uOffset, obj.x, obj.y)\n  gl.drawArrays(gl.TRIANGLES, 0, 6)\n}'}
        </>
      ) : (
        <>
          <span className="text-zinc-400">{`// ${s.materials} vueltas: todos los objetos de un material\n// ya están juntos en un buffer\n`}</span>
          {'for (const m of materials) {\n  gl.useProgram(m.program)\n  gl.bindVertexArray(m.vao)\n  gl.drawArrays(gl.TRIANGLES, 0, 6 * m.count)\n}'}
        </>
      )}
    </pre>
  )
}

function Panel({ state, set }: DemoProps<S>) {
  const s = whole(state)
  return (
    <div className="space-y-4">
      <Segmented value={s.view} onChange={(view) => set({ view })} options={[{ value: 'buffer', label: 'Buffer y VAO' }, { value: 'draws', label: 'Draw calls' }]} />
      <PanelSection title="El código">
        <Code s={s} />
      </PanelSection>
      {s.view === 'buffer' ? (
        <PanelSection title="vertexAttribPointer (bytes)">
          <Slider label="stride de aPos" value={s.posStride} min={0} max={32} step={4} format={(v) => (Math.round(v) ? `${Math.round(v)}` : '0 (pegados)')} onChange={(posStride) => set({ posStride })} />
          <Slider label="stride de aColor" value={s.colStride} min={0} max={32} step={4} format={(v) => (Math.round(v) ? `${Math.round(v)}` : '0 (pegados)')} onChange={(colStride) => set({ colStride })} />
          <Slider label="offset de aColor" value={s.colOffset} min={0} max={16} step={4} format={(v) => `${Math.round(v)}`} onChange={(colOffset) => set({ colOffset })} />
        </PanelSection>
      ) : (
        <>
          <PanelSection title="Escena">
            <Segmented value={s.mode} onChange={(mode) => set({ mode })} size="sm" options={[{ value: 'individual', label: 'Uno por objeto' }, { value: 'batched', label: 'En lotes' }]} />
            <Slider label="objetos" value={s.objects} min={100} max={5000} step={100} format={(v) => Math.round(v).toLocaleString('es-AR')} onChange={(objects) => set({ objects })} />
            <Slider label="materiales distintos" value={s.materials} min={1} max={64} step={1} format={(v) => `${Math.round(v)}`} onChange={(materials) => set({ materials })} />
            <Slider label="reloj" value={s.t} min={0} max={TIMELINE_MS} step={0.1} format={(v) => `${fmt(v, 1)} ms`} onChange={(t) => set({ t })} />
            <p className="text-[11.5px] leading-5 text-zinc-500">Modelo: ~{CALL_MS * 1000} µs de CPU por draw call. El número real depende del navegador, el driver y el estado que cambia entre llamadas.</p>
          </PanelSection>
          <PanelSection title="Medilo de verdad">
            <Measure s={s} />
          </PanelSection>
        </>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ lección */

/* ---------- ¿Dónde se usa? ---------- */

const IC = 40, IR = 15, ICELL = 14
type IMode = 'meshes' | 'instanced' | 'merged'
const IMODES: Record<IMode, { calls: number; update: string }> = {
  meshes: { calls: IC * IR, update: `${IC * IR} uniforms (una matriz por draw call)` },
  instanced: { calls: 1, update: `${IC * IR} matrices en un buffer (instanceMatrix)` },
  merged: { calls: 1, update: `reescribir ${(IC * IR * 24).toLocaleString('es-AR')} vértices` },
}

/** 600 cubos que reaccionan al cursor: la misma imagen con 600 draw calls o con 1. */
function InstancingDemo() {
  const [mode, setMode] = useState<IMode>('instanced')
  const [m, setM] = useState<[number, number]>([300, 104])
  const info = IMODES[mode]
  const cpu = info.calls * CALL_MS
  const cells = []
  for (let j = 0; j < IR; j++)
    for (let i = 0; i < IC; i++) {
      const x = i * ICELL + ICELL / 2, y = j * ICELL + ICELL / 2
      const d2 = (x - m[0]) ** 2 + (y - m[1]) ** 2
      const t = d2 < 80 * 80 ? 1 - Math.sqrt(d2) / 80 : 0
      const sz = 5 + 7 * t
      cells.push(<rect key={j * IC + i} x={x - sz / 2} y={y - sz / 2} width={sz} height={sz} rx={1.5} fill={t > 0 ? C.b : '#c4c4cc'} fillOpacity={0.45 + 0.55 * t} />)
    }
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 pb-2 pt-3">
        <Segmented size="sm" value={mode} onChange={setMode} options={[{ value: 'meshes', label: '600 Mesh' }, { value: 'instanced', label: 'InstancedMesh' }, { value: 'merged', label: 'Merge' }]} />
        <span className="font-mono text-[12px] text-zinc-600">
          draw calls: <b className={info.calls > 1 ? 'text-rose-600' : 'text-emerald-700'}>{info.calls}</b> · CPU ≈ {fmt(cpu, cpu < 1 ? 2 : 1)} ms
        </span>
      </div>
      <svg
        viewBox={`0 0 ${IC * ICELL} ${IR * ICELL}`}
        className="block w-full touch-none select-none"
        role="img"
        aria-label="Una grilla de cubos que se agrandan cerca del cursor"
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          setM([((e.clientX - r.left) / r.width) * IC * ICELL, ((e.clientY - r.top) / r.height) * IR * ICELL])
        }}
      >
        <rect width={IC * ICELL} height={IR * ICELL} fill="#fafaf9" />
        {cells}
      </svg>
      <DemoNote>mové el cursor · la imagen es la misma; cambia cuántas veces la CPU le pide a la GPU que dibuje. Por frame: {info.update}</DemoNote>
    </div>
  )
}

export default defineLesson<S>({
  id: 'm02.08',
  module: 'm02',
  slug: 'buffers-vaos-draw-calls',
  number: '02.08',
  title: 'Buffers, VAOs y draw calls',
  intro: (
    <>
      Un <b>buffer</b> son bytes en la GPU; el <b>VAO</b> guarda cómo leerlos (stride y offset de cada atributo). Cada <b>draw call</b> le cuesta tiempo a la CPU: miles de llamadas chicas son más lentas que pocas grandes.
    </>
  ),
  initial,
  Demo,
  Panel,
  steps: [
    { caption: <>Un buffer es memoria cruda: 15 floats seguidos, 60 bytes. Acá está <b>intercalado</b>: x y r g b de un vértice, después los del siguiente. La GPU no sabe qué es cada número.</>, state: { ...initial, view: 'buffer' }, duration: 4.5 },
    { caption: <><code>aPos</code>: 2 floats por vértice, y el siguiente vértice está <b>20 bytes</b> después (el stride).</>, state: {}, duration: 4.5 },
    { caption: <><code>aColor</code>: 3 floats, mismo stride, pero arranca en el byte <b>8</b> (el offset), justo después de x e y.</>, state: {}, duration: 5 },
    { caption: <>Rompelo: con offset 0, los colores salen de las posiciones. Un valor negativo como color es negro.</>, state: { colOffset: 0 }, duration: 5 },
    { caption: <>Con stride 12, cada vértice arranca a mitad del anterior: la GPU arma un triángulo con bytes ajenos.</>, state: { colOffset: 8, posStride: 12 }, duration: 5.5 },
    { caption: <>Arreglado. El VAO guarda esta configuración: cada frame alcanza con <code>bindVertexArray</code> y dibujar.</>, state: { posStride: 20 }, duration: 5 },
    { caption: <>Ahora 2000 objetos, cada uno con su draw call. Cada llamada le cuesta a la CPU unos microsegundos.</>, state: { view: 'draws', mode: 'individual', objects: 2000, materials: 4, t: 0 }, duration: 4, tween: 0.3 },
    { caption: <>Mirá el reloj: la CPU tarda 24 ms solo en <b>pedir</b> los dibujos y se pasa del presupuesto de 60 fps.</>, state: { t: 40 }, duration: 7, tween: 7 },
    { caption: <><b>En lotes</b>: los objetos de un mismo material van juntos en un buffer, cada uno con su posición ya escrita en sus vértices. Son 4 draw calls.</>, state: { mode: 'batched', t: 0 }, duration: 5, tween: 0.3 },
    { caption: <>La GPU dibuja los mismos triángulos, pero la CPU terminó en 0.05 ms. Todo lo demás del frame queda libre.</>, state: { t: 40 }, duration: 5, tween: 3 },
    { caption: <>Cada material distinto (otro shader, otra textura) corta el lote. Más materiales, más draw calls.</>, state: { materials: 64 }, duration: 5.5 },
  ],
  comparisons: [
    { id: 'offset', label: 'Rompelo', options: [{ label: 'offset 8', state: { view: 'buffer', colOffset: 8, posStride: 20, colStride: 20 } }, { label: 'offset 0', state: { view: 'buffer', colOffset: 0, posStride: 20, colStride: 20 } }, { label: 'stride 12', state: { view: 'buffer', colOffset: 8, posStride: 12, colStride: 20 } }] },
    { id: 'batch', label: 'Draw calls', options: [{ label: 'Uno por objeto', state: { view: 'draws', mode: 'individual', t: 40 } }, { label: 'En lotes', state: { view: 'draws', mode: 'batched', t: 40 } }] },
  ],
  challenges: [
    {
      id: 'color',
      goal: <>El triángulo sale negro. <b>Arreglá cómo se lee aColor</b> para que cada vértice tenga su color.</>,
      setup: { view: 'buffer', posStride: 20, colStride: 20, colOffset: 0 },
      score: readScore,
      solved: (s) => readScore(s) === 1,
      readout: (s) => <>floats bien leídos: {Math.round(readScore(s) * 15)} / 15</>,
      hints: ['Mirá en qué byte empieza el primer r.', 'Antes del color hay x e y: 2 floats de 4 bytes.'],
      solution: { colOffset: 8 },
    },
    {
      id: 'stride',
      goal: <>Alguien escribió el buffer intercalado <code>[x y r g b]</code> pero configuró mal los strides. <b>Hacé que la GPU lea bien los dos atributos.</b></>,
      setup: { view: 'buffer', posStride: 12, colStride: 0, colOffset: 8 },
      score: readScore,
      solved: (s) => readScore(s) === 1,
      readout: (s) => <>floats bien leídos: {Math.round(readScore(s) * 15)} / 15</>,
      hints: ['El stride es la distancia en bytes entre el comienzo de un vértice y el siguiente.', 'Cada vértice ocupa 5 floats × 4 bytes. Stride 0 significa "pegados", y acá no lo están.'],
      solution: { posStride: 20, colStride: 20 },
    },
    {
      id: 'budget',
      goal: <>Hacé que la CPU entre en <b>16.7 ms</b> (60 fps) sin bajar de 3000 objetos.</>,
      setup: { view: 'draws', mode: 'individual', objects: 3000, materials: 8, t: 40 },
      score: (s) => (s.objects < 3000 ? 0 : Math.min(1, BUDGET_MS / cpuMs(s))),
      solved: (s) => s.objects >= 3000 && cpuMs(s) <= BUDGET_MS,
      readout: (s) => <>CPU: {fmt(cpuMs(s), 1)} ms · {drawCalls(s).toLocaleString('es-AR')} draw calls</>,
      hints: ['Con un draw call por objeto, el tiempo crece con la cantidad de objetos.', 'Juntá en un buffer los objetos que comparten material.'],
      solution: { mode: 'batched' },
    },
  ],
  questions: [
    {
      id: 'vao',
      prompt: '¿Qué guarda un VAO?',
      step: 5,
      options: [
        { id: 'cfg', label: 'Qué buffer, tamaño, tipo, stride y offset usa cada atributo', correct: true, why: 'Es la "receta de lectura": los datos viven en los buffers.' },
        { id: 'data', label: 'Los vértices en sí', why: 'Los vértices están en el buffer (VBO); el VAO solo apunta a él.' },
        { id: 'shader', label: 'El shader compilado', why: 'El programa se activa aparte con useProgram.' },
      ],
    },
    {
      id: 'stride',
      prompt: 'Buffer intercalado [x y z nx ny nz u v] en floats de 4 bytes. ¿Stride y offset de las UV?',
      step: 2,
      options: [
        { id: 'ok', label: 'stride 32, offset 24', correct: true, why: '8 floats × 4 = 32 bytes por vértice; antes de u hay 6 floats = 24 bytes.' },
        { id: 'float', label: 'stride 8, offset 6', why: 'Eso está contado en floats, y la API pide bytes.' },
        { id: 'size', label: 'stride 8, offset 24', why: '8 bytes es el tamaño de las UV, no la distancia entre vértices.' },
        { id: 'zero', label: 'stride 0, offset 24', why: 'Stride 0 significa "pegados": leería las UV de varios vértices seguidas.' },
      ],
    },
    {
      id: 'batch',
      prompt: '¿Por qué 4 draw calls grandes son más rápidos que 2000 chicos, si dibujan lo mismo?',
      step: 9,
      options: [
        { id: 'cpu', label: 'Cada llamada tiene un costo fijo de CPU (validar, cambiar estado); con menos llamadas ese costo casi desaparece', correct: true, why: 'El trabajo de la GPU es el mismo; lo que baja es el overhead por llamada.' },
        { id: 'tris', label: 'Porque se dibujan menos triángulos', why: 'Los triángulos son exactamente los mismos.' },
        { id: 'gpu', label: 'Porque la GPU pinta más rápido los triángulos grandes', why: 'Los triángulos no cambian de tamaño: cambia cómo se agrupan.' },
      ],
    },
    {
      id: 'break',
      prompt: '¿Qué obliga a cortar un lote en otro draw call?',
      step: 10,
      options: [
        { id: 'mat', label: 'Cambiar de shader o de textura', correct: true, why: 'Un draw call usa un solo programa y un solo set de texturas.' },
        { id: 'pos', label: 'Que los objetos estén en lugares distintos', why: 'La posición puede ir en los vértices o en un atributo por instancia.' },
        { id: 'count', label: 'Superar los 3 vértices', why: 'Un draw call puede dibujar millones de triángulos.' },
      ],
    },
  ],
  uses: [
    {
      tag: 'Web',
      title: 'Miles de objetos: InstancedMesh',
      body: (
        <>
          Un campo de 2000 cubos que reaccionan al mouse: con un <code>Mesh</code> por cubo son 2000 draw calls y la CPU no llega a 60 fps. Con <code>InstancedMesh</code> es <b>uno</b>: la geometría se manda una vez y cada cubo trae su matriz en un atributo por instancia (<code>instanceMatrix</code>).
        </>
      ),
      code: 'const cubes = new THREE.InstancedMesh(geometry, material, 2000)\ncubes.setMatrixAt(i, matrix) // por cada cubo\ncubes.instanceMatrix.needsUpdate = true',
      Demo: InstancingDemo,
    },
    {
      tag: 'Motores 3D',
      title: 'Una ciudad estática: merge',
      body: (
        <>
          Edificios que nunca se mueven: se juntan en una sola geometría y salen en un draw call. Lo que se pierde: ya no se pueden mover, ocultar ni descartar de a uno (si un edificio está fuera de cámara, se dibuja igual).
        </>
      ),
      code: "// mergeGeometries: de three/addons/utils/BufferGeometryUtils.js\nconst city = new THREE.Mesh(mergeGeometries(buildings), material)",
    },
    {
      tag: 'Juegos',
      title: 'Atlas de texturas para no cortar el lote',
      body: (
        <>
          Cada textura distinta corta el lote. Un juego 2D con 300 sprites distintos los empaqueta en un <b>atlas</b>, una sola imagen grande: cada sprite lee su pedacito con sus UV y todos salen en un draw call.
        </>
      ),
      code: '// uRegion = (x, y, ancho, alto) del sprite dentro del atlas\nvec2 uv = uRegion.xy + vUv * uRegion.zw;',
    },
  ],
  video: { title: 'Hello Triangle: VBO, VAO y vertexAttribPointer', source: 'LearnOpenGL (artículo)', url: 'https://learnopengl.com/Getting-started/Hello-Triangle' },
  links: [
    { label: 'WebGL2 Fundamentals: atributos, stride y offset', url: 'https://webgl2fundamentals.org/webgl/lessons/webgl-attributes.html' },
    { label: 'WebGL2 Fundamentals: cómo funciona', url: 'https://webgl2fundamentals.org/webgl/lessons/webgl-how-it-works.html' },
  ],
})
