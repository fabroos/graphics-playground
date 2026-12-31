'use client'
import { useRef, useState, type ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { fmt } from '@/components/viz/colors'
import type { GameApi, GameProps } from '../kit/GameShell'
import { Pill } from '../kit/GameShell'
import { Dial, PredictPrompt, Stepper } from '../kit/gizmos'
import { useAnimator } from '../kit/motion'
import { clamp, detectTrap, easeInOut, lerp } from '../kit/types'
import {
  ADV_STEP,
  GOAL_LOCAL,
  HELM_MAX,
  HELM_STEP,
  L1_ROUNDS,
  L2_ROUNDS,
  LIGHTHOUSE,
  MAP,
  META,
  PREDICT,
  ROCKS,
  START,
  TURN_STEP,
  arrived,
  axes,
  bearing,
  buoyOf,
  helmHits,
  helmProgress,
  helmWrong,
  shipAfter,
  step,
  tapHits,
  tapProgress,
  tapWrong,
  toLocal,
  toWorld,
  unrotated,
  type Move,
  type Ship,
  type V2,
} from './logic'

export default function CabinaCiega({ level, api }: GameProps) {
  if (level === 0) return <LocalMundo api={api} />
  if (level === 1) return <MundoLocal api={api} />
  return <Cabina api={api} />
}

/* ======================= El mapa del mundo (niveles 1 y 2) ======================= */

const K = 64
const mx = (x: number) => (x - MAP.x[0]) * K
const my = (y: number) => (MAP.y[1] - y) * K
const MW = (MAP.x[1] - MAP.x[0]) * K
const MH = (MAP.y[1] - MAP.y[0]) * K
const pts = (ps: readonly V2[]) => ps.map((p) => `${mx(p[0])},${my(p[1])}`).join(' ')
const U_COL = '#d9822b'
const V_COL = '#e5484d'
const GHOST = '#dc2626'

function Arrow({ from, to, color, width = 3, dash, label, opacity = 1 }: { from: V2; to: V2; color: string; width?: number; dash?: boolean; label?: string; opacity?: number }) {
  const dx = to[0] - from[0], dy = to[1] - from[1], l = Math.hypot(dx, dy)
  if (l < 1e-6) return null
  const ux = dx / l, uy = dy / l, h = Math.min(0.2, l * 0.45)
  const b: V2 = [to[0] - ux * h, to[1] - uy * h]
  const n: V2 = [-uy * h * 0.5, ux * h * 0.5]
  return (
    <g opacity={opacity}>
      <line x1={mx(from[0])} y1={my(from[1])} x2={mx(b[0])} y2={my(b[1])} stroke={color} strokeWidth={width} strokeLinecap="round" strokeDasharray={dash ? '6 5' : undefined} />
      <polygon points={pts([to, [b[0] + n[0], b[1] + n[1]], [b[0] - n[0], b[1] - n[1]]])} fill={color} />
      {label && (
        <text x={mx(to[0] + ux * 0.22)} y={my(to[1] + uy * 0.22) + 5} textAnchor="middle" fontSize={14} fontWeight={700} fill={color} fontFamily="ui-monospace, monospace" paintOrder="stroke" stroke="#f1f7fb" strokeWidth={3}>
          {label}
        </text>
      )}
    </g>
  )
}

function Label({ at, children, color = '#3f3f46', dy = -12, size = 12.5, weight = 600 }: { at: V2; children: ReactNode; color?: string; dy?: number; size?: number; weight?: number }) {
  return (
    <text x={clamp(mx(at[0]), 110, MW - 110)} y={clamp(my(at[1]) + dy, 16, MH - 8)} textAnchor="middle" fontSize={size} fontWeight={weight} fill={color} paintOrder="stroke" stroke="#f1f7fb" strokeWidth={4}>
      {children}
    </text>
  )
}

/** La nave: un casco que apunta por u, con sus flechas u (adelante) y v (izquierda). */
function ShipGlyph({ ship, color = '#18181b', axesOn = true, ghost }: { ship: Ship; color?: string; axesOn?: boolean; ghost?: boolean }) {
  const hull = ([[0.48, 0], [0.14, 0.17], [-0.3, 0.15], [-0.3, -0.15], [0.14, -0.17]] as V2[]).map((l) => toWorld(ship, l))
  const { u, v } = axes(ship)
  return (
    <g opacity={ghost ? 0.75 : 1}>
      <polygon points={pts(hull)} fill={ghost ? 'none' : color} fillOpacity={ghost ? 0 : 0.85} stroke={ghost ? GHOST : '#fff'} strokeWidth={ghost ? 2 : 1.5} strokeDasharray={ghost ? '4 3' : undefined} />
      {axesOn && (
        <>
          <Arrow from={ship.o} to={[ship.o[0] + u[0], ship.o[1] + u[1]]} color={ghost ? GHOST : U_COL} width={ghost ? 2 : 3} dash={ghost} label={ghost ? 'x' : 'u'} />
          <Arrow from={ship.o} to={[ship.o[0] + v[0], ship.o[1] + v[1]]} color={ghost ? GHOST : V_COL} width={ghost ? 2 : 3} dash={ghost} label={ghost ? 'y' : 'v'} />
        </>
      )}
      <circle cx={mx(ship.o[0])} cy={my(ship.o[1])} r={3.5} fill={ghost ? GHOST : '#fbbf24'} stroke={ghost ? 'none' : '#18181b'} strokeWidth={1} />
    </g>
  )
}

function Buoy({ at, color = '#0ea5e9', pulse }: { at: V2; color?: string; pulse?: boolean }) {
  return (
    <g transform={`translate(${mx(at[0])} ${my(at[1])})`}>
      {pulse && <circle r={16} fill="none" stroke={color} strokeWidth={2} className="pg-blink" />}
      <circle r={8} fill={color} stroke="#fff" strokeWidth={2} />
      <rect x={-1.5} y={-17} width={3} height={10} fill="#334155" />
      <polygon points="1.5,-17 10,-13 1.5,-9" fill="#f43f5e" />
    </g>
  )
}

function SeaMap({ children, onTap, label }: { children: ReactNode; onTap?: (p: V2) => void; label: string }) {
  return (
    <svg
      viewBox={`0 0 ${MW} ${MH}`}
      className={cn('block h-auto w-full', onTap && 'cursor-crosshair touch-none')}
      role="img"
      aria-label={label}
      onPointerDown={
        onTap
          ? (e) => {
              const r = e.currentTarget.getBoundingClientRect()
              onTap([MAP.x[0] + ((e.clientX - r.left) / r.width) * (MAP.x[1] - MAP.x[0]), MAP.y[1] - ((e.clientY - r.top) / r.height) * (MAP.y[1] - MAP.y[0])])
            }
          : undefined
      }
    >
      <rect width={MW} height={MH} fill="#f1f7fb" />
      {Array.from({ length: 11 }, (_, i) => MAP.x[0] + i).map((x) => (
        <line key={`x${x}`} x1={mx(x)} y1={0} x2={mx(x)} y2={MH} stroke={x === 0 ? '#b6c6d3' : '#dde7ef'} strokeWidth={x === 0 ? 1.5 : 1} />
      ))}
      {Array.from({ length: 7 }, (_, i) => -3 + i).map((y) => (
        <line key={`y${y}`} x1={0} y1={my(y)} x2={MW} y2={my(y)} stroke={y === 0 ? '#b6c6d3' : '#dde7ef'} strokeWidth={y === 0 ? 1.5 : 1} />
      ))}
      <text x={mx(4.85)} y={my(0) - 6} textAnchor="end" fontSize={11} fill="#7b8ea0">
        x del mundo
      </text>
      <text x={mx(0) + 6} y={14} fontSize={11} fill="#7b8ea0">
        y del mundo
      </text>
      <circle cx={mx(0)} cy={my(0)} r={3} fill="#7b8ea0" />
      <g fontSize={10} fill="#93a5b5" fontFamily="ui-monospace, monospace">
        {[-4, -3, -2, -1, 1, 2, 3, 4].map((x) => (
          <text key={`tx${x}`} x={mx(x)} y={my(0) + 13} textAnchor="middle">
            {x}
          </text>
        ))}
        {[-3, -2, -1, 1, 2, 3].map((y) => (
          <text key={`ty${y}`} x={mx(0) - 5} y={my(y) + 3.5} textAnchor="end">
            {y}
          </text>
        ))}
      </g>
      {children}
    </svg>
  )
}

const num = (x: number) => String(+x.toFixed(2))
const say = (l: V2) => {
  const a = l[0] >= 0 ? `${num(l[0])} adelante` : `${num(-l[0])} atrás`
  const b = l[1] >= 0 ? `${num(l[1])} a la izquierda` : `${num(-l[1])} a la derecha`
  return `${a}, ${b}`
}

/* ======================= Nivel 1: local → mundo ======================= */

function LocalMundo({ api }: { api: GameApi }) {
  const level = META.levels[0]
  const [taps, setTaps] = useState<V2[]>([])
  const [shown, setShown] = useState<V2 | null>(null)
  const [reveal, setReveal] = useState(0)
  const [cursor, setCursor] = useState<V2>(L1_ROUNDS[0].ship.o)
  const [busy, setBusy] = useState(false)
  const anim = useAnimator(api.reduced, 0.2)
  const k = tapProgress(taps)
  const done = k >= L1_ROUNDS.length
  const round = L1_ROUNDS[Math.min(k, L1_ROUNDS.length - 1)]
  // mientras se revela, la ronda es la del toque (todavía no avanzó)
  const shownRound = shown ? L1_ROUNDS[Math.min(tapProgress(taps.slice(0, -1)), L1_ROUNDS.length - 1)] : round

  const ping = async (p: V2) => {
    if (!api.playing || busy || done) return
    const r = round
    api.attempt()
    api.dismissTrap()
    setBusy(true)
    const all = [...taps, p]
    setTaps(all)
    setShown(p)
    setReveal(0)
    api.sfx.play('ping', { rate: 1.1 })
    if (!(await anim.run(1.1, (q) => setReveal(easeInOut(q))))) return
    if (tapHits(p, r)) {
      api.sfx.play('chime', { rate: 1 + k * 0.12 })
      if (tapProgress(all) >= L1_ROUNDS.length) {
        setTimeout(() => api.win(), 700)
        return
      }
      await anim.wait(0.9)
      setShown(null)
      setCursor(L1_ROUNDS[k + 1].ship.o)
      setBusy(false)
    } else {
      api.sfx.play('thud')
      setBusy(false)
      api.fail(detectTrap(level.traps, { taps: all })?.id ?? null)
    }
  }
  const onKey = (e: React.KeyboardEvent) => {
    const d = e.shiftKey ? 1 : 0.25
    const mv: Record<string, V2> = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, d], ArrowDown: [0, -d] }
    if (mv[e.key]) {
      e.preventDefault()
      if (shown && !busy) setShown(null)
      setCursor((c) => [clamp(c[0] + mv[e.key][0], MAP.x[0], MAP.x[1]), clamp(c[1] + mv[e.key][1], MAP.y[0], MAP.y[1])])
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      ping(cursor)
    }
  }
  const r = shownRound
  const P = buoyOf(r)
  const mid = toWorld(r.ship, [r.local[0], 0])
  const wrong = tapWrong(r)
  const trap = api.trap?.id

  return (
    <div className="grid gap-4 p-4 lg:grid-cols-[1fr_280px] sm:p-5">
      <div tabIndex={0} onKeyDown={onKey} aria-label="Mapa del mundo: mové la mira con las flechas y Enter para hacer ping" className="self-start overflow-hidden rounded-xl ring-1 ring-zinc-200 outline-none focus-visible:ring-2 focus-visible:ring-amber-400">
        <SeaMap label="Mapa del mundo con la nave" onTap={ping}>
          {/* el fantasma de la idea equivocada */}
          {trap === 'not-rotated' && shown && (
            <g>
              <ShipGlyph ship={unrotated(r.ship)} ghost />
              <polyline points={pts([r.ship.o, [r.ship.o[0] + r.local[0], r.ship.o[1]], wrong.notRotated])} fill="none" stroke={GHOST} strokeWidth={2.5} strokeDasharray="6 5" />
              <Label at={[r.ship.o[0] + r.local[0], r.ship.o[1]]} color={GHOST} dy={22}>
                esto sería si la nave no estuviera girada
              </Label>
            </g>
          )}
          {trap === 'from-origin' && shown && (
            <g>
              <polyline points={pts([[0, 0], [r.local[0], 0], r.local])} fill="none" stroke={GHOST} strokeWidth={2.5} strokeDasharray="6 5" />
              <Label at={r.local} color={GHOST} dy={26}>
                medido desde el origen del mundo
              </Label>
            </g>
          )}
          {trap === 'left-right' && shown && (
            <g>
              <polyline points={pts([r.ship.o, mid, wrong.leftRight])} fill="none" stroke={GHOST} strokeWidth={2.5} strokeDasharray="6 5" />
              <Label at={toWorld(r.ship, [0, 1.25])} color={V_COL}>
                la izquierda es +v
              </Label>
            </g>
          )}
          <ShipGlyph ship={r.ship} />
          <Label at={r.ship.o} dy={30} color="#52525b" size={11.5} weight={500}>
            o
          </Label>
          {/* la boya de verdad, con el camino o + x·u + y·v */}
          {shown && (
            <g>
              <polyline points={pts([r.ship.o, toWorld(r.ship, [r.local[0] * Math.min(1, reveal * 2), 0])])} fill="none" stroke={U_COL} strokeWidth={5} strokeLinecap="round" opacity={0.7} />
              {reveal > 0.5 && <polyline points={pts([mid, toWorld(r.ship, [r.local[0], r.local[1] * Math.min(1, (reveal - 0.5) * 2)])])} fill="none" stroke={V_COL} strokeWidth={5} strokeLinecap="round" opacity={0.7} />}
              {reveal >= 1 && <Buoy at={P} pulse={tapHits(shown, r)} />}
            </g>
          )}
          {/* el ping */}
          {shown && (
            <g transform={`translate(${mx(shown[0])} ${my(shown[1])})`}>
              <circle r={6 + reveal * 22} fill="none" stroke="#0ea5e9" strokeWidth={2} opacity={1 - reveal} />
              <path d="M-7,-7 L7,7 M-7,7 L7,-7" stroke={reveal >= 1 && tapHits(shown, r) ? '#16a34a' : '#0f172a'} strokeWidth={3} strokeLinecap="round" />
            </g>
          )}
          {/* la mira de teclado */}
          {!shown && api.playing && (
            <g transform={`translate(${mx(cursor[0])} ${my(cursor[1])})`} opacity={0.55}>
              <circle r={10} fill="none" stroke="#0f172a" strokeWidth={1.5} />
              <path d="M-15,0 L-6,0 M6,0 L15,0 M0,-15 L0,-6 M0,6 L0,15" stroke="#0f172a" strokeWidth={1.5} />
            </g>
          )}
        </SeaMap>
      </div>

      <div className="space-y-3">
        <div className="rounded-xl bg-zinc-900 p-3 text-zinc-100">
          <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-amber-300">Capitán</div>
          <p className="mt-1 text-[15px] font-medium leading-snug">«Boya a {say(r.local)}.»</p>
        </div>
        <div className="flex gap-1.5">
          {L1_ROUNDS.map((_, i) => (
            <span key={i} className={cn('h-2 flex-1 rounded-full', i < k ? 'bg-green-500' : i === k ? 'bg-amber-400' : 'bg-zinc-200')} />
          ))}
        </div>
        <div className="space-y-1 rounded-xl bg-zinc-50 p-3 font-mono text-[12.5px] text-zinc-600 ring-1 ring-zinc-200">
          <div>
            <span style={{ color: U_COL }}>u (adelante)</span> y <span style={{ color: V_COL }}>v (izquierda)</span> miden 1
          </div>
          <div className="text-zinc-400">tocá el mapa, o mové la mira con las flechas y Enter</div>
        </div>
      </div>
    </div>
  )
}

