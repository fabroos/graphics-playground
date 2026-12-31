'use client'
import Link from 'next/link'
import { useEffect, useMemo, useRef, useState } from 'react'
import { findLesson, neighbors } from '@/lessons/registry'
import { progress, useProgress, confirmedCount, useStorageStatus } from '@/lib/progress'
import { ConfirmDialog, StorageNotice } from '@/components/shell/ConfirmDialog'
import { useLessonEngine } from './useLessonEngine'
import { useWalkthrough } from './useWalkthrough'
import { Walkthrough } from './Walkthrough'
import { WALKTHROUGHS } from '@/lessons/walkthroughs'
import { GuideContext } from '@/components/viz/guide-context'
import { cn } from '@/lib/cn'
import { PlayBar } from './PlayBar'
import { ChallengeHud } from './ChallengeHud'
import { ChallengeList, Comparisons, Quiz, UsesBlock, VideoBlock } from './Sections'
import { IconArrowLeft, IconArrowRight } from './icons'
import { LessonGame } from '@/games/LessonGame'

export function LessonView({ lessonId }: { lessonId: string }) {
  const found = findLesson(lessonId)
  // `nonce` vuelve a montar la lección de cero después de "Reiniciar lección"
  const [nonce, setNonce] = useState(0)
  if (!found) return null
  return <LessonInner key={`${lessonId}:${nonce}`} lessonId={lessonId} onReset={() => setNonce((n) => n + 1)} />
}

