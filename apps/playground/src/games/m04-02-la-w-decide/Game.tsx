'use client'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { C, fmt } from '@/components/viz/colors'
import { Mat4View } from '@/components/viz/matrix'
import { Dot3, Label3, Line3, Poly3, Scene3D, useScene, type P3 } from '@/components/viz/scene3d'
import type { GameApi, GameProps } from '../kit/GameShell'
import { Pill } from '../kit/GameShell'
import { PredictPrompt, Stepper } from '../kit/gizmos'
import { useAnimator } from '../kit/motion'
import { detectTrap, easeInOut, easeOut, lerp } from '../kit/types'
import {
  COPY_W,
  DOCK,
  ITEMS,
  L1_PREDICT,
  L1_SECONDS,
  L2_PREDICT,
  META,
  P,
  PIER_SIDE,
  Q1,
  Q2,
  RAIL_X,
  ROCKS,
  SUN_Y,
  T,
  VEL,
  arrowAfter,
  dockAfter,
  item,
  landing,
  project,
  rocksAfter,
  sailEnd,
  translate,
  vanish,
  type Copies,
  type FugaInput,
  type ItemId,
  type V2,
  type WInput,
} from './logic'

export default function LaWDecide({ level, api }: GameProps) {
  if (level === 0) return <Puerto api={api} />
  if (level === 1) return <MismoPunto api={api} />
  return <Fuga api={api} />
}

const Kicker = ({ children }: { children: ReactNode }) => <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-zinc-400">{children}</div>
const len = (v: V2) => Math.hypot(v[0], v[1])

/* ======================= Nivel 1: el puerto ======================= */

/** Mundo → SVG: x ∈ [−4.4, 4.4], y ∈ [−2.2, 2.2], 100 px por unidad. */
const K = 100
const X0 = -4.4
const Y1 = 2.2
const sx = (x: number) => (x - X0) * K
const sy = (y: number) => (Y1 - y) * K
const pt = (p: V2) => `${sx(p[0])},${sy(p[1])}`

const COAST: V2[] = [
  [-8, 2.6], [-8, 1.15], [-6.4, 1.2], [-5.2, 1.0], [-4.3, 1.25], [-3.4, 1.4], [-2.6, 1.18], [-1.7, 1.12], [-0.8, 1.2], [0.1, 1.05], [0.7, 0.85], [1.25, 0.8], [1.9, 0.95], [2.4, 1.25], [3.2, 1.45], [4.6, 1.3], [6.5, 1.5], [6.5, 2.6],
]

type L1Phase = 'edit' | 'predict' | 'move' | 'sail' | 'done'

function MapArrow({ from, v, color, width = 3.5, dashed, label, opacity = 1 }: { from: V2; v: V2; color: string; width?: number; dashed?: boolean; label?: ReactNode; opacity?: number }) {
  const to: V2 = [from[0] + v[0], from[1] + v[1]]
  const l = len(v)
  const u = l > 1e-6 ? [v[0] / l, v[1] / l] : [1, 0]
  const head = 0.16
  const b: V2 = [to[0] - u[0] * head, to[1] - u[1] * head]
  const n = [-u[1] * head * 0.55, u[0] * head * 0.55]
  return (
    <g opacity={opacity}>
      <line x1={sx(from[0])} y1={sy(from[1])} x2={sx(b[0])} y2={sy(b[1])} stroke={color} strokeWidth={width} strokeLinecap="round" strokeDasharray={dashed ? '7 6' : undefined} />
      <polygon points={[to, [b[0] + n[0], b[1] + n[1]] as V2, [b[0] - n[0], b[1] - n[1]] as V2].map(pt).join(' ')} fill={color} />
      {label && (
        <text x={sx((from[0] + to[0]) / 2) - u[1] * 16} y={sy((from[1] + to[1]) / 2) - u[0] * 16 - 4} textAnchor="middle" fontSize={14} fontWeight={600} fill={color} paintOrder="stroke" stroke="#0b2a3a" strokeWidth={3}>
          {label}
        </text>
      )}
    </g>
  )
}