/* ======================= Nivel 2: mundo → local ======================= */

const TANKS = 4
function Fuel({ used }: { used: number }) {
  const left = Math.max(0, TANKS - used)
  return (
    <div>
      <div className="mb-1 flex justify-between text-[11px] font-semibold uppercase tracking-[0.08em] text-zinc-400">
        <span>combustible</span>
        {left === 0 && <span className="text-rose-500">reserva</span>}
      </div>
      <div className="flex gap-1">
        {Array.from({ length: TANKS }, (_, i) => (
          <span key={i} className={cn('h-3 flex-1 rounded-sm ring-1 ring-inset', i < left ? 'bg-emerald-400 ring-emerald-500' : 'bg-zinc-100 ring-zinc-200')} />
        ))}
      </div>
    </div>
  )
}

function MundoLocal({ api }: { api: GameApi }) {
  const level = META.levels[1]
  const [helms, setHelms] = useState<V2[]>([])
  const [cmd, setCmd] = useState<V2>([0, 0])
  const [pose, setPose] = useState<Ship | null>(null)
  const [phase, setPhase] = useState<'edit' | 'run' | 'done'>('edit')
  const anim = useAnimator(api.reduced, 0.2)
  const k = helmProgress(helms)
  const done = k >= L2_ROUNDS.length
  const runRound = phase !== 'edit' ? L2_ROUNDS[Math.min(helmProgress(helms.slice(0, -1)), L2_ROUNDS.length - 1)] : null
  const r = runRound ?? L2_ROUNDS[Math.min(k, L2_ROUNDS.length - 1)]
  const ship = pose ?? r.ship
  const failedHere = helms.length > k + (phase !== 'edit' ? 1 : 0) || !!api.trap
  const d: V2 = [r.buoy[0] - r.ship.o[0], r.buoy[1] - r.ship.o[1]]
  const { u, v } = axes(r.ship)
  const loc = toLocal(r.ship, r.buoy)
  const live = toLocal(ship, r.buoy)
  const trap = api.trap?.id

  const go = async () => {
    const c = cmd
    api.attempt()
    api.dismissTrap()
    setPhase('run')
    const all = [...helms, c]
    setHelms(all)
    api.sfx.play('whoosh', { rate: 0.8 })
    const p0 = r.ship
    if (!(await anim.run(0.5 + Math.abs(c[0]) * 0.25, (q) => setPose({ o: toWorld(p0, [c[0] * easeInOut(q), 0]), h: p0.h })))) return
    if (c[1]) api.sfx.play('whoosh', { rate: 1.1, volume: 0.6 })
    if (!(await anim.run(0.5 + Math.abs(c[1]) * 0.25, (q) => setPose({ o: toWorld(p0, [c[0], c[1] * easeInOut(q)]), h: p0.h })))) return
    setPhase('done')
    if (helmHits(r, c)) {
      api.sfx.play('chime')
      if (helmProgress(all) >= L2_ROUNDS.length) {
        setTimeout(() => api.win(), 700)
        return
      }
      await anim.wait(1)
      setPose(null)
      setCmd([0, 0])
      setPhase('edit')
    } else {
      api.sfx.play('thud')
      api.fail(detectTrap(level.traps, { helms: all })?.id ?? null)
    }
  }
  const edit = (c: V2) => {
    setCmd(c)
    if (phase === 'done') {
      setPhase('edit')
      setPose(null)
    }
    if (api.trap) api.dismissTrap()
  }
  const wrong = helmWrong(r)
  const used = helms[helms.length - 1]

  return (
    <div className="grid gap-4 p-4 lg:grid-cols-[1fr_300px] sm:p-5">
      <div className="self-start overflow-hidden rounded-xl ring-1 ring-zinc-200">
        <SeaMap label="Mapa del mundo: la nave y la boya">
          {/* P − o y sus sombras sobre u y v (después del primer intento fallido) */}
          <Arrow from={r.ship.o} to={r.buoy} color="#64748b" width={2} dash opacity={0.8} />
          <Label at={[(r.ship.o[0] + r.buoy[0]) / 2, (r.ship.o[1] + r.buoy[1]) / 2]} color="#475569" dy={4} size={12}>
            P − o
          </Label>
          {failedHere && (
            <g>
              <line x1={mx(r.ship.o[0] - u[0] * 4.5)} y1={my(r.ship.o[1] - u[1] * 4.5)} x2={mx(r.ship.o[0] + u[0] * 4.5)} y2={my(r.ship.o[1] + u[1] * 4.5)} stroke={U_COL} strokeOpacity={0.25} />
              <line x1={mx(r.ship.o[0] - v[0] * 4.5)} y1={my(r.ship.o[1] - v[1] * 4.5)} x2={mx(r.ship.o[0] + v[0] * 4.5)} y2={my(r.ship.o[1] + v[1] * 4.5)} stroke={V_COL} strokeOpacity={0.25} />
              <line x1={mx(r.ship.o[0])} y1={my(r.ship.o[1])} x2={mx(toWorld(r.ship, [loc[0], 0])[0])} y2={my(toWorld(r.ship, [loc[0], 0])[1])} stroke={U_COL} strokeWidth={6} strokeLinecap="round" opacity={0.45} />
              <line x1={mx(r.ship.o[0])} y1={my(r.ship.o[1])} x2={mx(toWorld(r.ship, [0, loc[1]])[0])} y2={my(toWorld(r.ship, [0, loc[1]])[1])} stroke={V_COL} strokeWidth={6} strokeLinecap="round" opacity={0.45} />
              <line x1={mx(r.buoy[0])} y1={my(r.buoy[1])} x2={mx(toWorld(r.ship, [loc[0], 0])[0])} y2={my(toWorld(r.ship, [loc[0], 0])[1])} stroke={U_COL} strokeDasharray="3 4" />
              <line x1={mx(r.buoy[0])} y1={my(r.buoy[1])} x2={mx(toWorld(r.ship, [0, loc[1]])[0])} y2={my(toWorld(r.ship, [0, loc[1]])[1])} stroke={V_COL} strokeDasharray="3 4" />
              <Label at={toWorld(r.ship, [loc[0], 0])} color={U_COL} dy={loc[1] > 0 ? 22 : -12} size={11.5}>
                sombra sobre u
              </Label>
              <Label at={toWorld(r.ship, [0, loc[1]])} color={V_COL} dy={loc[0] > 0 ? 22 : -12} size={11.5}>
                sombra sobre v
              </Label>
            </g>
          )}
          {/* fantasmas */}
          {trap === 'not-rotated' && used && (
            <g>
              <polyline points={pts([r.ship.o, [r.ship.o[0] + used[0], r.ship.o[1]], [r.ship.o[0] + used[0], r.ship.o[1] + used[1]]])} fill="none" stroke={GHOST} strokeWidth={2.5} strokeDasharray="6 5" />
              <ShipGlyph ship={{ o: [r.ship.o[0] + used[0], r.ship.o[1] + used[1]], h: 0 }} ghost axesOn={false} />
              <Label at={[r.ship.o[0] + used[0], r.ship.o[1] + used[1]]} color={GHOST} dy={-22}>
                esto sería si la nave no estuviera girada
              </Label>
            </g>
          )}
          {trap === 'world' && (
            <g>
              <Arrow from={[0, 0]} to={r.buoy} color={GHOST} width={2.5} dash />
              <Label at={[r.buoy[0] / 2, r.buoy[1] / 2]} color={GHOST} dy={-10}>
                eso mide desde el origen del mundo
              </Label>
            </g>
          )}
          {trap === 'left-right' && (
            <g>
              <polyline points={pts([toWorld(r.ship, [wrong.leftRight[0], 0]), toWorld(r.ship, [loc[0], loc[1]])])} fill="none" stroke="#16a34a" strokeWidth={2.5} strokeDasharray="6 5" />
              <Label at={r.buoy} color="#15803d" dy={-22}>
                {loc[1] >= 0 ? 'la boya está del lado de +v' : 'la boya está del lado de −v'}
              </Label>
            </g>
          )}
          <Buoy at={r.buoy} pulse={phase === 'done' && !!used && helmHits(r, used)} />
          {/* la estela */}
          {pose && <polyline points={pts([r.ship.o, toWorld(r.ship, [toLocal(r.ship, pose.o)[0], 0]), pose.o])} fill="none" stroke="#0f172a" strokeOpacity={0.35} strokeWidth={2} strokeDasharray="2 5" />}
          <ShipGlyph ship={ship} />
        </SeaMap>
      </div>

      <div className="space-y-3">
        <div className="rounded-xl bg-zinc-900 p-3 text-zinc-100">
          <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-sky-300">Control</div>
          <p className="mt-1 text-[14px] leading-snug">
            Boya en el mundo: <span className="font-mono">P = ({fmt(r.buoy[0], 2)}, {fmt(r.buoy[1], 2)})</span>
          </p>
        </div>
        <div className="space-y-0.5 rounded-xl bg-zinc-50 p-3 font-mono text-[12px] leading-relaxed text-zinc-600 ring-1 ring-zinc-200">
          <div>o = ({fmt(r.ship.o[0], 2)}, {fmt(r.ship.o[1], 2)})</div>
          <div style={{ color: U_COL }}>u = ({fmt(u[0], 2)}, {fmt(u[1], 2)})</div>
          <div style={{ color: V_COL }}>v = ({fmt(v[0], 2)}, {fmt(v[1], 2)})</div>
          <div className="text-zinc-500">P − o = ({fmt(d[0], 2)}, {fmt(d[1], 2)})</div>
        </div>
        <div className="space-y-2">
          <Stepper label="adelante" value={cmd[0]} onChange={(x) => edit([x, cmd[1]])} step={HELM_STEP} min={-HELM_MAX} max={HELM_MAX} color={U_COL} disabled={!api.playing || phase === 'run'} />
          <Stepper label="izquierda" value={cmd[1]} onChange={(y) => edit([cmd[0], y])} step={HELM_STEP} min={-HELM_MAX} max={HELM_MAX} color={V_COL} disabled={!api.playing || phase === 'run'} />
        </div>
        <Pill tone="dark" onClick={go} disabled={!api.playing || phase === 'run' || done}>
          Avanzar
        </Pill>
        {phase !== 'edit' && (
          <div className="grid grid-cols-2 gap-2 font-mono text-[12px]">
            <div className="rounded-lg bg-amber-50 p-2 ring-1 ring-amber-300">
              <div className="text-[10.5px] uppercase tracking-wide text-amber-700">boya · mundo</div>
              <div className="font-semibold text-amber-900">
                ({fmt(r.buoy[0], 2)}, {fmt(r.buoy[1], 2)})
              </div>
              <div className="text-[10.5px] text-amber-700">no cambia</div>
            </div>
            <div className="rounded-lg bg-white p-2 ring-1 ring-zinc-200">
              <div className="text-[10.5px] uppercase tracking-wide text-zinc-500">boya · local</div>
              <div className="font-semibold tabular-nums text-zinc-900">
                ({fmt(live[0], 2)}, {fmt(live[1], 2)})
              </div>
              <div className="text-[10.5px] text-zinc-500">cambia con la nave</div>
            </div>
          </div>
        )}
        <Fuel used={api.attempts} />
      </div>
    </div>
  )
}

