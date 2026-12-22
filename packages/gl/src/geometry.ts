/** Geometría mínima para las demos. Todo en Float32Array, listo para bufferData. */

/** Un triángulo en NDC (CCW = de frente con la configuración por defecto de GL). */
export const TRIANGLE = {
  positions: new Float32Array([-0.6, -0.5, 0.6, -0.5, 0, 0.6]),
  colors: new Float32Array([0.9, 0.28, 0.3, 0.18, 0.62, 0.42, 0.24, 0.39, 0.87]),
}

/**
 * Cubo de lado 1 centrado en el origen: 24 vértices (4 por cara, para que cada cara tenga
 * su normal y su color) y 36 índices, con caras en orden CCW visto desde afuera.
 */
export function cube() {
  const faces: { n: [number, number, number]; u: [number, number, number]; v: [number, number, number]; c: [number, number, number] }[] = [
    { n: [1, 0, 0], u: [0, 0, -1], v: [0, 1, 0], c: [0.9, 0.28, 0.3] },
    { n: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0], c: [0.95, 0.6, 0.55] },
    { n: [0, 1, 0], u: [1, 0, 0], v: [0, 0, -1], c: [0.18, 0.62, 0.42] },
    { n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1], c: [0.55, 0.8, 0.65] },
    { n: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0], c: [0.24, 0.39, 0.87] },
    { n: [0, 0, -1], u: [-1, 0, 0], v: [0, 1, 0], c: [0.6, 0.68, 0.93] },
  ]
  const positions: number[] = [], normals: number[] = [], colors: number[] = [], indices: number[] = []
  faces.forEach((f, i) => {
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      for (let k = 0; k < 3; k++) positions.push(f.n[k] * 0.5 + f.u[k] * 0.5 * a + f.v[k] * 0.5 * b)
      normals.push(...f.n)
      colors.push(...f.c)
    }
    const o = i * 4
    indices.push(o, o + 1, o + 2, o, o + 2, o + 3)
  })
  return { positions: new Float32Array(positions), normals: new Float32Array(normals), colors: new Float32Array(colors), indices: new Uint16Array(indices) }
}
