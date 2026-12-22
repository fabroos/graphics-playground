'use client'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createProgram, getContext, setUniform, type UniformValue } from '@pg/gl'
import { pixelDiff, twinPixels, type Twin, type UniformValues } from '@/lib/glsl'
import { fmt } from './colors'
import { cn } from '@/lib/cn'

/** Lo que el componente agrega antes del cuerpo de cada fragment shader. */
export const PRELUDE = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform vec2 uResolution;
`
/** Triángulo que cubre la pantalla, sin buffers: los vértices salen de gl_VertexID. */
const VERT = `#version 300 es
out vec2 vUv;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`

/** Quita las marcas `//@tag` que usa el modo play para resaltar líneas. */
export const stripTags = (src: string) => src.replace(/[ \t]*\/\/@[\w ]+$/gm, '')
const fullSource = (body: string) => PRELUDE + stripTags(body)

type Programs = Map<string, WebGLProgram>
function draw(gl: WebGL2RenderingContext, programs: Programs, body: string, uniforms: UniformValues) {
  let prog = programs.get(body)
  if (!prog) {
    prog = createProgram(gl, VERT, fullSource(body))
    programs.set(body, prog)
  }
  gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight)
  gl.useProgram(prog)
  setUniform(gl, prog, 'uResolution', [gl.drawingBufferWidth, gl.drawingBufferHeight])
  for (const [k, v] of Object.entries(uniforms)) setUniform(gl, prog, k, v as UniformValue)
  gl.drawArrays(gl.TRIANGLES, 0, 3)
}

/** Fragment shader en vivo sobre un triángulo de pantalla completa. */
export function LiveShader({ body, uniforms, width, height, className, children }: { body: string; uniforms: UniformValues; width: number; height: number; className?: string; children?: ReactNode }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const ctx = useRef<{ gl: WebGL2RenderingContext; programs: Programs } | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    if (!canvas.current) return
    try {
      const gl = getContext(canvas.current)
      gl.bindVertexArray(gl.createVertexArray())
      ctx.current = { gl, programs: new Map() }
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
      draw(ctx.current.gl, ctx.current.programs, body, uniforms)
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

let checker: WebGL2RenderingContext | null = null
const verdicts = new Map<string, CompileError[]>()
export type CompileError = { line: number | null; message: string }
/**
 * Compila un cuerpo de fragment shader con el compilador GLSL real del navegador (en un contexto
 * oculto) y devuelve los errores, con el número de línea del cuerpo tal como lo muestra ShaderCode.
 */
export function compileErrors(body: string): CompileError[] {
  const hit = verdicts.get(body)
  if (hit) return hit
  if (!checker) checker = document.createElement('canvas').getContext('webgl2')
  const gl = checker
  if (!gl) return []
  const sh = gl.createShader(gl.FRAGMENT_SHADER)!
  gl.shaderSource(sh, fullSource(body))
  gl.compileShader(sh)
  const out: CompileError[] = []
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const offset = PRELUDE.split('\n').length - 1 + (body.match(/^\n*/)?.[0].length ?? 0)
    for (const raw of (gl.getShaderInfoLog(sh) ?? '').split('\n')) {
      const m = raw.match(/^ERROR:\s*\d+:(\d+):\s*(.*)$/)
      if (m) out.push({ line: Number(m[1]) - offset, message: m[2].trim() })
      else if (raw.trim() && !/compilation errors/i.test(raw)) out.push({ line: null, message: raw.trim() })
    }
  }
  gl.deleteShader(sh)
  verdicts.set(body, out)
  return out
}

/** Renderiza un shader fuera de pantalla y devuelve los píxeles (para tests). */
export function renderShaderPixels(body: string, uniforms: UniformValues, w: number, h: number) {
  const cv = document.createElement('canvas')
  cv.width = w
  cv.height = h
  const gl = getContext(cv, { antialias: false })
  gl.bindVertexArray(gl.createVertexArray())
  draw(gl, new Map(), body, uniforms)
  const out = new Uint8Array(w * h * 4)
  gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, out)
  gl.getExtension('WEBGL_lose_context')?.loseContext()
  return out
}

