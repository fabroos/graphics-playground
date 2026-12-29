'use client'
import { useEffect, useMemo, useState } from 'react'
import { createFramebuffer, type Framebuffer } from '@pg/gl/soft'
import { cn } from '@/lib/cn'
import { fmt } from '@/components/viz/colors'
import { FramebufferCanvas } from '@/components/viz/pixels'
import { Segmented, Toggle } from '@/components/viz/controls'
import type { GameApi, GameProps } from '../kit/GameShell'
import { Pill } from '../kit/GameShell'
import { CardSlots, PredictPrompt } from '../kit/gizmos'
import { useAnimator } from '../kit/motion'
import { css } from '../kit/TriCanvas'
import { detectTrap } from '../kit/types'
import {
  FW,
  FH,
  L1_PANES,
  L2_GLASS,
  L2_PREDICT,
  META,
  PROBE,
  Q1,
  Q2,
  diff,
  diffMask,
  l1Target,
  l2Target,
  l3Target,
  renderDepth,
  renderOrder,
  renderSparks,
  sparkFlicker,
  type DepthInput,
  type SparkInput,
  type SparkMode,
} from './logic'

export default function Vitrales({ level, api }: GameProps) {
  if (level === 0) return <ElOrden api={api} />
  if (level === 1) return <Fantasma api={api} />
  return <Fuegos api={api} />
}

/* ---------------- piezas comunes ---------------- */

const ARCH = 'M0 0H120V80H0Z M8 80V34Q8 8 60 3Q112 8 112 34V80Z'

/** La ventana: el framebuffer dentro de un arco de piedra, con la luz que cae al piso. */
function Window({ fb, label, mask, probe, note, tone = 'stone', className }: { fb: Framebuffer; label: string; mask?: Uint8Array | null; probe?: boolean; note?: React.ReactNode; tone?: 'stone' | 'night'; className?: string }) {
  const floor = useMemo(() => {
    // promedio de color por columnas: la "luz" que pasa por el vitral
    const bins = 20
    return Array.from({ length: bins }, (_, b) => {
      const acc = [0, 0, 0]
      let n = 0
      for (let x = Math.floor((b * FW) / bins); x < Math.floor(((b + 1) * FW) / bins); x++)
        for (let y = 20; y < FH; y += 3) {
          const i = (y * FW + x) * 4
          acc[0] += fb.color[i]
          acc[1] += fb.color[i + 1]
          acc[2] += fb.color[i + 2]
          n++
        }
      return acc.map((v) => Math.min(1, (v / n) * 1.6))
    })
  }, [fb])
  return (
    <figure className={cn('min-w-0', className)}>
      <figcaption className="mb-1 flex items-baseline justify-between gap-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-zinc-400">
        <span>{label}</span>
        {note && <span className="font-mono text-[11px] normal-case tracking-normal text-zinc-500">{note}</span>}
      </figcaption>
      <div className="overflow-hidden rounded-xl bg-[#1d1b19] ring-1 ring-zinc-800">
        <div className="relative">
          <FramebufferCanvas fb={fb} />
          <svg viewBox="0 0 120 80" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden>
            {mask && <MaskPath mask={mask} />}
            {probe && <rect x={(PROBE[0] * 0.5 + 0.5) * FW - 1.5} y={(1 - (PROBE[1] * 0.5 + 0.5)) * FH - 1.5} width={3} height={3} fill="none" stroke="white" strokeWidth={0.6} />}
            <path d={ARCH} fillRule="evenodd" fill={tone === 'night' ? '#0b0a10' : '#2a2724'} />
            <path d="M8 80V34Q8 8 60 3Q112 8 112 34V80" fill="none" stroke="#57534e" strokeWidth={1.2} />
          </svg>
        </div>
        <div className="flex h-5" aria-hidden>
          {floor.map((c, i) => (
            <span key={i} className="flex-1" style={{ background: `linear-gradient(to bottom, ${css(c)}, transparent)`, opacity: 0.55, filter: 'blur(3px)' }} />
          ))}
        </div>
      </div>
    </figure>
  )
}

/** Fantasma: los píxeles que difieren de la foto, en magenta. */
function MaskPath({ mask }: { mask: Uint8Array }) {
  const rects = []
  for (let y = 0; y < FH; y++)
    for (let x = 0; x < FW; x++) if (mask[y * FW + x]) rects.push(`M${x} ${FH - 1 - y}h1v1h-1z`)
  return <path d={rects.join('')} fill="#ff2bd6" opacity={0.55} className="pg-blink" />
}

