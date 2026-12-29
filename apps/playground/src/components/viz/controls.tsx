'use client'
import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { fmt } from './colors'
import { useGuideFocus } from './guide-context'

export function Slider({ label, value, min, max, step = 0.01, onChange, format = (v) => fmt(v, 2), color, hint }: { label: ReactNode; value: number; min: number; max: number; step?: number; onChange: (v: number) => void; format?: (v: number) => ReactNode; color?: string; hint?: ReactNode }) {
  const pct = ((value - min) / (max - min)) * 100
  return (
    <label className="block select-none">
      <div className="mb-1.5 flex items-baseline justify-between gap-3 text-[13px]">
        <span className="font-medium text-zinc-700" style={color ? { color } : undefined}>
          {label}
        </span>
        <span className="font-mono text-[12.5px] tabular-nums text-zinc-900">{format(value)}</span>
      </div>
      <input
        type="range"
        className="pg-range w-full"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        style={{ ['--pct' as string]: `${pct}%`, ['--c' as string]: color ?? '#18181b' }}
      />
      {hint && <div className="mt-1 text-[12px] text-zinc-500">{hint}</div>}
    </label>
  )
}

export function Toggle({ label, value, onChange, hint }: { label: ReactNode; value: boolean; onChange: (v: boolean) => void; hint?: ReactNode }) {
  return (
    <button type="button" role="switch" aria-checked={value} onClick={() => onChange(!value)} className="group flex w-full items-center justify-between gap-3 rounded-lg py-1 text-left text-[13px]">
      <span>
        <span className="font-medium text-zinc-700">{label}</span>
        {hint && <span className="block text-[12px] text-zinc-500">{hint}</span>}
      </span>
      <span className={cn('relative h-5 w-9 shrink-0 rounded-full transition-colors duration-200', value ? 'bg-zinc-900' : 'bg-zinc-300')}>
        <span className={cn('absolute top-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-transform duration-200 ease-[cubic-bezier(.16,1,.3,1)]', value ? 'translate-x-[18px]' : 'translate-x-0.5')} />
      </span>
    </button>
  )
}

export function Segmented<T extends string>({ value, options, onChange, size = 'md' }: { value: T; options: Array<{ value: T; label: ReactNode }>; onChange: (v: T) => void; size?: 'sm' | 'md' }) {
  return (
    <div className="inline-flex rounded-lg bg-zinc-100 p-0.5 ring-1 ring-inset ring-zinc-200/70">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={cn(
            'rounded-md font-medium transition-all duration-150 active:scale-[0.97]',
            size === 'sm' ? 'px-2 py-0.5 text-[12px]' : 'px-3 py-1 text-[13px]',
            value === o.value ? 'bg-white text-zinc-900 shadow-[0_1px_2px_rgba(24,24,27,0.08)] ring-1 ring-zinc-200' : 'text-zinc-500 hover:text-zinc-800',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

/** Matemática en vivo: una fila tipo "a · b = 1.20". */
export function Eq({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('font-mono text-[13.5px] leading-7 text-zinc-800 tabular-nums', className)}>{children}</div>
}
/** Variable coloreada. */
export function V({ c, children }: { c: string; children: ReactNode }) {
  return (
    <span style={{ color: c }} className="font-semibold">
      {children}
    </span>
  )
}
export function Big({ children, c }: { children: ReactNode; c?: string }) {
  return (
    <div className="font-mono text-[28px] font-semibold leading-none tracking-tight tabular-nums text-zinc-900" style={c ? { color: c } : undefined}>
      {children}
    </div>
  )
}
export function PanelSection({ title, children }: { title?: ReactNode; children: ReactNode }) {
  // la explicación narrada resalta una sección por su título
  const focused = useGuideFocus(title)
  return (
    <section
      data-section={typeof title === 'string' ? title : undefined}
      data-guide-focus={focused ? '' : undefined}
      className={cn('space-y-2.5 border-t border-zinc-100 pt-4 transition-[box-shadow,background-color] duration-300 first:border-t-0 first:pt-0', focused && 'pg-guide-focus')}
    >
      {title && <h4 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-zinc-400">{title}</h4>}
      {children}
    </section>
  )
}
/** Vector como columna [x; y] o fila (x, y). */
export function VecText({ v, c, digits = 2 }: { v: ArrayLike<number>; c?: string; digits?: number }) {
  return (
    <span style={c ? { color: c } : undefined}>
      ({Array.from(v).map((x, i) => (i ? ', ' : '') + fmt(x, digits))})
    </span>
  )
}

/** Línea de ayuda debajo de una demo chiquita ("arrastrá al jugador · 5 lengthSq, 0 raíces"). */
export function DemoNote({ children }: { children: ReactNode }) {
  return <p className="px-4 py-2 font-mono text-[11.5px] leading-snug text-zinc-500">{children}</p>
}
