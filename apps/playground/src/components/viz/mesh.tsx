'use client'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createProgram, createVAO, getContext, setUniform, type UniformValue } from '@pg/gl'
import { clipPolygon, fan, interpolatePerspective, rasterize, toNDC, toScreen, type ClipVertex } from '@pg/gl/soft'
import { clamp, pixelDiff, type UniformValues } from '@/lib/glsl'
import { fmt } from './colors'
import { cn } from '@/lib/cn'

/**
 * Shaders con geometría: vertex + fragment sobre una malla indexada. A diferencia de LiveShader,
 * acá el código se muestra entero (atributos, varyings y salida declarados a la vista); solo se
 * agrega la versión, la precisión y uResolution.
 */
const VPRE = `#version 300 es
uniform vec2 uResolution;
`
const FPRE = `#version 300 es
precision highp float;
uniform vec2 uResolution;
`
const strip = (src: string) => src.replace(/[ \t]*\/\/@[\w ]+$/gm, '')

export interface Mesh {
  /** Identifica la malla (si cambia, se suben los buffers de nuevo). */
  key: string
  /** Atributos por vértice: nombre → { tamaño, datos }. */
  attribs: Record<string, { size: number; data: number[] }>
  /** Triángulos (índices de a tres). */
  index: number[]
}

export interface MeshDef<S> {
  aspect: number
  background: readonly number[]
  mesh: (s: S) => Mesh
  vertex: (s: S) => string
  fragment: (s: S) => string
  uniforms: (s: S) => UniformValues
  /** Varyings `flat`: el fragmento recibe el valor del último vértice del triángulo (como GL). */
  flat?: (s: S) => boolean
  /** Back-face culling (frente = antihorario en pantalla, como el default de GL). */
  cull?: (s: S) => boolean
  /** Depth test (LESS), con el depth buffer limpio en 1 en cada frame. */
  depth?: (s: S) => boolean
  /** Gemelo del vertex shader: posición en clip space y varyings (en un orden propio). */
  twinVertex: (s: S, attr: (name: string) => number[], res: readonly [number, number]) => { pos: number[]; out: number[] }
  /** Gemelo del fragment shader: varyings interpolados → color. */
  twinFragment: (s: S, v: number[], res: readonly [number, number]) => readonly number[]
}

/** Atributos del vértice i. */
const attrOf = (m: Mesh, i: number) => (name: string) => {
  const a = m.attribs[name]
  return a.data.slice(i * a.size, i * a.size + a.size)
}

/** Vértices ya procesados por el gemelo del vertex shader (para dibujar la malla encima). */
export function twinVertices<S>(def: MeshDef<S>, s: S, res: readonly [number, number]) {
  const m = def.mesh(s)
  const n = m.attribs[Object.keys(m.attribs)[0]].data.length / m.attribs[Object.keys(m.attribs)[0]].size
  return { mesh: m, verts: Array.from({ length: n }, (_, i) => def.twinVertex(s, attrOf(m, i), res)) }
}

/** La imagen que da el gemelo, con la fila 0 abajo (como readPixels). */
export function meshTwinPixels<S>(def: MeshDef<S>, s: S, w: number, h: number) {
  const res: [number, number] = [w, h]
  const { mesh, verts } = twinVertices(def, s, res)
  const color = new Float32Array(w * h * 3)
  for (let i = 0; i < w * h; i++) color.set(def.background.slice(0, 3), i * 3)
  const flat = def.flat?.(s) ?? false
  const useDepth = def.depth?.(s) ?? false
  const depth = new Float64Array(w * h).fill(1)
  for (let t = 0; t + 2 < mesh.index.length; t += 3) {
    const ids = [mesh.index[t], mesh.index[t + 1], mesh.index[t + 2]]
    const tri: ClipVertex[] = ids.map((i) => ({ pos: verts[i].pos, attrs: flat ? verts[ids[2]].out : verts[i].out }))
    for (const sub of fan(clipPolygon(tri))) {
      const scr = sub.map((v) => toScreen(toNDC(v.pos), { x: 0, y: 0, w, h }))
      const r = rasterize(scr, w, h, def.cull?.(s) ? 'back' : 'none')
      for (const f of r.fragments) {
        if (useDepth) {
          const z = f.bary[0] * scr[0][2] + f.bary[1] * scr[1][2] + f.bary[2] * scr[2][2]
          const k = f.y * w + f.x
          if (!(z < depth[k])) continue
          depth[k] = z
        }
        const v = interpolatePerspective(f.bary, sub.map((x) => x.attrs), sub.map((x) => x.pos[3]))
        color.set(def.twinFragment(s, v, res).slice(0, 3), (f.y * w + f.x) * 3)
      }
    }
  }
  const out = new Uint8Array(w * h * 4)
  for (let i = 0; i < w * h; i++) {
    for (let k = 0; k < 3; k++) out[i * 4 + k] = Math.round(clamp(color[i * 3 + k], 0, 1) * 255)
    out[i * 4 + 3] = 255
  }
  return out
}

