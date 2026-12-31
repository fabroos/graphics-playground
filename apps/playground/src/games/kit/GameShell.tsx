'use client'
/**
 * El marco de todos los juegos: niveles, timer, intentos, pistas, estrellas (guardadas en el
 * progreso), la tarjeta de la trampa y las pantallas de inicio y de nivel ganado. Cada juego solo
 * dibuja su escenario y avisa con `api.attempt()`, `api.fail(trampa)` y `api.win()`.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from 'react'
import { progress, useProgress } from '@/lib/progress'
import type { GameStars } from '@/lib/storage'
import { cn } from '@/lib/cn'
import { IconBulb, IconCheck, IconPlay, IconReplay, IconX } from '@/components/lesson/icons'
import { starsFor, type GameMeta, type Trap } from './types'
import { useSfx, type Sfx } from './sound'
import { useReducedMotion } from './motion'
import './games.css'

export interface GameApi {
  /** Contar un intento (una corrida, un chequeo, un error). */
  attempt: () => void
  /** El jugador cayó en una trampa (por id) o simplemente no le salió (null). */
  fail: (trapId: string | null) => void
  /** Ganó el nivel. `predictionOk: false` si en esta corrida la predicción fue mala. */
  win: (opts?: { predictionOk?: boolean }) => void
  /** Registrar una predicción: si alguna sale mal, no hay tercera estrella. */
  predicted: (ok: boolean) => void
  /** La trampa activa (para dibujar su fantasma), o null. */
  trap: Trap<any> | null
  dismissTrap: () => void
  sfx: Sfx
  reduced: boolean
  /** true mientras se juega (después de "Jugar" y antes de ganar). */
  playing: boolean
  attempts: number
}

export interface GameProps {
  level: number
  api: GameApi
}

type Phase = 'intro' | 'play' | 'won'

export function Stars({ n, size = 16, pop, className }: { n: number; size?: number; pop?: boolean; className?: string }) {
  return (
    <span className={cn('inline-flex gap-0.5', className)} aria-label={`${n} de 3 estrellas`} role="img">
      {[0, 1, 2].map((i) => (
        <svg key={i} width={size} height={size} viewBox="0 0 24 24" aria-hidden className={cn(pop && i < n && 'pg-star')} style={pop ? { animationDelay: `${i * 160}ms` } : undefined}>
          <path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4-4.7-4.4 6.4-.8z" fill={i < n ? '#f5b301' : 'currentColor'} opacity={i < n ? 1 : 0.22} />
        </svg>
      ))}
    </span>
  )
}

const fmtTime = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

