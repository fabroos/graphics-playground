'use client'
/**
 * Piezas de interacción para los juegos. Todas se usan con mouse, touch y teclado:
 * - Dial: un ángulo (flechas ←/→, Shift para pasos grandes).
 * - CardSlots: cartas que se ponen en casilleros ordenados (arrastrar, o elegir carta y casillero).
 * - RouteBins: mandar algo a uno de varios destinos (clic, arrastrar o teclas 1, 2, 3…).
 * - Meter: un valor en vivo contra un umbral.
 * - Stepper: un número con − y +.
 * - PredictPrompt: "¿qué va a pasar?" antes de correr.
 */
import { useEffect, useRef, useState, type CSSProperties, type DragEvent, type KeyboardEvent, type ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { fmt } from '@/components/viz/colors'

/* ---------------- Dial ---------------- */

export function Dial({ value, onChange, label, min = -Math.PI, max = Math.PI, step = Math.PI / 36, size = 96, color = '#18181b', disabled, format }: { value: number; onChange: (v: number) => void; label: string; min?: number; max?: number; step?: number; size?: number; color?: string; disabled?: boolean; format?: (v: number) => ReactNode }) {
  const ref = useRef<SVGSVGElement>(null)
  const drag = useRef(false)
  const clampSnap = (v: number) => Math.min(max, Math.max(min, Math.round(v / step) * step))
  const fromPointer = (cx: number, cy: number) => {
    const r = ref.current!.getBoundingClientRect()
    const a = Math.atan2(-(cy - (r.top + r.height / 2)), cx - (r.left + r.width / 2))
    // elegir la vuelta más cercana al valor actual
    let best = a
    for (const k of [-2, -1, 0, 1, 2]) if (Math.abs(a + k * 2 * Math.PI - value) < Math.abs(best - value)) best = a + k * 2 * Math.PI
    onChange(clampSnap(best))
  }
  const R = size / 2 - 8
  const c = size / 2
  const tip = [c + R * Math.cos(value), c - R * Math.sin(value)]
  const deg = Math.round((value * 180) / Math.PI)
  return (
    <div className="inline-flex flex-col items-center gap-1">
      <svg
        ref={ref}
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={label}
        aria-valuemin={Math.round((min * 180) / Math.PI)}
        aria-valuemax={Math.round((max * 180) / Math.PI)}
        aria-valuenow={deg}
        aria-valuetext={`${deg} grados`}
        aria-disabled={disabled}
        className={cn('touch-none select-none rounded-full outline-none focus-visible:ring-2 focus-visible:ring-amber-400', disabled ? 'opacity-50' : 'cursor-grab')}
        onPointerDown={(e) => {
          if (disabled) return
          drag.current = true
          e.currentTarget.setPointerCapture(e.pointerId)
          fromPointer(e.clientX, e.clientY)
        }}
        onPointerMove={(e) => drag.current && fromPointer(e.clientX, e.clientY)}
        onPointerUp={() => (drag.current = false)}
        onKeyDown={(e) => {
          if (disabled) return
          const k = e.shiftKey ? 5 : 1
          if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') onChange(clampSnap(value - step * k))
          else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') onChange(clampSnap(value + step * k))
          else return
          e.preventDefault()
        }}
      >
        <circle cx={c} cy={c} r={R + 4} fill="#fafafa" stroke="#e4e4e7" />
        {Array.from({ length: 24 }, (_, i) => {
          const a = (i / 24) * Math.PI * 2
          const l = i % 6 === 0 ? 7 : 3
          return <line key={i} x1={c + (R + 3) * Math.cos(a)} y1={c - (R + 3) * Math.sin(a)} x2={c + (R + 3 - l) * Math.cos(a)} y2={c - (R + 3 - l) * Math.sin(a)} stroke="#a1a1aa" strokeWidth={1} />
        })}
        <line x1={c} y1={c} x2={tip[0]} y2={tip[1]} stroke={color} strokeWidth={3} strokeLinecap="round" />
        <circle cx={tip[0]} cy={tip[1]} r={6} fill="white" stroke={color} strokeWidth={2.5} />
        <circle cx={c} cy={c} r={3} fill={color} />
      </svg>
      <span className="font-mono text-[12px] tabular-nums text-zinc-700">{format ? format(value) : `${label} ${deg}°`}</span>
    </div>
  )
}

/* ---------------- CardSlots ---------------- */

export interface GameCard {
  id: string
  label: ReactNode
  /** Texto para lectores de pantalla (si label no es texto). */
  name?: string
  tone?: string
}

/**
 * Cartas que van en casilleros ordenados. `value[i]` es el id de la carta del casillero i (o null).
 * Las cartas que no están en ningún casillero quedan en la mano.
 */
export function CardSlots({ cards, value, onChange, slotLabel, locked, flash, onPlace, hand = 'Mano', className, slotClass }: { cards: GameCard[]; value: (string | null)[]; onChange: (v: (string | null)[]) => void; slotLabel?: (i: number) => ReactNode; locked?: boolean; flash?: number | null; onPlace?: () => void; hand?: string; className?: string; slotClass?: string }) {
  const [picked, setPicked] = useState<string | null>(null)
  const byId = (id: string) => cards.find((c) => c.id === id)!
  const inHand = cards.filter((c) => !value.includes(c.id))
  const place = (cardId: string, slot: number) => {
    const next = value.map((v) => (v === cardId ? null : v))
    const prev = value[slot]
    const from = value.indexOf(cardId)
    next[slot] = cardId
    if (prev && prev !== cardId && from >= 0) next[from] = prev // intercambio entre casilleros
    onChange(next)
    setPicked(null)
    onPlace?.()
  }
  const toHand = (cardId: string) => {
    onChange(value.map((v) => (v === cardId ? null : v)))
    setPicked(null)
  }
  const dragStart = (e: DragEvent, id: string) => {
    e.dataTransfer.setData('text/plain', id)
    e.dataTransfer.effectAllowed = 'move'
  }
  const cardEl = (c: GameCard, where: 'hand' | number) => (
    <button
      key={c.id}
      type="button"
      draggable={!locked}
      disabled={locked}
      onDragStart={(e) => dragStart(e, c.id)}
      onClick={() => {
        if (picked && picked !== c.id && where !== 'hand') return place(picked, where)
        setPicked(picked === c.id ? null : c.id)
      }}
      aria-pressed={picked === c.id}
      aria-label={`${c.name ?? (typeof c.label === 'string' ? c.label : c.id)}${where === 'hand' ? ', en la mano' : `, casillero ${where + 1}`}`}
      className={cn(
        'whitespace-nowrap rounded-lg px-3 py-2 font-mono text-[13.5px] font-semibold shadow-[0_1px_0_rgba(0,0,0,0.06)] ring-1 transition-[transform,box-shadow] duration-150 active:scale-[0.97]',
        picked === c.id ? '-translate-y-1 shadow-[0_6px_14px_-6px_rgba(0,0,0,0.35)] ring-2 ring-amber-400' : 'ring-zinc-300',
        locked ? 'cursor-default' : 'cursor-grab',
      )}
      style={{ background: c.tone ?? 'white' }}
    >
      {c.label}
    </button>
  )
  return (
    <div className={cn('space-y-3', className)}>
      <div className="flex flex-wrap items-stretch gap-2">
        {value.map((id, i) => (
          <div
            key={i}
            onDragOver={(e) => !locked && e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault()
              const cid = e.dataTransfer.getData('text/plain')
              if (cid && !locked) place(cid, i)
            }}
            className={cn('flex min-w-[84px] flex-col items-center gap-1 rounded-xl border-2 border-dashed p-1.5 transition-colors', flash === i ? 'border-amber-400 bg-amber-50' : 'border-zinc-200 bg-zinc-50/70', slotClass)}
          >
            {slotLabel && <span className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-zinc-400">{slotLabel(i)}</span>}
            {id ? (
              cardEl(byId(id), i)
            ) : (
              <button
                type="button"
                disabled={locked || !picked}
                onClick={() => picked && place(picked, i)}
                aria-label={`Casillero ${i + 1} vacío${picked ? ': poner la carta elegida' : ''}`}
                className={cn('h-[38px] w-full rounded-lg text-[12px] text-zinc-400', picked && !locked && 'bg-amber-50 text-amber-700 ring-1 ring-amber-300')}
              >
                {picked && !locked ? 'poner acá' : 'vacío'}
              </button>
            )}
          </div>
        ))}
      </div>
      <div
        onDragOver={(e) => !locked && e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault()
          const cid = e.dataTransfer.getData('text/plain')
          if (cid && !locked) toHand(cid)
        }}
        className="flex min-h-[46px] flex-wrap items-center gap-2 rounded-xl bg-zinc-100/70 px-2 py-1.5"
      >
        <span className="px-1 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-zinc-400">{hand}</span>
        {inHand.map((c) => cardEl(c, 'hand'))}
        {picked && value.includes(picked) && !locked && (
          <button type="button" onClick={() => toHand(picked)} className="ml-auto text-[12px] text-zinc-500 underline-offset-2 hover:underline">
            devolver a la mano
          </button>
        )}
      </div>
    </div>
  )
}

