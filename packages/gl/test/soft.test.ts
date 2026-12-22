import { describe, expect, it } from 'vitest'
import { blend, clipPolygon, createFramebuffer, drawTriangles, edge, fan, interpolateLinear, interpolatePerspective, isInside, rasterize, toNDC, toScreen, type ClipVertex } from '../src/soft/index.ts'
import { cube } from '../src/geometry.ts'
import { formatShaderLog } from '../src/index.ts'

const v = (x: number, y: number, z = 0, w = 1, attrs: number[] = []): ClipVertex => ({ pos: [x, y, z, w], attrs })

describe('soft: rasterización', () => {
  it('edge function: positivo a la izquierda (y arriba)', () => {
    expect(edge([0, 0], [1, 0], [0.5, 1])).toBeGreaterThan(0)
    expect(edge([0, 0], [1, 0], [0.5, -1])).toBeLessThan(0)
  })

  it('un triángulo rectángulo de 8×8 cubre 28 píxeles: la hipotenusa no es top-left', () => {
    const r = rasterize([[0, 0], [8, 0], [0, 8]], 16, 16)
    // centros (x+.5, y+.5) con x + y + 1 < 8 → 1+2+…+7 = 28; los 8 centros que caen justo sobre
    // la hipotenusa (borde derecho) no se pintan por la regla top-left
    expect(r.frontFacing).toBe(true)
    expect(r.fragments.length).toBe(28)
    for (const f of r.fragments) expect(f.bary[0] + f.bary[1] + f.bary[2]).toBeCloseTo(1, 9)
  })

  it('dos triángulos que comparten un borde no pintan ningún píxel dos veces ni dejan huecos', () => {
    const W = 32
    for (const quad of [
      [[1.3, 2.1], [29.7, 3.4], [27.2, 30.1], [2.6, 25.5]],
      [[0, 0], [16, 0], [16, 16], [0, 16]],
      [[4, 4], [28, 4], [28, 20], [4, 20]],
    ]) {
      const count = new Map<string, number>()
      for (const tri of [[quad[0], quad[1], quad[2]], [quad[0], quad[2], quad[3]]])
        for (const f of rasterize(tri, W, W).fragments) count.set(`${f.x},${f.y}`, (count.get(`${f.x},${f.y}`) ?? 0) + 1)
      expect([...count.values()].every((n) => n === 1)).toBe(true)
    }
    // un cuadrado alineado de 16×16 son exactamente 256 píxeles
    const sq = [[0, 0], [16, 0], [16, 16], [0, 16]]
    const n = rasterize([sq[0], sq[1], sq[2]], W, W).fragments.length + rasterize([sq[0], sq[2], sq[3]], W, W).fragments.length
    expect(n).toBe(256)
  })

  it('culling: CW es back-face', () => {
    expect(rasterize([[0, 0], [0, 8], [8, 0]], 16, 16, 'back').culled).toBe(true)
    expect(rasterize([[0, 0], [0, 8], [8, 0]], 16, 16, 'front').culled).toBe(false)
    expect(rasterize([[0, 0], [0, 8], [8, 0]], 16, 16, 'none').fragments.length).toBe(28)
  })
})

describe('soft: clipping y espacios', () => {
  it('un triángulo adentro no cambia; uno afuera desaparece', () => {
    const tri = [v(-0.5, -0.5), v(0.5, -0.5), v(0, 0.5)]
    expect(clipPolygon(tri)).toHaveLength(3)
    expect(clipPolygon([v(2, 2), v(3, 2), v(2, 3)])).toHaveLength(0)
  })

  it('recortar contra un plano agrega vértices sobre el borde y todo queda adentro', () => {
    const out = clipPolygon([v(-0.5, -0.5, 0, 1, [0]), v(2, -0.5, 0, 1, [1]), v(-0.5, 0.5, 0, 1, [0])])
    expect(out.length).toBe(4)
    for (const p of out) expect(isInside(p.pos)).toBe(true)
    // el atributo se interpola junto con la posición
    const onEdge = out.filter((p) => Math.abs(p.pos[0] - 1) < 1e-9)
    expect(onEdge.length).toBe(2)
    expect(fan(out)).toHaveLength(2)
  })

  it('divide por w y viewport', () => {
    expect(toNDC([2, -2, 1, 2])).toEqual([1, -1, 0.5])
    expect(toScreen([0, 0, 0], { x: 0, y: 0, w: 100, h: 50 })).toEqual([50, 25, 0.5])
    expect(toScreen([-1, 1, -1], { x: 10, y: 0, w: 100, h: 50 })).toEqual([10, 50, 0])
  })
})

