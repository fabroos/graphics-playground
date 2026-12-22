'use client'
import { useEffect, useRef } from 'react'
import type { Framebuffer } from '@pg/gl/soft'
import { usePlot } from './plot2d'

/** Rectángulo del mundo donde se dibuja una grilla de píxeles (fila 0 = abajo, como en GL). */
export interface PixelRect {
  x0: number
  y0: number
  x1: number
  y1: number
  cols: number
  rows: number
}

const to255 = (v: number) => Math.round(Math.max(0, Math.min(1, v)) * 255)

/** Pinta un framebuffer de software. Los píxeles con alpha 0 no se dibujan. */
export function PixelImage({ fb, rect, opacity = 1 }: { fb: Framebuffer; rect: PixelRect; opacity?: number }) {
  const { sx, sy } = usePlot()
  const cw = (rect.x1 - rect.x0) / rect.cols, ch = (rect.y1 - rect.y0) / rect.rows
  const cells = []
  for (let y = 0; y < fb.height; y++)
    for (let x = 0; x < fb.width; x++) {
      const i = (y * fb.width + x) * 4
      const a = fb.color[i + 3]
      if (a <= 0.001) continue
      const X = sx(rect.x0 + x * cw), Y = sy(rect.y0 + (y + 1) * ch)
      cells.push(
        <rect key={`${x},${y}`} x={X} y={Y} width={sx(rect.x0 + (x + 1) * cw) - X + 0.4} height={sy(rect.y0 + y * ch) - Y + 0.4} fill={`rgb(${to255(fb.color[i])},${to255(fb.color[i + 1])},${to255(fb.color[i + 2])})`} fillOpacity={a} opacity={opacity} />,
      )
    }
  return <g pointerEvents="none">{cells}</g>
}

/** Líneas de la grilla de píxeles + (opcional) celdas resaltadas y centros. */
export function PixelGrid({ rect, highlight, centers, color = '#e4e4e7', hlColor = '#18181b' }: { rect: PixelRect; highlight?: Iterable<readonly [number, number]>; centers?: boolean; color?: string; hlColor?: string }) {
  const { sx, sy } = usePlot()
  const cw = (rect.x1 - rect.x0) / rect.cols, ch = (rect.y1 - rect.y0) / rect.rows
  const lines = []
  for (let i = 0; i <= rect.cols; i++) {
    const X = sx(rect.x0 + i * cw)
    lines.push(<line key={`v${i}`} x1={X} x2={X} y1={sy(rect.y0)} y2={sy(rect.y1)} stroke={color} strokeWidth={1} />)
  }
  for (let j = 0; j <= rect.rows; j++) {
    const Y = sy(rect.y0 + j * ch)
    lines.push(<line key={`h${j}`} y1={Y} y2={Y} x1={sx(rect.x0)} x2={sx(rect.x1)} stroke={color} strokeWidth={1} />)
  }
  const hl = []
  if (highlight)
    for (const [x, y] of highlight) {
      const X = sx(rect.x0 + x * cw), Y = sy(rect.y0 + (y + 1) * ch)
      hl.push(<rect key={`${x},${y}`} x={X + 1.5} y={Y + 1.5} width={sx(rect.x0 + (x + 1) * cw) - X - 3} height={sy(rect.y0 + y * ch) - Y - 3} fill="none" stroke={hlColor} strokeWidth={1.25} rx={2} />)
    }
  const dots = []
  if (centers)
    for (let y = 0; y < rect.rows; y++)
      for (let x = 0; x < rect.cols; x++) dots.push(<circle key={`${x},${y}`} cx={sx(rect.x0 + (x + 0.5) * cw)} cy={sy(rect.y0 + (y + 0.5) * ch)} r={1.2} fill="#a1a1aa" />)
  return (
    <g pointerEvents="none">
      {lines}
      {dots}
      {hl}
    </g>
  )
}

/** Mundo ↔ píxeles de ventana (en unidades de píxel, y hacia arriba). */
export const worldToPixel = (rect: PixelRect, p: readonly number[]): [number, number] => [((p[0] - rect.x0) / (rect.x1 - rect.x0)) * rect.cols, ((p[1] - rect.y0) / (rect.y1 - rect.y0)) * rect.rows]
export const pixelToWorld = (rect: PixelRect, p: readonly number[]): [number, number] => [rect.x0 + (p[0] / rect.cols) * (rect.x1 - rect.x0), rect.y0 + (p[1] / rect.rows) * (rect.y1 - rect.y0)]

/**
 * Framebuffer de software pintado en un <canvas> 2D (rápido para miles de píxeles), escalado
 * con `image-rendering: pixelated` para que se vean los píxeles. Fila 0 = abajo, como en GL.
 */
export function FramebufferCanvas({ fb, className, background = [250, 250, 249] }: { fb: Framebuffer; className?: string; background?: [number, number, number] }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const cv = ref.current
    const ctx = cv?.getContext('2d')
    if (!cv || !ctx) return
    const img = ctx.createImageData(fb.width, fb.height)
    for (let y = 0; y < fb.height; y++)
      for (let x = 0; x < fb.width; x++) {
        const src = (y * fb.width + x) * 4
        const dst = ((fb.height - 1 - y) * fb.width + x) * 4
        const a = Math.max(0, Math.min(1, fb.color[src + 3]))
        for (let k = 0; k < 3; k++) img.data[dst + k] = Math.round(to255(fb.color[src + k]) * a + background[k] * (1 - a))
        img.data[dst + 3] = 255
      }
    ctx.putImageData(img, 0, 0)
  })
  return <canvas ref={ref} width={fb.width} height={fb.height} className={className} style={{ width: '100%', height: 'auto', display: 'block', imageRendering: 'pixelated' }} />
}
