'use client'
import { useEffect, useRef, useState } from 'react'
import { cn } from '@/lib/cn'
import { fmt } from '@/components/viz/colors'
import type { GameApi, GameProps } from '../kit/GameShell'
import { Pill } from '../kit/GameShell'
import { Dial, Meter, Stepper } from '../kit/gizmos'
import { useAnimator } from '../kit/motion'
import { clamp, detectTrap, easeInOut } from '../kit/types'
import {
  BOUNDS,
  DEG_STEP,
  FOV_COS,
  GUARD,
  L1_ROUNDS,
  L2_ROUNDS,
  LEN_STEP,
  META,
  RAIL_DEG,
  RANGE,
  SPEED,
  START,
  VAULT,
  VAULT_R,
  aOf,
  angleAB,
  facing,
  fromPolar,
  hits,
  progressOf,
  reading,
  shadow,
  sight,
  type Round,
  type Shot,
  type V2,
} from './logic'

export default function SombraYSigilo({ level, api }: GameProps) {
  if (level === 0) return <Sombra api={api} li={0} rounds={L1_ROUNDS} />
  if (level === 1) return <Sombra api={api} li={1} rounds={L2_ROUNDS} />
  return <Sigilo api={api} />
}

/* ======================= Niveles 1 y 2: la sombra y el sensor ======================= */

/* Mundo → SVG: x ∈ [−4.2, 4.2], y ∈ [−2.4, 3.2], 80 px por unidad. */
const K = 80
const sx = (x: number) => (x + 4.2) * K
const sy = (y: number) => (3.2 - y) * K
const U: V2 = fromPolar(RAIL_DEG, 1)
const N: V2 = [-U[1], U[0]]
const onRail = (t: number): V2 => [U[0] * t, U[1] * t]

function Arrow2({ to, from = [0, 0], color, width = 4, label, dash, opacity = 1 }: { to: V2; from?: V2; color: string; width?: number; label?: string; dash?: boolean; opacity?: number }) {
  const dx = to[0] - from[0], dy = to[1] - from[1], l = Math.hypot(dx, dy) || 1
  const u = [dx / l, dy / l], h = 0.18
  const b: V2 = [to[0] - u[0] * h, to[1] - u[1] * h]
  const n = [-u[1] * h * 0.55, u[0] * h * 0.55]
  return (
    <g opacity={opacity}>
      <line x1={sx(from[0])} y1={sy(from[1])} x2={sx(b[0])} y2={sy(b[1])} stroke={color} strokeWidth={width} strokeLinecap="round" strokeDasharray={dash ? '6 6' : undefined} />
      <polygon points={[to, [b[0] + n[0], b[1] + n[1]], [b[0] - n[0], b[1] - n[1]]].map((p) => `${sx(p[0])},${sy(p[1])}`).join(' ')} fill={color} />
      {label && (
        <text x={sx(to[0]) + 10} y={sy(to[1]) - 8} fontSize={17} fontWeight={700} fill={color} fontFamily="ui-monospace, monospace">
          {label}
        </text>
      )}
    </g>
  )
}

/** Una etiqueta de fantasma, con borde claro para que se lea sobre cualquier cosa. */
function GhostLabel({ at, children, color = '#b91c1c', dy = -12 }: { at: V2; children: string; color?: string; dy?: number }) {
  return (
    <text x={clamp(sx(at[0]), 140, 532)} y={clamp(sy(at[1]) + dy, 18, 440)} textAnchor="middle" fontSize={13} fontWeight={700} fill={color} paintOrder="stroke" stroke="#fbf7ef" strokeWidth={4}>
      {children}
    </text>
  )
}

/**
 * Adónde lleva la idea equivocada:
 * - neg-acute / length-sign: la misma dirección con otros largos; todas las sombras caen del mismo lado.
 * - zero-short: a girada a 90°, con sombra 0 sea cual sea el largo.
 * - forgot-b: la sombra está bien, pero el sensor la multiplica por |b|.
 */
