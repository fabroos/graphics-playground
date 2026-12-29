'use client'
/**
 * Sonido de los juegos con @joycostudio/suno. No hay archivos de audio: cada efecto se sintetiza
 * en un AudioBuffer la primera vez que se desbloquea el audio (con el primer "Jugar") y se
 * registra en Suno con `registerBuffer`. El mute se guarda en las preferencias del store.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, type ReactNode } from 'react'
import { Suno, type Voice } from '@joycostudio/suno'
import { SunoProvider } from '@joycostudio/suno/react'
import { store, usePrefs } from '@/lib/progress'

export const SFX = ['tick', 'pop', 'thunk', 'stamp', 'whoosh', 'chime', 'win', 'thud', 'crash', 'splash', 'clink', 'gurgle', 'alarm', 'beat', 'ping', 'warm'] as const
export type SfxKey = (typeof SFX)[number]

/* ---------------- síntesis ---------------- */

type Synth = (t: number, i: number, rnd: () => number) => number
const TAU = Math.PI * 2
/** Frecuencia de muestreo del render en curso (para los osciladores con fase acumulada). */
let SR = 44100
const env = (t: number, a: number, d: number) => (t < a ? t / a : Math.exp(-(t - a) / d))

/** Cada sonido: duración en segundos y la muestra en el instante t. */
const RECIPES: Record<SfxKey, { dur: number; loop?: boolean; vol?: number; f: () => Synth }> = {
  tick: { dur: 0.05, vol: 0.35, f: () => (t) => Math.sin(TAU * 2400 * t) * env(t, 0.001, 0.008) },
  pop: { dur: 0.12, vol: 0.5, f: () => (t) => Math.sin(TAU * (900 - 2500 * t) * t) * env(t, 0.002, 0.03) },
  thunk: {
    dur: 0.25,
    vol: 0.8,
    f: () => {
      let ph = 0
      return (t, _i, rnd) => {
        ph += (TAU * (150 - 260 * Math.min(t, 0.25))) / SR
        return Math.sin(ph) * env(t, 0.002, 0.06) + (rnd() * 2 - 1) * env(t, 0.001, 0.008) * 0.4
      }
    },
  },
  stamp: {
    dur: 0.3,
    vol: 0.8,
    f: () => {
      let lp = 0
      return (t, _i, rnd) => {
        lp += ((rnd() * 2 - 1) - lp) * 0.25
        return lp * env(t, 0.001, 0.03) * 1.5 + Math.sin(TAU * 90 * t) * env(t, 0.003, 0.07)
      }
    },
  },
  whoosh: {
    dur: 0.55,
    vol: 0.45,
    f: () => {
      let lp = 0
      return (t, _i, rnd) => {
        const k = 0.03 + 0.25 * Math.sin((Math.PI * t) / 0.55)
        lp += ((rnd() * 2 - 1) - lp) * k
        return lp * Math.sin((Math.PI * t) / 0.55) * 1.6
      }
    },
  },
  chime: { dur: 0.9, vol: 0.4, f: () => (t) => (Math.sin(TAU * 880 * t) + 0.6 * Math.sin(TAU * 1320 * t) * (t > 0.09 ? 1 : 0)) * env(t, 0.003, 0.28) },
  win: {
    dur: 1.2,
    vol: 0.4,
    f: () => (t) => {
      const notes = [523.25, 659.25, 783.99, 1046.5]
      let s = 0
      notes.forEach((n, k) => {
        const t0 = k * 0.09
        if (t >= t0) s += (Math.sin(TAU * n * (t - t0)) + 0.3 * Math.sin(TAU * 2 * n * (t - t0))) * env(t - t0, 0.004, 0.32)
      })
      return s * 0.5
    },
  },
  thud: {
    dur: 0.4,
    vol: 0.8,
    f: () => {
      let ph = 0
      return (t, _i, rnd) => {
        ph += (TAU * (110 - 120 * t)) / SR
        return Math.sin(ph) * env(t, 0.004, 0.12) + (rnd() * 2 - 1) * env(t, 0.001, 0.02) * 0.25
      }
    },
  },
  crash: {
    dur: 0.8,
    vol: 0.55,
    f: () => (t, _i, rnd) => {
      const partials = [523, 1347, 2211, 3120]
      let s = 0
      partials.forEach((p, k) => (s += Math.sin(TAU * p * t + k) * env(t, 0.001, 0.25 / (k + 1))))
      return s * 0.4 + (rnd() * 2 - 1) * env(t, 0.001, 0.06) * 0.6
    },
  },
  splash: {
    dur: 0.9,
    vol: 0.55,
    f: () => {
      let lp = 0, hp = 0
      return (t, _i, rnd) => {
        const n = rnd() * 2 - 1
        lp += (n - lp) * 0.35
        hp = lp - hp * 0.2
        const bubbles = 0.6 + 0.4 * Math.sin(TAU * 23 * t) * Math.sin(TAU * 7 * t)
        return hp * env(t, 0.01, 0.22) * bubbles * 1.2
      }
    },
  },
  clink: { dur: 0.5, vol: 0.35, f: () => (t) => (Math.sin(TAU * 2793 * t) + 0.7 * Math.sin(TAU * 4186 * t) + 0.4 * Math.sin(TAU * 5920 * t)) * env(t, 0.001, 0.09) * 0.5 },
  gurgle: {
    dur: 0.45,
    vol: 0.5,
    f: () => {
      let ph = 0
      return (t) => {
        ph += (TAU * (220 + 90 * Math.sin(TAU * 18 * t) + 200 * t)) / SR
        return Math.sin(ph) * env(t, 0.01, 0.12)
      }
    },
  },
  alarm: { dur: 0.9, vol: 0.3, f: () => (t) => Math.sign(Math.sin(TAU * (Math.floor(t * 8) % 2 ? 660 : 880) * t)) * 0.4 * env(t, 0.005, 0.5) },
  beat: { dur: 0.45, vol: 0.7, f: () => (t) => Math.sin(TAU * 60 * t) * (env(t, 0.004, 0.04) + (t > 0.18 ? env(t - 0.18, 0.004, 0.05) * 0.7 : 0)) },
  ping: { dur: 1.1, vol: 0.35, f: () => (t) => Math.sin(TAU * 1180 * t) * env(t, 0.002, 0.35) * (1 + 0.3 * Math.sin(TAU * 5 * t)) },
  warm: {
    dur: 4,
    loop: true,
    vol: 0.12,
    f: () => (t) => {
      // acorde suave que hace loop exacto en 4 s (frecuencias múltiplos de 0.25 Hz)
      const lfo = 0.75 + 0.25 * Math.sin((TAU * t) / 4)
      return (Math.sin(TAU * 220 * t) + 0.7 * Math.sin(TAU * 277.25 * t) + 0.5 * Math.sin(TAU * 329.75 * t)) * 0.35 * lfo
    },
  },
}

