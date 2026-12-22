'use client'
/**
 * Progreso por lección en localStorage.
 * Por cada lección guardamos qué preguntas respondiste bien y qué desafíos completaste.
 */
import { useSyncExternalStore } from 'react'

export interface LessonProgress {
  /** id de pregunta → id de la opción elegida y si fue correcta */
  q: Record<string, { pick: string; ok: boolean }>
  /** id de desafío → completado */
  c: Record<string, true>
  /** vio el modo play completo */
  played?: true
  visited?: true
}
export type Progress = Record<string, LessonProgress>

const KEY = 'pg.progress.v1'
const listeners = new Set<() => void>()
let cache: Progress | null = null
const EMPTY: Progress = {}

function read(): Progress {
  if (typeof window === 'undefined') return EMPTY
  if (cache) return cache
  try {
    cache = JSON.parse(window.localStorage.getItem(KEY) ?? '{}') as Progress
  } catch {
    cache = {}
  }
  return cache
}

function write(next: Progress) {
  cache = next
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    /* modo privado: queda en memoria */
  }
  listeners.forEach((l) => l())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
      cache = null
      listener()
    }
  }
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', onStorage)
  }
}

export function useProgress(): Progress {
  return useSyncExternalStore(subscribe, read, () => EMPTY)
}

function update(lessonId: string, fn: (p: LessonProgress) => LessonProgress) {
  const all = read()
  const current = all[lessonId] ?? { q: {}, c: {} }
  write({ ...all, [lessonId]: fn(current) })
}

export const progress = {
  answer(lessonId: string, questionId: string, pick: string, ok: boolean) {
    update(lessonId, (p) => {
      // una vez bien respondida, queda confirmada
      if (p.q[questionId]?.ok) return p
      return { ...p, q: { ...p.q, [questionId]: { pick, ok } } }
    })
  },
  completeChallenge(lessonId: string, challengeId: string) {
    update(lessonId, (p) => ({ ...p, c: { ...p.c, [challengeId]: true } }))
  },
  markPlayed(lessonId: string) {
    update(lessonId, (p) => (p.played ? p : { ...p, played: true }))
  },
  visit(lessonId: string) {
    update(lessonId, (p) => (p.visited ? p : { ...p, visited: true }))
  },
  reset(lessonId?: string) {
    if (!lessonId) return write({})
    const { [lessonId]: _, ...rest } = read()
    write(rest)
  },
}

/** Cuántos conceptos confirmados: preguntas correctas + desafíos completados. */
export function confirmedCount(p: LessonProgress | undefined) {
  if (!p) return 0
  return Object.values(p.q).filter((a) => a.ok).length + Object.keys(p.c).length
}
