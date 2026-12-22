/**
 * Geometría armada a mano (lib/meshes.ts): normales con ángulo de corte y tangentes.
 */
import { describe, expect, it } from 'vitest'
import { computeTangents, creasedNormals, cubeSoup, faceCross, sphereSoup, uniqueVertices } from '@/lib/meshes'

describe('normales', () => {
  it('esfera suave: la normal de cada vértice ≈ la posición normalizada', () => {
    const s = sphereSoup(24, 12)
    const n = creasedNormals(s, 180)
    let worst = 0
    for (let i = 0; i < s.length / 3; i++) {
      const p = s.slice(i * 3, i * 3 + 3), l = Math.hypot(p[0], p[1], p[2])
      worst = Math.max(worst, Math.hypot(n[i * 3] - p[0] / l, n[i * 3 + 1] - p[1] / l, n[i * 3 + 2] - p[2] / l))
    }
    expect(worst).toBeLessThan(0.08)
  })
  it('las caras apuntan para afuera (winding antihorario)', () => {
    for (const s of [sphereSoup(12, 6), cubeSoup()])
      for (let t = 0; t < s.length / 9; t++) {
        const c = [0, 1, 2].map((k) => (s[t * 9 + k] + s[t * 9 + 3 + k] + s[t * 9 + 6 + k]) / 3)
        const f = faceCross(s, t)
        expect(f[0] * c[0] + f[1] * c[1] + f[2] * c[2]).toBeGreaterThan(0)
      }
  })
  it('cubo: 24 vértices con normales de cara, 8 si se promedia todo', () => {
    const s = cubeSoup()
    expect(uniqueVertices(s, creasedNormals(s, 0))).toBe(24)
    expect(uniqueVertices(s, creasedNormals(s, 180))).toBe(8)
    expect(uniqueVertices(s, creasedNormals(s, 60))).toBe(24)
  })
})

describe('tangentes', () => {
  // Un quad en el plano xy: u crece hacia +x, v hacia +y.
  const pos = [0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0], normal = [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], index = [0, 1, 2, 0, 2, 3]
  it('plano: T = +x y w = +1', () => {
    const t = computeTangents(pos, normal, [0, 0, 1, 0, 1, 1, 0, 1], index)
    for (let i = 0; i < 4; i++) expect(t.slice(i * 4, i * 4 + 4).map((v) => Math.round(v * 1e6) / 1e6)).toEqual([1, 0, 0, 1])
  })
  it('uv espejadas en u: T = −x y w = −1', () => {
    const t = computeTangents(pos, normal, [1, 0, 0, 0, 0, 1, 1, 1], index)
    for (let i = 0; i < 4; i++) expect(t.slice(i * 4, i * 4 + 4).map((v) => Math.round(v * 1e6) / 1e6)).toEqual([-1, 0, 0, -1])
  })
})