function render(ctx: BaseAudioContext, key: SfxKey): AudioBuffer {
  const r = RECIPES[key]
  const sr = ctx.sampleRate
  SR = sr
  const n = Math.round(r.dur * sr)
  const buf = ctx.createBuffer(1, n, sr)
  const data = buf.getChannelData(0)
  const f = r.f()
  let seed = 7
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  for (let i = 0; i < n; i++) data[i] = f(i / sr, i, rnd)
  if (!r.loop) {
    // fade-out corto para que no haga click al cortar
    const fade = Math.min(n, Math.round(0.01 * sr))
    for (let i = 0; i < fade; i++) data[n - 1 - i] *= i / fade
  }
  return buf
}

/* ---------------- Suno: una instancia para toda la app ---------------- */

let suno: Suno | null = null
const getSuno = () => (suno ??= new Suno())
let registered = false

function ensureRegistered(s: Suno) {
  if (registered) return
  const ctx = s.player.audioContext
  for (const k of SFX) s.registerBuffer(k, render(ctx, k), { loop: RECIPES[k].loop ?? false, volume: RECIPES[k].vol ?? 0.6 })
  registered = true
}

export const MUTE_PREF = 'sfxMuted'

export interface Sfx {
  play: (key: SfxKey, opts?: { rate?: number; volume?: number }) => void
  /** Desbloquea el audio: llamar desde un gesto (el botón "Jugar"). */
  unlock: () => Promise<void>
  muted: boolean
  setMuted: (m: boolean) => void
  /** Loop "más caliente / más frío": velocidad 0.8 + 0.4·score. */
  warm: { start: () => void; set: (score: number) => void; stop: () => void }
}

const silent: Sfx = { play: () => {}, unlock: async () => {}, muted: true, setMuted: () => {}, warm: { start: () => {}, set: () => {}, stop: () => {} } }
const SfxCtx = createContext<Sfx>(silent)

export function SoundProvider({ children }: { children: ReactNode }) {
  const prefs = usePrefs()
  const muted = prefs[MUTE_PREF] === true
  const warmVoice = useRef<Voice | null>(null)
  const s = typeof window === 'undefined' ? null : getSuno()

  useEffect(() => {
    s?.setMuted(muted, { persist: false })
  }, [s, muted])
  useEffect(
    () => () => {
      warmVoice.current?.stop()
      warmVoice.current = null
    },
    [],
  )

  const unlock = useCallback(async () => {
    if (!s) return
    try {
      await s.unlock(!muted)
      ensureRegistered(s)
    } catch {
      /* sin Web Audio: el juego sigue en silencio */
    }
  }, [s, muted])

  const play = useCallback<Sfx['play']>(
    (key, opts) => {
      if (!s || muted || !registered || !s.isUnlocked) return
      try {
        s.get(key).play({ playbackRate: opts?.rate, volume: opts?.volume })
      } catch {
        /* nada */
      }
    },
    [s, muted],
  )

  const warm = useMemo<Sfx['warm']>(
    () => ({
      start: () => {
        if (!s || !registered || !s.isUnlocked || warmVoice.current) return
        warmVoice.current = s.get('warm').play({ loop: true }) ?? null
      },
      set: (score) => warmVoice.current?.setPlaybackRate(0.8 + 0.4 * Math.max(0, Math.min(1, score))),
      stop: () => {
        warmVoice.current?.stop()
        warmVoice.current = null
      },
    }),
    [s],
  )

  const value = useMemo<Sfx>(() => ({ play, unlock, muted, setMuted: (m) => store.setPref(MUTE_PREF, m), warm }), [play, unlock, muted, warm])
  const inner = <SfxCtx.Provider value={value}>{children}</SfxCtx.Provider>
  return s ? <SunoProvider value={s}>{inner}</SunoProvider> : inner
}

export const useSfx = () => useContext(SfxCtx)
