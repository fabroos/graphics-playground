'use client'
import { useRef } from 'react'
import type { Lesson } from '@/lessons/types'
import type { Plain } from '@/lib/tween'
import { cn } from '@/lib/cn'
import type { Engine } from './useLessonEngine'
import { IconHand, IconNext, IconPause, IconPlay, IconPrev, IconReplay } from './icons'

const fmtTime = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

export function PlayBar({ lesson, engine }: { lesson: Lesson<Plain>; engine: Engine }) {
  const { mode, playing, t, tl, step } = engine
  const barRef = useRef<HTMLDivElement>(null)
  const scrubbing = useRef(false)
  const n = lesson.steps.length

  const scrubTo = (clientX: number) => {
    const el = barRef.current
    if (!el) return
    const r = el.getBoundingClientRect()
    engine.seek(((clientX - r.left) / r.width) * tl.total)
  }

  if (mode !== 'play') {
    return (
      <div className="flex items-center justify-between gap-3 border-t border-zinc-100 bg-zinc-50/70 px-3 py-2.5 sm:px-4">
        <button type="button" onClick={engine.play} className="group inline-flex items-center gap-2.5 rounded-full bg-zinc-900 py-1.5 pl-2 pr-4 text-[13px] font-medium text-white transition-transform active:scale-[0.97]">
          <span className="grid h-6 w-6 place-items-center rounded-full bg-white/15">
            <IconPlay width={12} height={12} />
          </span>
          {t > 0 && t < tl.total ? 'Seguir la explicación' : 'Ver la explicación'}
          <span className="font-mono text-[11.5px] text-white/60">{fmtTime(tl.total)}</span>
        </button>
        <span className="hidden text-[12.5px] text-zinc-500 sm:block">{mode === 'challenge' ? 'Desafío en curso' : mode === 'guide' ? 'La explicación narrada maneja la demo: tocala y tomás el control' : 'O tocá la demo: todo es arrastrable'}</span>
      </div>
    )
  }

  const caption = step !== null ? lesson.steps[step].caption : null
  return (
    <div className="border-t border-zinc-100 bg-zinc-950 text-white">
      <div className="min-h-[64px] px-4 pb-1 pt-3.5 sm:px-5">
        <div key={step} className="pg-caption text-[15px] leading-snug text-white/95 [&_b]:font-semibold [&_code]:rounded [&_code]:bg-white/10 [&_code]:px-1 [&_code]:font-mono [&_code]:text-[13px]">
          {caption}
        </div>
      </div>
      <div className="flex items-center gap-1.5 px-2 pb-2.5 sm:gap-2 sm:px-3">
        <button type="button" aria-label="Paso anterior" onClick={() => engine.goStep((step ?? 0) - 1)} className="grid h-8 w-8 place-items-center rounded-full text-white/80 hover:bg-white/10 hover:text-white">
          <IconPrev />
        </button>
        <button type="button" aria-label={playing ? 'Pausa' : 'Reproducir'} onClick={playing ? engine.pause : engine.play} className="grid h-9 w-9 place-items-center rounded-full bg-white text-zinc-950 transition-transform active:scale-95">
          {playing ? <IconPause /> : t >= tl.total ? <IconReplay /> : <IconPlay />}
        </button>
        <button type="button" aria-label="Paso siguiente" onClick={() => engine.goStep((step ?? 0) + 1)} className="grid h-8 w-8 place-items-center rounded-full text-white/80 hover:bg-white/10 hover:text-white">
          <IconNext />
        </button>
        <div
          ref={barRef}
          className="group relative mx-2 h-8 flex-1 cursor-pointer"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId)
            scrubbing.current = true
            engine.pause()
            scrubTo(e.clientX)
          }}
          onPointerMove={(e) => scrubbing.current && scrubTo(e.clientX)}
          onPointerUp={() => (scrubbing.current = false)}
          role="slider"
          aria-label="Línea de tiempo"
          aria-valuemin={0}
          aria-valuemax={tl.total}
          aria-valuenow={t}
        >
          <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-white/15" />
          <div className="absolute left-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-white" style={{ width: `${(t / tl.total) * 100}%` }} />
          {tl.starts.map((s, i) => (
            <button
              key={i}
              type="button"
              aria-label={`Paso ${i + 1}`}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => engine.goStep(i, { autoplay: false })}
              className={cn('absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 transition-transform hover:scale-125', i <= (step ?? -1) ? 'border-white bg-white' : 'border-white/40 bg-zinc-950')}
              style={{ left: `${(s / tl.total) * 100}%` }}
            />
          ))}
        </div>
        <span className="hidden font-mono text-[11.5px] tabular-nums text-white/60 sm:block">
          {(step ?? 0) + 1}/{n}
        </span>
        <button type="button" onClick={engine.exitPlay} className="ml-1 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12.5px] font-medium text-white/85 ring-1 ring-white/20 hover:bg-white/10">
          <IconHand width={14} height={14} />
          <span className="hidden sm:inline">Tomar el control</span>
        </button>
      </div>
    </div>
  )
}