export function GameShell({ meta, Game }: { meta: GameMeta; Game: ComponentType<GameProps> }) {
  const sfx = useSfx()
  const reduced = useReducedMotion()
  const saved = useProgress()[meta.lessonId]?.g ?? {}
  const firstOpen = meta.levels.findIndex((l) => !saved[l.id])
  const [levelIndex, setLevelIndex] = useState(0)
  const [phase, setPhase] = useState<Phase>('intro')
  const [attempts, setAttempts] = useState(0)
  const [hints, setHints] = useState(0)
  const [predictionOk, setPredictionOk] = useState(true)
  const [trap, setTrap] = useState<Trap<any> | null>(null)
  const [missed, setMissed] = useState(false)
  const [runKey, setRunKey] = useState(0)
  const [seconds, setSeconds] = useState(0)
  const [result, setResult] = useState<{ stars: GameStars; prev: number } | null>(null)
  const startedAt = useRef(0)
  const level = meta.levels[levelIndex]
  const playRef = useRef<HTMLButtonElement>(null)
  const stateRef = useRef({ attempts, hints, predictionOk, phase })
  stateRef.current = { attempts, hints, predictionOk, phase }

  // arrancar en el primer nivel sin estrellas (después de montar: el progreso se lee en el cliente)
  const picked = useRef(false)
  useEffect(() => {
    if (picked.current) return
    picked.current = true
    if (firstOpen > 0) setLevelIndex(firstOpen)
  }, [firstOpen])

  useEffect(() => {
    if (phase !== 'play') return
    const id = setInterval(() => setSeconds((performance.now() - startedAt.current) / 1000), 250)
    return () => clearInterval(id)
  }, [phase])

  const reset = useCallback((i: number) => {
    setLevelIndex(i)
    setPhase('intro')
    setAttempts(0)
    setHints(0)
    setPredictionOk(true)
    setTrap(null)
    setMissed(false)
    setSeconds(0)
    setResult(null)
    setRunKey((k) => k + 1)
  }, [])

  const start = async () => {
    void sfx.unlock().then(() => sfx.play('whoosh', { volume: 0.25 }))
    startedAt.current = performance.now()
    setPhase('play')
  }

  const api = useMemo<GameApi>(
    () => ({
      attempt: () => setAttempts((a) => a + 1),
      fail: (id) => {
        const t = id ? (level.traps.find((x) => x.id === id) ?? null) : null
        setTrap(t)
        setMissed(!t)
        sfx.play('thud')
      },
      win: (opts) => {
        const st = stateRef.current
        if (st.phase !== 'play') return
        const ok = st.predictionOk && opts?.predictionOk !== false
        const secs = (performance.now() - startedAt.current) / 1000
        setSeconds(secs)
        const stars = Math.max(1, starsFor({ solved: true, attempts: st.attempts, seconds: secs, hints: st.hints, predictionOk: ok }, level.par)) as GameStars
        setPredictionOk(ok)
        setResult({ stars, prev: saved[level.id] ?? 0 })
        progress.saveStars(meta.lessonId, level.id, stars)
        setTrap(null)
        setMissed(false)
        setPhase('won')
        sfx.play('win')
      },
      predicted: (ok) => {
        if (!ok) setPredictionOk(false)
      },
      trap,
      dismissTrap: () => {
        setTrap(null)
        setMissed(false)
      },
      sfx,
      reduced,
      playing: phase === 'play',
      attempts,
    }),
    [level, trap, sfx, reduced, phase, attempts, meta.lessonId, saved],
  )

  useEffect(() => {
    if (phase === 'intro') playRef.current?.focus({ preventScroll: true })
  }, [phase, levelIndex])

  useEffect(() => {
    if (!trap && !missed) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && api.dismissTrap()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [trap, missed, api])

  const parText = [level.par.attempts !== undefined && `≤ ${level.par.attempts} ${level.attemptsLabel}`, level.par.seconds !== undefined && `≤ ${level.par.seconds} s`].filter(Boolean).join(' y ')
  const totalStars = meta.levels.reduce((n, l) => n + (saved[l.id] ?? 0), 0)
  const shareLine = `${meta.title} · ${meta.levels.map((l) => '★'.repeat(saved[l.id] ?? 0) + '☆'.repeat(3 - (saved[l.id] ?? 0))).join(' ')}`
  const [copied, setCopied] = useState(false)

  return (
    <div className="overflow-hidden rounded-2xl bg-white shadow-[0_24px_48px_-28px_rgba(24,24,27,0.25)] ring-1 ring-zinc-200/80" data-game={meta.lessonId}>
      <div className="flex flex-wrap items-center justify-between gap-3 bg-zinc-950 px-4 py-3 text-white sm:px-5">
        <div className="min-w-0">
          <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-amber-300/90">Juego · {totalStars}/9 ★</div>
          <div className="mt-0.5 text-[17px] font-semibold tracking-tight">{meta.title}</div>
        </div>
        <div className="flex items-center gap-1.5" role="tablist" aria-label="Niveles">
          {meta.levels.map((l, i) => (
            <button
              key={l.id}
              type="button"
              role="tab"
              aria-selected={i === levelIndex}
              onClick={() => reset(i)}
              className={cn('flex flex-col items-center rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors', i === levelIndex ? 'bg-white/15 text-white' : 'text-white/55 hover:bg-white/10 hover:text-white')}
            >
              <span>Nivel {i + 1}</span>
              <Stars n={saved[l.id] ?? 0} size={11} className="text-white" />
            </button>
          ))}
          <button
            type="button"
            onClick={() => sfx.setMuted(!sfx.muted)}
            aria-pressed={sfx.muted}
            aria-label={sfx.muted ? 'Activar sonido' : 'Silenciar'}
            className="ml-1 grid h-8 w-8 place-items-center rounded-lg text-white/70 hover:bg-white/10 hover:text-white"
          >
            <SoundIcon muted={sfx.muted} />
          </button>
        </div>
      </div>

      <div className="grid lg:grid-cols-[1fr_300px]">
        <div className="relative min-h-[320px] border-b border-zinc-100 lg:border-b-0 lg:border-r">
          <Game key={`${levelIndex}:${runKey}`} level={levelIndex} api={api} />
          {phase === 'intro' && (
            <Overlay>
              <div className="text-[11px] font-semibold uppercase tracking-[0.1em] text-zinc-400">Nivel {levelIndex + 1} de {meta.levels.length}</div>
              <h3 className="mt-1 text-[22px] font-semibold tracking-tight text-zinc-950">{level.title}</h3>
              <p className="mt-2 max-w-[46ch] text-[14.5px] leading-relaxed text-zinc-600">{level.brief}</p>
              <button ref={playRef} type="button" onClick={start} className="mt-5 inline-flex items-center gap-2 rounded-full bg-zinc-900 px-5 py-2.5 text-[14px] font-medium text-white transition-transform active:scale-[0.97]">
                <IconPlay width={13} height={13} /> Jugar
              </button>
            </Overlay>
          )}
          {phase === 'won' && result && (
            <Overlay>
              <Stars n={result.stars} size={38} pop={!reduced} className="text-zinc-300" />
              <h3 className="mt-3 text-[22px] font-semibold tracking-tight text-zinc-950">¡Nivel {levelIndex + 1} superado!</h3>
              <p className="mt-2 max-w-[48ch] text-[14.5px] leading-relaxed text-zinc-700">{level.aha}</p>
              <p className="mt-3 font-mono text-[12px] text-zinc-500">
                {fmtTime(seconds)} · {attempts} {level.attemptsLabel} · {hints ? `${hints} pista${hints > 1 ? 's' : ''}` : 'sin pistas'}
                {!predictionOk && ' · predicción errada'}
                {result.prev > result.stars && ` · tu mejor marca: ${result.prev} ★`}
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                <button type="button" onClick={() => reset(levelIndex)} className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-[13.5px] font-medium text-zinc-800 ring-1 ring-zinc-200 hover:ring-zinc-300">
                  <IconReplay width={13} height={13} /> Repetir
                </button>
                {levelIndex < meta.levels.length - 1 && (
                  <button type="button" autoFocus onClick={() => reset(levelIndex + 1)} className="inline-flex items-center gap-1.5 rounded-full bg-zinc-900 px-4 py-2 text-[13.5px] font-medium text-white">
                    Siguiente nivel →
                  </button>
                )}
              </div>
            </Overlay>
          )}
        </div>

        <aside className="space-y-3 p-4 sm:p-5">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-zinc-400">Nivel {levelIndex + 1} · {level.title}</div>
            <p className="mt-1 text-[13.5px] leading-snug text-zinc-700">{level.brief}</p>
          </div>
          <div className="grid grid-cols-2 gap-2 font-mono text-[12px] tabular-nums">
            <Stat label="tiempo" value={fmtTime(seconds)} warn={level.par.seconds !== undefined && seconds > level.par.seconds} />
            <Stat label={level.attemptsLabel} value={String(attempts)} warn={level.par.attempts !== undefined && attempts > level.par.attempts} />
          </div>
          <p className="text-[11.5px] leading-snug text-zinc-500">
            ★ resuelto · ★★ {parText} · ★★★ además sin pistas{level.predicts ? ' y acertando la predicción' : ''}
          </p>
          {(trap || missed) && (
            <div role="alert" className="pg-pop rounded-xl bg-rose-50 p-3.5 ring-1 ring-rose-200">
              <div className="flex items-start justify-between gap-2">
                <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-rose-700">{trap ? 'Caíste en una trampa' : 'Todavía no'}</div>
                <button type="button" aria-label="Cerrar" onClick={api.dismissTrap} className="-mr-1 -mt-1 grid h-6 w-6 place-items-center rounded-full text-rose-700 hover:bg-rose-100">
                  <IconX width={13} height={13} />
                </button>
              </div>
              {trap ? (
                <>
                  <p className="mt-1 text-[13.5px] font-semibold leading-snug text-rose-950">«{trap.title}»</p>
                  <p className="mt-1 text-[13px] leading-snug text-rose-900">{trap.say}</p>
                  <p className="mt-2 text-[11.5px] text-rose-700/80">El fantasma en el escenario muestra adónde lleva esa idea.</p>
                </>
              ) : (
                <p className="mt-1 text-[13px] leading-snug text-rose-900">Mirá el resultado y probá de nuevo.</p>
              )}
              <button type="button" onClick={api.dismissTrap} className="mt-2.5 rounded-full bg-white px-3 py-1 text-[12.5px] font-medium text-rose-900 ring-1 ring-rose-200 hover:ring-rose-300">
                Entendido, de nuevo
              </button>
            </div>
          )}
          {hints > 0 && (
            <ul className="space-y-1.5">
              {level.hints.slice(0, hints).map((h, i) => (
                <li key={i} className="pg-pop flex gap-2 text-[13px] leading-snug text-zinc-700">
                  <IconBulb width={14} height={14} className="mt-0.5 shrink-0 text-amber-600" />
                  <span>{h}</span>
                </li>
              ))}
            </ul>
          )}
          <div className="flex flex-wrap gap-2">
            {phase === 'play' && hints < level.hints.length && (
              <Pill onClick={() => setHints((h) => h + 1)}>
                <IconBulb width={13} height={13} /> {hints ? 'Otra pista' : 'Pista'}
              </Pill>
            )}
            {phase !== 'intro' && (
              <Pill onClick={() => reset(levelIndex)}>
                <IconReplay width={13} height={13} /> Reintentar
              </Pill>
            )}
          </div>
          {totalStars > 0 && (
            <div className="flex items-center justify-between gap-2 border-t border-zinc-100 pt-3">
              <span className="truncate font-mono text-[11.5px] text-zinc-500">{shareLine}</span>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(shareLine).then(() => setCopied(true))
                  setTimeout(() => setCopied(false), 1500)
                }}
                className="shrink-0 text-[11.5px] font-medium text-zinc-500 hover:text-zinc-900"
              >
                {copied ? (
                  <span className="inline-flex items-center gap-1">
                    <IconCheck width={12} height={12} /> copiado
                  </span>
                ) : (
                  'Copiar'
                )}
              </button>
            </div>
          )}
        </aside>
      </div>
    </div>
  )
}

