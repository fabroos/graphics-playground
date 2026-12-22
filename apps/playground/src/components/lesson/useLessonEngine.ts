'use client'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Challenge, DemoMode, Lesson } from '@/lessons/types'
import { easeInOut, mixState, type Plain } from '@/lib/tween'
import { progress } from '@/lib/progress'

export interface Timeline {
  starts: number[]
  durations: number[]
  tweens: number[]
  total: number
}

export function buildTimeline(lesson: Lesson<Plain>): Timeline {
  const starts: number[] = [], durations: number[] = [], tweens: number[] = []
  let acc = 0
  for (const s of lesson.steps) {
    const d = s.duration ?? 4.5
    starts.push(acc)
    durations.push(d)
    tweens.push(Math.min(d, s.tween ?? 1))
    acc += d
  }
  return { starts, durations, tweens, total: acc }
}

/** Estado de la demo en el instante t del "video". */
export function stateAt(lesson: Lesson<Plain>, tl: Timeline, t: number): { state: Plain; step: number } {
  let acc: Plain = { ...lesson.initial }
  for (let i = 0; i < lesson.steps.length; i++) {
    const last = i === lesson.steps.length - 1
    if (t < tl.starts[i] + tl.durations[i] || last) {
      const p = Math.min(1, Math.max(0, (t - tl.starts[i]) / tl.tweens[i]))
      const linear = lesson.steps[i].tween !== undefined && lesson.steps[i].tween === lesson.steps[i].duration
      return { state: mixState(acc, lesson.steps[i].state, linear ? p : easeInOut(p)), step: i }
    }
    acc = { ...acc, ...lesson.steps[i].state }
  }
  return { state: acc, step: 0 }
}

export function useLessonEngine(lesson: Lesson<Plain>) {
  const tl = useMemo(() => buildTimeline(lesson), [lesson])
  const [state, setState] = useState<Plain>(lesson.initial)
  const [mode, setMode] = useState<DemoMode>('free')
  const [t, setT] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [challengeId, setChallengeId] = useState<string | null>(null)
  const anim = useRef<number>(0)
  const tRef = useRef(0)
  tRef.current = t

  const step = mode === 'play' ? stateAt(lesson, tl, t).step : null
  const challenge = (mode === 'challenge' && lesson.challenges.find((c) => c.id === challengeId)) || null

  const cancelAnim = () => cancelAnimationFrame(anim.current)

  // reloj del modo play
  useEffect(() => {
    if (mode !== 'play' || !playing) return
    let last = performance.now()
    let raf = 0
    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      const next = Math.min(tl.total, tRef.current + dt)
      tRef.current = next
      setT(next)
      setState(stateAt(lesson, tl, next).state)
      if (next >= tl.total) {
        setPlaying(false)
        progress.markPlayed(lesson.id)
        return
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [mode, playing, lesson, tl])

  const seek = useCallback(
    (time: number) => {
      const v = Math.max(0, Math.min(tl.total, time))
      tRef.current = v
      setT(v)
      setState(stateAt(lesson, tl, v).state)
    },
    [lesson, tl],
  )

  const play = useCallback(() => {
    cancelAnim()
    setChallengeId(null)
    setMode('play')
    if (tRef.current >= tl.total - 1e-3) seek(0)
    else seek(tRef.current)
    setPlaying(true)
  }, [seek, tl.total])

  const pause = useCallback(() => setPlaying(false), [])

  /** Ir al paso i (queda en pausa al final de la transición si estaba en pausa). */
  const goStep = useCallback(
    (i: number, opts?: { autoplay?: boolean }) => {
      cancelAnim()
      const k = Math.max(0, Math.min(lesson.steps.length - 1, i))
      setChallengeId(null)
      setMode('play')
      const autoplay = opts?.autoplay ?? playing
      seek(autoplay ? tl.starts[k] : tl.starts[k] + tl.tweens[k] - 1e-4)
      setPlaying(autoplay)
    },
    [lesson.steps.length, playing, seek, tl],
  )

  const exitPlay = useCallback(() => {
    setPlaying(false)
    setMode('free')
  }, [])

  const set = useCallback(
    (patch: Partial<Plain>) => {
      cancelAnim()
      setMode((m) => (m === 'play' ? 'free' : m))
      setPlaying(false)
      setState((s) => ({ ...s, ...patch }))
    },
    [],
  )

  /** Anima suavemente desde el estado actual hasta state + patch. */
  const animateTo = useCallback((patch: Partial<Plain>, seconds = 1.1, done?: () => void) => {
    cancelAnim()
    setPlaying(false)
    let from: Plain | null = null
    const t0 = performance.now()
    const loop = (now: number) => {
      const p = Math.min(1, (now - t0) / (seconds * 1000))
      setState((s) => {
        from ??= s
        return mixState(from, patch, easeInOut(p))
      })
      if (p < 1) anim.current = requestAnimationFrame(loop)
      else done?.()
    }
    anim.current = requestAnimationFrame(loop)
  }, [])

  const startChallenge = useCallback(
    (c: Challenge<Plain>) => {
      cancelAnim()
      setPlaying(false)
      setMode('challenge')
      setChallengeId(c.id)
      setState({ ...lesson.initial, ...c.setup })
    },
    [lesson.initial],
  )
  const endChallenge = useCallback(() => {
    setChallengeId(null)
    setMode('free')
  }, [])

  const reset = useCallback(() => {
    cancelAnim()
    setPlaying(false)
    setMode('free')
    setChallengeId(null)
    seek(0)
    setState(lesson.initial)
  }, [lesson.initial, seek])

  useEffect(() => () => cancelAnim(), [])

  return { state, set, mode, step, t, tl, playing, play, pause, seek, goStep, exitPlay, animateTo, challenge, startChallenge, endChallenge, reset }
}
export type Engine = ReturnType<typeof useLessonEngine>