/** El color del píxel del centro después de cada dibujo (la traza por draw call). */
function Trace({ trace, upTo }: { trace: Array<{ name: string; rgb: number[] }>; upTo: number }) {
  return (
    <ol className="space-y-1" aria-label="El píxel del centro, dibujo a dibujo">
      {trace.map((t, i) => (
        <li key={i} className={cn('flex items-center gap-2 text-[12px] transition-opacity', i > upTo && 'opacity-25')}>
          <span className="h-4 w-4 shrink-0 rounded ring-1 ring-inset ring-black/10" style={{ background: css(t.rgb) }} />
          <span className="text-zinc-500">{i === 0 ? 'inicio' : `+ ${t.name}`}</span>
        </li>
      ))}
    </ol>
  )
}

const emptyFb = () => {
  const fb = createFramebuffer(FW, FH, [0.12, 0.11, 0.1, 1])
  return fb
}

/* ======================= Nivel 1 ======================= */

function ElOrden({ api }: { api: GameApi }) {
  const level = META.levels[0]
  const [slots, setSlots] = useState<(string | null)[]>([null, null, null])
  const [phase, setPhase] = useState<'edit' | 'predict' | 'render' | 'done'>('edit')
  const [upTo, setUpTo] = useState(0)
  const [ran, setRan] = useState<string[] | null>(null)
  const [asked, setAsked] = useState(false)
  const anim = useAnimator(api.reduced, 0.15)
  const full = slots.every(Boolean)
  const order = slots as string[]
  const shown = ran ? renderOrder(ran, upTo) : null
  const mask = ran && phase === 'done' && api.trap ? diffMask(renderOrder(ran).fb, l1Target()) : null

  const run = async (o: string[]) => {
    api.attempt()
    setRan(o)
    setPhase('render')
    for (let k = 0; k <= 3; k++) {
      setUpTo(k)
      if (k > 0) api.sfx.play('clink', { rate: 0.85 + k * 0.12 })
      if (!(await anim.wait(k === 0 ? 0.25 : 0.7))) return
    }
    setPhase('done')
    if (level.check({ order: o })) {
      api.sfx.play('chime')
      setTimeout(() => api.win(), 400)
    } else api.fail(detectTrap(level.traps, { order: o })?.id ?? null)
  }
  const press = () => {
    api.dismissTrap()
    if (!asked) {
      setAsked(true)
      setPhase('predict')
    } else void run(order)
  }
  const pick = (id: string) => {
    const ok = id === order[2]
    api.predicted(ok)
    api.sfx.play(ok ? 'ping' : 'tick')
    void run(order)
  }
  const d = ran && phase === 'done' ? diff(renderOrder(ran).fb, l1Target()) : null
  return (
    <div className="grid gap-4 p-4 sm:grid-cols-[1fr_190px] sm:p-5">
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <Window fb={shown?.fb ?? emptyFb()} label="Tu vitral" mask={mask} probe note={d !== null ? `${fmt(d * 100, 1)} % distinto` : undefined} />
          <Window fb={l1Target()} label="La foto" probe />
        </div>
        <CardSlots
          cards={L1_PANES.map((p) => ({ id: p.id, name: `${p.name}, z ${p.z}`, label: <span className="flex items-center gap-2"><span className="h-3.5 w-3.5 rounded-sm ring-1 ring-black/20" style={{ background: css(p.rgb) }} />{p.name}<span className="font-normal text-zinc-500">z = {fmt(p.z, 1)}</span></span> }))}
          value={slots}
          onChange={(v) => {
            setSlots(v)
            api.dismissTrap()
          }}
          onPlace={() => api.sfx.play('tick')}
          locked={!api.playing || phase === 'render' || phase === 'predict'}
          slotLabel={(i) => `${i + 1}º en dibujarse`}
          flash={phase === 'render' && upTo > 0 ? upTo - 1 : null}
          hand="Vidrios"
        />
        {phase === 'predict' ? (
          <PredictPrompt question={Q1} options={L1_PANES.map((p) => ({ id: p.id, label: p.name }))} onPick={pick} />
        ) : (
          <Pill tone="dark" disabled={!full || !api.playing || phase === 'render'} onClick={press}>
            Renderizar
          </Pill>
        )}
      </div>
      <div className="space-y-2">
        <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-zinc-400">El píxel del centro, dibujo a dibujo</div>
        {shown ? <Trace trace={renderOrder(ran!).trace} upTo={upTo} /> : <p className="text-[12px] text-zinc-400">Renderizá para ver cómo se mezcla.</p>}
        <p className="pt-2 font-mono text-[11.5px] leading-snug text-zinc-500">dst = src·α + dst·(1 − α)</p>
      </div>
    </div>
  )
}

