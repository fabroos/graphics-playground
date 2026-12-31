'use client'
import { useMemo, useState } from 'react'
import { cn } from '@/lib/cn'
import { fmt } from '@/components/viz/colors'
import type { GameApi, GameProps } from '../kit/GameShell'
import { Pill } from '../kit/GameShell'
import { CardSlots, PredictPrompt } from '../kit/gizmos'
import { useAnimator } from '../kit/motion'
import { detectTrap, easeInOut } from '../kit/types'
import { CRANES, META, Q, apply, cardName, compose, hookBeforeR, predictOptions, sameAff, type Aff, type CraneLevel, type V2 } from './logic'

export default function LaGrua({ level, api }: GameProps) {
  return <Grua key={level} li={level} api={api} />
}

/* Mundo → SVG: x ∈ [−2.4, 5.6], y ∈ [−2.4, 3.6], 80 px por unidad. */
const K = 80
const X0 = -2.4
const Y1 = 3.6
const sx = (x: number) => (x - X0) * K
const sy = (y: number) => (Y1 - y) * K
const pts = (ps: ReadonlyArray<V2>) => ps.map((p) => `${sx(p[0]).toFixed(1)},${sy(p[1]).toFixed(1)}`).join(' ')
const centroid = (ps: V2[]): V2 => [ps.reduce((a, p) => a + p[0], 0) / ps.length, ps.reduce((a, p) => a + p[1], 0) / ps.length]
const boxAt = (lv: CraneLevel, M: Aff) => lv.box.map((p) => apply(M, p))
const LETTERS = ['A', 'B', 'C']
const CARD_TONE = { T: '#fff7ed', R: '#eff6ff', S: '#f0fdf4' }

/** La etiqueta de una opción: dentro del mapa (si el contenedor quedó afuera, en el borde con una flecha). */
function optionLabel(c: V2, i: number, all: V2[]): { at: V2; out: boolean; arrow: string } {
  let at: V2 = c
  // si otra opción anterior cae casi en el mismo lugar, correr la etiqueta
  const crowd = all.slice(0, i).filter((o) => Math.hypot(o[0] - c[0], o[1] - c[1]) < 0.5).length
  if (crowd) at = [c[0] + 0.55 * crowd, c[1] - 0.55 * crowd]
  const cl: V2 = [Math.min(5.3, Math.max(-2.1, at[0])), Math.min(3.3, Math.max(-2.1, at[1]))]
  const arrow = at[1] > cl[1] ? '↑' : at[1] < cl[1] ? '↓' : at[0] > cl[0] ? '→' : at[0] < cl[0] ? '←' : ''
  return { at: cl, out: arrow !== '', arrow }
}

function Container({ ps, tone = 'live', label, labelAt }: { ps: V2[]; tone?: 'live' | 'ghost' | 'trail' | 'bad' | 'option' | 'good'; label?: string; labelAt?: { at: V2; out: boolean; arrow: string } }) {
  const style = {
    live: { fill: '#ea580c', stroke: '#7c2d12', op: 1, dash: undefined },
    trail: { fill: '#ea580c', stroke: '#7c2d12', op: 0.18, dash: undefined },
    ghost: { fill: 'rgba(250,204,21,0.12)', stroke: '#facc15', op: 1, dash: '7 5' },
    good: { fill: 'rgba(34,197,94,0.1)', stroke: '#4ade80', op: 1, dash: '7 5' },
    bad: { fill: '#dc2626', stroke: '#450a0a', op: 1, dash: undefined },
    option: { fill: 'rgba(56,189,248,0.12)', stroke: '#38bdf8', op: 1, dash: '5 4' },
  }[tone]
  const c = labelAt?.at ?? centroid(ps)
  // las "chapas" del contenedor: líneas paralelas al lado corto
  const ribs = tone === 'live' || tone === 'bad' ? [0.2, 0.4, 0.6, 0.8].map((t) => [lerp2(ps[0], ps[1], t), lerp2(ps[3], ps[2], t)]) : []
  return (
    <g opacity={style.op} className={tone === 'bad' ? 'pg-shake' : undefined} style={tone === 'bad' ? { transformBox: 'fill-box', transformOrigin: 'center' } : undefined}>
      <polygon points={pts(ps)} fill={style.fill} stroke={style.stroke} strokeWidth={2} strokeDasharray={style.dash} strokeLinejoin="round" />
      {ribs.map(([a, b], i) => (
        <line key={i} x1={sx(a[0])} y1={sy(a[1])} x2={sx(b[0])} y2={sy(b[1])} stroke={style.stroke} strokeOpacity={0.45} strokeWidth={1.5} />
      ))}
      {label && (
        <text x={sx(c[0])} y={sy(c[1]) + 6} textAnchor="middle" fontSize={18} fontWeight={700} fill="#e0f2fe" paintOrder="stroke" stroke="#0c4a6e" strokeWidth={4}>
          {labelAt?.out ? `${label} ${labelAt.arrow}` : label}
        </text>
      )}
    </g>
  )
}
const lerp2 = (a: V2, b: V2, t: number): V2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]

