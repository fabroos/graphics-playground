/**
 * @pg/gl — WebGL2 crudo, sin magia: lo justo para no repetir boilerplate y para que
 * los errores de shader se lean bien (con número de línea).
 */
export * from './geometry.ts'

export class ShaderError extends Error {
  constructor(
    message: string,
    readonly log: string,
    readonly source: string,
  ) {
    super(message)
    this.name = 'ShaderError'
  }
}

export function getContext(canvas: HTMLCanvasElement | OffscreenCanvas, opts: WebGLContextAttributes = {}): WebGL2RenderingContext {
  const gl = canvas.getContext('webgl2', { antialias: false, preserveDrawingBuffer: true, ...opts }) as WebGL2RenderingContext | null
  if (!gl) throw new Error('WebGL2 no está disponible en este navegador')
  return gl
}

/**
 * Convierte el log del compilador ("ERROR: 0:12: ...") en algo legible: el mensaje y
 * la línea culpable con contexto.
 */
export function formatShaderLog(source: string, log: string): string {
  const lines = source.split('\n')
  const out: string[] = []
  for (const raw of log.split('\n')) {
    const m = /^(?:ERROR|WARNING): \d+:(\d+): (.*)$/.exec(raw.trim())
    if (!m) {
      if (raw.trim()) out.push(raw.trim())
      continue
    }
    const n = Number(m[1])
    out.push(`línea ${n}: ${m[2]}`)
    for (let i = Math.max(1, n - 1); i <= Math.min(lines.length, n + 1); i++) out.push(`${i === n ? '>' : ' '} ${String(i).padStart(3)} | ${lines[i - 1]}`)
  }
  return out.join('\n')
}

export function compileShader(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const sh = gl.createShader(type)
  if (!sh) throw new Error('createShader falló')
  gl.shaderSource(sh, source)
  gl.compileShader(sh)
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(sh) ?? ''
    gl.deleteShader(sh)
    const kind = type === gl.VERTEX_SHADER ? 'vertex' : 'fragment'
    throw new ShaderError(`Error compilando el ${kind} shader:\n${formatShaderLog(source, log)}`, log, source)
  }
  return sh
}

export function createProgram(gl: WebGL2RenderingContext, vertex: string, fragment: string): WebGLProgram {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vertex)
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fragment)
  const p = gl.createProgram()
  if (!p) throw new Error('createProgram falló')
  gl.attachShader(p, vs)
  gl.attachShader(p, fs)
  gl.linkProgram(p)
  gl.deleteShader(vs)
  gl.deleteShader(fs)
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(p) ?? ''
    gl.deleteProgram(p)
    throw new ShaderError(`Error linkeando el programa:\n${log}`, log, '')
  }
  return p
}

export function createBuffer(gl: WebGL2RenderingContext, data: BufferSource, target: number = gl.ARRAY_BUFFER, usage: number = gl.STATIC_DRAW): WebGLBuffer {
  const b = gl.createBuffer()
  if (!b) throw new Error('createBuffer falló')
  gl.bindBuffer(target, b)
  gl.bufferData(target, data, usage)
  return b
}

export interface AttribSpec {
  data: Float32Array
  size: number
}

/** Crea un VAO con un buffer por atributo. Los atributos que el programa no usa se ignoran. */
export function createVAO(gl: WebGL2RenderingContext, program: WebGLProgram, attribs: Record<string, AttribSpec>, indices?: Uint16Array | Uint32Array) {
  const vao = gl.createVertexArray()
  if (!vao) throw new Error('createVertexArray falló')
  gl.bindVertexArray(vao)
  const buffers: Record<string, WebGLBuffer> = {}
  for (const [name, spec] of Object.entries(attribs)) {
    const loc = gl.getAttribLocation(program, name)
    if (loc < 0) continue
    buffers[name] = createBuffer(gl, spec.data as BufferSource)
    gl.enableVertexAttribArray(loc)
    gl.vertexAttribPointer(loc, spec.size, gl.FLOAT, false, 0, 0)
  }
  if (indices) buffers.__index = createBuffer(gl, indices as BufferSource, gl.ELEMENT_ARRAY_BUFFER)
  gl.bindVertexArray(null)
  return { vao, buffers }
}

export type UniformValue = number | boolean | ArrayLike<number>

/** Setea un uniform según su tipo declarado en el shader (float, vec*, mat*, int, bool, sampler). */
export function setUniform(gl: WebGL2RenderingContext, program: WebGLProgram, name: string, value: UniformValue) {
  const loc = gl.getUniformLocation(program, name)
  if (!loc) return false
  const info = uniformInfo(gl, program, name)
  if (!info) return false
  const v = typeof value === 'boolean' ? (value ? 1 : 0) : value
  const arr = typeof v === 'number' ? [v] : Array.from(v)
  switch (info.type) {
    case gl.FLOAT: gl.uniform1f(loc, arr[0]); break
    case gl.FLOAT_VEC2: gl.uniform2fv(loc, arr); break
    case gl.FLOAT_VEC3: gl.uniform3fv(loc, arr); break
    case gl.FLOAT_VEC4: gl.uniform4fv(loc, arr); break
    case gl.FLOAT_MAT3: gl.uniformMatrix3fv(loc, false, arr); break
    case gl.FLOAT_MAT4: gl.uniformMatrix4fv(loc, false, arr); break
    case gl.INT: case gl.BOOL: case gl.SAMPLER_2D: gl.uniform1i(loc, arr[0]); break
    default: throw new Error(`Tipo de uniform no soportado para "${name}"`)
  }
  return true
}

const infoCache = new WeakMap<WebGLProgram, Map<string, WebGLActiveInfo>>()
function uniformInfo(gl: WebGL2RenderingContext, program: WebGLProgram, name: string) {
  let m = infoCache.get(program)
  if (!m) {
    m = new Map()
    const n = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) as number
    for (let i = 0; i < n; i++) {
      const info = gl.getActiveUniform(program, i)
      if (info) m.set(info.name.replace(/\[0\]$/, ''), info)
    }
    infoCache.set(program, m)
  }
  return m.get(name)
}

/** Lee píxeles RGBA8. Ojo: la fila 0 es la de ABAJO (convención de OpenGL). */
export function readPixels(gl: WebGL2RenderingContext, x = 0, y = 0, w = gl.drawingBufferWidth, h = gl.drawingBufferHeight) {
  const out = new Uint8Array(w * h * 4)
  gl.readPixels(x, y, w, h, gl.RGBA, gl.UNSIGNED_BYTE, out)
  return out
}

/** Compara dos imágenes RGBA: cuántos píxeles difieren más que `tolerance` en algún canal. */
export function comparePixels(a: Uint8Array, b: Uint8Array, tolerance = 2) {
  if (a.length !== b.length) throw new Error('Tamaños distintos')
  let diff = 0
  for (let i = 0; i < a.length; i += 4) {
    if (Math.abs(a[i] - b[i]) > tolerance || Math.abs(a[i + 1] - b[i + 1]) > tolerance || Math.abs(a[i + 2] - b[i + 2]) > tolerance || Math.abs(a[i + 3] - b[i + 3]) > tolerance) diff++
  }
  return { diff, total: a.length / 4, ratio: diff / (a.length / 4) }
}