function Ghost({ trap, shot, round }: { trap: string; shot: Shot; round: Round }) {
  const grey = '#a21caf'
  if (trap === 'neg-acute' || trap === 'length-sign') {
    const lens = [0.75, 1.5, 2.25, 3]
    const far = aOf({ deg: shot.deg, len: 3 })
    // la dirección que sí sirve: girada para que el coseno tenga el signo pedido
    const L = clamp(Math.min(shot.len, 2.5), Math.abs(round.target) / round.bLen + 0.25, 3.5)
    const c = clamp(round.target / (L * round.bLen), -1, 1)
    const ok = aOf({ deg: RAIL_DEG + (Math.acos(c) * 180) / Math.PI, len: L })
    return (
      <g>
        {lens.map((l) => {
          const tip = aOf({ deg: shot.deg, len: l })
          const t = shadow({ deg: shot.deg, len: l })
          return (
            <g key={l}>
              <Arrow2 to={tip} color={grey} width={2} dash opacity={0.45} />
              <circle cx={sx(onRail(t)[0])} cy={sy(onRail(t)[1])} r={5} fill={grey} opacity={0.6} />
            </g>
          )
        })}
        <GhostLabel at={far} color={grey}>
          {round.target < 0 ? 'más larga o más corta: sigue positiva' : 'más larga o más corta: sigue negativa'}
        </GhostLabel>
        <Arrow2 to={ok} color="#16a34a" width={3} dash />
        <GhostLabel at={ok} color="#15803d">
          {round.target < 0 ? 'pasando los 90°: negativa' : 'menos de 90°: positiva'}
        </GhostLabel>
      </g>
    )
  }
  if (trap === 'zero-short') {
    const side = Math.sin(((shot.deg - RAIL_DEG) * Math.PI) / 180) >= 0 ? 1 : -1
    const p = aOf({ deg: RAIL_DEG + 90 * side, len: 2.5 })
    return (
      <g>
        <Arrow2 to={p} color="#16a34a" width={3} dash />
        <GhostLabel at={p} color="#15803d">
          a 90°: sombra 0, larga o corta
        </GhostLabel>
        <circle cx={sx(0)} cy={sy(0)} r={9} fill="none" stroke="#16a34a" strokeWidth={3} />
      </g>
    )
  }
  if (trap === 'forgot-b') {
    const t = shadow(shot), r = t * round.bLen
    const pr = onRail(r)
    return (
      <g>
        <line x1={sx(0)} y1={sy(0)} x2={sx(pr[0])} y2={sy(pr[1])} stroke={grey} strokeWidth={5} strokeLinecap="round" strokeDasharray="2 7" />
        <circle cx={sx(pr[0])} cy={sy(pr[1])} r={8} fill="none" stroke={grey} strokeWidth={3} />
        <GhostLabel at={pr} color={grey} dy={-16}>
          {`a · b = sombra × ${round.bLen} = ${fmt(r, 1)}`}
        </GhostLabel>
      </g>
    )
  }
  return null
}

type Phase = 'edit' | 'run' | 'done'

