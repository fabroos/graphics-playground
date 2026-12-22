'use client'
import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { fmt } from './colors'

/**
 * Una mat4 column-major (como WebGL) escrita por filas, como en el papel.
 * `tone(row, col)` permite colorear celdas (por ejemplo, la traslación o la fila de w).
 */
export function Mat4View({ m, digits = 2, tone, label, className, n = 4 }: { m: ArrayLike<number>; digits?: number; tone?: (row: number, col: number) => string | undefined; label?: ReactNode; className?: string; n?: 3 | 4 }) {
  const idx = Array.from({ length: n }, (_, i) => i)
  return (
    <div className={cn('flex items-center gap-1.5 font-mono text-[12px] tabular-nums', className)}>
      {label && <span className="mr-1 font-sans text-[12.5px] font-semibold text-zinc-700">{label}</span>}
      <span className="text-2xl font-extralight text-zinc-300">[</span>
      <div className={cn('grid gap-x-2.5 gap-y-0.5', n === 4 ? 'grid-cols-4' : 'grid-cols-3')}>
        {idx.map((r) =>
          idx.map((c) => {
            const v = m[c * n + r]
            const color = tone?.(r, c)
            return (
              <span key={`${r}${c}`} className={cn('min-w-[3.2em] text-right', !color && (Math.abs(v) < 1e-9 ? 'text-zinc-300' : 'text-zinc-800'))} style={color ? { color, fontWeight: 600 } : undefined}>
                {fmt(v, digits)}
              </span>
            )
          }),
        )}
      </div>
      <span className="text-2xl font-extralight text-zinc-300">]</span>
    </div>
  )
}

/** Un vector como columna horizontal: (x, y, z, w). */
export function VecRow({ v, digits = 2, color, names = ['x', 'y', 'z', 'w'], hl }: { v: ArrayLike<number>; digits?: number; color?: string; names?: string[]; hl?: number[] }) {
  return (
    <span className="font-mono text-[12px] tabular-nums" style={color ? { color } : undefined}>
      (
      {Array.from(v).map((x, i) => (
        <span key={i} title={names[i]} className={hl?.includes(i) ? 'rounded bg-amber-100 px-0.5 font-semibold text-amber-900' : undefined}>
          {i > 0 && ', '}
          {fmt(x, digits)}
        </span>
      ))}
      )
    </span>
  )
}
