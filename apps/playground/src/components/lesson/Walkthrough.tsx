'use client'
/**
 * "▶ Explicación": la explicación narrada de la lección. Arriba de la demo; maneja la demo real
 * (no es un video) con subtítulos sincronizados a la voz.
 *
 * Teclado (con el foco dentro del reproductor): espacio o K reproduce/pausa, ← → paso anterior y
 * siguiente, M silencia (quedan los subtítulos), Esc cierra.
 */
import { useEffect, useMemo, useRef, type KeyboardEvent } from 'react'
import { cn } from '@/lib/cn'
import { subtitleChunks, wordAt } from '@/lib/walkthrough'
import { RATES, type WalkthroughPlayer } from './useWalkthrough'
import { IconCheck, IconMuted, IconNext, IconPause, IconPlay, IconPrev, IconReplay, IconVolume, IconX } from './icons'

const fmtTime = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
const fmtRate = (r: number) => `${String(r).replace('.', ',')}×`

const VOICE_LABEL = { ai: 'voz IA', browser: 'voz del navegador', none: 'solo subtítulos' } as const

export function Walkthrough({ player: w, watched, onStart }: { player: WalkthroughPlayer; watched: boolean; onStart?: () => void }) {
  const { steps, step, t, timings } = w
  const say = steps[step]?.say ?? ''
  const words = timings[step]?.words ?? []
  const chunks = useMemo(() => subtitleChunks(say), [say])
  const mainBtn = useRef<HTMLButtonElement>(null)
  // al abrirse, el foco pasa al botón de reproducir (el botón de "▶ Explicación" desaparece)
  useEffect(() => {
    if (w.active) mainBtn.current?.focus({ preventScroll: true })
  }, [w.active])
  if (!w.available) return null

  const elapsed = (w.starts[step] ?? 0) + t
  const spoken = t > 0.01 ? wordAt(words, t) : -1
  const spokenEnd = spoken >= 0 ? words[spoken][1] : 0
  // el renglón que se está diciendo (o el primero, antes de empezar)
  const ci = Math.max(0, chunks.findIndex(([, b]) => spokenEnd <= b))
  const [ca, cb] = chunks[ci] ?? [0, say.length]
  const lineWords = words.filter(([a]) => a >= ca && a < cb)

  const onKey = (e: KeyboardEvent<HTMLElement>) => {
    if (e.altKey || e.metaKey || e.ctrlKey) return
    const target = e.target as HTMLElement
    const onButton = target.tagName === 'BUTTON'
    if ((e.key === ' ' && !onButton) || e.key === 'k' || e.key === 'K') (w.playing ? w.pause : w.play)()
    else if (e.key === 'ArrowLeft') w.goStep(step - 1)
    else if (e.key === 'ArrowRight') w.goStep(step + 1)
    else if (e.key === 'm' || e.key === 'M') w.toggleMute()
    else if (e.key === 'Escape' && w.active) w.close()
    else return
    e.preventDefault()
  }

  if (!w.active) {
    return (
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <button
          type="button"
          onClick={() => {
            onStart?.()
            w.play()
          }}
          className="group inline-flex items-center gap-2.5 rounded-full bg-zinc-900 py-2 pl-2 pr-5 text-[14px] font-semibold text-white shadow-[0_8px_20px_-10px_rgba(24,24,27,0.6)] transition-transform hover:bg-zinc-800 active:scale-[0.97]"
        >
          <span className="grid h-7 w-7 place-items-center rounded-full bg-white/15">
            <IconPlay width={13} height={13} />
          </span>
          {w.step > 0 || w.t > 0 ? 'Seguir la explicación' : 'Explicación'}
          <span className="font-mono text-[12px] font-normal text-white/60">{fmtTime(w.total / w.rate)}</span>
        </button>
        <span className="text-[12.5px] text-zinc-500">
          Narrada, paso a paso sobre la demo · {w.hasAudio ? 'voz IA' : w.browserVoice ? 'voz del navegador' : 'con subtítulos'}
        </span>
        {watched && (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[12px] font-medium text-emerald-700 ring-1 ring-emerald-200">
            <IconCheck width={12} height={12} /> Vista
          </span>
        )}
      </div>
    )
  }

  return (
    <section
      role="region"
      aria-label="Explicación narrada"
      aria-roledescription="reproductor"
      onKeyDown={onKey}
      className="overflow-hidden rounded-2xl bg-zinc-950 text-white shadow-[0_18px_40px_-18px_rgba(24,24,27,0.55)] ring-1 ring-black/40"
      data-walkthrough={w.playing ? 'playing' : w.ended ? 'ended' : 'paused'}
    >
      <div className="min-h-[76px] px-4 pb-2 pt-3.5 sm:px-5">
        <div className="mb-1.5 flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.08em] text-white/45">
          <span>
            Explicación · paso {step + 1} de {steps.length}
          </span>
          <span className="text-white/25">·</span>
          <span>{VOICE_LABEL[w.voiceKind]}</span>
          {w.detached && <span className="normal-case tracking-normal text-amber-300">pausada: tocaste la demo</span>}
        </div>
        {w.ended ? (
          <p className="pg-subtitle text-[16px] leading-snug text-white/95">Listo. La demo quedó como terminó la explicación: seguí tocándola, o repetila.</p>
        ) : (
          <p
            key={`${step}:${ci}`}
            data-subtitle=""
            aria-live={w.voiceKind === 'none' ? 'polite' : 'off'}
            className={cn('text-[16.5px] leading-snug sm:text-[17.5px]', !w.reduced && 'pg-subtitle')}
          >
            {lineWords.length
              ? lineWords.map(([a, b], k) => {
                  const said = a < spokenEnd
                  // el espacio de después va dentro del span: no queda texto suelto
                  const end = k + 1 < lineWords.length ? lineWords[k + 1][0] : b
                  return (
                    <span key={a} className={cn('pg-word', said ? 'text-white' : 'text-white/45')}>
                      {say.slice(a, end)}
                    </span>
                  )
                })
              : say.slice(ca, cb)}
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1.5 px-2 pb-2.5 sm:gap-2 sm:px-3">
        <button type="button" aria-label="Paso anterior" onClick={() => w.goStep(step - 1)} disabled={step === 0} className="grid h-8 w-8 place-items-center rounded-full text-white/80 hover:bg-white/10 hover:text-white disabled:opacity-30">
          <IconPrev />
        </button>
        <button
          ref={mainBtn}
          type="button"
          aria-label={w.playing ? 'Pausa' : w.ended ? 'Repetir' : 'Reproducir'}
          onClick={w.playing ? w.pause : w.play}
          className="grid h-9 w-9 place-items-center rounded-full bg-white text-zinc-950 transition-transform active:scale-95"
        >
          {w.playing ? <IconPause /> : w.ended ? <IconReplay /> : <IconPlay />}
        </button>
        <button type="button" aria-label="Paso siguiente" onClick={() => w.goStep(step + 1)} disabled={step >= steps.length - 1} className="grid h-8 w-8 place-items-center rounded-full text-white/80 hover:bg-white/10 hover:text-white disabled:opacity-30">
          <IconNext />
        </button>
        <button type="button" aria-label="Repetir desde el principio" onClick={w.replay} className="grid h-8 w-8 place-items-center rounded-full text-white/80 hover:bg-white/10 hover:text-white">
          <IconReplay width={16} height={16} />
        </button>

        {/* un segmento por paso, del largo de su duración */}
        <div className="mx-1 flex h-8 min-w-[120px] flex-1 items-center gap-[3px]" aria-label="Pasos">
          {steps.map((_, i) => {
            const d = (w.starts[i + 1] ?? w.total) - w.starts[i]
            const fill = i < step || w.ended ? 1 : i === step ? Math.min(1, t / d) : 0
            return (
              <button
                key={i}
                type="button"
                aria-label={`Paso ${i + 1} de ${steps.length}`}
                aria-current={i === step ? 'step' : undefined}
                onClick={() => w.goStep(i)}
                className="group relative h-full"
                style={{ flexGrow: d, flexBasis: 0 }}
              >
                <span className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 overflow-hidden rounded-full bg-white/15 transition-[height] group-hover:h-1.5">
                  <span className="absolute inset-y-0 left-0 rounded-full bg-white" style={{ width: `${fill * 100}%` }} />
                </span>
              </button>
            )
          })}
        </div>
        <span className="hidden font-mono text-[11.5px] tabular-nums text-white/60 sm:block">
          {fmtTime(elapsed / w.rate)} / {fmtTime(w.total / w.rate)}
        </span>

        <div role="group" aria-label="Velocidad" className="flex items-center rounded-full bg-white/[0.07] p-0.5">
          {RATES.map((r) => (
            <button
              key={r}
              type="button"
              aria-pressed={w.rate === r}
              aria-label={`Velocidad ${fmtRate(r)}`}
              onClick={() => w.setRate(r)}
              className={cn('rounded-full px-2 py-1 font-mono text-[11.5px] tabular-nums transition-colors', w.rate === r ? 'bg-white text-zinc-950' : 'text-white/70 hover:text-white')}
            >
              {fmtRate(r)}
            </button>
          ))}
        </div>
        <button
          type="button"
          aria-pressed={w.muted}
          aria-label={w.muted ? 'Activar la voz' : 'Silenciar (solo subtítulos)'}
          title={w.muted ? 'Activar la voz (M)' : 'Silenciar: solo subtítulos (M)'}
          onClick={w.toggleMute}
          className={cn('grid h-8 w-8 place-items-center rounded-full hover:bg-white/10', w.muted ? 'text-amber-300' : 'text-white/80 hover:text-white')}
        >
          {w.muted ? <IconMuted width={17} height={17} /> : <IconVolume width={17} height={17} />}
        </button>
        <button type="button" aria-label="Cerrar la explicación" title="Cerrar (Esc)" onClick={w.close} className="grid h-8 w-8 place-items-center rounded-full text-white/60 hover:bg-white/10 hover:text-white">
          <IconX width={15} height={15} />
        </button>
      </div>
    </section>
  )
}