function Sombra({ api, li, rounds }: { api: GameApi; li: number; rounds: Round[] }) {
  const level = META.levels[li]
  const sensor = li === 1
  const [deg, setDeg] = useState(rounds[0].lockDeg ?? 70)
  const [aLen, setALen] = useState(2)
  const [shots, setShots] = useState<Shot[]>([])
  const [phase, setPhase] = useState<Phase>('edit')
  const [cart, setCart] = useState(0)
  const [shown, setShown] = useState<Shot | null>(null)
  const anim = useAnimator(api.reduced, 0.2)
  const k = progressOf(rounds, shots)
  const round = rounds[Math.min(k, rounds.length - 1)]
  const bLen = round.bLen
  const a = aOf({ deg, len: aLen })
  const theta = angleAB({ deg, len: aLen })
  const done = k >= rounds.length

  // al pasar a una marca con el ángulo trabado, fijarlo
  useEffect(() => {
    if (round.lockDeg != null) setDeg(round.lockDeg)
  }, [round.lockDeg])

  const release = async () => {
    const shot: Shot = { deg, len: aLen }
    api.attempt()
    api.dismissTrap()
    setShown(shot)
    setPhase('run')
    api.sfx.play('whoosh', { rate: 0.9, volume: 0.6 })
    const target = shadow(shot)
    if (!(await anim.run(1.0, (p) => setCart(target * easeInOut(p))))) return
    const all = [...shots, shot]
    setPhase('done')
    if (hits(shot, round)) {
      api.sfx.play('ping', { rate: 1 + k * 0.12 })
      setShots(all)
      if (progressOf(rounds, all) >= rounds.length) {
        setTimeout(() => api.sfx.play('chime'), 200)
        setTimeout(() => api.win(), 700)
      } else
        setTimeout(() => {
          setPhase('edit')
          setShown(null)
          setCart(0)
        }, 900)
    } else {
      api.sfx.play('thud')
      setShots(all)
      api.fail(detectTrap(level.traps, { shots: all })?.id ?? null)
    }
  }
  const edit = (fn: () => void) => {
    fn()
    if (phase === 'done') {
      setPhase('edit')
      setShown(null)
      setCart(0)
    }
    if (api.trap) api.dismissTrap()
  }
  const sh = shown ? shadow(shown) : 0
  const tip = shown ? aOf(shown) : a
  const wrongSign = phase === 'done' && shown && Math.abs(round.target) > 0.15 && Math.sign(reading(shown, round)) !== Math.sign(round.target)
  // el arco del ángulo entre a y b
  const arc = (() => {
    const r = 0.6
    const a0 = RAIL_DEG, a1 = deg
    const d = (((a1 - a0) % 360) + 540) % 360 - 180
    const n = 24
    return Array.from({ length: n + 1 }, (_, i) => fromPolar(a0 + (d * i) / n, r)).map((p) => `${sx(p[0])},${sy(p[1])}`).join(' ')
  })()

  return (
    <div className="grid gap-4 p-4 lg:grid-cols-[1fr_300px] sm:p-5">
      <div className="overflow-hidden rounded-xl bg-[#fbf7ef] ring-1 ring-zinc-200">
        <svg viewBox="0 0 672 448" className="block h-auto w-full" role="img" aria-label="El riel de b, la flecha a y su sombra">
          {/* el sol: rayos perpendiculares al riel */}
          {Array.from({ length: 13 }, (_, i) => {
            const c: V2 = onRail(-3.6 + i * 0.6)
            const p0: V2 = [c[0] + N[0] * 3.6, c[1] + N[1] * 3.6]
            return <line key={i} x1={sx(p0[0])} y1={sy(p0[1])} x2={sx(c[0])} y2={sy(c[1])} stroke="#f59e0b" strokeOpacity={0.12} strokeWidth={2} />
          })}
          <g transform={`translate(${sx(N[0] * 2.7 - 2.6)} ${sy(N[1] * 2.7 + 0.2)})`}>
            <circle r={18} fill="#fbbf24" />
            {Array.from({ length: 8 }, (_, i) => (
              <line key={i} x1={Math.cos((i * Math.PI) / 4) * 24} y1={Math.sin((i * Math.PI) / 4) * 24} x2={Math.cos((i * Math.PI) / 4) * 31} y2={Math.sin((i * Math.PI) / 4) * 31} stroke="#fbbf24" strokeWidth={3} strokeLinecap="round" />
            ))}
            <text x={0} y={52} textAnchor="middle" fontSize={12} fill="#a16207">
              el sol
            </text>
          </g>
          {/* el riel */}
          <line x1={sx(onRail(-3.9)[0])} y1={sy(onRail(-3.9)[1])} x2={sx(onRail(3.9)[0])} y2={sy(onRail(3.9)[1])} stroke="#57534e" strokeWidth={6} strokeLinecap="round" />
          {Array.from({ length: 15 }, (_, i) => -3.5 + i * 0.5).map((t) => {
            const c = onRail(t)
            const big = Number.isInteger(t)
            return (
              <g key={t}>
                <line x1={sx(c[0] - N[0] * (big ? 0.14 : 0.08))} y1={sy(c[1] - N[1] * (big ? 0.14 : 0.08))} x2={sx(c[0] + N[0] * (big ? 0.14 : 0.08))} y2={sy(c[1] + N[1] * (big ? 0.14 : 0.08))} stroke="#57534e" strokeWidth={2} />
                {big && (
                  <text x={sx(c[0] + N[0] * -0.38)} y={sy(c[1] + N[1] * -0.38) + 4} textAnchor="middle" fontSize={12} fill="#78716c" fontFamily="ui-monospace, monospace">
                    {t > 0 ? `+${t}` : t}
                  </text>
                )}
              </g>
            )
          })}
          <text x={sx(onRail(3.6)[0])} y={sy(onRail(3.6)[1]) + 34} textAnchor="end" fontSize={12} fill="#78716c">
            el riel de b
          </text>
          {/* las marcas (solo en el nivel 1: en el 2 el blanco es la lectura) */}
          {!sensor &&
            rounds.map((r, i) => {
              const c = onRail(r.target)
              return (
                <g key={i} opacity={i < k ? 0.35 : 1}>
                  <circle cx={sx(c[0])} cy={sy(c[1])} r={i === k ? 13 : 9} fill={i < k ? '#16a34a' : 'none'} stroke={i === k ? '#d9822b' : '#a8a29e'} strokeWidth={3} strokeDasharray={i === k ? '5 4' : undefined} className={i === k ? 'pg-spin' : undefined} style={{ transformOrigin: `${sx(c[0])}px ${sy(c[1])}px` }} />
                </g>
              )
            })}
          {/* b */}
          <Arrow2 to={onRail(bLen)} color="#3e63dd" width={5} label="b" />
          {/* el ángulo */}
          <polyline points={arc} fill="none" stroke="#a1a1aa" strokeWidth={2} />
          {/* la sombra: rayo del sol desde la punta de a hasta el riel */}
          {shown && (
            <>
              <line x1={sx(tip[0])} y1={sy(tip[1])} x2={sx(onRail(sh)[0])} y2={sy(onRail(sh)[1])} stroke="#f59e0b" strokeWidth={2} strokeDasharray="5 5" />
              <line x1={sx(0)} y1={sy(0)} x2={sx(onRail(cart)[0])} y2={sy(onRail(cart)[1])} stroke={sh >= 0 ? '#d9822b' : '#c026d3'} strokeWidth={9} strokeLinecap="round" opacity={0.55} />
            </>
          )}
          {api.trap && shown && <Ghost trap={api.trap.id} shot={shown} round={round} />}
          {/* a */}
          <Arrow2 to={tip} color="#e5484d" label="a" />
          {/* el carrito */}
          <g transform={`translate(${sx(onRail(cart)[0])} ${sy(onRail(cart)[1])}) rotate(${-RAIL_DEG})`}>
            <circle cx={-8} cy={-3} r={4} fill="#52525b" />
            <circle cx={8} cy={-3} r={4} fill="#52525b" />
            <line x1={0} y1={0} x2={0} y2={8} stroke="#27272a" strokeWidth={3} />
            <rect x={-14} y={8} width={28} height={14} rx={3} fill="#27272a" />
            <polygon points="0,30 -5,23 5,23" fill="#d9822b" />
          </g>
          <circle cx={sx(0)} cy={sy(0)} r={4} fill="#18181b" />
          {/* lecturas */}
          <g fontFamily="ui-monospace, monospace" fontSize={14} fill="#44403c">
            <text x={14} y={410}>
              θ = {fmt(theta, 0)}° · |a| = {fmt(aLen, 2)} · |b| = {bLen}
            </text>
            {shown && phase !== 'run' && (
              <text x={14} y={434} fill={hits(shown, round) ? '#15803d' : '#b91c1c'} fontWeight={700}>
                sombra = {fmt(sh, 2)}
                {sensor ? ` · a · b = ${fmt(reading(shown, round), 2)}` : ''}
              </text>
            )}
          </g>
        </svg>
      </div>

      <div className="space-y-3">
        <div className="rounded-xl bg-zinc-50 p-3 ring-1 ring-zinc-200">
          <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-zinc-400">{sensor ? 'Sensor' : 'Marca'}</div>
          <div className="mt-1 flex items-baseline gap-2">
            {sensor && <span className="font-mono text-[13px] text-zinc-500">a · b =</span>}
            {rounds.map((r, i) => (
              <span key={i} className={cn('rounded-md px-2 py-0.5 font-mono text-[14px] font-semibold', i < k ? 'bg-green-100 text-green-800' : i === k ? 'bg-amber-100 text-amber-900 ring-1 ring-amber-300' : 'text-zinc-400')}>
                {r.target > 0 ? `+${r.target}` : r.target}
              </span>
            ))}
          </div>
          {round.lockDeg != null && !done && <div className="mt-1 text-[12px] text-zinc-500">ángulo de a trabado en θ = 120°</div>}
        </div>
        <div className="flex items-center gap-4">
          <Dial
            label="ángulo de a"
            value={(deg * Math.PI) / 180}
            min={-Math.PI}
            max={Math.PI}
            step={(DEG_STEP * Math.PI) / 180}
            onChange={(v) => edit(() => setDeg(Math.round((v * 180) / Math.PI / DEG_STEP) * DEG_STEP))}
            disabled={!api.playing || phase === 'run' || round.lockDeg != null}
            color="#e5484d"
            format={() => `θ ${fmt(theta, 0)}°`}
          />
          <Stepper label="|a|" value={aLen} onChange={(v) => edit(() => setALen(v))} step={LEN_STEP} min={0.5} max={sensor ? 4 : 3.5} color="#e5484d" disabled={!api.playing || phase === 'run'} />
        </div>
        <Pill tone="dark" disabled={!api.playing || phase === 'run' || done} onClick={release}>
          {sensor ? 'Leer el sensor' : 'Soltar el carrito'}
        </Pill>
        {wrongSign && <p className="text-[12.5px] font-medium text-[#a21caf]">Alargá a sin girarla: ¿cambió el signo?</p>}
      </div>
    </div>
  )
}