/* ---------------- RouteBins ---------------- */

export interface Bin {
  id: string
  label: ReactNode
  sub?: ReactNode
  color: string
}

/**
 * Destinos grandes. Teclas 1…n mandan a cada uno (si `keys`). Aceptan algo arrastrado con
 * `text/plain` = id.
 */
export function RouteBins({ bins, onRoute, keys = true, disabled, flash, className }: { bins: Bin[]; onRoute: (binId: string, dragged?: string) => void; keys?: boolean; disabled?: boolean; flash?: { bin: string; ok: boolean } | null; className?: string }) {
  useEffect(() => {
    if (!keys || disabled) return
    const onKey = (e: globalThis.KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return
      const i = Number(e.key) - 1
      if (Number.isInteger(i) && i >= 0 && i < bins.length) {
        e.preventDefault()
        onRoute(bins[i].id)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [keys, disabled, bins, onRoute])
  return (
    <div className={cn('grid gap-2', className)} style={{ gridTemplateColumns: `repeat(${bins.length}, minmax(0, 1fr))` }}>
      {bins.map((b, i) => {
        const f = flash?.bin === b.id ? (flash.ok ? 'ok' : 'bad') : null
        return (
          <button
            key={b.id}
            type="button"
            disabled={disabled}
            onClick={() => onRoute(b.id)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault()
              onRoute(b.id, e.dataTransfer.getData('text/plain'))
            }}
            className={cn('relative rounded-xl px-2 pb-2.5 pt-2 text-center ring-2 transition-[transform,background-color] duration-150 active:scale-[0.97] disabled:opacity-50', f === 'ok' && 'scale-[1.03]', f === 'bad' && 'pg-shake')}
            style={{ background: f === 'ok' ? `${b.color}33` : f === 'bad' ? '#fee2e2' : `${b.color}14`, ['--tw-ring-color' as string]: f === 'bad' ? '#f87171' : b.color } as CSSProperties}
          >
            {keys && <span className="absolute left-2 top-1.5 rounded bg-white/80 px-1 font-mono text-[10px] text-zinc-500 ring-1 ring-zinc-200">{i + 1}</span>}
            <div className="font-mono text-[14px] font-semibold" style={{ color: b.color }}>
              {b.label}
            </div>
            {b.sub && <div className="mt-0.5 text-[11.5px] leading-tight text-zinc-600">{b.sub}</div>}
          </button>
        )
      })}
    </div>
  )
}

/* ---------------- Meter ---------------- */

export function Meter({ value, threshold, min = -1, max = 1, label, danger = 'above', digits = 2 }: { value: number; threshold: number; min?: number; max?: number; label: ReactNode; danger?: 'above' | 'below'; digits?: number }) {
  const pct = (v: number) => ((Math.min(max, Math.max(min, v)) - min) / (max - min)) * 100
  const hot = danger === 'above' ? value > threshold : value < threshold
  const zero = min < 0 && max > 0 ? pct(0) : null
  return (
    <div role="meter" aria-valuemin={min} aria-valuemax={max} aria-valuenow={Math.round(value * 100) / 100} aria-label={typeof label === 'string' ? label : undefined}>
      <div className="mb-1 flex items-baseline justify-between text-[12px]">
        <span className="font-medium text-zinc-600">{label}</span>
        <span className={cn('font-mono text-[14px] font-semibold tabular-nums', hot ? 'text-rose-600' : 'text-zinc-900')}>{fmt(value, digits)}</span>
      </div>
      <div className="relative h-3 overflow-hidden rounded-full bg-zinc-100 ring-1 ring-inset ring-zinc-200">
        <div className="absolute inset-y-0" style={{ left: `${pct(threshold)}%`, right: danger === 'above' ? 0 : undefined, width: danger === 'below' ? `${pct(threshold)}%` : undefined, ...(danger === 'below' ? { left: 0 } : {}), background: 'repeating-linear-gradient(45deg,#fecaca 0 4px,#fee2e2 4px 8px)' }} />
        {zero !== null && <div className="absolute inset-y-0 w-px bg-zinc-400" style={{ left: `${zero}%` }} />}
        <div className={cn('absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-white transition-[left] duration-75', hot ? 'bg-rose-500' : 'bg-zinc-900')} style={{ left: `${pct(value)}%` }} />
        <div className="absolute inset-y-[-2px] w-0.5 bg-rose-500" style={{ left: `${pct(threshold)}%` }} />
      </div>
      <div className="mt-0.5 flex justify-between font-mono text-[10px] text-zinc-400">
        <span>{fmt(min, 0)}</span>
        <span className="text-rose-500">umbral {fmt(threshold, digits)}</span>
        <span>{fmt(max, 0)}</span>
      </div>
    </div>
  )
}

/* ---------------- Stepper ---------------- */

export function Stepper({ label, value, onChange, step = 0.25, min = -10, max = 10, digits = 2, color, disabled }: { label: ReactNode; value: number; onChange: (v: number) => void; step?: number; min?: number; max?: number; digits?: number; color?: string; disabled?: boolean }) {
  const set = (v: number) => onChange(Math.min(max, Math.max(min, Math.round(v / step) * step)))
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') set(value + step)
    else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') set(value - step)
    else return
    e.preventDefault()
  }
  return (
    <div className="flex items-center gap-1.5" role="group">
      <span className="min-w-[1.5rem] font-mono text-[13px] font-semibold" style={color ? { color } : undefined}>
        {label}
      </span>
      <button type="button" disabled={disabled || value <= min} onClick={() => set(value - step)} aria-label={`bajar ${typeof label === 'string' ? label : ''}`} className="grid h-7 w-7 place-items-center rounded-md bg-zinc-100 text-[15px] font-semibold text-zinc-700 ring-1 ring-zinc-200 hover:bg-zinc-200 disabled:opacity-40">
        −
      </button>
      <span tabIndex={disabled ? -1 : 0} onKeyDown={onKey} role="spinbutton" aria-valuenow={value} aria-label={typeof label === 'string' ? label : undefined} className="min-w-[3.4rem] rounded-md bg-white px-1.5 py-1 text-center font-mono text-[13.5px] tabular-nums text-zinc-900 ring-1 ring-zinc-200 outline-none focus-visible:ring-2 focus-visible:ring-amber-400">
        {fmt(value, digits)}
      </span>
      <button type="button" disabled={disabled || value >= max} onClick={() => set(value + step)} aria-label={`subir ${typeof label === 'string' ? label : ''}`} className="grid h-7 w-7 place-items-center rounded-md bg-zinc-100 text-[15px] font-semibold text-zinc-700 ring-1 ring-zinc-200 hover:bg-zinc-200 disabled:opacity-40">
        +
      </button>
    </div>
  )
}

/* ---------------- PredictPrompt ---------------- */

/** "Antes de correr: ¿qué va a pasar?". Al elegir, llama a onPick con el id. */
export function PredictPrompt({ question, options, onPick, className }: { question: ReactNode; options: Array<{ id: string; label: ReactNode }>; onPick: (id: string) => void; className?: string }) {
  const first = useRef<HTMLButtonElement>(null)
  useEffect(() => first.current?.focus({ preventScroll: true }), [])
  return (
    <div className={cn('pg-pop rounded-xl bg-sky-50 p-3 ring-1 ring-sky-200', className)} role="group" aria-label="Predicción">
      <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-sky-700">Predecí antes de ver</div>
      <p className="mt-1 text-[13.5px] font-medium leading-snug text-sky-950">{question}</p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {options.map((o, i) => (
          <button key={o.id} ref={i === 0 ? first : undefined} type="button" onClick={() => onPick(o.id)} className="rounded-full bg-white px-3 py-1 text-[12.5px] font-medium text-sky-950 ring-1 ring-sky-200 hover:ring-sky-400 active:scale-[0.97]">
            {o.label}
          </button>
        ))}
      </div>
    </div>
  )
}