/* ======================= Nivel 3: solo la cabina ======================= */

const CK = 44
const CW = 420
const CH = 360
const CX = CW / 2
const CY = 262
/** local → pantalla de la cabina: adelante (x) es arriba, izquierda (y) es a la izquierda. */
const cs = (l: V2): V2 => [CX - l[1] * CK, CY - l[0] * CK]

function Cabina({ api }: { api: GameApi }) {
  const level = META.levels[2]
  const [moves, setMoves] = useState<Move[]>([])
  const [pose, setPose] = useState<Ship>(START)
  const [turn, setTurn] = useState(0)
  const [adv, setAdv] = useState(0)
  const [busy, setBusy] = useState(false)
  const [pred, setPred] = useState<string | null>(null)
  const [crash, setCrash] = useState(false)
  const anim = useAnimator(api.reduced, 0.2)
  const prevRef = useRef<Ship>(START)
  const view = (p: V2) => cs(toLocal(pose, p))
  const lh = toLocal(pose, LIGHTHOUSE)
  const trap = api.trap?.id
  const lastMove = moves[moves.length - 1]

  const maniobrar = async () => {
    const m: Move = { turn, adv }
    const from = shipAfter(moves)
    prevRef.current = from
    api.attempt()
    api.dismissTrap()
    setBusy(true)
    setCrash(false)
    const all = [...moves, m]
    setMoves(all)
    if (m.turn) {
      api.sfx.play('whoosh', { rate: 0.7, volume: 0.5 })
      if (!(await anim.run(0.4 + Math.abs(m.turn) / 120, (q) => setPose({ o: from.o, h: lerp(from.h, from.h + m.turn, easeInOut(q)) })))) return
    }
    const turned: Ship = { o: from.o, h: from.h + m.turn }
    if (m.adv) {
      api.sfx.play('whoosh', { rate: 1, volume: 0.6 })
      if (!(await anim.run(0.4 + Math.abs(m.adv) * 0.3, (q) => setPose(step(turned, { turn: 0, adv: m.adv * easeInOut(q) }))))) return
    }
    const end = step(from, m)
    setPose(end)
    setBusy(false)
    api.sfx.play('ping', { rate: 0.8 })
    if (arrived(end)) {
      api.sfx.play('chime')
      setTimeout(() => api.win({ predictionOk: pred === PREDICT.correct }), 600)
      return
    }
    const l = toLocal(end, LIGHTHOUSE)
    if (Math.hypot(l[0], l[1]) < 0.5) {
      setCrash(true)
      api.sfx.play('crash')
    } else api.sfx.play('thud', { volume: 0.6 })
    api.fail(detectTrap(level.traps, { moves: all })?.id ?? null)
  }
  const restart = () => {
    anim.cancel()
    setMoves([])
    setPose(START)
    setBusy(false)
    setCrash(false)
    api.dismissTrap()
  }
  const pick = (id: string) => {
    setPred(id)
    api.predicted(id === PREDICT.correct)
    api.sfx.play(id === PREDICT.correct ? 'pop' : 'tick')
  }
  // fantasma: adónde habría quedado el faro girando hacia el otro lado
  const mirror = trap === 'wrong-way' && lastMove ? toLocal(step(prevRef.current, { turn: -lastMove.turn, adv: lastMove.adv }), LIGHTHOUSE) : null
  const b = bearing(pose)

  return (
    <div className="grid gap-4 p-4 lg:grid-cols-[1fr_300px] sm:p-5">
      <div className="self-start overflow-hidden rounded-xl bg-[#04140f] ring-1 ring-zinc-800">
        <svg viewBox={`0 0 ${CW} ${CH}`} className={cn('block h-auto w-full', crash && 'pg-shake')} role="img" aria-label="La pantalla de la cabina: la proa siempre hacia arriba">
          <defs>
            <radialGradient id="cab-fog" cx={CX} cy={CY} r={5.4 * CK} gradientUnits="userSpaceOnUse">
              <stop offset="0.7" stopColor="#04140f" stopOpacity={0} />
              <stop offset="1" stopColor="#04140f" stopOpacity={1} />
            </radialGradient>
            <clipPath id="cab-clip">
              <rect width={CW} height={CH} />
            </clipPath>
          </defs>
          <g clipPath="url(#cab-clip)">
            {/* la grilla del mundo, vista desde la nave: gira al revés que la nave */}
            {Array.from({ length: 17 }, (_, i) => i - 8).map((c) => {
              const a1 = view([c, -8]), b1 = view([c, 8]), a2 = view([-8, c]), b2 = view([8, c])
              return (
                <g key={c} stroke="#1f5c47" strokeWidth={c === 0 ? 1.5 : 1} strokeOpacity={c === 0 ? 0.9 : 0.55}>
                  <line x1={a1[0]} y1={a1[1]} x2={b1[0]} y2={b1[1]} />
                  <line x1={a2[0]} y1={a2[1]} x2={b2[0]} y2={b2[1]} />
                </g>
              )
            })}
            {/* anillos de distancia y marcas de rumbo cada 15° (fijos a la nave) */}
            {[1, 2, 3, 4, 5].map((rr) => (
              <circle key={rr} cx={CX} cy={CY} r={rr * CK} fill="none" stroke="#34d399" strokeOpacity={rr === 2 ? 0.45 : 0.18} strokeDasharray={rr === 2 ? undefined : '3 5'} />
            ))}
            {/* el lugar donde tiene que quedar el faro */}
            <circle cx={cs(GOAL_LOCAL)[0]} cy={cs(GOAL_LOCAL)[1]} r={0.25 * CK} fill="none" stroke="#fbbf24" strokeWidth={2} strokeDasharray="4 4" className="pg-spin" style={{ transformOrigin: `${cs(GOAL_LOCAL)[0]}px ${cs(GOAL_LOCAL)[1]}px` }} />
            <text x={cs(GOAL_LOCAL)[0] + 0.4 * CK} y={cs(GOAL_LOCAL)[1] + 4} fontSize={11.5} fill="#fcd34d">
              acá tiene que quedar el faro
            </text>
            {/* piedras */}
            {ROCKS.map((p, i) => {
              const s = view(p)
              return <polygon key={i} points={`${s[0] - 9},${s[1] + 6} ${s[0] - 3},${s[1] - 8} ${s[0] + 7},${s[1] - 5} ${s[0] + 10},${s[1] + 7}`} fill="#3f6b5c" stroke="#6ee7b7" strokeOpacity={0.4} />
            })}
            {/* fantasmas */}
            {mirror && (
              <g opacity={0.85}>
                <circle cx={cs(mirror)[0]} cy={cs(mirror)[1]} r={10} fill="none" stroke="#4ade80" strokeWidth={2} strokeDasharray="4 3" />
                <text x={cs(mirror)[0]} y={cs(mirror)[1] - 16} textAnchor="middle" fontSize={12} fontWeight={700} fill="#86efac" paintOrder="stroke" stroke="#04140f" strokeWidth={3}>
                  girando hacia el otro lado
                </text>
              </g>
            )}
            {trap === 'sideways' && (
              <g>
                <line x1={CX} y1={CY} x2={CX} y2={CY - 5 * CK} stroke="#f87171" strokeWidth={2} strokeDasharray="6 5" />
                <text x={CX + 8} y={CY - 3.2 * CK} fontSize={12} fontWeight={700} fill="#fca5a5" paintOrder="stroke" stroke="#04140f" strokeWidth={3}>
                  avanzar es siempre por u
                </text>
              </g>
            )}
            {/* el faro */}
            <g transform={`translate(${view(LIGHTHOUSE)[0]} ${view(LIGHTHOUSE)[1]})`}>
              <circle r={22} fill="#fde68a" opacity={0.12} className="pg-blink" />
              <polygon points="-6,8 6,8 3,-12 -3,-12" fill="#f5f5f4" stroke="#fbbf24" strokeWidth={1.5} />
              <rect x={-3.5} y={-17} width={7} height={5} fill="#fbbf24" />
              <rect x={-5} y={-3} width={10} height={3} fill="#ef4444" />
            </g>
            <rect width={CW} height={CH} fill="url(#cab-fog)" />
            {/* marcas de rumbo cada 15°, fijas a la nave (encima de la niebla) */}
            {/* si el faro queda fuera de la pantalla o en la niebla, una flecha en el borde apunta hacia él */}
            {(() => {
              const sp = view(LIGHTHOUSE)
              const pad = 26
              const inside = sp[0] > pad && sp[0] < CW - pad && sp[1] > pad && sp[1] < CH - pad && Math.hypot(lh[0], lh[1]) < 4.4
              if (inside) return null
              const dx = sp[0] - CX, dy = sp[1] - CY
              const t = Math.min(dx ? ((dx > 0 ? CW - pad : pad) - CX) / dx : Infinity, dy ? ((dy > 0 ? CH - pad : pad) - CY) / dy : Infinity, 1)
              const ex = CX + dx * t, ey = CY + dy * t
              const ang = (Math.atan2(dy, dx) * 180) / Math.PI
              return (
                <g transform={`translate(${ex} ${ey})`}>
                  <g transform={`rotate(${ang})`}>
                    <polygon points="12,0 -6,-8 -6,8" fill="#fbbf24" />
                  </g>
                  <text y={-12} textAnchor="middle" fontSize={11} fontWeight={700} fill="#fcd34d" paintOrder="stroke" stroke="#04140f" strokeWidth={3}>
                    faro
                  </text>
                </g>
              )
            })()}
            {Array.from({ length: 24 }, (_, i) => i * 15 - 180).map((a) => {
              const big = a % 45 === 0
              const p0 = cs([Math.cos((a * Math.PI) / 180) * 4.75, Math.sin((a * Math.PI) / 180) * 4.75])
              const p1 = cs([Math.cos((a * Math.PI) / 180) * (big ? 5.15 : 5), Math.sin((a * Math.PI) / 180) * (big ? 5.15 : 5)])
              const lr = Math.abs(a) === 90 ? 4.3 : 5.45
              const pl = cs([Math.cos((a * Math.PI) / 180) * lr, Math.sin((a * Math.PI) / 180) * lr])
              return (
                <g key={a}>
                  <line x1={p0[0]} y1={p0[1]} x2={p1[0]} y2={p1[1]} stroke="#34d399" strokeOpacity={big ? 0.8 : 0.45} strokeWidth={big ? 2 : 1} />
                  {big && Math.abs(a) <= 90 && (
                    <text x={pl[0]} y={pl[1] + 4} textAnchor="middle" fontSize={11} fill="#6ee7b7" fontFamily="ui-monospace, monospace">
                      {Math.abs(a)}°
                    </text>
                  )}
                </g>
              )
            })}
            {/* la nave: siempre en el centro, la proa siempre arriba */}
            <g transform={`translate(${CX} ${CY})`}>
              <polygon points="0,-17 11,12 0,6 -11,12" fill="#e7e5e4" stroke="#34d399" strokeWidth={1.5} />
              <line x1={0} y1={-20} x2={0} y2={-0.95 * CK} stroke={U_COL} strokeWidth={2.5} />
              <text x={5} y={-0.95 * CK + 4} fontSize={12} fontWeight={700} fill={U_COL} fontFamily="ui-monospace, monospace">
                u
              </text>
              <line x1={-14} y1={0} x2={-0.95 * CK} y2={0} stroke={V_COL} strokeWidth={2.5} />
              <text x={-0.95 * CK} y={-6} fontSize={12} fontWeight={700} fill={V_COL} fontFamily="ui-monospace, monospace">
                v
              </text>
            </g>
          </g>
          <text x={12} y={CH - 12} fontSize={11.5} fill="#6ee7b7" fontFamily="ui-monospace, monospace">
            la pantalla de la cabina · proa arriba
          </text>
          {crash && (
            <text x={CW / 2} y={48} textAnchor="middle" fontSize={20} fontWeight={800} fill="#fecaca" paintOrder="stroke" stroke="#7f1d1d" strokeWidth={4}>
              ¡Choque contra el faro!
            </text>
          )}
        </svg>
      </div>

      <div className="space-y-3">
        {pred === null && api.playing ? (
          <PredictPrompt question={PREDICT.question} options={PREDICT.options.map((o) => ({ id: o.id, label: o.label }))} onPick={pick} />
        ) : (
          pred !== null && (
            <p className={cn('rounded-lg px-3 py-2 text-[12.5px] leading-snug ring-1', pred === PREDICT.correct ? 'bg-sky-50 text-sky-900 ring-sky-200' : 'bg-amber-50 text-amber-900 ring-amber-200')}>
              {pred === PREDICT.correct ? 'Predijiste que el mundo gira al revés que la nave. Fijate en la grilla al maniobrar.' : 'Fijate en la grilla al maniobrar: ¿para qué lado gira el mundo de la pantalla?'}
            </p>
          )
        )}
        <div className="flex items-center gap-4">
          <Dial
            label="girar"
            value={((turn + 90) * Math.PI) / 180}
            min={-Math.PI / 2}
            max={(3 * Math.PI) / 2}
            step={(TURN_STEP * Math.PI) / 180}
            onChange={(x) => {
              // el dial marca hacia dónde va a apuntar la proa: arriba es seguir derecho
              setTurn(Math.round((x * 180) / Math.PI / TURN_STEP) * TURN_STEP - 90)
              if (api.trap) api.dismissTrap()
            }}
            disabled={!api.playing || busy || pred === null}
            color="#0f172a"
            format={() => (turn === 0 ? 'sin girar' : `${Math.abs(turn)}° ${turn > 0 ? 'izq.' : 'der.'}`)}
          />
          <Stepper
            label="avanzar"
            value={adv}
            onChange={(x) => {
              setAdv(x)
              if (api.trap) api.dismissTrap()
            }}
            step={ADV_STEP}
            min={0}
            max={5}
            color={U_COL}
            disabled={!api.playing || busy || pred === null}
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <Pill tone="dark" onClick={maniobrar} disabled={!api.playing || busy || pred === null || (turn === 0 && adv === 0)}>
            Maniobrar
          </Pill>
          {moves.length > 0 && (
            <Pill onClick={restart} disabled={busy}>
              Volver al inicio
            </Pill>
          )}
        </div>
        <div className="rounded-lg bg-zinc-50 p-2 font-mono text-[11.5px] leading-relaxed text-zinc-500 ring-1 ring-zinc-200">
          <div>el dial gira la nave; después avanza por u</div>
          <div>
            faro a {fmt(Math.hypot(lh[0], lh[1]), 1)} de distancia{Math.abs(b) < 3 ? ', justo adelante' : ''}
          </div>
        </div>
        <Fuel used={api.attempts} />
      </div>
    </div>
  )
}
