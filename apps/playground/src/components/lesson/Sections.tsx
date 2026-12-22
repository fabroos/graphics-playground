'use client'
import { useState, type ReactNode } from 'react'
import type { Lesson, Question, UseCase } from '@/lessons/types'
import { matchesPatch, type Plain } from '@/lib/tween'
import { progress, useProgress } from '@/lib/progress'
import { cn } from '@/lib/cn'
import type { Engine } from './useLessonEngine'
import { IconCheck, IconExternal, IconPlay, IconTarget, IconX } from './icons'

export function SectionTitle({ kicker, title, aside }: { kicker: string; title: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-5 flex items-end justify-between gap-4">
      <div>
        <div className="text-[11px] font-semibold uppercase tracking-[0.1em] text-zinc-400">{kicker}</div>
        <h2 className="mt-1 text-[22px] font-semibold tracking-tight text-zinc-900">{title}</h2>
      </div>
      {aside}
    </div>
  )
}

/** Comparaciones antes/después y "rompelo". */
export function Comparisons({ lesson, engine }: { lesson: Lesson<Plain>; engine: Engine }) {
  if (!lesson.comparisons?.length) return null
  return (
    <div className="space-y-3">
      {lesson.comparisons.map((cmp) => {
        const active = cmp.options.findIndex((o) => matchesPatch(engine.state, o.state))
        return (
          <div key={cmp.id}>
            <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-zinc-400">{cmp.label}</div>
            <div className="flex rounded-lg bg-zinc-100 p-0.5 ring-1 ring-inset ring-zinc-200/70">
              {cmp.options.map((o, i) => (
                <button
                  key={o.label}
                  type="button"
                  onClick={() => engine.animateTo(o.state, 0.7)}
                  className={cn(
                    'flex-1 rounded-md px-2 py-1.5 text-[12.5px] font-medium transition-all duration-150 active:scale-[0.98]',
                    i === active ? 'bg-white text-zinc-900 shadow-[0_1px_2px_rgba(24,24,27,0.08)] ring-1 ring-zinc-200' : 'text-zinc-500 hover:text-zinc-800',
                  )}
                >
                  {o.label}
                </button>
              ))}
            </div>
            {active >= 0 && cmp.options[active].note && <p className="mt-1.5 text-[12.5px] leading-snug text-zinc-600">{cmp.options[active].note}</p>}
          </div>
        )
      })}
    </div>
  )
}

