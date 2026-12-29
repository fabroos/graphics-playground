import type { ComponentType, ReactNode } from 'react'
import type { Plain } from '@/lib/tween'

/** 'guide': la explicación narrada maneja la demo. */
export type DemoMode = 'free' | 'play' | 'challenge' | 'guide'

export interface DemoProps<S extends Plain> {
  state: S
  /** Cambia parte del estado. Si estaba reproduciéndose el modo play, el usuario "toma el control". */
  set: (patch: Partial<S>) => void
  mode: DemoMode
  /** Desafío activo (para dibujar el objetivo / fantasma), o null. */
  challenge: Challenge<S> | null
  /** Paso actual del modo play (o null fuera del modo play). */
  step: number | null
}

/** Un paso del "video": un caption y el estado al que anima la demo. */
export interface Step<S extends Plain> {
  caption: ReactNode
  state: Partial<S>
  /** Duración total del paso en segundos (default 4.5). */
  duration?: number
  /** Duración de la transición al estado del paso (default 1). Igual a `duration` para un barrido continuo. */
  tween?: number
}

/** Antes/después, o "rompelo": opciones con nombre que setean parte del estado. */
export interface Comparison<S extends Plain> {
  id: string
  label: string
  options: Array<{ label: string; state: Partial<S>; note?: string }>
}

export interface Challenge<S extends Plain> {
  id: string
  /** La meta, en una oración. */
  goal: ReactNode
  /** Estado con el que arranca el desafío (por ejemplo, ubicar el objetivo). */
  setup: Partial<S>
  /** Datos del objetivo que la demo dibuja como fantasma (si aplica). */
  target?: Record<string, unknown>
  /** Qué tan cerca estás: 0 = lejos, 1 = resuelto. */
  score: (s: S) => number
  /** ¿Está resuelto? (con tolerancia) */
  solved: (s: S) => boolean
  /** Lectura en vivo, por ejemplo "a · b = 0.12". */
  readout?: (s: S) => ReactNode
  /** Pistas que se revelan de a una. */
  hints: ReactNode[]
  /** Un estado que resuelve el desafío ("mostrame" anima hacia acá). */
  solution: Partial<S>
}

export interface QuestionOption {
  id: string
  label: ReactNode
  correct?: true
  /** Por qué es incorrecta (obligatorio en las incorrectas) o una confirmación corta (en la correcta). */
  why: string
}

export interface Question {
  id: string
  prompt: ReactNode
  options: QuestionOption[]
  /** Paso del modo play que explica la respuesta. */
  step?: number
  /** Si las opciones son visuales (mini-dibujos), se muestran en grilla. */
  visual?: boolean
}

export interface VideoRef {
  title: string
  source: string
  url: string
  /** Si es de YouTube, se embebe. */
  youtubeId?: string
  /** Segundo de inicio opcional. */
  start?: number
}

/** Dónde se usa el concepto de verdad: un juego, un sitio, una pieza de creative dev. */
export interface UseCase {
  /** Contexto del ejemplo. */
  tag: 'Juegos' | 'Web' | 'Creative dev' | 'Motores 3D'
  /** Corto y concreto: "El enemigo más cercano". */
  title: string
  /** Dos o tres líneas: el problema y qué hace el concepto ahí. */
  body: ReactNode
  /** Opcional: las 1–4 líneas que se escriben de verdad (JS, three.js o GLSL). */
  code?: string
  /** Opcional: una demo chiquita e interactiva, autónoma (maneja su propio estado). */
  Demo?: ComponentType
}

export interface Lesson<S extends Plain = Plain> {
  id: string
  module: string
  slug: string
  number: string
  title: string
  /** Una o dos oraciones. */
  intro: ReactNode
  initial: S
  Demo: ComponentType<DemoProps<S>>
  /** Panel lateral: matemática en vivo y controles. */
  Panel?: ComponentType<DemoProps<S>>
  steps: Step<S>[]
  comparisons?: Comparison<S>[]
  challenges: Challenge<S>[]
  questions: Question[]
  /** "¿Dónde se usa?": 2–3 casos reales, al menos uno con demo. */
  uses: UseCase[]
  video: VideoRef
  links?: Array<{ label: string; url: string }>
}

/** Helper para inferir S sin escribir genéricos. */
export const defineLesson = <S extends Plain>(lesson: Lesson<S>) => lesson as unknown as Lesson<Plain> & { __state?: S }
