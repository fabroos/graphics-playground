'use client'
/**
 * El reproductor de la explicación narrada. Maneja la demo de la lección (con `engine.guide`) paso a
 * paso, sincronizada con la voz:
 *
 * - **Voz IA** (audio generado con `pnpm gen:voice`): el reloj es `audio.currentTime`, así las
 *   acciones y los subtítulos siguen al audio aunque se demore en cargar.
 * - **Voz del navegador** (Web Speech, si no hay audio generado): el reloj avanza con los tiempos
 *   estimados y se corrige con los eventos de palabra; el paso no termina hasta que la voz termina.
 * - **Sin voz** (silenciado, o sin voces en español): el reloj avanza solo, con subtítulos.
 *
 * Todo lo que pasa en el instante t sale de funciones puras (`lib/walkthrough.ts`), así ir y volver
 * de paso es determinístico.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Lesson } from '@/lessons/types'
import type { Plain } from '@/lib/tween'
import { progress, store, usePrefs } from '@/lib/progress'
import {
  applyStep, baseState, highlightsAt, resolveStep, stepTimings, timeAtChar, wordAt,
  type Highlight, type VoiceManifest, type WalkthroughScript,
} from '@/lib/walkthrough'
import manifestJson from '@/voice/manifest.json'
import type { Engine } from './useLessonEngine'

export const RATES = [1, 1.25, 1.5] as const
export type Rate = (typeof RATES)[number]
export type VoiceKind = 'ai' | 'browser' | 'none'

const manifest = manifestJson as unknown as VoiceManifest
const EMPTY: Highlight = { spots: [], focus: [] }

/** prefers-reduced-motion, leído después de montar. */
export function useReducedMotion() {
  const [reduced, setReduced] = useState(false)
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const on = () => setReduced(mq.matches)
    on()
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return reduced
}

/** La mejor voz en español del navegador (rioplatense o latinoamericana primero), o null. */
export function pickSpanishVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  const es = voices.filter((v) => v.lang.toLowerCase().replace('_', '-').startsWith('es'))
  const rank = (v: SpeechSynthesisVoice) => {
    const lang = v.lang.toLowerCase().replace('_', '-')
    const i = ['es-ar', 'es-419', 'es-mx', 'es-us', 'es-co', 'es-cl', 'es-uy'].indexOf(lang)
    return (i < 0 ? (lang === 'es-es' ? 20 : 10) : i) - (v.localService ? 0 : 0.5) // remotas (Google) suenan mejor
  }
  return es.sort((a, b) => rank(a) - rank(b))[0] ?? null
}

function useSpeechVoice() {
  const [voice, setVoice] = useState<SpeechSynthesisVoice | null>(null)
  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
    const load = () => setVoice(pickSpanishVoice(window.speechSynthesis.getVoices()))
    load()
    window.speechSynthesis.addEventListener('voiceschanged', load)
    return () => window.speechSynthesis.removeEventListener('voiceschanged', load)
  }, [])
  return voice
}

interface Source {
  kind: 'audio' | 'speech' | 'silent'
  /** La narración de este paso ya terminó (o no hay). */
  done: boolean
  /** Voz del navegador: hasta dónde llegó (segundos estimados de la última palabra dicha). */
  heard: number
}