function Ship({ at, dir, faded }: { at: V2; dir: V2; faded?: boolean }) {
  const a = (Math.atan2(dir[1], dir[0]) * 180) / Math.PI
  return (
    <g transform={`translate(${sx(at[0])} ${sy(at[1])}) rotate(${-a})`} opacity={faded ? 0.4 : 1}>
      <path d="M30 0 L12 -13 L-22 -13 L-26 0 L-22 13 L12 13 Z" fill="#f4efe6" stroke="#3f3a33" strokeWidth={2} />
      <rect x={-12} y={-6} width={16} height={12} rx={2} fill="#c2410c" />
      <circle cx={14} cy={0} r={3} fill="#3f3a33" />
    </g>
  )
}
function Lighthouse({ at, faded }: { at: V2; faded?: boolean }) {
  return (
    <g transform={`translate(${sx(at[0])} ${sy(at[1])})`} opacity={faded ? 0.4 : 1}>
      <path d="M-9 14 L-6 -26 L6 -26 L9 14 Z" fill="#fafaf9" stroke="#44403c" strokeWidth={1.5} />
      <path d="M-8 2 L8 2 L8.6 -6 L-8.6 -6 Z M-6.8 -14 L6.8 -14 L7.2 -20 L-7.2 -20 Z" fill="#dc2626" />
      <rect x={-7} y={-34} width={14} height={8} fill="#fde68a" stroke="#44403c" strokeWidth={1.2} />
      <path d="M0 -30 L70 -50 L70 -10 Z" fill="#fde68a" opacity={0.25} />
    </g>
  )
}
function Buoy({ at, faded }: { at: V2; faded?: boolean }) {
  return (
    <g transform={`translate(${sx(at[0])} ${sy(at[1])})`} opacity={faded ? 0.4 : 1}>
      <line x1={0} y1={0} x2={0} y2={-26} stroke="#44403c" strokeWidth={2} />
      <circle r={9} fill="#ef4444" stroke="#7f1d1d" strokeWidth={1.5} />
      <rect x={-9} y={-2} width={18} height={4} fill="#fafaf9" />
    </g>
  )
}
function Outline({ at, label }: { at: V2; label: string }) {
  return (
    <g className="pg-blink">
      <circle cx={sx(at[0])} cy={sy(at[1])} r={26} fill="none" stroke="#ff2bd6" strokeWidth={2.5} strokeDasharray="6 5" />
      <text x={sx(at[0])} y={at[1] > 1 ? sy(at[1]) + 46 : sy(at[1]) - 34} textAnchor="middle" fontSize={14} fontWeight={600} fill="#ff2bd6" paintOrder="stroke" stroke="#0b2a3a" strokeWidth={3}>
        {label}
      </text>
    </g>
  )
}

const ITEM_COLOR: Record<ItemId, string> = { barco: '#f4efe6', faro: '#fde68a', boya: '#fca5a5', vel: '#fb923c', viento: '#7dd3fc', normal: '#c4b5fd' }