describe('soft: interpolación, depth, blend', () => {
  it('perspectiva: con w iguales coincide con la lineal; con w distintos no', () => {
    const vals = [[0], [1], [0]]
    expect(interpolatePerspective([0.5, 0.5, 0], vals, [1, 1, 1])[0]).toBeCloseTo(interpolateLinear([0.5, 0.5, 0], vals)[0])
    // el vértice lejano (w = 3) "pesa" menos a mitad de pantalla
    expect(interpolatePerspective([0.5, 0.5, 0], vals, [1, 3, 1])[0]).toBeCloseTo(0.25)
  })

  it('blend alpha', () => {
    expect(blend([1, 0, 0, 0.5], [0, 0, 1, 1], 'alpha')).toEqual([0.5, 0, 0.5, 1])
  })

  it('depth test: el triángulo cercano gana sin importar el orden de dibujo', () => {
    const near = [v(-1, -1, -0.5, 1, [1, 0, 0]), v(1, -1, -0.5, 1, [1, 0, 0]), v(0, 1, -0.5, 1, [1, 0, 0])]
    const far = [v(-1, -1, 0.5, 1, [0, 0, 1]), v(1, -1, 0.5, 1, [0, 0, 1]), v(0, 1, 0.5, 1, [0, 0, 1])]
    for (const order of [[...near, ...far], [...far, ...near]]) {
      const fb = createFramebuffer(8, 8)
      drawTriangles(fb, order, { width: 8, height: 8, depth: 'less' })
      const i = (4 * 8 + 4) * 4
      expect(Array.from(fb.color.subarray(i, i + 3))).toEqual([1, 0, 0])
    }
  })
})

describe('soft: depthWrite', () => {
  it('sin escribir profundidad, lo de atrás se dibuja aunque venga después', () => {
    const tri = (z: number, c: number[]) => [v(-1, -1, z, 1, c), v(3, -1, z, 1, c), v(-1, 3, z, 1, c)]
    const fb = createFramebuffer(4, 4)
    drawTriangles(fb, [...tri(-0.5, [1, 0, 0]), ...tri(0.5, [0, 0, 1])], { width: 4, height: 4, depth: 'less', depthWrite: false })
    expect(Array.from(fb.color.subarray(0, 3))).toEqual([0, 0, 1])
    const fb2 = createFramebuffer(4, 4)
    drawTriangles(fb2, [...tri(-0.5, [1, 0, 0]), ...tri(0.5, [0, 0, 1])], { width: 4, height: 4, depth: 'less' })
    expect(Array.from(fb2.color.subarray(0, 3))).toEqual([1, 0, 0])
  })
})

describe('geometría y utilidades', () => {
  it('cubo: 24 vértices, 12 triángulos, todos CCW vistos desde afuera', () => {
    const c = cube()
    expect(c.positions.length).toBe(72)
    expect(c.indices.length).toBe(36)
    for (let t = 0; t < 36; t += 3) {
      const [a, b, d] = [c.indices[t], c.indices[t + 1], c.indices[t + 2]].map((i) => [c.positions[i * 3], c.positions[i * 3 + 1], c.positions[i * 3 + 2]])
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [d[0] - a[0], d[1] - a[1], d[2] - a[2]]
      const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]
      const center = [(a[0] + b[0] + d[0]) / 3, (a[1] + b[1] + d[1]) / 3, (a[2] + b[2] + d[2]) / 3]
      expect(n[0] * center[0] + n[1] * center[1] + n[2] * center[2]).toBeGreaterThan(0)
    }
  })

  it('formatShaderLog marca la línea con error', () => {
    const src = 'void main() {\n  gl_FragColor = vec4(1);\n  oops;\n}'
    const out = formatShaderLog(src, "ERROR: 0:3: 'oops' : undeclared identifier")
    expect(out).toContain('línea 3')
    expect(out).toContain('>   3 |   oops;')
  })
})