/* ======================= Nivel 2 ======================= */

/** El depth buffer como imagen: cerca = claro, lejos (o vacío) = oscuro. */
function depthView(s: Pick<DepthInput, 'depthTest' | 'depthWrite'>) {
  const fb = renderDepth(s)
  const out = createFramebuffer(FW, FH)
  for (let i = 0; i < FW * FH; i++) {
    const z = fb.depth[i]
    const g = z >= 1 ? 0.06 : 0.25 + 0.7 * (1 - (z + 1) / 2)
    out.color.set([g, g, g * 1.05, 1], i * 4)
  }
  return out
}

function Fantasma({ api }: { api: GameApi }) {
  const level = META.levels[1]
  const [s, setS] = useState({ depthTest: true, depthWrite: true })
  const [ran, setRan] = useState<typeof s | null>(null)
  const [upTo, setUpTo] = useState(3)
  const [phase, setPhase] = useState<'edit' | 'predict' | 'render' | 'done'>('edit')
  const [asked, setAsked] = useState(false)
  const anim = useAnimator(api.reduced, 0.15)
  const trapId = api.trap?.id ?? null

  const run = async (x: typeof s) => {
    api.attempt()
    setRan(x)
    setPhase('render')
    for (let k = 0; k <= 3; k++) {
      setUpTo(k)
      if (k > 0) api.sfx.play(k === 1 ? 'thunk' : 'clink', { rate: 0.9 + k * 0.1 })
      if (!(await anim.wait(k === 0 ? 0.2 : 0.65))) return
    }
    setPhase('done')
    if (level.check(x)) {
      api.sfx.play('chime')
      setTimeout(() => api.win(), 400)
    } else api.fail(detectTrap(level.traps, x)?.id ?? null)
  }
  const press = () => {
    api.dismissTrap()
    if (!asked) {
      setAsked(true)
      setPhase('predict')
    } else void run(s)
  }
  const pick = (id: string) => {
    const ok = id === 'gone'
    api.predicted(ok)
    api.sfx.play(ok ? 'ping' : 'tick')
    void run(s)
  }
  const fb = ran ? renderDepth(ran, upTo) : emptyFb()
  const d = ran && phase === 'done' ? diff(renderDepth(ran), l2Target()) : null
  const mask = ran && phase === 'done' && trapId ? diffMask(renderDepth(ran), l2Target()) : null
  const steps = ['pilar (opaco)', ...L2_GLASS.map((g) => g.name)]
  return (
    <div className="grid gap-4 p-4 sm:grid-cols-[1fr_220px] sm:p-5">
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <Window fb={fb} label="Tu ventana" mask={mask} note={d !== null ? `${fmt(d * 100, 1)} % distinto` : undefined} />
          {trapId === 'depth-handles-it' && ran ? <Window fb={depthView(ran)} label="El depth buffer" note="claro = cerca" className="pg-pop" /> : <Window fb={l2Target()} label="La foto" />}
        </div>
        <ol className="flex flex-wrap gap-1.5 font-mono text-[11.5px]" aria-label="Orden del motor">
          {steps.map((t, i) => (
            <li key={t} className={cn('rounded-full px-2.5 py-1 ring-1 transition-colors', ran && i < upTo ? 'bg-zinc-900 text-white ring-zinc-900' : 'bg-zinc-50 text-zinc-500 ring-zinc-200')}>
              {i + 1}. {t}
            </li>
          ))}
          <li className="px-1 py-1 text-zinc-400">orden fijo</li>
        </ol>
        {phase === 'predict' && <PredictPrompt question={Q2} options={L2_PREDICT} onPick={pick} />}
      </div>
      <div className="space-y-3">
        <div className="rounded-xl bg-zinc-50 p-3 ring-1 ring-zinc-200">
          <Toggle label="DEPTH_TEST" value={s.depthTest} onChange={(depthTest) => setS((x) => ({ ...x, depthTest }))} />
          <Toggle label="depthMask (escribir profundidad)" hint="para los vidrios" value={s.depthWrite} onChange={(depthWrite) => setS((x) => ({ ...x, depthWrite }))} />
        </div>
        <Pill tone="dark" disabled={!api.playing || phase === 'render' || phase === 'predict'} onClick={press}>
          Renderizar
        </Pill>
      </div>
    </div>
  )
}