function Puerto({ api }: { api: GameApi }) {
  const level = META.levels[0]
  const [ws, setWs] = useState<WInput>({})
  const [phase, setPhase] = useState<L1Phase>('edit')
  const [ran, setRan] = useState<WInput | null>(null)
  const [mv, setMv] = useState(0)
  const [sail, setSail] = useState(0)
  const [splash, setSplash] = useState<V2 | null>(null)
  const [asked, setAsked] = useState(false)
  const [guess, setGuess] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const [left, setLeft] = useState(L1_SECONDS)
  const anim = useAnimator(api.reduced, 0.15)
  const runRef = useRef<(w: WInput) => void>(() => {})
  const wsRef = useRef(ws)
  wsRef.current = ws

  // El reloj: corre mientras se edita; al llegar a 0 sale la traslación con lo que haya.
  useEffect(() => {
    if (phase !== 'edit' || !api.playing || api.trap) return
    const t0 = performance.now()
    const start = left
    let lastWhole = Math.ceil(start)
    const id = setInterval(() => {
      const l = Math.max(0, start - (performance.now() - t0) / 1000)
      setLeft(l)
      const whole = Math.ceil(l)
      if (whole !== lastWhole && whole <= 5 && whole > 0) api.sfx.play('tick', { rate: 1.4 })
      lastWhole = whole
      if (l <= 0) {
        clearInterval(id)
        runRef.current(wsRef.current)
      }
    }, 200)
    return () => clearInterval(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, api.playing, api.trap])

  const run = async (w: WInput) => {
    api.attempt()
    setNote(null)
    if (ITEMS.some((i) => w[i.id] == null)) {
      api.sfx.play('alarm')
      setNote('Se acabó el tiempo: quedaron cosas sin marcar.')
      setLeft(L1_SECONDS)
      api.fail(null)
      return
    }
    setRan(w)
    setPhase('move')
    api.sfx.play('whoosh')
    if (!(await anim.run(1.3, (p) => setMv(easeInOut(p))))) return
    setPhase('sail')
    if (!(await anim.run(1.5, (p) => setSail(easeInOut(p))))) return
    const end = sailEnd(w)
    const hitRocks = len([end[0] - rocksAfter()[0], end[1] - rocksAfter()[1]]) < 0.3
    const docked = len([end[0] - dockAfter()[0], end[1] - dockAfter()[1]]) < 1e-6
    setPhase('done')
    if (level.check(w)) {
      api.sfx.play('chime')
      setTimeout(() => api.win(), 500)
      return
    }
    if (!docked) {
      setSplash(end)
      api.sfx.play(hitRocks ? 'crash' : 'splash')
      if (hitRocks) setTimeout(() => api.sfx.play('splash'), 160)
    } else api.sfx.play('thud')
    api.fail(detectTrap(level.traps, w)?.id ?? null)
  }
  runRef.current = (w) => void run(w)

  const reset = () => {
    anim.cancel()
    setPhase('edit')
    setRan(null)
    setMv(0)
    setSail(0)
    setSplash(null)
    setGuess(null)
    setLeft(L1_SECONDS)
    api.dismissTrap()
  }
  const setW = (id: ItemId, w: 0 | 1) => {
    if (phase !== 'edit') reset()
    setNote(null)
    setWs((s) => ({ ...s, [id]: w }))
    api.sfx.play('pop', { rate: w ? 1.1 : 0.85 })
  }
  const full = ITEMS.every((i) => ws[i.id] != null)
  const press = () => {
    api.dismissTrap()
    if (!asked) {
      setAsked(true)
      setPhase('predict')
    } else void run(ws)
  }
  const pick = (id: string) => {
    setGuess(id)
    const ok = id === 'same'
    api.predicted(ok)
    api.sfx.play(ok ? 'ping' : 'tick')
    void run(ws)
  }

  // Posiciones en este instante de la animación.
  const w = ran ?? ws
  const moving = ran != null
  const placeAt = (id: ItemId): V2 => {
    const it = item(id)
    const wi = moving ? (w[id] ?? 1) : 1
    return [it.v[0] + T[0] * wi * mv, it.v[1] + T[1] * wi * mv]
  }
  const arrowAt = (id: ItemId): V2 => {
    const it = item(id)
    const wi = moving ? (w[id] ?? 0) : 0
    return [it.v[0] + T[0] * wi * mv, it.v[1] + T[1] * wi * mv]
  }
  const sceneShift: V2 = [T[0] * mv, T[1] * mv]
  const pierSide: V2 = [PIER_SIDE[0] + sceneShift[0], PIER_SIDE[1] + sceneShift[1]]
  const shipBase = placeAt('barco')
  const vNow = arrowAt('vel')
  const shipAt: V2 = [shipBase[0] + vNow[0] * sail, shipBase[1] + vNow[1] * sail]
  // Al terminar, la velocidad se dibuja desde donde salió el barco: se ve adónde apuntaba.
  const anchorOf = (id: ItemId): V2 => (id === 'vel' ? (phase === 'done' ? shipBase : shipAt) : id === 'viento' ? [placeAt('boya')[0], placeAt('boya')[1] + 0.3] : pierSide)
  const trap = phase === 'done' ? api.trap : null
  const stayed = trap?.id === 'place-as-dir' && ran ? ITEMS.filter((i) => i.w === 1 && ran[i.id] === 0) : []
  const stretched = trap?.id === 'dir-as-place' && ran ? ITEMS.filter((i) => i.w === 0 && ran[i.id] === 1) : []
  const timePct = left / L1_SECONDS

  return (
    <div className="space-y-3 p-4 sm:p-5">
      <div className="relative overflow-hidden rounded-xl ring-1 ring-zinc-800">
        <svg viewBox="0 0 880 440" className="block h-auto w-full" role="img" aria-label="El puerto visto desde arriba">
          <defs>
            <linearGradient id="wd-sea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#0f4c5c" />
              <stop offset="1" stopColor="#0b2a3a" />
            </linearGradient>
          </defs>
          <rect width={880} height={440} fill="url(#wd-sea)" />
          {[60, 140, 230, 320, 400].map((y, i) => (
            <path key={i} d={`M${-40 + (i % 2) * 50 + sceneShift[0] * K * 0.3} ${y} q20 -6 40 0 t40 0 t40 0`} fill="none" stroke="#5eead4" strokeOpacity={0.12} strokeWidth={2} />
          ))}
          {/* El paisaje: siempre son lugares, la traslación los mueve. */}
          <g transform={`translate(${sceneShift[0] * K} ${-sceneShift[1] * K})`}>
            <polygon points={COAST.map(pt).join(' ')} fill="#4d7c0f" stroke="#a3a37a" strokeWidth={3} />
            <polygon points={COAST.map(pt).join(' ')} fill="#65a30d" opacity={0.5} transform="translate(0 -6)" />
            <rect x={sx(DOCK[0] - 0.12)} y={sy(1.15)} width={0.24 * K} height={(1.15 - DOCK[1] - 0.05) * K} fill="#a16207" stroke="#713f12" strokeWidth={2} />
            {[0.25, 0.5, 0.75].map((f) => (
              <line key={f} x1={sx(DOCK[0] - 0.12)} x2={sx(DOCK[0] + 0.12)} y1={sy(DOCK[1] + f)} y2={sy(DOCK[1] + f)} stroke="#713f12" strokeWidth={1.5} />
            ))}
            <text x={sx(DOCK[0]) + 18} y={sy(DOCK[1] + 0.85)} fontSize={13} fill="#fef3c7" opacity={0.85}>
              el muelle
            </text>
            <g transform={`translate(${sx(ROCKS[0])} ${sy(ROCKS[1])})`}>
              <path d="M-26 8 L-16 -12 L-2 -16 L8 -6 L22 -10 L28 6 L14 16 L-14 16 Z" fill="#57534e" stroke="#292524" strokeWidth={2} />
              <path d="M-8 -6 L0 -12 L6 -4" fill="none" stroke="#a8a29e" strokeWidth={1.5} />
              <text y={34} textAnchor="middle" fontSize={13} fill="#e7e5e4" opacity={0.85}>
                las rocas
              </text>
            </g>
          </g>
          {/* Cosas que se quedaron atrás: dónde tendrían que estar. */}
          {stayed.map((i) => (
            <Outline key={i.id} at={translate(T, i.v, 1)} label="debería estar acá" />
          ))}
          <Lighthouse at={placeAt('faro')} faded={stayed.some((i) => i.id === 'faro')} />
          <Buoy at={placeAt('boya')} faded={stayed.some((i) => i.id === 'boya')} />
          {/* Direcciones: flechas pegadas a su ancla. */}
          {(['viento', 'normal'] as ItemId[]).map((id) => (
            <MapArrow key={id} from={anchorOf(id)} v={arrowAt(id)} color={ITEM_COLOR[id]} width={3} />
          ))}
          {stretched.map((i) => (
            <MapArrow key={`g${i.id}`} from={anchorOf(i.id)} v={i.v} color="#ff2bd6" dashed width={2.5} label="la flecha de verdad" />
          ))}
          {guess === 'unit' && phase === 'done' && (
            <MapArrow from={[shipBase[0] + 0.25, shipBase[1] - 0.3]} v={[VEL[0] / len(VEL), VEL[1] / len(VEL)]} color="#38bdf8" dashed width={2.5} label="largo 1: lo que pensabas" />
          )}
          <Ship at={shipAt} dir={sail > 0 ? vNow : VEL} faded={stayed.some((i) => i.id === 'barco')} />
          {phase !== 'sail' && <MapArrow from={anchorOf('vel')} v={vNow} color={ITEM_COLOR.vel} />}
          {splash && (
            <g transform={`translate(${sx(splash[0])} ${sy(splash[1])})`}>
              {[0, 1, 2].map((k) => (
                <circle key={k} r={14 + k * 12} fill="none" stroke="#e0f2fe" strokeWidth={3 - k} opacity={0.8 - k * 0.22} className={api.reduced ? undefined : 'pg-pop'} style={{ animationDelay: `${k * 90}ms` }} />
              ))}
            </g>
          )}
          {/* La matriz que sale. */}
          <g transform="translate(14 410)">
            <text fontSize={14} fill="#e0f2fe" fontFamily="ui-monospace, monospace">
              M = traslación ({T[0]}, {T[1]}) · {phase === 'edit' ? `la traslación sale en ${Math.ceil(left)} s` : phase === 'predict' ? '…' : 'aplicada'}
            </text>
          </g>
        </svg>
        <div className="absolute inset-x-0 top-0 h-1 bg-white/10" aria-hidden>
          <div className={cn('h-full transition-[width] duration-200 ease-linear', timePct < 0.2 ? 'bg-red-500' : 'bg-amber-400')} style={{ width: `${(phase === 'edit' ? timePct : 0) * 100}%` }} />
        </div>
      </div>

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {ITEMS.map((it) => {
          const v = ws[it.id]
          const after = ran ? (it.w === 1 || it.anchor == null ? translate(T, it.v, ran[it.id] ?? 1) : arrowAfter(ran, it.id)) : null
          const wrong = phase === 'done' && ran && ran[it.id] !== it.w
          return (
            <div key={it.id} className={cn('rounded-xl bg-white p-2.5 ring-1 ring-zinc-200 transition', wrong && 'pg-shake ring-2 ring-[#ff2bd6]')}>
              <div className="flex items-center gap-2 text-[13px] font-semibold text-zinc-800">
                <span className="h-2.5 w-2.5 rounded-full ring-1 ring-black/20" style={{ background: ITEM_COLOR[it.id] }} />
                {it.name}
              </div>
              <div className="mt-1.5 flex gap-1" role="group" aria-label={`w de ${it.name}`}>
                {([1, 0] as const).map((wv) => (
                  <button
                    key={wv}
                    type="button"
                    aria-pressed={v === wv}
                    disabled={!api.playing || phase === 'move' || phase === 'sail' || phase === 'predict'}
                    onClick={() => setW(it.id, wv)}
                    className={cn('flex-1 rounded-lg px-2 py-1 text-[12px] font-medium ring-1 transition active:scale-[0.97] disabled:opacity-50', v === wv ? 'bg-zinc-900 text-white ring-zinc-900' : 'bg-zinc-50 text-zinc-700 ring-zinc-200 hover:bg-zinc-100')}
                  >
                    <span className="block">{wv ? 'Lugar' : 'Dirección'}</span>
                    <span className="block font-mono text-[11px] opacity-70">w = {wv}</span>
                  </button>
                ))}
              </div>
              {after && v != null && (
                <div className="mt-1.5 font-mono text-[11px] text-zinc-500">
                  M·({fmt(it.v[0], 1)}, {fmt(it.v[1], 1)}, {v}) = ({fmt(after[0], 1)}, {fmt(after[1], 1)}, {v})
                </div>
              )}
            </div>
          )
        })}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {phase === 'predict' ? (
          <PredictPrompt className="w-full" question={Q1} options={L1_PREDICT} onPick={pick} />
        ) : (
          <>
            <Pill tone="dark" disabled={!full || !api.playing || phase === 'move' || phase === 'sail'} onClick={press}>
              Trasladar
            </Pill>
            {phase === 'done' && guess && guess !== 'same' && (
              <span className="text-[12.5px] text-zinc-600">
                La velocidad sigue midiendo <b className="font-mono">{fmt(len(VEL), 2)}</b>: w = 0 no normaliza, solo hace que la traslación no la toque.
              </span>
            )}
            {note && <span className="text-[12.5px] font-medium text-red-700">{note}</span>}
          </>
        )}
      </div>
    </div>
  )
}

/* ======================= Nivel 2: el mismo punto ======================= */

/** (x, y, w) → escena 3D: w hacia arriba, y hacia adentro (como en la lección). */
const S3 = (h: readonly number[]): P3 => [h[0], h[2], -h[1]]
const COPY_COLOR = ['#d97706', '#7c3aed', '#0d9488']

function Ring3({ at, color, r = 11 }: { at: P3; color: string; r?: number }) {
  const { project: pr } = useScene()
  const [x, y] = pr(at)
  return <circle cx={x} cy={y} r={r} fill="none" stroke={color} strokeWidth={2.5} className="pg-pop" />
}

type L2Phase = 'edit' | 'predict' | 'divide' | 'done'

function MismoPunto({ api }: { api: GameApi }) {
  const level = META.levels[1]
  const [copies, setCopies] = useState<Copies>(COPY_W.map(() => [0, 0] as const))
  const [phase, setPhase] = useState<L2Phase>('edit')
  const [t, setT] = useState(0)
  const [asked, setAsked] = useState(false)
  const [orbit, setOrbit] = useState({ yaw: 0.62, pitch: 0.28 })
  const anim = useAnimator(api.reduced, 0.15)

  const set = (i: number, k: 0 | 1, v: number) => {
    if (phase === 'done') {
      setPhase('edit')
      setT(0)
      api.dismissTrap()
    }
    setCopies((c) => c.map((q, j) => (j === i ? (k === 0 ? [v, q[1]] : [q[0], v]) : q)) as Copies)
    api.sfx.play('tick', { rate: 0.9 + i * 0.15 })
  }
  const run = async () => {
    api.attempt()
    setPhase('divide')
    api.sfx.play('whoosh', { rate: 0.8 })
    if (!(await anim.run(1.6, (p) => setT(easeInOut(p))))) return
    copies.forEach((c, i) => {
      const l = landing(c, COPY_W[i])
      const ok = Math.hypot(l[0] - P[0], l[1] - P[1]) < 1e-6
      setTimeout(() => api.sfx.play(ok ? 'ping' : 'thud', { rate: 0.9 + i * 0.12 }), i * 120)
    })
    setPhase('done')
    const input = { copies }
    if (level.check(input)) {
      setTimeout(() => api.sfx.play('chime'), 400)
      setTimeout(() => api.win(), 800)
    } else api.fail(detectTrap(level.traps, input)?.id ?? null)
  }
  const press = () => {
    api.dismissTrap()
    if (!asked) {
      setAsked(true)
      setPhase('predict')
    } else void run()
  }
  const pick = (id: string) => {
    const ok = id === 'same'
    api.predicted(ok)
    api.sfx.play(ok ? 'ping' : 'tick')
    void run()
  }

  const rayFar = 3.6
  const showLanding = phase === 'divide' || phase === 'done'
  return (
    <div className="grid gap-4 p-4 sm:grid-cols-[1fr_260px] sm:p-5">
      <div className="relative self-start overflow-hidden rounded-xl ring-1 ring-zinc-200">
        <Scene3D width={720} height={520} yaw={orbit.yaw} pitch={orbit.pitch} onOrbit={(yaw, pitch) => setOrbit({ yaw, pitch })} distance={8} target={[-1.1, 1.65, -0.6]} axes={false} fov={40}>
          <Poly3 points={[[-3.8, 1, 1], [1.4, 1, 1], [1.4, 1, -2.4], [-3.8, 1, -2.4]]} fill="#3e63dd" stroke="#b3c3f2" opacity={0.08} />
          <Label3 at={[1.7, 1, 1]} color="#3e63dd" size={13}>
            w = 1
          </Label3>
          <Line3 a={[0, 0, 0]} b={[1.6, 0, 0]} color="#f2a5a7" width={1.5} />
          <Line3 a={[0, 0, 0]} b={[0, 0, -2.4]} color="#a8dcc3" width={1.5} />
          <Line3 a={[0, 0, 0]} b={[0, 3.6, 0]} color="#c4b5fd" width={1.5} />
          <Label3 at={[1.8, 0, 0]} color={C.a} size={12}>x</Label3>
          <Label3 at={[0, 0, -2.6]} color={C.r} size={12}>y</Label3>
          <Label3 at={[0, 3.8, 0]} color={C.e} size={12}>w</Label3>
          {[0.5, 2, 3].map((h) => (
            <Label3 key={h} at={[0.18, h, 0]} color="#a1a1aa" size={11}>
              {String(h)}
            </Label3>
          ))}
          {/* El rayo del punto original. */}
          <Line3 a={[0, 0, 0]} b={S3([P[0] * rayFar, P[1] * rayFar, rayFar])} color="#ca8a04" width={1.6} dashed />
          <Label3 at={S3([P[0] * rayFar * 1.04, P[1] * rayFar * 1.04, rayFar * 1.04])} color="#a16207" size={12}>
            el rayo
          </Label3>
          {/* Las copias: su rayo, su sombra en el piso y su lugar. */}
          {copies.map((c, i) => {
            const w = COPY_W[i]
            const h = [c[0], c[1], w]
            const l = landing(c, w)
            const now = showLanding ? [lerp(c[0], l[0], t), lerp(c[1], l[1], t), lerp(w, 1, t)] : h
            const far = Math.max(rayFar, w) / w
            return (
              <g key={i}>
                <Line3 a={[0, 0, 0]} b={S3([c[0] * far, c[1] * far, w * far])} color={COPY_COLOR[i]} width={1.1} dashed opacity={showLanding ? 0.7 : 0.25} />
                <Line3 a={S3(now)} b={S3([now[0], now[1], 0])} color={COPY_COLOR[i]} width={1} opacity={0.35} />
                <Dot3 at={S3([now[0], now[1], 0])} r={2.5} color={COPY_COLOR[i]} />
                <Dot3 at={S3(now)} r={6.5} color={COPY_COLOR[i]} />
                {phase === 'done' && Math.hypot(l[0] - P[0], l[1] - P[1]) > 1e-6 && (
                  <Label3 at={S3([l[0] + 0.15, l[1] - 0.1, 1.35])} color="#c026d3" size={12}>
                    otro punto
                  </Label3>
                )}
              </g>
            )
          })}
          <Dot3 at={S3([P[0], P[1], 1])} r={7} color={C.ink} />
          <Dot3 at={S3([P[0], P[1], 1])} r={4.5} color="#facc15" />
          {phase === 'done' && <Ring3 at={S3([P[0], P[1], 1])} color={level.check({ copies }) ? '#16a34a' : '#ff2bd6'} r={16} />}
        </Scene3D>
        <div className="pointer-events-none absolute bottom-2 left-3 text-[11px] text-zinc-400">Arrastrá para girar</div>
      </div>

      <div className="space-y-3">
        <div className="rounded-xl bg-zinc-50 p-3 ring-1 ring-zinc-200">
          <Kicker>El punto original</Kicker>
          <div className="mt-1 font-mono text-[13px] text-zinc-800">
            ({P[0]}, {P[1]}, 1)
          </div>
        </div>
        {copies.map((c, i) => {
          const w = COPY_W[i]
          const l = landing(c, w)
          const ok = Math.hypot(l[0] - P[0], l[1] - P[1]) < 1e-6
          return (
            <div key={i} className={cn('space-y-1.5 rounded-xl bg-white p-3 ring-1 ring-zinc-200', phase === 'done' && !ok && 'ring-2 ring-[#ff2bd6]')}>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-[12px] font-semibold text-zinc-700">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: COPY_COLOR[i] }} />
                  copia con w = {w}
                </span>
                <span className="font-mono text-[12px] text-zinc-500">
                  ({fmt(c[0], 2)}, {fmt(c[1], 2)}, {w})
                </span>
              </div>
              <div className="flex flex-wrap gap-x-3 gap-y-1.5">
                <Stepper label="x" value={c[0]} onChange={(v) => set(i, 0, v)} step={0.25} min={-4} max={4} disabled={!api.playing || phase === 'divide' || phase === 'predict'} color={C.a} />
                <Stepper label="y" value={c[1]} onChange={(v) => set(i, 1, v)} step={0.25} min={-4} max={4} disabled={!api.playing || phase === 'divide' || phase === 'predict'} color={C.r} />
              </div>
              {phase === 'done' && (
                <div className={cn('font-mono text-[12px]', ok ? 'text-green-700' : 'text-[#c026d3]')}>
                  ÷ {w} → ({fmt(l[0], 2)}, {fmt(l[1], 2)}) {ok ? '✓ el mismo punto' : '✗ otro punto'}
                </div>
              )}
            </div>
          )
        })}
        {phase === 'predict' ? (
          <PredictPrompt question={Q2} options={L2_PREDICT} onPick={pick} />
        ) : (
          <Pill tone="dark" disabled={!api.playing || phase === 'divide'} onClick={press}>
            Dividir por w
          </Pill>
        )}
      </div>
    </div>
  )
}

/* ======================= Nivel 3: punto de fuga ======================= */

const FW = 600
const FH = 400
const FX: [number, number] = [-2.25, 2.25]
const FY: [number, number] = [-0.35, 2.65]
const fx = (x: number) => ((x - FX[0]) / (FX[1] - FX[0])) * FW
const fy = (y: number) => FH - ((y - FY[0]) / (FY[1] - FY[0])) * FH
const fpt = (p: V2) => `${fx(p[0]).toFixed(1)},${fy(p[1]).toFixed(1)}`
/** Muestras de distancia en el piso: más densas cerca. */
const DEPTHS = Array.from({ length: 90 }, (_, i) => Math.pow(i / 89, 2.2) * 400)
const SLEEPERS = Array.from({ length: 70 }, (_, i) => i * 0.45)

function Fuga({ api }: { api: GameApi }) {
  const level = META.levels[2]
  const [s, setS] = useState<FugaInput>({ p: 0, ty: 0 })
  const [shown, setShown] = useState<FugaInput | null>(null)
  const [reveal, setReveal] = useState(0)
  const [train, setTrain] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const anim = useAnimator(api.reduced, 0.15)

  const edit = (patch: Partial<FugaInput>) => {
    setS((q) => ({ ...q, ...patch }))
    api.sfx.play('tick')
    if (api.trap) api.dismissTrap()
  }
  const probe = async () => {
    api.dismissTrap()
    api.attempt()
    setBusy(true)
    setShown(s)
    setTrain(null)
    api.sfx.play('whoosh', { rate: 0.7 })
    if (!(await anim.run(1.1, (p) => setReveal(easeOut(p))))) return
    setBusy(false)
    if (level.check(s)) {
      api.sfx.play('chime')
      setBusy(true)
      if (!(await anim.run(1.8, (p) => setTrain(1 - easeInOut(p))))) return
      api.sfx.play('stamp')
      setTimeout(() => api.win(), 350)
    } else {
      api.sfx.play('thud')
      api.fail(detectTrap(level.traps, s)?.id ?? null)
    }
  }

  const v = shown ? vanish(shown) : null
  const maxDepth = DEPTHS[Math.max(1, Math.round(reveal * (DEPTHS.length - 1)))]
  const rail = (x: number) => (shown ? DEPTHS.filter((d) => d <= maxDepth).map((d) => project(shown, x, d)) : [])
  const trap = api.trap
  // El tren: un vagón visto desde arriba, en el piso, que viene desde la fuga.
  const tY = train != null && shown ? Math.pow(train, 2.5) * 120 + 0.2 : null
  const wagon = tY != null && shown ? ([[-0.75, tY], [0.75, tY], [0.75, tY + 1.6], [-0.75, tY + 1.6]] as V2[]).map((q) => project(shown, q[0], q[1])) : null

  return (
    <div className="grid gap-4 p-4 sm:grid-cols-[1fr_250px] sm:p-5">
      <div className="overflow-hidden rounded-xl ring-1 ring-zinc-800">
        <svg viewBox={`0 0 ${FW} ${FH}`} className="block h-auto w-full" role="img" aria-label="Las vías y el sol en el horizonte">
          <defs>
            <linearGradient id="wd-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#1e1b4b" />
              <stop offset="1" stopColor="#f97316" />
            </linearGradient>
            <radialGradient id="wd-sun">
              <stop offset="0" stopColor="#fef3c7" />
              <stop offset="0.5" stopColor="#fbbf24" />
              <stop offset="1" stopColor="#f97316" stopOpacity={0} />
            </radialGradient>
          </defs>
          <rect width={FW} height={fy(SUN_Y)} fill="url(#wd-sky)" />
          <circle cx={fx(0)} cy={fy(SUN_Y)} r={46} fill="url(#wd-sun)" />
          <circle cx={fx(0)} cy={fy(SUN_Y)} r={16} fill="#fde68a" />
          <rect y={fy(SUN_Y)} width={FW} height={FH - fy(SUN_Y)} fill="#3f2d1d" />
          <line x1={0} x2={FW} y1={fy(SUN_Y)} y2={fy(SUN_Y)} stroke="#fdba74" strokeWidth={1.5} />
          <text x={fx(0) + 26} y={fy(SUN_Y) - 10} fontSize={13} fill="#fef3c7">
            el sol · y = {SUN_Y}
          </text>
          {!shown && (
            <text x={FW / 2} y={fy(0.7)} textAnchor="middle" fontSize={14} fill="#d6c3a5">
              Elegí la matriz y probá: recién ahí se dibujan las vías.
            </text>
          )}
          {shown &&
            SLEEPERS.filter((d) => d <= maxDepth).map((d) => {
              const a = project(shown, -RAIL_X - 0.22, d)
              const b = project(shown, RAIL_X + 0.22, d)
              return <line key={d} x1={fx(a[0])} y1={fy(a[1])} x2={fx(b[0])} y2={fy(b[1])} stroke="#7c5a3a" strokeWidth={Math.max(0.6, 7 / (shown.p * d + 1))} />
            })}
          {shown &&
            [-RAIL_X, RAIL_X].map((x) => <polyline key={x} points={rail(x).map(fpt).join(' ')} fill="none" stroke="#d4d4d8" strokeWidth={3} strokeLinejoin="round" />)}
          {/* Las marcas del arranque: las vías tienen que salir de acá. */}
          {[-RAIL_X, RAIL_X].map((x) => {
            const off = shown && Math.abs(shown.ty) > 1e-6 && trap
            return (
              <g key={`m${x}`}>
                <path d={`M${fx(x) - 9} ${fy(0) + 14} L${fx(x)} ${fy(0) + 2} L${fx(x) + 9} ${fy(0) + 14} Z`} fill={off ? '#ff2bd6' : '#fef3c7'} className={off ? 'pg-blink' : undefined} />
                {off && <line x1={fx(x)} y1={fy(0)} x2={fx(x)} y2={fy(shown.ty)} stroke="#ff2bd6" strokeWidth={2} strokeDasharray="4 4" />}
              </g>
            )
          })}
          <text x={fx(RAIL_X) + 16} y={fy(0) + 12} fontSize={12} fill="#d6c3a5">
            arranque
          </text>
          {wagon && <polygon points={wagon.map(fpt).join(' ')} fill="#b91c1c" stroke="#fecaca" strokeWidth={2} />}
          {/* Fantasmas: dónde se juntan de verdad, y la fuga que no movió la traslación. */}
          {trap && shown && v && Math.abs(v[1] - SUN_Y) > 1e-6 && (
            <g className="pg-blink">
              <circle cx={fx(v[0])} cy={fy(Math.min(v[1], FY[1] - 0.05))} r={9} fill="none" stroke="#ff2bd6" strokeWidth={2.5} />
              <line x1={fx(0)} y1={fy(Math.min(v[1], FY[1] - 0.05))} x2={fx(0)} y2={fy(SUN_Y)} stroke="#ff2bd6" strokeWidth={2} strokeDasharray="5 5" />
              <text x={fx(0) + 14} y={fy(Math.min(v[1], FY[1] - 0.05)) + 4} fontSize={13} fontWeight={600} fill="#ff2bd6" paintOrder="stroke" stroke="#1c1917" strokeWidth={3}>
                se juntan en y = {fmt(v[1], 2)}
              </text>
            </g>
          )}
          {trap && shown && !v && (
            <text x={FW / 2} y={fy(0.15)} textAnchor="middle" fontSize={14} fontWeight={600} fill="#ff2bd6" paintOrder="stroke" stroke="#1c1917" strokeWidth={3} className="pg-blink">
              paralelas: no se juntan nunca
            </text>
          )}
        </svg>
      </div>

      <div className="space-y-3">
        <div className="rounded-xl bg-zinc-50 p-3 ring-1 ring-zinc-200">
          <Kicker>La matriz</Kicker>
          <div className="mt-2">
            <Mat4View n={3} m={[1, 0, 0, 0, 1, s.p, 0, s.ty, 1]} tone={(r, c) => (r === 2 && c === 1 ? C.e : r === 1 && c === 2 ? C.d : undefined)} />
          </div>
          <div className="mt-3 space-y-2">
            <Stepper label="p" value={s.p} onChange={(p) => edit({ p })} step={0.05} min={0} max={2.5} color={C.e} disabled={!api.playing || busy} />
            <div className="text-[11.5px] text-zinc-500">la fila de w: (0, p, 1)</div>
            <Stepper label="ty" value={s.ty} onChange={(ty) => edit({ ty })} step={0.25} min={-1} max={2} color={C.d} disabled={!api.playing || busy} />
            <div className="text-[11.5px] text-zinc-500">Traslación y (ty)</div>
          </div>
        </div>
        <Pill tone="dark" disabled={!api.playing || busy} onClick={probe}>
          Probar
        </Pill>
        {shown && !busy && (
          <p className="font-mono text-[12px] text-zinc-600">
            (0, 1, 0) → (0, 1, {fmt(shown.p, 2)}) {v ? <>÷ w → fuga en y = {fmt(v[1], 2)}</> : <>: w = 0, no se juntan</>}
          </p>
        )}
      </div>
    </div>
  )
}
