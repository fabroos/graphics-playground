/** Mini-dibujos para opciones visuales de preguntas. */
import type { ReactNode } from 'react'
import { C } from './colors'

type V2 = [number, number]

export function Mini({ children, size = 120, view = 3, caption }: { children: ReactNode; size?: number; view?: number; caption?: ReactNode }) {
  return (
    <span className="block">
      <svg viewBox={`${-view} ${-view} ${view * 2} ${view * 2}`} width="100%" style={{ maxWidth: size, aspectRatio: '1', display: 'block', margin: '0 auto' }} className="rounded-lg bg-white">
        <g transform="scale(1,-1)">
          <line x1={-view} x2={view} y1={0} y2={0} stroke={C.faint} strokeWidth={view / 60} />
          <line y1={-view} y2={view} x1={0} x2={0} stroke={C.faint} strokeWidth={view / 60} />
          {children}
        </g>
      </svg>
      {caption && <span className="mt-1 block text-center text-[12px] text-zinc-600">{caption}</span>}
    </span>
  )
}

export function MiniArrow({ to, from = [0, 0], color = C.ink, w = 0.12, dashed }: { to: V2; from?: V2; color?: string; w?: number; dashed?: boolean }) {
  const dx = to[0] - from[0], dy = to[1] - from[1]
  const len = Math.hypot(dx, dy) || 1
  const ux = dx / len, uy = dy / len
  const h = Math.min(0.45, len * 0.35)
  const bx = to[0] - ux * h, by = to[1] - uy * h
  const px = -uy * h * 0.55, py = ux * h * 0.55
  return (
    <g>
      <line x1={from[0]} y1={from[1]} x2={bx} y2={by} stroke={color} strokeWidth={w} strokeLinecap="round" strokeDasharray={dashed ? `${w * 2} ${w * 2}` : undefined} />
      <polygon points={`${to[0]},${to[1]} ${bx + px},${by + py} ${bx - px},${by - py}`} fill={color} />
    </g>
  )
}

export function MiniCircle({ r = 1, color = C.muted }: { r?: number; color?: string }) {
  return <circle cx={0} cy={0} r={r} fill="none" stroke={color} strokeWidth={0.05} strokeDasharray="0.12 0.12" />
}
