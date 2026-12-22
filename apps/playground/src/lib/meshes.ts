/**
 * Geometría armada a mano para las demos del módulo 04: arrays de posiciones, normales,
 * colores y uv, más índices. Todo en coordenadas de mundo, triángulos antihorarios vistos
 * desde afuera (la cara de adelante, para GL).
 */
import type { Mesh } from '@/components/viz/mesh'

export interface Geo {
  pos: number[]
  normal: number[]
  color: number[]
  uv: number[]
  index: number[]
}
export const emptyGeo = (): Geo => ({ pos: [], normal: [], color: [], uv: [], index: [] })
export const vertexCount = (g: Geo) => g.pos.length / 3

export function merge(...geos: Geo[]): Geo {
  const out = emptyGeo()
  for (const g of geos) {
    const base = vertexCount(out)
    out.pos.push(...g.pos)
    out.normal.push(...g.normal)
    out.color.push(...g.color)
    out.uv.push(...g.uv)
    out.index.push(...g.index.map((i) => i + base))
  }
  return out
}

type V3 = readonly [number, number, number] | number[]

/** Un quad (a, b, c, d antihorario visto desde afuera), con su normal de cara. */
export function quad(g: Geo, a: V3, b: V3, c: V3, d: V3, color: V3) {
  const base = vertexCount(g)
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]]
  const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
  const len = Math.hypot(n[0], n[1], n[2]) || 1
  for (const [p, uv] of [[a, [0, 0]], [b, [1, 0]], [c, [1, 1]], [d, [0, 1]]] as const) {
    g.pos.push(p[0], p[1], p[2])
    g.normal.push(n[0] / len, n[1] / len, n[2] / len)
    g.color.push(color[0], color[1], color[2])
    g.uv.push(uv[0], uv[1])
  }
  g.index.push(base, base + 1, base + 2, base, base + 2, base + 3)
}

/** Caja alineada a los ejes: 6 caras, 24 vértices (las caras no comparten vértices). */
export function box(center: V3, size: V3, color: V3): Geo {
  const g = emptyGeo()
  const [cx, cy, cz] = center, [sx, sy, sz] = [size[0] / 2, size[1] / 2, size[2] / 2]
  const P = (x: number, y: number, z: number) => [cx + x * sx, cy + y * sy, cz + z * sz]
  quad(g, P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1), color) // +z
  quad(g, P(1, -1, -1), P(-1, -1, -1), P(-1, 1, -1), P(1, 1, -1), color) // −z
  quad(g, P(1, -1, 1), P(1, -1, -1), P(1, 1, -1), P(1, 1, 1), color) // +x
  quad(g, P(-1, -1, -1), P(-1, -1, 1), P(-1, 1, 1), P(-1, 1, -1), color) // −x
  quad(g, P(-1, 1, 1), P(1, 1, 1), P(1, 1, -1), P(-1, 1, -1), color) // +y
  quad(g, P(-1, -1, -1), P(1, -1, -1), P(1, -1, 1), P(-1, -1, 1), color) // −y
  return g
}

/** Piso en y = 0 de cuadros alternados (cada cuadro con sus 4 vértices). */
export function checkerFloor(x0: number, x1: number, z0: number, z1: number, cell: number, a: V3, b: V3): Geo {
  const g = emptyGeo()
  const nx = Math.round((x1 - x0) / cell), nz = Math.round((z1 - z0) / cell)
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < nz; j++) {
      const X = x0 + i * cell, Z = z0 + j * cell
      quad(g, [X, 0, Z + cell], [X + cell, 0, Z + cell], [X + cell, 0, Z], [X, 0, Z], (i + j) % 2 ? a : b)
    }
  return g
}

export function toMesh(g: Geo, key: string): Mesh {
  return {
    key,
    attribs: { aPos: { size: 3, data: g.pos }, aNormal: { size: 3, data: g.normal }, aColor: { size: 3, data: g.color }, aUv: { size: 2, data: g.uv } },
    index: g.index,
  }
}

/** Producto mat4 (column-major) · (x, y, z, 1). */
export const mulPoint = (m: ArrayLike<number>, p: ArrayLike<number>) => [0, 1, 2, 3].map((r) => m[r] * p[0] + m[4 + r] * p[1] + m[8 + r] * p[2] + m[12 + r])

/* ---------------- Sopas de triángulos y normales ---------------- */

/** Triángulos sueltos: 9 números por triángulo (a, b, c), antihorarios vistos desde afuera. */
export type Soup = number[]

