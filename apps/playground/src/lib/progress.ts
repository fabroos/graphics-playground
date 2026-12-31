'use client'
/**
 * Progreso y sesiones del usuario, sobre la capa de persistencia de `storage.ts`.
 *
 * Todo se lee después de montar: en el servidor (y en la hidratación) los hooks devuelven el
 * estado vacío, y React vuelve a leer del store en cuanto el componente está en el cliente. Así
 * el HTML del servidor y el primer render del cliente coinciden siempre.
 */
import { useSyncExternalStore } from 'react'
import { createStore, emptyData, STORAGE_KEY, type GameStars, type LessonProgress, type Progress, type StoreData, type StorageStatus } from './storage'

export type { GameStars, LessonProgress, Progress, LessonSession } from './storage'

/** El store de la app. En el servidor no hay backend: todo queda en memoria (y no se usa). */
export const store = createStore({
  storage: () => (typeof window === 'undefined' ? null : window.localStorage),
})

const EMPTY: StoreData = emptyData()
let hooked = false

function subscribe(listener: () => void) {
  if (!hooked && typeof window !== 'undefined') {
    hooked = true
    // otra pestaña escribió: releer
    window.addEventListener('storage', (e) => {
      if (e.key === STORAGE_KEY || e.key === null) store.reload()
    })
    // escribir lo pendiente antes de irse
    window.addEventListener('pagehide', () => store.flush())
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') store.flush()
    })
  }
  return store.subscribe(listener)
}

const serverStatus = (): StorageStatus => 'ok'

// Cada hook lee solo su parte: las sesiones de demo cambian muy seguido y no deben re-renderizar
// a quien muestra el progreso.
const getProgress = () => store.get().progress
const getLast = () => store.get().last
const serverProgress = () => EMPTY.progress
const serverLast = () => null

export function useProgress(): Progress {
  return useSyncExternalStore(subscribe, getProgress, serverProgress)
}

/** Última lección visitada (null antes de montar o si no hay). */
export function useLast(): StoreData['last'] {
  return useSyncExternalStore(subscribe, getLast, serverLast)
}

/** La sesión guardada de una lección (para mostrar "dónde quedaste"). */
export function useSessions(): StoreData['sessions'] {
  return useSyncExternalStore(subscribe, getSessions, serverSessions)
}
const getSessions = () => store.get().sessions
const serverSessions = () => EMPTY.sessions

const getPrefs = () => store.get().prefs
const serverPrefs = () => EMPTY.prefs
/** Preferencias de interfaz (velocidad, silencio…). */
export function usePrefs(): StoreData['prefs'] {
  return useSyncExternalStore(subscribe, getPrefs, serverPrefs)
}

/** 'ok' | 'unavailable' (no hay localStorage) | 'full' (no entra: queda en memoria). */
export function useStorageStatus(): StorageStatus {
  return useSyncExternalStore(subscribe, store.status, serverStatus)
}

export const progress = {
  answer(lessonId: string, questionId: string, pick: string, ok: boolean) {
    store.updateProgress(lessonId, (p) => {
      // una vez bien respondida, queda confirmada
      if (p.q[questionId]?.ok) return p
      return { ...p, q: { ...p.q, [questionId]: { pick, ok } } }
    })
  },
  completeChallenge(lessonId: string, challengeId: string) {
    store.updateProgress(lessonId, (p) => (p.c[challengeId] ? p : { ...p, c: { ...p.c, [challengeId]: true } }))
  },
  /** Estrellas de un nivel del juego: se guarda la mejor marca. */
  saveStars(lessonId: string, levelId: string, stars: GameStars) {
    store.updateProgress(lessonId, (p) => ((p.g?.[levelId] ?? 0) >= stars ? p : { ...p, g: { ...p.g, [levelId]: stars } }))
  },
  markPlayed(lessonId: string) {
    store.updateProgress(lessonId, (p) => (p.played ? p : { ...p, played: true }))
  },
  /** Escuchó la explicación narrada hasta el final. */
  markWatched(lessonId: string) {
    store.updateProgress(lessonId, (p) => (p.watched ? p : { ...p, watched: true }))
  },
  /** Marca la lección como visitada y como la última abierta. */
  visit(lessonId: string) {
    store.visit(lessonId)
  },
  /** Borra progreso y estado guardado de una lección, o de todo. */
  reset(lessonId?: string) {
    if (lessonId) store.resetLesson(lessonId)
    else store.resetAll()
  },
}

/** Cuántos conceptos confirmados: preguntas correctas + desafíos completados. */
export function confirmedCount(p: LessonProgress | undefined) {
  if (!p) return 0
  return Object.values(p.q).filter((a) => a.ok).length + Object.keys(p.c).length
}

/** Preferencias de interfaz (por ejemplo, el sonido de los juegos). */
const getPrefs = () => store.get().prefs
const serverPrefs = () => EMPTY.prefs
export function usePrefs(): StoreData['prefs'] {
  return useSyncExternalStore(subscribe, getPrefs, serverPrefs)
}

/** Estrellas sumadas del juego de una lección (0 si no jugó). */
export const gameStars = (p: LessonProgress | undefined) => Object.values(p?.g ?? {}).reduce<number>((n, s) => n + s, 0)
