'use client'
import { useEffect, useRef, useState } from 'react'
import type { Lesson } from '@/lessons/types'
import type { Plain } from '@/lib/tween'
import { progress, useProgress } from '@/lib/progress'
import { cn } from '@/lib/cn'
import type { Engine } from './useLessonEngine'
import { IconBulb, IconCheck, IconTarget, IconWand, IconX } from './icons'

/** Panel del desafío activo: meta, medidor "qué tan cerca", pistas y "mostrame". */
export function ChallengeHud({ lesson, engine }: { lesson: Lesson<Plain>; engine: Engine }) {
  const c = engine.challenge
  const [hints, setHints] = useState(0)
  const [shown, setShown] = useState(false)
  const all = useProgress()
  const solvedRef = useRef(false)
  useEffect(() => {
    setHints(0)
    setShown(false)
    solvedRef.current = false
  }, [c?.id])
  if (!c) return null
  const score = Math.max(0, Math.min(1, c.score(engine.state)))
  const solved = c.solved(engine.state)
  const done = Boolean(all[lesson.id]?.c[c.id])
  if (solved && !solvedRef.current && !shown) {
    solvedRef.current = true
    queueMicrotask(() => progress.completeChallenge(lesson.id, c.id))
  }
  const idx = lesson.challenges.findIndex((x) => x.id === c.id)
  return (
    <div className={cn('rounded-xl p-3.5 ring-1 transition-colors duration-300', solved ? 'bg-emerald-50 ring-emerald-200' : 'bg-amber-50/70 ring-amber-200/80')}>
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-amber-700">
          <IconTarget width={13} height={13} />
          Desafío {idx + 1}
          {done && <span className="text-emerald-700">· completado</span>}
        </div>
        <button type="button" aria-label="Salir del desafío" onClick={engine.endChallenge} className="-mr-1 -mt-1 grid h-6 w-6 place-items-center rounded-full text-zinc-500 hover:bg-black/5">
          <IconX width={14} height={14} />
        </button>
      </div>
      <p className="mt-1.5 text-[14px] font-medium leading-snug text-zinc-900">{c.goal}</p>
      <div className="mt-3">
        <div className="flex items-center justify-between text-[11.5px] text-zinc-500">
          <span>{solved ? (shown ? 'Así se resuelve' : '¡Lo lograste!') : 'Qué tan cerca estás'}</span>
          <span className="font-mono tabular-nums">{Math.round(score * 100)}%</span>
        </div>
        <div className="mt-1 h-2 overflow-hidden rounded-full bg-white ring-1 ring-inset ring-black/5">
          <div className={cn('h-full rounded-full transition-[width,background-color] duration-200', solved ? 'bg-emerald-500' : 'bg-amber-500')} style={{ width: `${score * 100}%` }} />
        </div>
        {c.readout && <div className="mt-2 font-mono text-[12.5px] tabular-nums text-zinc-700">{c.readout(engine.state)}</div>}
      </div>
      {solved && !shown && (
        <div className="pg-pop mt-3 flex items-center gap-2 text-[13px] font-medium text-emerald-800">
          <span className="grid h-5 w-5 place-items-center rounded-full bg-emerald-500 text-white">
            <IconCheck width={12} height={12} />
          </span>
          Concepto confirmado.
          {idx < lesson.challenges.length - 1 && (
            <button type="button" className="ml-auto text-[12.5px] underline underline-offset-2" onClick={() => engine.startChallenge(lesson.challenges[idx + 1])}>
              Siguiente desafío
            </button>
          )}
        </div>
      )}
      {solved && shown && (
        <button
          type="button"
          onClick={() => {
            setShown(false)
            solvedRef.current = false
            engine.startChallenge(c)
          }}
          className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-[12.5px] font-medium text-zinc-800 ring-1 ring-zinc-200 hover:ring-zinc-300 active:scale-[0.97]"
        >
          Ahora intentalo vos
        </button>
      )}
      {hints > 0 && (
        <ul className="mt-3 space-y-1.5">
          {c.hints.slice(0, hints).map((h, i) => (
            <li key={i} className="pg-pop flex gap-2 text-[13px] leading-snug text-zinc-700">
              <IconBulb width={14} height={14} className="mt-0.5 shrink-0 text-amber-600" />
              <span>{h}</span>
            </li>
          ))}
        </ul>
      )}
      {!solved && (
        <div className="mt-3 flex flex-wrap gap-2">
          {hints < c.hints.length && (
            <button type="button" onClick={() => setHints((h) => h + 1)} className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-[12.5px] font-medium text-zinc-800 ring-1 ring-zinc-200 hover:ring-zinc-300 active:scale-[0.97]">
              <IconBulb width={13} height={13} />
              {hints === 0 ? 'Pista' : 'Otra pista'}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setShown(true)
              engine.animateTo(c.solution, 1.4)
            }}
            className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-[12.5px] font-medium text-zinc-800 ring-1 ring-zinc-200 hover:ring-zinc-300 active:scale-[0.97]"
          >
            <IconWand width={13} height={13} />
            Mostrame
          </button>
        </div>
      )}
    </div>
  )
}
