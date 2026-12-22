'use client'
import Link from 'next/link'
import { useState } from 'react'
import { findLesson, modulesWithLessons } from '@/lessons/registry'
import { confirmedCount, progress, useLast, useProgress, useSessions, useStorageStatus } from '@/lib/progress'
import type { LessonSession } from '@/lib/storage'
import { ConfirmDialog, StorageNotice } from './ConfirmDialog'
import { ProgressRing } from './Sidebar'

/** Una línea sobre dónde quedó la sesión: en qué paso, qué desafío. */
function sessionLine(lessonId: string, s: LessonSession | undefined): string | null {
  const found = findLesson(lessonId)
  if (!s || !found) return null
  const { lesson } = found
  if (s.mode === 'challenge' && s.challenge) {
    const i = lesson.challenges.findIndex((c) => c.id === s.challenge!.id)
    if (i >= 0) return `Desafío ${i + 1} en curso`
  }
  if (s.mode === 'play') {
    let acc = 0
    const i = lesson.steps.findIndex((st) => (acc += st.duration ?? 4.5) > s.t)
    return `Explicación, paso ${(i < 0 ? lesson.steps.length - 1 : i) + 1} de ${lesson.steps.length}`
  }
  return 'Con la demo como la dejaste'
}

export function Home() {
  const all = useProgress()
  const last = useLast()
  const sessions = useSessions()
  const storageStatus = useStorageStatus()
  const [confirming, setConfirming] = useState(false)
  const modules = modulesWithLessons()
  const built = modules.flatMap((m) => m.lessons)
  const totalItems = built.reduce((n, l) => n + l.questions.length + l.challenges.length, 0)
  const doneItems = built.reduce((n, l) => n + confirmedCount(all[l.id]), 0)
  const resume = built.find((l) => confirmedCount(all[l.id]) < l.questions.length + l.challenges.length) ?? built[0]
  const lastLesson = last ? built.find((l) => l.id === last.lessonId) : undefined
  const lastLine = lastLesson ? sessionLine(lastLesson.id, sessions[lastLesson.id]) : null
  const hasAnything = doneItems > 0 || last !== null
  return (
    <div className="mx-auto max-w-[1120px] px-4 pb-24 pt-10 sm:px-6 lg:px-10 lg:pt-16">
      <section className="grid gap-10 lg:grid-cols-[1.25fr_1fr] lg:items-end">
        <div className="pg-rise">
          <p className="text-[12px] font-semibold uppercase tracking-[0.12em] text-zinc-400">Mirar, tocar, entender</p>
          <h1 className="mt-3 text-[40px] font-semibold leading-[1.02] tracking-tighter text-zinc-950 sm:text-[54px]">
            Gráficos por computadora,
            <br />
            <span className="text-zinc-400">un concepto a la vez.</span>
          </h1>
          <p className="mt-5 max-w-[54ch] text-[16.5px] leading-relaxed text-zinc-600">
            Cada lección es una demo que podés arrastrar, un video paso a paso que la anima por vos, comparaciones para ver qué se rompe, desafíos para tocar hasta lograrlo y unas preguntas rápidas para confirmar que te quedó.
          </p>
          {lastLesson ? (
            <div className="mt-7 flex flex-wrap items-center gap-x-4 gap-y-2">
              <Link href={`/${lastLesson.module}/${lastLesson.slug}`} className="inline-flex items-center gap-3 rounded-full bg-zinc-900 py-2 pl-5 pr-2 text-left text-[14px] font-medium text-white transition-transform active:scale-[0.98]">
                <span>
                  <span className="block text-[11px] font-normal text-white/60">Continuar donde quedaste</span>
                  {lastLesson.title}
                </span>
                <span className="grid h-7 w-7 place-items-center rounded-full bg-white/15">→</span>
              </Link>
              {lastLine && <span className="text-[13px] text-zinc-500">{lastLine}</span>}
            </div>
          ) : (
            resume && (
              <Link href={`/${resume.module}/${resume.slug}`} className="mt-7 inline-flex items-center gap-3 rounded-full bg-zinc-900 py-2 pl-5 pr-2 text-[14px] font-medium text-white transition-transform active:scale-[0.98]">
                {doneItems > 0 ? 'Seguir' : 'Empezar'}: {resume.title}
                <span className="grid h-7 w-7 place-items-center rounded-full bg-white/15">→</span>
              </Link>
            )
          )}
        </div>
        <div className="pg-rise rounded-2xl bg-white p-5 ring-1 ring-zinc-200/70" style={{ ['--i' as string]: 2 }}>
          <div className="flex items-baseline justify-between">
            <span className="text-[13px] font-medium text-zinc-500">Conceptos confirmados</span>
            <span className="font-mono text-[13px] tabular-nums text-zinc-500">
              {doneItems}/{totalItems}
            </span>
          </div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-zinc-100">
            <div className="h-full rounded-full bg-emerald-500 transition-[width] duration-700" style={{ width: `${totalItems ? (doneItems / totalItems) * 100 : 0}%` }} />
          </div>
          <div className="mt-5 grid grid-cols-3 gap-3 border-t border-zinc-100 pt-4 text-[12px] text-zinc-500">
            <div>
              <div className="font-mono text-[20px] font-semibold text-zinc-900">{built.length}</div>
              lecciones
            </div>
            <div>
              <div className="font-mono text-[20px] font-semibold text-zinc-900">{built.reduce((n, l) => n + l.challenges.length, 0)}</div>
              desafíos
            </div>
            <div>
              <div className="font-mono text-[20px] font-semibold text-zinc-900">{built.reduce((n, l) => n + l.questions.length, 0)}</div>
              preguntas
            </div>
          </div>
          {hasAnything && (
            <div className="mt-4 flex justify-end border-t border-zinc-100 pt-3">
              <button type="button" onClick={() => setConfirming(true)} className="text-[12px] font-medium text-zinc-400 underline-offset-2 hover:text-rose-700 hover:underline">
                Borrar progreso
              </button>
            </div>
          )}
          {storageStatus !== 'ok' && (
            <div className="mt-4">
              <StorageNotice status={storageStatus} />
            </div>
          )}
        </div>
      </section>
      <ConfirmDialog
        open={confirming}
        title="¿Borrar todo tu progreso?"
        confirmLabel="Borrar progreso"
        onCancel={() => setConfirming(false)}
        onConfirm={() => {
          setConfirming(false)
          progress.reset()
        }}
      >
        Se borran las respuestas, los desafíos completados y cómo dejaste cada demo, en todas las lecciones ({doneItems} {doneItems === 1 ? 'concepto confirmado' : 'conceptos confirmados'}). No se puede deshacer.
      </ConfirmDialog>

      <div className="mt-16 space-y-4">
        {modules.map((m, mi) => {
          const has = m.lessons.length > 0
          return (
            <section key={m.id} id={m.id} className="pg-rise scroll-mt-20 rounded-2xl bg-white ring-1 ring-zinc-200/70" style={{ ['--i' as string]: mi + 3 }}>
              <div className="grid gap-4 p-5 sm:p-6 md:grid-cols-[220px_1fr]">
                <div>
                  <div className="font-mono text-[13px] text-zinc-400">{m.number}</div>
                  <h2 className="mt-1 text-[19px] font-semibold leading-tight tracking-tight text-zinc-900">{m.title}</h2>
                  <p className="mt-2 text-[13px] leading-relaxed text-zinc-500">{m.blurb}</p>
                  <p className="mt-3 inline-block rounded-full bg-zinc-100 px-2.5 py-0.5 font-mono text-[11px] text-zinc-500">{m.stack}</p>
                </div>
                {has ? (
                  <div>
                  <ul className="grid content-start gap-1 sm:grid-cols-2">
                    {m.lessons.map((l) => {
                      const total = l.questions.length + l.challenges.length
                      const done = confirmedCount(all[l.id])
                      return (
                        <li key={l.id}>
                          <Link href={`/${l.module}/${l.slug}`} className="flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-zinc-50">
                            <ProgressRing value={total ? done / total : 0} size={18} />
                            <span className="flex-1 text-[14px] text-zinc-800">{l.title}</span>
                            <span className="font-mono text-[11px] tabular-nums text-zinc-400">
                              {done}/{total}
                            </span>
                          </Link>
                        </li>
                      )
                    })}
                  </ul>
                  {m.planned.length > 0 && (
                    <div className="mt-4 border-t border-zinc-100 px-3 pt-4">
                      <p className="text-[12.5px] font-medium text-zinc-400">Próximamente en este módulo</p>
                      <ul className="mt-2 flex flex-wrap gap-1.5">
                        {m.planned.map((t) => (
                          <li key={t} className="rounded-full px-2.5 py-1 text-[12px] text-zinc-400 ring-1 ring-zinc-200">
                            {t}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  </div>
                ) : (
                  <div>
                    <p className="text-[12.5px] font-medium text-zinc-400">Próximamente</p>
                    <ul className="mt-2 flex flex-wrap gap-1.5">
                      {m.planned.map((t) => (
                        <li key={t} className="rounded-full px-2.5 py-1 text-[12px] text-zinc-400 ring-1 ring-zinc-200">
                          {t}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </section>
          )
        })}
      </div>
    </div>
  )
}
