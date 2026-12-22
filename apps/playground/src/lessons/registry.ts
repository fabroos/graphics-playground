'use client'
import type { Lesson } from './types'
import type { Plain } from '@/lib/tween'
import { MODULES, type ModuleInfo } from './catalog'
import m01_03 from './m01/03-producto-punto'

/** Todas las lecciones construidas, en orden. */
export const LESSONS: Lesson<Plain>[] = [m01_03]

export interface ModuleWithLessons extends ModuleInfo {
  lessons: Lesson<Plain>[]
}

export const modulesWithLessons = (): ModuleWithLessons[] => MODULES.map((m) => ({ ...m, lessons: LESSONS.filter((l) => l.module === m.id) }))

export function findLesson(id: string) {
  const lesson = LESSONS.find((l) => l.id === id)
  if (!lesson) return null
  return { lesson, module: MODULES.find((m) => m.id === lesson.module)! }
}

export function neighbors(id: string) {
  const i = LESSONS.findIndex((l) => l.id === id)
  return { prev: LESSONS[i - 1] ?? null, next: LESSONS[i + 1] ?? null }
}
