'use client'
import { useEffect, useRef } from 'react'

export type Tri2 = { p: ReadonlyArray<readonly number[]>; c: ReadonlyArray<readonly number[]>; flat?: boolean }

/**
 * Triángulos con un color por vértice, rasterizados por software en un canvas chico (se ve
 * pixelado a propósito: es lo que hace la GPU). Con `flat`, todo el triángulo usa el color del
 * último vértice, como un varying flat de GL. Coordenadas: x ∈ view.x, y ∈ view.y (y hacia arriba).
 */
export function TriCanvas({ tris, view, res = [180, 120], background = [0.97, 0.97, 0.96], className, ariaLabel }: { tris: Tri2[]; view: { x: [number, number]; y: [number, number] }; res?: [number, number]; background?: readonly number[]; className?: string; ariaLabel?: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const cv = ref.current
    const ctx = cv?.getContext('2d')
    if (!cv || !ctx) return
    const [W, H] = res
    const img = ctx.createImageData(W, H)
    const bg = background.map((v) => Math.round(v * 255))
    for (let i = 0; i < W * H; i++) img.data.set([bg[0], bg[1], bg[2], 255], i * 4)
    const toPx = (p: readonly number[]) => [((p[0] - view.x[0]) / (view.x[1] - view.x[0])) * W, ((view.y[1] - p[1]) / (view.y[1] - view.y[0])) * H]
    for (const t of tris) {
      const [a, b, c] = t.p.map(toPx)
      const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
      if (Math.abs(area) < 1e-9) continue
      const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))), x1 = Math.min(W - 1, Math.ceil(Math.max(a[0], b[0], c[0])))
      const y0 = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))), y1 = Math.min(H - 1, Math.ceil(Math.max(a[1], b[1], c[1])))
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++) {
          const px = x + 0.5, py = y + 0.5
          const wa = ((b[0] - px) * (c[1] - py) - (b[1] - py) * (c[0] - px)) / area
          const wb = ((c[0] - px) * (a[1] - py) - (c[1] - py) * (a[0] - px)) / area
          const wc = 1 - wa - wb
          if (wa < 0 || wb < 0 || wc < 0) continue
          const col = t.flat ? t.c[2] : [0, 1, 2].map((k) => wa * t.c[0][k] + wb * t.c[1][k] + wc * t.c[2][k])
          img.data.set([Math.round(col[0] * 255), Math.round(col[1] * 255), Math.round(col[2] * 255), 255], (y * W + x) * 4)
        }
    }
    ctx.putImageData(img, 0, 0)
  })
  return <canvas ref={ref} width={res[0]} height={res[1]} role="img" aria-label={ariaLabel} className={className} style={{ width: '100%', height: 'auto', display: 'block', imageRendering: 'pixelated' }} />
}

export const css = (c: readonly number[]) => `rgb(${c.slice(0, 3).map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255)).join(',')})`