export function useWalkthrough(lesson: Lesson<Plain>, script: WalkthroughScript | null, engine: Engine) {
  const steps = useMemo(() => script?.steps ?? [], [script])
  const n = steps.length
  const timings = useMemo(() => (script ? stepTimings(script, manifest) : []), [script])
  const resolved = useMemo(() => steps.map((s, i) => resolveStep(s, timings[i])), [steps, timings])
  const bases = useMemo(() => resolved.map((_, i) => baseState(lesson.initial, resolved, i)), [resolved, lesson.initial])
  const starts = useMemo(() => resolved.reduce<number[]>((acc, r, i) => (acc.push(i ? acc[i - 1] + resolved[i - 1].duration : 0), acc), []), [resolved])
  const total = resolved.reduce((a, r) => a + r.duration, 0)
  const hasAudio = timings.length > 0 && timings.every((x) => x.audio)

  const prefs = usePrefs()
  const rate: Rate = (RATES as readonly number[]).includes(prefs['guide.rate'] as number) ? (prefs['guide.rate'] as Rate) : 1
  const muted = prefs['guide.muted'] === true
  const reduced = useReducedMotion()
  const speechVoice = useSpeechVoice()

  const [active, setActive] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [ended, setEnded] = useState(false)
  const [step, setStep] = useState(0)
  const [t, setT] = useState(0)
  const [highlight, setHighlight] = useState<Highlight>(EMPTY)

  // el loop lee todo de refs (sin closures viejas)
  const r = useRef({ step: 0, t: 0, rate, muted, reduced, speechVoice, token: 0 })
  r.current.rate = rate
  r.current.muted = muted
  r.current.reduced = reduced
  r.current.speechVoice = speechVoice
  const src = useRef<Source>({ kind: 'silent', done: true, heard: 0 })
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const raf = useRef(0)
  const engineRef = useRef(engine)
  engineRef.current = engine

  const voiceKind: VoiceKind = muted ? 'none' : timings[step]?.audio ? 'ai' : speechVoice ? 'browser' : 'none'

  /** Dibuja el instante (i, t): estado de la demo y resaltados. */
  const render = useCallback(
    (i: number, time: number) => {
      if (!resolved[i]) return
      const state = applyStep(bases[i], resolved[i], time, r.current.reduced)
      engineRef.current.guide(state)
      setHighlight(highlightsAt(resolved[i], state, time))
      r.current.step = i
      r.current.t = time
      setStep(i)
      setT(time)
    },
    [bases, resolved],
  )

  const stopVoice = useCallback(() => {
    r.current.token++
    audioRef.current?.pause()
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel()
    src.current = { kind: 'silent', done: true, heard: 0 }
  }, [])

  /** Arranca la narración del paso i desde el segundo `from`. */
  const startVoice = useCallback(
    (i: number, from: number) => {
      stopVoice()
      const tm = timings[i]
      const { muted, rate, speechVoice } = r.current
      if (!tm || muted || from >= tm.narration - 0.05) return
      const token = r.current.token
      if (tm.audio) {
        const a = (audioRef.current ??= new Audio())
        if (!a.src.endsWith(tm.audio)) a.src = tm.audio
        a.preservesPitch = true
        a.playbackRate = rate
        try {
          a.currentTime = from
        } catch {
          /* todavía sin metadata: arranca desde 0 */
        }
        const s: Source = { kind: 'audio', done: false, heard: from }
        src.current = s
        a.onended = () => token === r.current.token && (s.done = true)
        a.onerror = () => token === r.current.token && Object.assign(s, { kind: 'silent', done: true })
        a.play().catch(() => token === r.current.token && Object.assign(s, { kind: 'silent', done: true }))
        // precargar el próximo paso
        const next = timings[i + 1]?.audio
        if (next) new Audio(next).preload = 'auto'
        return
      }
      if (speechVoice && 'speechSynthesis' in window) {
        const say = steps[i].say
        const k = Math.max(0, wordAt(tm.words, from))
        const offset = tm.words[k]?.[0] ?? 0
        const u = new SpeechSynthesisUtterance(say.slice(offset))
        u.voice = speechVoice
        u.lang = speechVoice.lang
        u.rate = rate
        const s: Source = { kind: 'speech', done: false, heard: tm.words[k]?.[2] ?? from }
        src.current = s
        u.onboundary = (e) => {
          if (token === r.current.token && e.name === 'word') s.heard = Math.max(s.heard, timeAtChar(tm.words, offset + e.charIndex))
        }
        u.onend = u.onerror = () => token === r.current.token && (s.done = true)
        window.speechSynthesis.speak(u)
      }
    },
    [steps, stopVoice, timings],
  )

  const finish = useCallback(() => {
    stopVoice()
    setPlaying(false)
    setEnded(true)
    setHighlight(EMPTY)
    progress.markWatched(lesson.id)
    engineRef.current.endGuide()
  }, [lesson.id, stopVoice])

  // el reloj
  useEffect(() => {
    if (!playing) return
    let last = performance.now()
    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      let i = r.current.step
      let time = r.current.t
      const tm = timings[i]
      const s = src.current
      if (s.kind === 'audio' && !s.done) time = Math.max(time, audioRef.current?.currentTime ?? time)
      else if (s.kind === 'speech' && !s.done) time = Math.max(s.heard, Math.min(time + dt * r.current.rate, tm.narration - 0.05))
      else time = Math.max(time, s.kind === 'silent' ? 0 : tm.narration) + dt * r.current.rate
      if (time >= resolved[i].duration) {
        if (i + 1 >= n) return finish()
        i++
        time = 0
        startVoice(i, 0)
      }
      render(i, time)
      raf.current = requestAnimationFrame(loop)
    }
    raf.current = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf.current)
  }, [playing, timings, resolved, n, render, startVoice, finish])

  const play = useCallback(() => {
    if (!n) return
    setActive(true)
    let i = r.current.step, time = r.current.t
    if (ended) {
      i = 0
      time = 0
      setEnded(false)
    }
    render(i, time)
    startVoice(i, time)
    setPlaying(true)
  }, [ended, n, render, startVoice])

  const pause = useCallback(() => {
    stopVoice()
    setPlaying(false)
  }, [stopVoice])

  const goStep = useCallback(
    (i: number) => {
      const k = Math.max(0, Math.min(n - 1, i))
      setActive(true)
      setEnded(false)
      render(k, 0)
      if (playing) startVoice(k, 0)
      else stopVoice()
    },
    [n, playing, render, startVoice, stopVoice],
  )

  const replay = useCallback(() => {
    setActive(true)
    setEnded(false)
    render(0, 0)
    startVoice(0, 0)
    setPlaying(true)
  }, [render, startVoice])

  const close = useCallback(() => {
    stopVoice()
    setPlaying(false)
    setActive(false)
    setHighlight(EMPTY)
    engineRef.current.endGuide()
  }, [stopVoice])

  const setRate = useCallback(
    (v: Rate) => {
      store.setPref('guide.rate', v)
      r.current.rate = v
      if (!playing) return
      if (src.current.kind === 'audio' && audioRef.current) audioRef.current.playbackRate = v
      else if (src.current.kind === 'speech') startVoice(r.current.step, r.current.t)
    },
    [playing, startVoice],
  )

  const toggleMute = useCallback(() => {
    const v = !r.current.muted
    store.setPref('guide.muted', v)
    r.current.muted = v
    if (playing) startVoice(r.current.step, r.current.t)
  }, [playing, startVoice])

  // si el usuario toca la demo (o abre el modo play o un desafío), la explicación se pausa
  useEffect(() => {
    if (playing && engine.mode !== 'guide') pause()
  }, [engine.mode, playing, pause])

  useEffect(() => () => {
    cancelAnimationFrame(raf.current)
    r.current.token++
    audioRef.current?.pause()
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel()
  }, [])

  return {
    available: n > 0,
    /** Hay una voz en español en el navegador (para cuando no hay audio generado). */
    browserVoice: !!speechVoice,
    steps, timings, starts, total, hasAudio,
    active, playing, ended, step, t, rate, muted, reduced, voiceKind, highlight,
    /** Tomó el control: tocó la demo durante la explicación. */
    detached: active && !ended && engine.mode !== 'guide',
    play, pause, goStep, replay, close, setRate, toggleMute,
  }
}
export type WalkthroughPlayer = ReturnType<typeof useWalkthrough>