export function ChallengeList({ lesson, engine, onStart }: { lesson: Lesson<Plain>; engine: Engine; onStart: () => void }) {
  const p = useProgress()[lesson.id]
  if (!lesson.challenges.length) return null
  return (
    <section id="desafios" className="scroll-mt-24">
      <SectionTitle kicker="Tocá hasta lograrlo" title="Desafíos" aside={<Counter done={lesson.challenges.filter((c) => p?.c[c.id]).length} total={lesson.challenges.length} />} />
      <ol className="divide-y divide-zinc-100 overflow-hidden rounded-2xl bg-white ring-1 ring-zinc-200/70">
        {lesson.challenges.map((c, i) => {
          const done = Boolean(p?.c[c.id])
          const active = engine.challenge?.id === c.id
          return (
            <li key={c.id} className={cn('flex items-center gap-4 px-4 py-3.5 sm:px-5', active && 'bg-amber-50/50')}>
              <span className={cn('grid h-7 w-7 shrink-0 place-items-center rounded-full font-mono text-[12px] font-semibold', done ? 'bg-emerald-500 text-white' : 'bg-zinc-100 text-zinc-500')}>{done ? <IconCheck width={14} height={14} /> : i + 1}</span>
              <p className="flex-1 text-[14.5px] leading-snug text-zinc-800">{c.goal}</p>
              <button
                type="button"
                onClick={() => {
                  engine.startChallenge(c)
                  onStart()
                }}
                className={cn('inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-transform active:scale-[0.97]', active ? 'bg-amber-100 text-amber-900' : done ? 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200' : 'bg-zinc-900 text-white')}
              >
                <IconTarget width={13} height={13} />
                {active ? 'En curso' : done ? 'Repetir' : 'Empezar'}
              </button>
            </li>
          )
        })}
      </ol>
    </section>
  )
}

function Counter({ done, total }: { done: number; total: number }) {
  return (
    <div className="flex items-center gap-2 font-mono text-[12px] tabular-nums text-zinc-500">
      <span className="flex gap-1">
        {Array.from({ length: total }, (_, i) => (
          <span key={i} className={cn('h-1.5 w-4 rounded-full transition-colors', i < done ? 'bg-emerald-500' : 'bg-zinc-200')} />
        ))}
      </span>
      {done}/{total}
    </div>
  )
}

export function Quiz({ lesson, engine, onJump }: { lesson: Lesson<Plain>; engine: Engine; onJump: () => void }) {
  const p = useProgress()[lesson.id]
  if (!lesson.questions.length) return null
  return (
    <section id="preguntas" className="scroll-mt-24">
      <SectionTitle kicker="Comprobá que te quedó" title="Preguntas rápidas" aside={<Counter done={lesson.questions.filter((q) => p?.q[q.id]?.ok).length} total={lesson.questions.length} />} />
      <div className="space-y-4">
        {lesson.questions.map((q, i) => (
          <QuestionCard key={q.id} index={i} q={q} lessonId={lesson.id} saved={p?.q[q.id]} onJump={q.step !== undefined ? () => { engine.goStep(q.step!, { autoplay: false }); onJump() } : undefined} />
        ))}
      </div>
    </section>
  )
}

/** Orden "aleatorio" pero determinístico (mismo en servidor y cliente): la correcta no siempre va primera. */
function shuffled<T>(items: readonly T[], seed: string): T[] {
  let h = 2166136261
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619)
  const out = items.slice()
  for (let i = out.length - 1; i > 0; i--) {
    h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0
    const j = h % (i + 1)
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

function QuestionCard({ q, index, lessonId, saved, onJump }: { q: Question; index: number; lessonId: string; saved?: { pick: string; ok: boolean }; onJump?: () => void }) {
  const [pick, setPick] = useState<string | null>(saved?.pick ?? null)
  const chosen = q.options.find((o) => o.id === pick)
  const confirmed = saved?.ok
  const options = shuffled(q.options, `${lessonId}/${q.id}`)
  return (
    <div className="rounded-2xl bg-white p-4 ring-1 ring-zinc-200/70 sm:p-5">
      <div className="flex gap-3">
        <span className="mt-0.5 font-mono text-[12px] font-semibold text-zinc-400">{String(index + 1).padStart(2, '0')}</span>
        <div className="flex-1 text-[15px] font-medium leading-snug text-zinc-900">{q.prompt}</div>
        {confirmed && (
          <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-emerald-500 text-white">
            <IconCheck width={13} height={13} />
          </span>
        )}
      </div>
      <div className={cn('mt-4 grid gap-2', q.visual ? 'grid-cols-2 sm:grid-cols-4' : 'sm:grid-cols-2')}>
        {options.map((o) => {
          const isPick = o.id === pick
          const state = isPick ? (o.correct ? 'right' : 'wrong') : 'idle'
          return (
            <button
              key={o.id}
              type="button"
              onClick={() => {
                setPick(o.id)
                progress.answer(lessonId, q.id, o.id, Boolean(o.correct))
              }}
              className={cn(
                'rounded-xl text-left text-[14px] leading-snug ring-1 transition-all duration-150 active:scale-[0.985]',
                q.visual ? 'p-2' : 'px-3.5 py-2.5',
                state === 'right' && 'bg-emerald-50 text-emerald-950 ring-2 ring-emerald-400',
                state === 'wrong' && 'bg-rose-50 text-rose-950 ring-2 ring-rose-300',
                state === 'idle' && 'bg-zinc-50/60 text-zinc-800 ring-zinc-200 hover:bg-white hover:ring-zinc-300',
              )}
            >
              {o.label}
            </button>
          )
        })}
      </div>
      {chosen && (
        <div key={chosen.id} className={cn('pg-pop mt-3 flex flex-wrap items-start gap-x-3 gap-y-2 rounded-xl px-3.5 py-2.5 text-[13.5px] leading-snug', chosen.correct ? 'bg-emerald-50 text-emerald-900' : 'bg-rose-50 text-rose-900')}>
          <span className={cn('mt-0.5 grid h-4.5 w-4.5 shrink-0 place-items-center rounded-full text-white', chosen.correct ? 'bg-emerald-500' : 'bg-rose-400')}>
            {chosen.correct ? <IconCheck width={11} height={11} /> : <IconX width={11} height={11} />}
          </span>
          <span className="flex-1">{chosen.why}</span>
          {!chosen.correct && onJump && (
            <button type="button" onClick={onJump} className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-[12.5px] font-medium text-zinc-800 ring-1 ring-rose-200 hover:ring-rose-300">
              <IconPlay width={11} height={11} />
              Ver el paso que lo explica
            </button>
          )}
        </div>
      )}
    </div>
  )
}

export function VideoBlock({ lesson }: { lesson: Lesson<Plain> }) {
  const v = lesson.video
  return (
    <section id="ver-mas">
      <SectionTitle kicker="Para profundizar" title="Ver más" />
      <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        {v.youtubeId ? (
          <div className="overflow-hidden rounded-2xl bg-zinc-900 ring-1 ring-zinc-200/70">
            <div className="aspect-video">
              <iframe
                className="h-full w-full"
                src={`https://www.youtube-nocookie.com/embed/${v.youtubeId}${v.start ? `?start=${v.start}` : ''}`}
                title={v.title}
                loading="lazy"
                allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>
          </div>
        ) : (
          <a href={v.url} target="_blank" rel="noreferrer" className="group flex flex-col justify-between rounded-2xl bg-zinc-900 p-6 text-white ring-1 ring-zinc-800">
            <span className="text-[11px] font-semibold uppercase tracking-[0.1em] text-white/50">{v.source}</span>
            <span className="mt-10 text-[22px] font-semibold leading-tight tracking-tight">{v.title}</span>
            <span className="mt-4 inline-flex items-center gap-1.5 text-[13px] text-white/70 group-hover:text-white">
              Abrir <IconExternal width={13} height={13} />
            </span>
          </a>
        )}
        <div className="space-y-3">
          <a href={v.url} target="_blank" rel="noreferrer" className="block rounded-xl bg-white p-4 ring-1 ring-zinc-200/70 hover:ring-zinc-300">
            <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-zinc-400">{v.source}</div>
            <div className="mt-1 text-[14.5px] font-medium text-zinc-900">{v.title}</div>
          </a>
          {lesson.links?.map((l) => (
            <a key={l.url} href={l.url} target="_blank" rel="noreferrer" className="flex items-center justify-between gap-3 rounded-xl px-4 py-2.5 text-[13.5px] text-zinc-700 ring-1 ring-zinc-200/70 hover:bg-white hover:ring-zinc-300">
              {l.label}
              <IconExternal width={13} height={13} className="shrink-0 text-zinc-400" />
            </a>
          ))}
        </div>
      </div>
    </section>
  )
}

const TAG_TONE: Record<string, string> = {
  Juegos: 'bg-rose-50 text-rose-700 ring-rose-200/70',
  Web: 'bg-sky-50 text-sky-700 ring-sky-200/70',
  'Creative dev': 'bg-amber-50 text-amber-800 ring-amber-200/70',
  'Motores 3D': 'bg-emerald-50 text-emerald-700 ring-emerald-200/70',
}

/** "¿Dónde se usa?": casos reales del concepto, con demos chiquitas. */
export function UsesBlock({ lesson }: { lesson: Lesson<Plain> }) {
  if (!lesson.uses?.length) return null
  // primero los que tienen demo; en dos columnas tipo masonry para que no queden huecos
  const ordered = [...lesson.uses.filter((u) => u.Demo), ...lesson.uses.filter((u) => !u.Demo)]
  const card = (u: UseCase) => (
    <article key={u.title} data-use={u.title} className="mb-4 break-inside-avoid overflow-hidden rounded-2xl bg-white ring-1 ring-zinc-200/70">
      {u.Demo && (
        <div className="border-b border-zinc-100 bg-zinc-50/60">
          <u.Demo />
        </div>
      )}
      <div className="p-4 sm:p-5">
        <span className={cn('inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1', TAG_TONE[u.tag])}>{u.tag}</span>
        <h3 className="mt-2 text-[16px] font-semibold tracking-tight text-zinc-900">{u.title}</h3>
        <p className="mt-1 text-[14px] leading-relaxed text-zinc-600 [&_b]:font-semibold [&_b]:text-zinc-900 [&_code]:rounded [&_code]:bg-zinc-100 [&_code]:px-1 [&_code]:font-mono [&_code]:text-[12.5px]">{u.body}</p>
        {u.code && <pre className="mt-3 whitespace-pre-wrap break-words rounded-lg bg-zinc-950 px-3 py-2.5 font-mono text-[12px] leading-relaxed text-zinc-100">{u.code}</pre>}
      </div>
    </article>
  )
  return (
    <section id="donde-se-usa" className="scroll-mt-24">
      <SectionTitle kicker="Para qué sirve" title="¿Dónde se usa?" />
      <div className="gap-4 lg:columns-2">{ordered.map(card)}</div>
    </section>
  )
}