export const meshScoreRes = (aspect: number): [number, number] => [96, Math.round(96 / aspect)]
export function meshStateDiff<S>(def: MeshDef<S>, a: S, b: S) {
  const [w, h] = meshScoreRes(def.aspect)
  return pixelDiff(meshTwinPixels(def, a, w, h), meshTwinPixels(def, b, w, h))
}

/** Píxeles cubiertos (≈ veces que corre el fragment shader): suma de áreas en pantalla. */
export function coveredPixels<S>(def: MeshDef<S>, s: S, w: number, h: number) {
  const { mesh, verts } = twinVertices(def, s, [w, h])
  let area = 0
  for (let t = 0; t + 2 < mesh.index.length; t += 3) {
    const p = [0, 1, 2].map((k) => toScreen(toNDC(verts[mesh.index[t + k]].pos), { x: 0, y: 0, w, h }))
    area += Math.abs((p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[1][1] - p[0][1]) * (p[2][0] - p[0][0])) / 2
  }
  return area
}

type Ctx = { gl: WebGL2RenderingContext; programs: Map<string, WebGLProgram>; vao?: { key: string; vao: WebGLVertexArrayObject } }
function drawMesh<S>(c: Ctx, def: MeshDef<S>, s: S) {
  const { gl } = c
  const vs = strip(def.vertex(s)), fs = strip(def.fragment(s))
  const pkey = vs + '\u0000' + fs
  let prog = c.programs.get(pkey)
  if (!prog) {
    prog = createProgram(gl, VPRE + vs, FPRE + fs)
    c.programs.set(pkey, prog)
  }
  const m = def.mesh(s)
  const vkey = pkey + '\u0000' + m.key
  if (c.vao?.key !== vkey) {
    if (c.vao) gl.deleteVertexArray(c.vao.vao)
    const attribs = Object.fromEntries(Object.entries(m.attribs).map(([k, a]) => [k, { size: a.size, data: new Float32Array(a.data) }]))
    c.vao = { key: vkey, vao: createVAO(gl, prog, attribs, new Uint16Array(m.index)).vao }
  }
  const bg = def.background
  gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight)
  gl.clearColor(bg[0], bg[1], bg[2], 1)
  if (def.depth?.(s)) {
    gl.enable(gl.DEPTH_TEST)
    gl.depthFunc(gl.LESS)
    gl.depthMask(true)
    gl.clearDepth(1)
  } else gl.disable(gl.DEPTH_TEST)
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
  gl.useProgram(prog)
  setUniform(gl, prog, 'uResolution', [gl.drawingBufferWidth, gl.drawingBufferHeight])
  for (const [k, v] of Object.entries(def.uniforms(s))) setUniform(gl, prog, k, v as UniformValue)
  if (def.cull?.(s)) {
    gl.enable(gl.CULL_FACE)
    gl.cullFace(gl.BACK)
    gl.frontFace(gl.CCW)
  } else gl.disable(gl.CULL_FACE)
  gl.bindVertexArray(c.vao.vao)
  gl.drawElements(gl.TRIANGLES, m.index.length, gl.UNSIGNED_SHORT, 0)
  gl.bindVertexArray(null)
}

