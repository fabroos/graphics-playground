/**
 * La GPU real (Chromium, SwiftShader) como oráculo del pipeline por software.
 */
import { describe, expect, it } from 'vitest'
import { createProgram, createVAO, getContext, readPixels, setUniform, ShaderError, cube } from '../src/index.ts'
import { createFramebuffer, drawTriangles, rasterize, toScreen, type ClipVertex } from '../src/soft/index.ts'
import { mat4, vec4 } from '@pg/math'

const VS = `#version 300 es
in vec4 aPos;
in vec3 aColor;
uniform mat4 uMVP;
out vec3 vColor;
void main() { vColor = aColor; gl_Position = uMVP * aPos; }`
const FS = `#version 300 es
precision highp float;
in vec3 vColor;
out vec4 outColor;
void main() { outColor = vec4(vColor, 1.0); }`

function setup(size: number) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const gl = getContext(canvas)
  const prog = createProgram(gl, VS, FS)
  gl.useProgram(prog)
  return { gl, prog }
}

function gpuCoverage(size: number, ndc: number[][], cull: boolean) {
  const { gl, prog } = setup(size)
  const { vao } = createVAO(gl, prog, {
    aPos: { data: new Float32Array(ndc.flatMap((p) => [p[0], p[1], 0, 1])), size: 4 },
    aColor: { data: new Float32Array(9).fill(1), size: 3 },
  })
  setUniform(gl, prog, 'uMVP', mat4.create())
  if (cull) gl.enable(gl.CULL_FACE)
  gl.viewport(0, 0, size, size)
  gl.clearColor(0, 0, 0, 1)
  gl.clear(gl.COLOR_BUFFER_BIT)
  gl.bindVertexArray(vao)
  gl.drawArrays(gl.TRIANGLES, 0, 3)
  const px = readPixels(gl)
  const mask = new Set<string>()
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (px[(y * size + x) * 4] > 127) mask.add(`${x},${y}`)
  return mask
}

describe('@pg/gl contra la GPU', () => {
  it('el rasterizado por software cubre los mismos píxeles que la GPU', () => {
    const size = 48
    const tris = [
      [[-0.83, -0.71], [0.77, -0.52], [0.05, 0.88]],
      [[-1, -1], [1, -1], [-1, 1]],
      [[-0.4, 0.9], [-0.95, -0.3], [0.9, 0.1]],
    ]
    for (const ndc of tris) {
      const gpu = gpuCoverage(size, ndc, false)
      const soft = new Set(rasterize(ndc.map((p) => toScreen([p[0], p[1], 0], { x: 0, y: 0, w: size, h: size })), size, size).fragments.map((f) => `${f.x},${f.y}`))
      let diff = 0
      for (const k of gpu) if (!soft.has(k)) diff++
      for (const k of soft) if (!gpu.has(k)) diff++
      expect(gpu.size).toBeGreaterThan(100)
      // toleramos una diferencia mínima en píxeles exactamente sobre un borde (precisión subpíxel de la GPU)
      expect(diff, `diferencia de cobertura (de ${gpu.size} px)`).toBeLessThanOrEqual(2)
    }
  })

  it('culling: un triángulo CW no se dibuja con CULL_FACE', () => {
    expect(gpuCoverage(32, [[-0.8, -0.8], [0, 0.8], [0.8, -0.8]], true).size).toBe(0)
    expect(gpuCoverage(32, [[-0.8, -0.8], [0.8, -0.8], [0, 0.8]], true).size).toBeGreaterThan(100)
  })

  it('cubo con perspectiva y depth test: GPU y software coinciden en casi todos los píxeles', () => {
    const size = 64
    const { gl, prog } = setup(size)
    const c = cube()
    const { vao } = createVAO(gl, prog, { aPos: { data: new Float32Array(Array.from({ length: 24 }, (_, i) => [c.positions[i * 3], c.positions[i * 3 + 1], c.positions[i * 3 + 2], 1]).flat()), size: 4 }, aColor: { data: c.colors, size: 3 } }, c.indices)
    const proj = mat4.perspective(mat4.create(), 0.9, 1, 0.1, 10)
    const view = mat4.lookAt(mat4.create(), [1.6, 1.2, 2.2], [0, 0, 0], [0, 1, 0])
    const mvp = mat4.multiply(mat4.create(), proj, view)
    setUniform(gl, prog, 'uMVP', mvp)
    gl.enable(gl.DEPTH_TEST)
    gl.enable(gl.CULL_FACE)
    gl.viewport(0, 0, size, size)
    gl.clearColor(0, 0, 0, 1)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    gl.bindVertexArray(vao)
    gl.drawElements(gl.TRIANGLES, 36, gl.UNSIGNED_SHORT, 0)
    const gpu = readPixels(gl)

    const verts: ClipVertex[] = Array.from(c.indices, (i) => ({
      pos: Array.from(vec4.transformMat4([0, 0, 0, 0], [c.positions[i * 3], c.positions[i * 3 + 1], c.positions[i * 3 + 2], 1], mvp)),
      attrs: [c.colors[i * 3], c.colors[i * 3 + 1], c.colors[i * 3 + 2]],
    }))
    const fb = createFramebuffer(size, size, [0, 0, 0, 1])
    drawTriangles(fb, verts, { width: size, height: size, depth: 'less', cull: 'back' })
    let diff = 0
    for (let i = 0; i < size * size; i++) for (let k = 0; k < 3; k++) if (Math.abs(gpu[i * 4 + k] - Math.round(fb.color[i * 4 + k] * 255)) > 3) { diff++; break }
    expect(diff / (size * size)).toBeLessThan(0.01)
  })

  it('los errores de shader traen la línea', () => {
    const canvas = document.createElement('canvas')
    const gl = getContext(canvas)
    const bad = `#version 300 es\nprecision highp float;\nout vec4 o;\nvoid main() {\n  o = vec4(oops);\n}`
    try {
      createProgram(gl, VS, bad)
      expect.unreachable()
    } catch (e) {
      expect(e).toBeInstanceOf(ShaderError)
      expect((e as Error).message).toContain('línea 5')
    }
  })
})