function Overlay({ children }: { children: ReactNode }) {
  return <div className="pg-pop absolute inset-0 z-10 flex flex-col items-center justify-center bg-white/88 p-6 text-center backdrop-blur-[3px]">{children}</div>
}

function Stat({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <div className={cn('rounded-lg px-2.5 py-1.5 ring-1 ring-inset transition-colors', warn ? 'bg-amber-50 text-amber-900 ring-amber-200' : 'bg-zinc-50 text-zinc-800 ring-zinc-200/70')}>
      <div className="text-[10.5px] font-sans text-zinc-500">{label}</div>
      <div className="text-[15px] font-semibold">{value}</div>
    </div>
  )
}

export function Pill({ children, onClick, disabled, tone = 'light', className }: { children: ReactNode; onClick?: () => void; disabled?: boolean; tone?: 'light' | 'dark' | 'amber'; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12.5px] font-medium transition-transform active:scale-[0.97] disabled:pointer-events-none disabled:opacity-40',
        tone === 'light' && 'bg-white text-zinc-800 ring-1 ring-zinc-200 hover:ring-zinc-300',
        tone === 'dark' && 'bg-zinc-900 px-4 py-2 text-[13.5px] text-white',
        tone === 'amber' && 'bg-amber-400 px-4 py-2 text-[13.5px] text-zinc-950 hover:bg-amber-300',
        className,
      )}
    >
      {children}
    </button>
  )
}

function SoundIcon({ muted }: { muted: boolean }) {
  return (
    <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" stroke="none" />
      {muted ? <path d="m16 9.5 5 5m0-5-5 5" /> : <path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11" />}
    </svg>
  )
}