/** Lo que define una lección de shaders: cuerpo GLSL, uniforms y su gemelo en TS, todo según el estado. */
export interface ShaderDef<S> {
  /** Ancho / alto del lienzo. */
  aspect: number
  body: (s: S) => string
  uniforms: (s: S) => UniformValues
  twin: (s: S) => Twin
}

/** Resolución chica con la que se puntúan los desafíos (rápida y estable). */
export const scoreRes = (aspect: number): [number, number] => [72, Math.round(72 / aspect)]
/** Fracción de píxeles distintos entre dos estados, calculada con el gemelo. */
export function stateDiff<S>(def: ShaderDef<S>, a: S, b: S) {
  const [w, h] = scoreRes(def.aspect)
  return pixelDiff(twinPixels(def.twin(a), w, h), twinPixels(def.twin(b), w, h))
}

const indent = (l: string) => l.length - l.trimStart().length

/** Código del shader con números de línea, líneas resaltadas (por marca) y el valor vivo de cada uniform. */
export function ShaderCode({ body, focus, uniforms, error, className }: { body: string; focus?: string; uniforms?: UniformValues; /** Marca de las líneas que no compilan (se pintan en rojo). */ error?: string; className?: string }) {
  const tags = new Set((focus ?? '').split(/\s+/).filter(Boolean))
  const lines = body.replace(/^\n+|\n+$/g, '').split('\n')
  return (
    <pre className={cn('rounded-xl bg-zinc-950 py-3 font-mono text-[11px] leading-[1.7] text-zinc-300', className)}>
      {lines.map((raw, i) => {
        const tag = raw.match(/\/\/@([\w ]+)$/)?.[1].split(' ') ?? []
        const line = raw.replace(/[ \t]*\/\/@[\w ]+$/, '')
        const bad = !!error && tag.includes(error)
        const hl = !bad && tag.some((t) => tags.has(t))
        const u = line.match(/^\s*uniform\s+\w+\s+(\w+);/)?.[1]
        const val = u && uniforms?.[u] !== undefined ? uniforms[u] : undefined
        return (
          <div key={i} className={cn('flex px-3', hl && 'bg-amber-300/15', bad && 'bg-rose-500/20')}>
            <span className={cn('w-7 shrink-0 select-none pr-2 text-right', hl ? 'text-amber-300' : bad ? 'text-rose-400' : 'text-zinc-600')}>{i + 1}</span>
            <span className={cn('min-w-0 whitespace-pre-wrap break-words', (hl || bad) && 'text-white', bad && 'underline decoration-rose-400 decoration-wavy underline-offset-4')} style={{ paddingLeft: `${indent(line) + 2}ch`, textIndent: `-2ch` }}>
              {line.trimStart() || ' '}
              {val !== undefined && <span className="text-emerald-400">{'  // = ' + (typeof val === 'number' ? fmt(val, 2) : `(${Array.from(val).map((x) => fmt(x, 2)).join(', ')})`)}</span>}
            </span>
          </div>
        )
      })}
    </pre>
  )
}

/**
 * El escenario de una lección de shaders. En un desafío con objetivo, muestra el objetivo al
 * lado del shader del usuario y cuánto difieren.
 */
export function ShaderStage<S>({ def, s, target, width = 720, overlay }: { def: ShaderDef<S>; s: S; target?: S | null; width?: number; overlay?: ReactNode }) {
  const h = Math.round(width / def.aspect)
  const diff = useMemo(() => (target ? stateDiff(def, s, target) : 0), [def, s, target])
  if (!target)
    return (
      <LiveShader body={def.body(s)} uniforms={def.uniforms(s)} width={width} height={h}>
        {overlay}
      </LiveShader>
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
            <LiveShader body={def.body(st)} uniforms={def.uniforms(st)} width={half} height={Math.round(half / def.aspect)} className="overflow-hidden rounded-lg">
              {ov}
            </LiveShader>
          </div>
        ))}
      </div>
    </div>
  )
}

/** Estado objetivo de un desafío de diff de píxeles (`target: { state }`), o null. */
export function targetState<S>(challenge: { target?: Record<string, unknown> } | null, initial: S): S | null {
  const t = challenge?.target?.state as Partial<S> | undefined
  return t ? { ...initial, ...t } : null
}