/* ======================= Nivel 3: sigilo ======================= */

const K3 = 80
const tx = (x: number) => (x - BOUNDS.x[0]) * K3
const ty = (y: number) => (BOUNDS.y[1] - y) * K3
const W3 = (BOUNDS.x[1] - BOUNDS.x[0]) * K3
const H3 = (BOUNDS.y[1] - BOUNDS.y[0]) * K3
const HALF = Math.acos(FOV_COS)
const BODY = 0.45

type SPhase = 'ready' | 'live' | 'caught' | 'won'

function Sigilo({ api }: { api: GameApi }) {
  const level = META.levels[2]
  const [phase, setPhase] = useState<SPhase>('ready')
  const [t, setT] = useState(0)
  const [p, setP] = useState<V2>(START)
  const [caught, setCaught] = useState<ReturnType<typeof sight> | null>(null)
  const keys = useRef(new Set<string>())
  const goal = useRef<V2 | null>(null)
  const stage = useRef<HTMLDivElement>(null)
  const st = useRef({ t: 0, p: START as V2, beat: 0 })

  const f = facing(t)
  const v = sight(p, f)

  // al tocar Jugar, el mapa toma el foco (las flechas andan enseguida) y el guardia empieza a girar
  useEffect(() => {
    if (api.playing) stage.current?.focus({ preventScroll: true })
  }, [api.playing])
  useEffect(() => {
    if (api.playing && phase === 'ready') setPhase('live')
  }, [api.playing, phase])

  useEffect(() => {
    if (phase !== 'live' || !api.playing || api.trap) return
    let raf = 0
    let last = performance.now()
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      const s = st.current
      let dx = 0, dy = 0
      const k = keys.current
      if (k.has('ArrowLeft') || k.has('a')) dx -= 1
      if (k.has('ArrowRight') || k.has('d')) dx += 1
      if (k.has('ArrowUp') || k.has('w')) dy += 1
      if (k.has('ArrowDown') || k.has('s')) dy -= 1
      if (dx || dy) goal.current = null
      else if (goal.current) {
        const gx = goal.current[0] - s.p[0], gy = goal.current[1] - s.p[1], gd = Math.hypot(gx, gy)
        if (gd < 0.03) goal.current = null
        else {
          dx = gx / gd
          dy = gy / gd
        }
      }
      const m = Math.hypot(dx, dy)
      if (m) {
        const step = SPEED * dt
        s.p = [clamp(s.p[0] + (dx / m) * step, BOUNDS.x[0] + 0.15, BOUNDS.x[1] - 0.15), clamp(s.p[1] + (dy / m) * step, BOUNDS.y[0] + 0.15, BOUNDS.y[1] - 0.15)]
        // el guardia es sólido: se lo rodea, no se lo atraviesa
        const gx = s.p[0] - GUARD[0], gy = s.p[1] - GUARD[1], gr = Math.hypot(gx, gy)
        if (gr < BODY) s.p = gr > 1e-6 ? [GUARD[0] + (gx / gr) * BODY, GUARD[1] + (gy / gr) * BODY] : [GUARD[0] - BODY, GUARD[1]]
      }
      s.t += dt
      const vv = sight(s.p, facing(s.t))
      // el corazón: más rápido y más agudo cuanto más cerca del cono
      if (vv.dist < RANGE + 0.8) {
        s.beat -= dt
        const heat = clamp((vv.fd + 0.3) / 1.07, 0, 1)
        if (s.beat <= 0) {
          api.sfx.play('beat', { rate: 0.8 + 0.7 * heat, volume: 0.4 + 0.5 * heat })
          s.beat = 0.95 - 0.65 * heat
        }
      }
      setT(s.t)
      setP(s.p)
      if (vv.seen) {
        setCaught(vv)
        setPhase('caught')
        api.attempt()
        api.sfx.play('alarm')
        api.fail(detectTrap(level.traps, { path: [[s.t, s.p[0], s.p[1]]] })?.id ?? null)
        return
      }
      if (Math.hypot(s.p[0] - VAULT[0], s.p[1] - VAULT[1]) <= VAULT_R) {
        setPhase('won')
        api.attempt()
        api.sfx.play('stamp')
        setTimeout(() => api.sfx.play('win'), 150)
        setTimeout(() => api.win(), 500)
        return
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [phase, api, level.traps])

  const reset = () => {
    st.current = { t: 0, p: START, beat: 0 }
    goal.current = null
    keys.current.clear()
    setT(0)
    setP(START)
    setCaught(null)
    setPhase('ready')
    api.dismissTrap()
    stage.current?.focus({ preventScroll: true })
  }
  const begin = () => {
    if (phase === 'ready' && api.playing) setPhase('live')
  }
  const onKey = (e: React.KeyboardEvent, down: boolean) => {
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'w', 'a', 's', 'd'].includes(k)) return
    e.preventDefault()
    if (down) {
      keys.current.add(k)
      begin()
    } else keys.current.delete(k)
  }
  const onTap = (e: React.PointerEvent<SVGSVGElement>) => {
    if (phase === 'caught' || phase === 'won' || !api.playing) return
    const r = e.currentTarget.getBoundingClientRect()
    const x = BOUNDS.x[0] + ((e.clientX - r.left) / r.width) * (BOUNDS.x[1] - BOUNDS.x[0])
    const y = BOUNDS.y[1] - ((e.clientY - r.top) / r.height) * (BOUNDS.y[1] - BOUNDS.y[0])
    goal.current = [x, y]
    begin()
  }
  // cuando se cierra la tarjeta de la trampa, de vuelta al inicio
  useEffect(() => {
    if (phase === 'caught' && !api.trap) {
      const id = setTimeout(reset, 1200)
      return () => clearTimeout(id)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, api.trap])

  const fa = Math.atan2(f[1], f[0])
  const cone = [GUARD, ...Array.from({ length: 25 }, (_, i) => fromPolar(((fa - HALF + (2 * HALF * i) / 24) * 180) / Math.PI, RANGE))]
  const hot = v.dist < RANGE && v.fd > FOV_COS - 0.15
  const da = Math.atan2(v.d[1], v.d[0])
  let dAng = da - fa
  while (dAng > Math.PI) dAng -= 2 * Math.PI
  while (dAng < -Math.PI) dAng += 2 * Math.PI

  return (
    <div className="grid gap-4 p-4 lg:grid-cols-[1fr_250px] sm:p-5">
      <div
        ref={stage}
        tabIndex={0}
        onKeyDown={(e) => onKey(e, true)}
        onKeyUp={(e) => onKey(e, false)}
        onBlur={() => keys.current.clear()}
        aria-label="Mapa: mové al ladrón con las flechas o las teclas W A S D"
        className="relative overflow-hidden rounded-xl outline-none ring-1 ring-zinc-800 focus-visible:ring-2 focus-visible:ring-amber-400"
      >
        <svg viewBox={`0 0 ${W3} ${H3}`} className="block h-auto w-full cursor-crosshair touch-none" onPointerDown={onTap} role="img" aria-label="El guardia, su cono de visión, el ladrón y la caja fuerte">
          <defs>
            <pattern id="sig-floor" width="40" height="40" patternUnits="userSpaceOnUse">
              <rect width="40" height="40" fill="#1c1917" />
              <rect width="39" height="39" fill="#231f1c" />
            </pattern>
          </defs>
          <rect width={W3} height={H3} fill="url(#sig-floor)" />
          <circle cx={tx(GUARD[0])} cy={ty(GUARD[1])} r={RANGE * K3} fill="none" stroke="#a8a29e" strokeOpacity={0.18} strokeDasharray="4 6" />
          <polygon points={cone.map((q) => `${tx(q[0])},${ty(q[1])}`).join(' ')} fill={phase === 'caught' ? 'rgba(239,68,68,0.35)' : hot ? 'rgba(251,191,36,0.28)' : 'rgba(253,230,138,0.14)'} stroke={phase === 'caught' ? '#ef4444' : '#fde68a'} strokeOpacity={0.6} />
          {/* la caja fuerte */}
          <g transform={`translate(${tx(VAULT[0])} ${ty(VAULT[1])})`}>
            <rect x={-22} y={-22} width={44} height={44} rx={5} fill="#57534e" stroke="#d6d3d1" strokeWidth={2} />
            <circle r={10} fill="none" stroke="#fbbf24" strokeWidth={3} />
            <line x1={0} y1={0} x2={6} y2={-6} stroke="#fbbf24" strokeWidth={3} />
            <text y={40} textAnchor="middle" fontSize={12} fill="#e7e5e4">
              la caja fuerte
            </text>
          </g>
          {/* el ángulo entre f y d cuando te ve */}
          {caught && (
            <g>
              <line x1={tx(GUARD[0])} y1={ty(GUARD[1])} x2={tx(p[0])} y2={ty(p[1])} stroke="#ef4444" strokeWidth={2} strokeDasharray="5 4" />
              <polyline points={Array.from({ length: 21 }, (_, i) => fromPolar(((fa + (dAng * i) / 20) * 180) / Math.PI, 0.8)).map((q) => `${tx(q[0])},${ty(q[1])}`).join(' ')} fill="none" stroke="#fca5a5" strokeWidth={2.5} />
              <text x={tx(Math.cos(fa + dAng / 2) * (Math.abs(dAng) < 0.4 ? 1.7 : 1.15))} y={ty(Math.sin(fa + dAng / 2) * (Math.abs(dAng) < 0.4 ? 1.7 : 1.15)) + 5} textAnchor="middle" fontSize={14} fontWeight={700} fill="#fecaca" paintOrder="stroke" stroke="#1c1917" strokeWidth={3}>
                {fmt((Math.abs(dAng) * 180) / Math.PI, 0)}°
              </text>
            </g>
          )}
          {/* la mesa del guardia: sólida, se la rodea */}
          <circle cx={tx(GUARD[0])} cy={ty(GUARD[1])} r={BODY * K3} fill="#3a2f27" stroke="#78614f" strokeWidth={2} />
          {/* el guardia y su mirada f */}
          <line x1={tx(0)} y1={ty(0)} x2={tx(f[0])} y2={ty(f[1])} stroke="#60a5fa" strokeWidth={4} strokeLinecap="round" />
          <text x={tx(f[0] * 1.2)} y={ty(f[1] * 1.2) + 5} textAnchor="middle" fontSize={15} fontWeight={700} fill="#93c5fd" fontFamily="ui-monospace, monospace">
            f
          </text>
          <circle cx={tx(0)} cy={ty(0)} r={14} fill="#3f3f46" stroke="#a1a1aa" strokeWidth={2} />
          <circle cx={tx(f[0] * 0.18)} cy={ty(f[1] * 0.18)} r={4} fill="#e4e4e7" />
          <text x={tx(0)} y={ty(0) + 32} textAnchor="middle" fontSize={12} fill="#a8a29e">
            guardia
          </text>
          {/* el ladrón */}
          <g transform={`translate(${tx(p[0])} ${ty(p[1])})`} className={phase === 'caught' ? 'pg-shake' : undefined}>
            <circle r={11} fill={phase === 'caught' ? '#ef4444' : '#22c55e'} stroke="#052e16" strokeWidth={2} />
            <rect x={-8} y={-4} width={16} height={5} rx={2} fill="#052e16" opacity={0.8} />
          </g>
          {phase === 'caught' && (
            <text x={W3 / 2} y={34} textAnchor="middle" fontSize={22} fontWeight={800} fill="#fecaca" paintOrder="stroke" stroke="#7f1d1d" strokeWidth={4}>
              ¡Te vio! f · d = {fmt(caught?.fd ?? 0, 2)}
            </text>
          )}
          {phase === 'live' && t < 4 && (
            <text x={W3 / 2} y={H3 - 18} textAnchor="middle" fontSize={14} fill="#d6d3d1">
              Mové al ladrón con las flechas, las teclas W A S D o tocando el mapa.
            </text>
          )}
        </svg>
      </div>

      <div className="space-y-3">
        <Meter value={v.fd} threshold={FOV_COS} min={-1} max={1} label="f · d" danger="above" />
        <div className="grid grid-cols-2 gap-2 text-[12px]">
          <div className="rounded-lg bg-zinc-50 p-2 ring-1 ring-zinc-200">
            <div className="text-zinc-400">distancia</div>
            <div className={cn('font-mono text-[14px] font-semibold', v.dist < RANGE ? 'text-amber-700' : 'text-zinc-700')}>{fmt(v.dist, 2)}</div>
          </div>
          <div className="rounded-lg bg-zinc-50 p-2 ring-1 ring-zinc-200">
            <div className="text-zinc-400">estado</div>
            <div className={cn('text-[13px] font-semibold', v.seen ? 'text-red-600' : v.fd < 0 ? 'text-green-700' : v.dist >= RANGE ? 'text-zinc-600' : 'text-amber-700')}>{v.seen ? '¡Te vio!' : v.dist >= RANGE ? 'lejos' : v.fd < 0 ? 'detrás: a salvo' : 'de costado'}</div>
          </div>
        </div>
        <p className="font-mono text-[11.5px] leading-snug text-zinc-500">
          te ve si f · d &gt; {FOV_COS} y distancia &lt; {RANGE}
        </p>
        {phase === 'caught' && (
          <Pill tone="dark" onClick={reset}>
            Volver a empezar
          </Pill>
        )}
      </div>
    </div>
  )
}