export function MeshShader<S>({ def, s, width, className, children }: { def: MeshDef<S>; s: S; width: number; className?: string; children?: ReactNode }) {
  const height = Math.round(width / def.aspect)
  const canvas = useRef<HTMLCanvasElement>(null)
  const ctx = useRef<Ctx | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    if (!canvas.current) return
    try {
      ctx.current = { gl: getContext(canvas.current), programs: new Map() }
    } catch (e) {
      setError((e as Error).message)
    }
    return () => {
      ctx.current = null
    }
  }, [])
  useEffect(() => {
    if (!ctx.current) return
    try {
      drawMesh(ctx.current, def, s)
      if (error) setError(null)
    } catch (e) {
      setError((e as Error).message)
    }
  })
  return (
    <div className={cn('relative', className)}>
      <canvas ref={canvas} width={width} height={height} className="block h-auto w-full" />
      {children && <div className="pointer-events-none absolute inset-0 [&_svg]:pointer-events-auto">{children}</div>}
      {error && (
        <div data-gl-error className="absolute inset-0 grid place-items-center bg-white/90 p-6">
          <pre className="max-w-full overflow-auto whitespace-pre-wrap font-mono text-[12px] text-rose-700">{error}</pre>
        </div>
      )}
    </div>
  )
}

/** Renderiza fuera de pantalla y devuelve los píxeles (para tests). */
export function renderMeshPixels<S>(def: MeshDef<S>, s: S, w: number, h: number) {
  const cv = document.createElement('canvas')
  cv.width = w
  cv.height = h
  const c: Ctx = { gl: getContext(cv, { antialias: false }), programs: new Map() }
  drawMesh(c, def, s)
  const out = new Uint8Array(w * h * 4)
  c.gl.readPixels(0, 0, w, h, c.gl.RGBA, c.gl.UNSIGNED_BYTE, out)
  c.gl.getExtension('WEBGL_lose_context')?.loseContext()
  return out
}

/** Como ShaderStage, para mallas: en un desafío con objetivo, los dos lado a lado. */
export function MeshStage<S>({ def, s, target, width = 720, overlay }: { def: MeshDef<S>; s: S; target?: S | null; width?: number; overlay?: ReactNode }) {
  const diff = useMemo(() => (target ? meshStateDiff(def, s, target) : 0), [def, s, target])
  if (!target)
    return (
      <MeshShader def={def} s={s} width={width}>
        {overlay}
      </MeshShader>
    )
  const half = Math.round(width / 2)
  return (
    <div className="bg-zinc-950 p-3">
      <div className="grid grid-cols-2 gap-3">
        {[
          { label: 'Tu shader', st: s, ov: overlay },
          { label: 'Objetivo', st: target, ov: null },
        ].map(({ label, st, ov }) => (
          <div key={label}>
            <div className="mb-1.5 flex justify-between text-[11.5px] font-medium text-zinc-400">
              <span>{label}</span>
              {label === 'Tu shader' && <span className="font-mono">{fmt((1 - diff) * 100, 1)}% igual</span>}
            </div>
            <MeshShader def={def} s={st} width={half} className="overflow-hidden rounded-lg">
              {ov}
            </MeshShader>
          </div>
        ))}
      </div>
    </div>
  )
}

/** Malla de grilla: (cols+1)·(rows+1) vértices en [x0,x1]×[y0,y1], con uv de 0 a 1. */
export function gridMesh(cols: number, rows: number, [x0, x1]: [number, number], [y0, y1]: [number, number]): Mesh {
  const pos: number[] = [], uv: number[] = [], index: number[] = []
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= cols; i++) {
      const u = i / cols, v = j / rows
      pos.push(x0 + (x1 - x0) * u, y0 + (y1 - y0) * v)
      uv.push(u, v)
    }
  const id = (i: number, j: number) => j * (cols + 1) + i
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) index.push(id(i, j), id(i + 1, j), id(i + 1, j + 1), id(i, j), id(i + 1, j + 1), id(i, j + 1))
  return { key: `grid:${cols}x${rows}:${x0},${x1},${y0},${y1}`, attribs: { aPos: { size: 2, data: pos }, aUv: { size: 2, data: uv } }, index }
}