/* ======================= Nivel 3 ======================= */

function Fuegos({ api }: { api: GameApi }) {
  const level = META.levels[2]
  const [s, setS] = useState<SparkInput>({ mode: 'alpha', depthWrite: true })
  const [ran, setRan] = useState<SparkInput | null>(null)
  const [frame, setFrame] = useState(1)
  const [phase, setPhase] = useState<'edit' | 'render' | 'done'>('edit')
  const anim = useAnimator(api.reduced, 0.1)
  const frames = useMemo(() => (ran ? [1, 2, 3, 4, 5, 6].map((f) => renderSparks(ran, f)) : null), [ran])
  const flick = useMemo(() => (ran ? sparkFlicker(ran) : null), [ran])

  // titilar en loop mientras se ve el resultado (sin movimiento reducido)
  useEffect(() => {
    if (!frames || phase !== 'done' || api.reduced) return
    const id = setInterval(() => setFrame((f) => (f % 6) + 1), 110)
    return () => clearInterval(id)
  }, [frames, phase, api.reduced])

  const run = async () => {
    api.dismissTrap()
    api.attempt()
    setRan(s)
    setPhase('render')
    api.sfx.play('whoosh')
    for (let k = 0; k < 8; k++) {
      setFrame((k % 6) + 1)
      if (k % 2 === 0) api.sfx.play('pop', { rate: 0.7 + Math.random() * 0.6, volume: 0.4 })
      if (!(await anim.wait(0.12))) return
    }
    setPhase('done')
    if (level.check(s)) {
      api.sfx.play('chime')
      setTimeout(() => api.win(), 500)
    } else api.fail(detectTrap(level.traps, s)?.id ?? null)
  }
  const cur = frames ? frames[frame - 1] : emptyFb()
  const stable = flick !== null && flick < 0.005
  return (
    <div className="grid gap-4 p-4 sm:grid-cols-[1fr_220px] sm:p-5">
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <Window fb={cur} label="Tu cielo" tone="night" note={flick !== null ? (stable ? 'estable' : `titila: ${fmt(flick * 100, 1)} % cambia`) : undefined} />
          <Window fb={l3Target()} label="La foto" tone="night" />
        </div>
        {frames && (
          <div className={cn('grid grid-cols-2 gap-3', !stable && phase === 'done' && 'pg-pop')}>
            {[0, 1].map((k) => (
              <figure key={k} className="flex items-center gap-2">
                <div className="w-24 overflow-hidden rounded-md ring-1 ring-zinc-800">
                  <FramebufferCanvas fb={frames[k]} />
                </div>
                <figcaption className="font-mono text-[11px] text-zinc-500">
                  frame {k ? 'B' : 'A'}
                  <br />
                  otro orden
                </figcaption>
              </figure>
            ))}
          </div>
        )}
      </div>
      <div className="space-y-3">
        <div className="space-y-2 rounded-xl bg-zinc-50 p-3 ring-1 ring-zinc-200">
          <Segmented
            size="sm"
            value={s.mode}
            onChange={(mode) => setS((x) => ({ ...x, mode: mode as SparkMode }))}
            options={[
              { value: 'replace', label: 'Sin blend' },
              { value: 'alpha', label: 'Alpha' },
              { value: 'additive', label: 'Aditivo' },
            ]}
          />
          <Toggle label="depthMask (escribir profundidad)" hint="para las chispas" value={s.depthWrite} onChange={(depthWrite) => setS((x) => ({ ...x, depthWrite }))} />
          <p className="font-mono text-[11px] leading-snug text-zinc-500">{s.mode === 'alpha' ? 'dst = src·α + dst·(1 − α)' : s.mode === 'additive' ? 'dst = src·α + dst' : 'dst = src'}</p>
        </div>
        <Pill tone="amber" disabled={!api.playing || phase === 'render'} onClick={run}>
          Encender
        </Pill>
      </div>
    </div>
  )
}