function LessonInner({ lessonId, onReset }: { lessonId: string; onReset: () => void }) {
  const { lesson, module } = findLesson(lessonId)!
  const engine = useLessonEngine(lesson)
  const guide = useWalkthrough(lesson, WALKTHROUGHS[lesson.id] ?? null, engine)
  const guideCtx = useMemo(() => ({ ...guide.highlight, reduced: guide.reduced }), [guide.highlight, guide.reduced])
  const guideRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const p = useProgress()[lesson.id]
  const { prev, next } = neighbors(lesson.id)
  const total = lesson.questions.length + lesson.challenges.length
  const done = confirmedCount(p)
  const { Demo, Panel } = lesson
  const [confirming, setConfirming] = useState(false)
  const storageStatus = useStorageStatus()

  useEffect(() => progress.visit(lesson.id), [lesson.id])

  const toStage = () => stageRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })

  const demoProps = { state: engine.state, set: engine.set, mode: engine.mode, challenge: engine.challenge, step: engine.step }

  return (
    <article className="mx-auto w-full max-w-[1240px] px-4 pb-24 pt-8 sm:px-6 lg:px-10 lg:pt-12">
      <header className="grid gap-6 lg:grid-cols-[1fr_340px] lg:items-end">
        <div>
          <div className="flex items-center gap-2 text-[12px] font-medium text-zinc-500">
            <Link href={`/#${module.id}`} className="hover:text-zinc-900">
              Módulo {module.number} · {module.title}
            </Link>
            <span className="text-zinc-300">/</span>
            <span className="font-mono">{lesson.number}</span>
          </div>
          <h1 className="mt-2 text-[34px] font-semibold leading-[1.05] tracking-tight text-zinc-950 sm:text-[42px]">{lesson.title}</h1>
          <p className="mt-3 max-w-[62ch] text-[16.5px] leading-relaxed text-zinc-600 [&_b]:font-semibold [&_b]:text-zinc-900">{lesson.intro}</p>
        </div>
        <div className="flex flex-col items-start gap-2 lg:items-end">
          <div className="lg:text-right">
            <div className="font-mono text-[12px] tabular-nums text-zinc-500">
              {done}/{total} conceptos confirmados
            </div>
            <div className="mt-1.5 h-1.5 w-44 overflow-hidden rounded-full bg-zinc-200">
              <div className="h-full rounded-full bg-emerald-500 transition-[width] duration-500" style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
            </div>
          </div>
          <button type="button" onClick={() => setConfirming(true)} className="text-[12px] font-medium text-zinc-400 underline-offset-2 hover:text-zinc-700 hover:underline">
            Reiniciar lección
          </button>
        </div>
      </header>
      {storageStatus !== 'ok' && (
        <div className="mt-4">
          <StorageNotice status={storageStatus} />
        </div>
      )}
      <ConfirmDialog
        open={confirming}
        title="¿Reiniciar esta lección?"
        confirmLabel="Reiniciar lección"
        onCancel={() => setConfirming(false)}
        onConfirm={() => {
          setConfirming(false)
          progress.reset(lesson.id)
          onReset()
        }}
      >
        Se borran tus respuestas, los desafíos completados y cómo dejaste la demo en <b className="font-semibold text-zinc-900">{lesson.title}</b>. El resto de las lecciones no cambia.
      </ConfirmDialog>

      {/* la explicación y la demo van juntas: el reproductor queda pegado arriba solo mientras se ve la demo */}
      <div ref={guideRef} className={cn('scroll-mt-2', guide.available && 'mt-7')}>
      {guide.available && (
        <div className={cn(guide.active && 'sticky top-2 z-30')}>
          <Walkthrough
            player={guide}
            watched={!!p?.watched}
            onStart={() => guideRef.current?.scrollIntoView({ behavior: guide.reduced ? 'auto' : 'smooth', block: 'start' })}
          />
        </div>
      )}

      <GuideContext.Provider value={guideCtx}>
      <div ref={stageRef} className={cn('grid scroll-mt-4 items-start gap-4 lg:grid-cols-[1fr_340px]', !guide.available ? 'mt-8' : guide.active ? 'mt-3' : 'mt-6')}>
        <div className={cn('overflow-hidden rounded-2xl bg-white shadow-[0_24px_48px_-28px_rgba(24,24,27,0.25)] ring-1 ring-zinc-200/80 transition-shadow duration-300', guide.highlight.focus.includes('demo') && 'ring-2 ring-[#d9822b]/80')}>
          <div data-demo={lesson.id} className="relative">
            <Demo {...demoProps} />
          </div>
          <PlayBar lesson={lesson} engine={engine} />
        </div>
        <aside className="space-y-4">
          <ChallengeHud lesson={lesson} engine={engine} />
          <div className={cn('space-y-4 rounded-2xl bg-white p-4 ring-1 ring-zinc-200/70 transition-shadow duration-300 sm:p-5', guide.highlight.focus.includes('panel') && 'ring-2 ring-[#d9822b]/80')}>
            {Panel && <Panel {...demoProps} />}
            {lesson.comparisons?.length ? (
              <div className="border-t border-zinc-100 pt-4">
                <Comparisons lesson={lesson} engine={engine} />
              </div>
            ) : null}
            <button type="button" onClick={engine.reset} className="text-[12px] font-medium text-zinc-400 hover:text-zinc-700">
              Reiniciar demo
            </button>
          </div>
        </aside>
      </div>
      </GuideContext.Provider>
      </div>

      <div className="mt-16 space-y-16">
        <UsesBlock lesson={lesson} />
        <LessonGame lessonId={lesson.id} />
        <ChallengeList lesson={lesson} engine={engine} onStart={toStage} />
        <Quiz lesson={lesson} engine={engine} onJump={toStage} />
        <VideoBlock lesson={lesson} />
      </div>

      <nav className="mt-20 grid gap-3 border-t border-zinc-200 pt-6 sm:grid-cols-2">
        {prev ? (
          <Link href={`/${prev.module}/${prev.slug}`} className="group rounded-xl p-3 hover:bg-white">
            <span className="flex items-center gap-1.5 text-[12px] text-zinc-500">
              <IconArrowLeft width={13} height={13} /> Anterior
            </span>
            <span className="mt-1 block text-[15px] font-medium text-zinc-900">{prev.title}</span>
          </Link>
        ) : (
          <span />
        )}
        {next && (
          <Link href={`/${next.module}/${next.slug}`} className="group rounded-xl p-3 text-right hover:bg-white">
            <span className="flex items-center justify-end gap-1.5 text-[12px] text-zinc-500">
              Siguiente <IconArrowRight width={13} height={13} />
            </span>
            <span className="mt-1 block text-[15px] font-medium text-zinc-900">{next.title}</span>
          </Link>
        )}
      </nav>
    </article>
  )
}