export function sphereSoup(lon: number, lat: number, r = 1): Soup {
  const P = (i: number, j: number) => {
    const th = (i / lon) * Math.PI * 2, ph = (j / lat) * Math.PI
    return [r * Math.sin(ph) * Math.sin(th), r * Math.cos(ph), r * Math.sin(ph) * Math.cos(th)]
  }
  const out: Soup = []
  for (let j = 0; j < lat; j++)
    for (let i = 0; i < lon; i++) {
      const a = P(i, j), b = P(i, j + 1), c = P(i + 1, j + 1), d = P(i + 1, j)
      if (j > 0) out.push(...a, ...b, ...d)
      if (j < lat - 1) out.push(...b, ...c, ...d)
    }
  return out
}

export function cylinderSoup(n: number, r = 0.8, h = 1.6): Soup {
  const out: Soup = []
  const y0 = -h / 2, y1 = h / 2
  const P = (i: number, y: number) => [r * Math.sin((i / n) * Math.PI * 2), y, r * Math.cos((i / n) * Math.PI * 2)]
  for (let i = 0; i < n; i++) {
    const a = P(i, y0), b = P(i + 1, y0), c = P(i + 1, y1), d = P(i, y1)
    out.push(...a, ...b, ...c, ...a, ...c, ...d)
    out.push(0, y1, 0, ...d, ...c) // tapa de arriba
    out.push(0, y0, 0, ...b, ...a) // tapa de abajo
  }
  return out
}

export function cubeSoup(s = 1.2): Soup {
  const g = box([0, 0, 0], [s, s, s], [1, 1, 1])
  return g.index.flatMap((i) => g.pos.slice(i * 3, i * 3 + 3))
}

/** Normal de cara sin normalizar: su largo es el doble del área del triángulo. */
export function faceCross(s: Soup, t: number) {
  const o = t * 9
  const u = [s[o + 3] - s[o], s[o + 4] - s[o + 1], s[o + 5] - s[o + 2]], v = [s[o + 6] - s[o], s[o + 7] - s[o + 1], s[o + 8] - s[o + 2]]
  return [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
}
const norm = (v: number[]) => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1
  return [v[0] / l, v[1] / l, v[2] / l]
}

/**
 * Normales por esquina con ángulo de corte (crease): cada esquina promedia (ponderado por
 * área) las normales de las caras que comparten su posición y no se doblan más que `crease`
 * grados respecto de la suya. 0° = todo plano (flat); 180° = todo suave.
 */
export function creasedNormals(s: Soup, crease: number): number[] {
  const nt = s.length / 9
  const fc = Array.from({ length: nt }, (_, t) => faceCross(s, t))
  const fn = fc.map(norm)
  const key = (t: number, k: number) => s.slice(t * 9 + k * 3, t * 9 + k * 3 + 3).map((v) => Math.round(v * 1e5)).join(',')
  const groups = new Map<string, number[]>()
  for (let t = 0; t < nt; t++)
    for (let k = 0; k < 3; k++) {
      const g = groups.get(key(t, k)) ?? []
      g.push(t)
      groups.set(key(t, k), g)
    }
  const cos = Math.cos((Math.min(180, Math.max(0, crease)) * Math.PI) / 180) - 1e-6
  const out: number[] = []
  for (let t = 0; t < nt; t++)
    for (let k = 0; k < 3; k++) {
      const acc = [0, 0, 0]
      for (const o of groups.get(key(t, k))!) {
        if (fn[o][0] * fn[t][0] + fn[o][1] * fn[t][1] + fn[o][2] * fn[t][2] < cos && o !== t) continue
        acc[0] += fc[o][0]
        acc[1] += fc[o][1]
        acc[2] += fc[o][2]
      }
      out.push(...norm(acc))
    }
  return out
}

/** Vértices distintos que necesitaría un buffer indexado: pares (posición, normal) únicos. */
export function uniqueVertices(s: Soup, normals: number[]) {
  const set = new Set<string>()
  for (let i = 0; i < s.length / 3; i++) set.add([...s.slice(i * 3, i * 3 + 3), ...normals.slice(i * 3, i * 3 + 3)].map((v) => Math.round(v * 1e4)).join(','))
  return set.size
}
export function uniquePositions(s: Soup) {
  const set = new Set<string>()
  for (let i = 0; i < s.length / 3; i++) set.add(s.slice(i * 3, i * 3 + 3).map((v) => Math.round(v * 1e4)).join(','))
  return set.size
}