type Phase = 'edit' | 'predict' | 'run' | 'done'

function Grua({ li, api }: { li: number; api: GameApi }) {
  const level = META.levels[li]
  const lv = CRANES[li]
  const n = lv.slots
  const [slots, setSlots] = useState<(string | null)[]>(Array(n).fill(null))
  const [phase, setPhase] = useState<Phase>('edit')
  const [ran, setRan] = useState<(string | null)[] | null>(null)
  const [stage, setStage] = useState(0)
  const [asked, setAsked] = useState(false)
  const [options, setOptions] = useState<Aff[]>([])
  const [guess, setGuess] = useState<number | null>(null)
  const anim = useAnimator(api.reduced, 0.2)
  const full = slots.every(Boolean)

  const cards = lv.cards.map((c) => ({ id: c.id, name: cardName(c), label: cardName(c), tone: CARD_TONE[c.kind] }))
  const cur = ran ? compose(lv.cards, ran, stage) : compose(lv.cards, [], 0)
  const box = boxAt(lv, cur)
  const hookNow = apply(cur, lv.hook)
  const won = phase === 'done' && ran != null && level.check({ slots: ran })
  const trap = phase === 'done' ? api.trap : null

  // el camino del centro del contenedor (muestra los arcos de R alrededor del origen)
  const path = useMemo(() => {
    if (!ran) return []
    const out: V2[] = []
    for (let t = 0; t <= stage + 1e-9; t += 0.04) out.push(centroid(boxAt(lv, compose(lv.cards, ran, t))))
    out.push(centroid(boxAt(lv, compose(lv.cards, ran, stage))))
    return out
  }, [ran, stage, lv])
  const goodPath = useMemo(() => {
    if (!trap) return []
    const sol = (level.solution as { slots: string[] }).slots
    return Array.from({ length: Math.round(n / 0.04) + 1 }, (_, i) => centroid(boxAt(lv, compose(lv.cards, sol, i * 0.04))))
  }, [trap, level, lv, n])
  // el radio del arco: dónde estaba el gancho cuando actuó la rotación
  const pivot = trap && ran ? hookBeforeR({ slots: ran }, lv.cards, lv.hook) : null
  const radius = pivot ? Math.hypot(pivot[0], pivot[1]) : 0

  const run = async (s: (string | null)[]) => {
    api.attempt()
    setRan(s)
    setPhase('run')
    setStage(0)
    for (let k = 0; k < n; k++) {
      api.sfx.play('whoosh', { rate: 0.8 + k * 0.15, volume: 0.6 })
      if (!(await anim.run(0.95, (p) => setStage(k + easeInOut(p))))) return
      api.sfx.play('clink', { rate: 0.9 + k * 0.1 })
    }
    setPhase('done')
    if (level.check({ slots: s })) {
      api.sfx.play('thunk')
      setTimeout(() => api.sfx.play('chime'), 180)
      setTimeout(() => api.win(), 650)
    } else {
      api.sfx.play('crash')
      api.fail(detectTrap(level.traps, { slots: s })?.id ?? null)
    }
  }
  const press = () => {
    api.dismissTrap()
    if (!asked) {
      setAsked(true)
      setOptions(predictOptions(lv, { slots }, level.solution))
      setPhase('predict')
    } else void run(slots)
  }
  const pick = (id: string) => {
    const i = Number(id)
    setGuess(i)
    const ok = sameAff(options[i], compose(lv.cards, slots))
    api.predicted(ok)
    api.sfx.play(ok ? 'ping' : 'tick')
    void run(slots)
  }
  const edit = (v: (string | null)[]) => {
    setSlots(v)
    if (phase === 'done') {
      setPhase('edit')
      setRan(null)
      setStage(0)
      setGuess(null)
    }
    api.dismissTrap()
  }
  const optCenters = options.map((M) => centroid(boxAt(lv, M)))
  const applying = phase === 'run' ? Math.min(n - 1, Math.floor(stage)) : -1

  return (
    <div className="grid gap-4 p-4 lg:grid-cols-[1fr_340px] sm:p-5">
      <div className="overflow-hidden rounded-xl ring-1 ring-zinc-800">
        <svg viewBox="0 0 640 480" className="block h-auto w-full" role="img" aria-label="El puerto con la grúa en el origen">
          <defs>
            <pattern id="grua-water" width="40" height="40" patternUnits="userSpaceOnUse">
              <rect width="40" height="40" fill="#0e4d64" />
              <path d="M4 20q8 -5 16 0t16 0" fill="none" stroke="#67e8f9" strokeOpacity={0.12} strokeWidth={2} />
            </pattern>
          </defs>
          <rect width={640} height={480} fill="url(#grua-water)" />
          {/* el muelle */}
          <polygon points={pts([[-2.4, -2.4], [0.9, -2.4], [0.9, 3.6], [-2.4, 3.6]])} fill="#57534e" />
          <polygon points={pts([[0.8, -2.4], [0.9, -2.4], [0.9, 3.6], [0.8, 3.6]])} fill="#facc15" opacity={0.7} />
          {/* el barco */}
          <path d={`M${sx(1.45)} ${sy(-1.9)} L${sx(4.9)} ${sy(-1.9)} Q${sx(5.5)} ${sy(0.6)} ${sx(4.9)} ${sy(3.2)} L${sx(1.45)} ${sy(3.2)} Z`} fill="#1e3a5f" stroke="#93c5fd" strokeOpacity={0.4} strokeWidth={3} />
          <text x={sx(4.2)} y={sy(-1.6)} fontSize={13} fill="#bfdbfe" opacity={0.7}>
            el barco
          </text>
          {/* ejes, suaves */}
          <line x1={sx(-2.4)} x2={sx(5.6)} y1={sy(0)} y2={sy(0)} stroke="white" strokeOpacity={0.12} />
          <line x1={sx(0)} x2={sx(0)} y1={sy(-2.4)} y2={sy(3.6)} stroke="white" strokeOpacity={0.12} />
          {lv.obstacles.map((o) => (
            <g key={o.name}>
              {Array.from({ length: Math.max(1, Math.round((o.r[3] - o.r[1]) / 0.5)) }, (_, k) => {
                const h = (o.r[3] - o.r[1]) / Math.max(1, Math.round((o.r[3] - o.r[1]) / 0.5))
                return <rect key={k} x={sx(o.r[0])} y={sy(o.r[1] + (k + 1) * h)} width={(o.r[2] - o.r[0]) * K} height={h * K - 2} fill={['#0f766e', '#7c3aed', '#be123c', '#a16207'][k % 4]} stroke="#18181b" strokeWidth={1.5} rx={2} />
              })}
              <text x={sx((o.r[0] + o.r[2]) / 2)} y={sy(o.r[1]) + 16} textAnchor="middle" fontSize={12} fill="#e7e5e4">
                {o.name}
              </text>
            </g>
          ))}
          {/* el lugar marcado */}
          <Container ps={boxAt(lv, lv.target)} tone="ghost" />
          {/* el orden correcto (fantasma) */}
          {goodPath.length > 0 && (
            <g className="pg-blink">
              <polyline points={pts(goodPath)} fill="none" stroke="#4ade80" strokeWidth={2.5} strokeDasharray="6 6" />
              <text x={sx(goodPath[goodPath.length - 1][0])} y={sy(goodPath[goodPath.length - 1][1]) - 40} textAnchor="middle" fontSize={13} fontWeight={600} fill="#4ade80" paintOrder="stroke" stroke="#052e16" strokeWidth={3}>
                el orden correcto
              </text>
            </g>
          )}
          {/* el radio del arco equivocado */}
          {pivot && radius > 0.05 && (
            <g>
              <line x1={sx(0)} y1={sy(0)} x2={sx(pivot[0])} y2={sy(pivot[1])} stroke="#ff2bd6" strokeWidth={2} strokeDasharray="4 4" />
              <circle cx={sx(0)} cy={sy(0)} r={radius * K} fill="none" stroke="#ff2bd6" strokeOpacity={0.35} strokeWidth={1.5} />
              <text x={sx(pivot[0] / 2)} y={sy(pivot[1] / 2) - 8} textAnchor="middle" fontSize={13} fontWeight={600} fill="#ff2bd6" paintOrder="stroke" stroke="#1c1917" strokeWidth={3}>
                radio {fmt(radius, 1)}
              </text>
            </g>
          )}
          {/* predicción: las opciones */}
          {phase === 'predict' && options.map((M, i) => <Container key={i} ps={boxAt(lv, M)} tone="option" label={LETTERS[i]} labelAt={optionLabel(centroid(boxAt(lv, M)), i, optCenters)} />)}
          {guess != null && phase !== 'predict' && phase !== 'edit' && options[guess] && <Container ps={boxAt(lv, options[guess])} tone="option" label={LETTERS[guess]} labelAt={optionLabel(centroid(boxAt(lv, options[guess])), guess, optCenters)} />}
          {/* el recorrido */}
          {ran && [...Array(Math.floor(stage)).keys()].map((j) => <Container key={j} ps={boxAt(lv, compose(lv.cards, ran, j))} tone="trail" />)}
          {path.length > 1 && <polyline points={pts(path)} fill="none" stroke="#fde68a" strokeWidth={2} strokeDasharray="3 5" opacity={0.85} />}
          {/* la grúa: base en el origen y pluma hasta el gancho */}
          <circle cx={sx(0)} cy={sy(0)} r={22} fill="#facc15" stroke="#18181b" strokeWidth={3} />
          <line x1={sx(0)} y1={sy(0)} x2={sx(hookNow[0])} y2={sy(hookNow[1])} stroke="#facc15" strokeWidth={7} strokeLinecap="round" opacity={0.9} />
          <line x1={sx(0)} y1={sy(0)} x2={sx(hookNow[0])} y2={sy(hookNow[1])} stroke="#713f12" strokeWidth={2} strokeDasharray="2 6" />
          <Container ps={box} tone={phase === 'done' && !won ? 'bad' : 'live'} />
          <circle cx={sx(hookNow[0])} cy={sy(hookNow[1])} r={5} fill="#18181b" stroke="#facc15" strokeWidth={2} />
          {/* si terminó fuera del mapa, una marca en el borde */}
          {phase === 'done' && !won && (() => {
            const off = optionLabel(centroid(box), 0, [])
            return off.out ? (
              <text x={sx(off.at[0])} y={sy(off.at[1]) + 5} textAnchor="middle" fontSize={14} fontWeight={700} fill="#ff2bd6" paintOrder="stroke" stroke="#1c1917" strokeWidth={4} className="pg-blink">
                {off.arrow} fuera del mapa
              </text>
            ) : null
          })()}
          <circle cx={sx(0)} cy={sy(0)} r={6} fill="#facc15" stroke="#18181b" strokeWidth={2.5} />
          <text x={sx(0) - 26} y={sy(0) + 38} fontSize={12} fill="#fef3c7">
            el origen
          </text>
        </svg>
      </div>

      <div className="space-y-3">
        <div className="font-mono text-[13px] text-zinc-500">M · p = {Array.from({ length: n }, (_, i) => `[${n - i}]`).join(' · ')} · p</div>
        <CardSlots
          cards={cards}
          value={slots}
          onChange={edit}
          onPlace={() => api.sfx.play('tick')}
          locked={!api.playing || phase === 'run' || phase === 'predict'}
          slotLabel={(i) => `se aplica ${n - i}º`}
          flash={applying >= 0 ? n - 1 - applying : null}
          hand="Cartas"
          slotClass="min-w-[88px] flex-1"
        />
        {phase === 'predict' ? (
          <PredictPrompt question={Q} options={options.map((_, i) => ({ id: String(i), label: LETTERS[i] }))} onPick={pick} />
        ) : (
          <Pill tone="dark" disabled={!full || !api.playing || phase === 'run'} onClick={press}>
            Operar grúa
          </Pill>
        )}
        {phase === 'done' && guess != null && options[guess] && ran && (
          <p className={cn('text-[12.5px]', sameAff(options[guess], compose(lv.cards, ran)) ? 'text-green-700' : 'text-zinc-600')}>
            Predijiste {LETTERS[guess]}. {sameAff(options[guess], compose(lv.cards, ran)) ? '¡Justo ahí!' : 'Terminó en otro lado: mirá el camino punteado.'}
          </p>
        )}
      </div>
    </div>
  )
}
