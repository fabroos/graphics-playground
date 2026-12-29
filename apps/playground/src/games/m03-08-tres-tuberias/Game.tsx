'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { cn } from '@/lib/cn'
import { C } from '@/components/viz/colors'
import type { GameProps } from '../kit/GameShell'
import { Pill } from '../kit/GameShell'
import { PredictPrompt, RouteBins } from '../kit/gizmos'
import { TriCanvas, css } from '../kit/TriCanvas'
import { useAnimator } from '../kit/motion'
import { detectTrap } from '../kit/types'
import {
  CORNER_NAMES,
  DECK,
  MAX_ERRORS,
  META,
  PALETTE,
  PIPES,
  PREDICT_W,
  PROBES,
  STRIP_START,
  STRIP_T,
  STRIP_TARGET,
  STRIP_V,
  TARGET_CORNERS,
  TRI,
  fallTime,
  probeAt,
  probeColor,
  probesMatch,
  rgbOf,
  routingErrors,
  type FlatInput,
  type PaintInput,
  type Pipe,
  type Routing,
} from './logic'

const PIPE_COLOR: Record<Pipe, string> = { attribute: C.a, uniform: C.b, varying: C.r }

export default function TresTuberias({ level, api }: GameProps) {
  if (level === 0) return <Clasificar api={api} />
  if (level === 1) return <TresGotas api={api} />
  return <SinMezclar api={api} />
}

/* ======================= Nivel 1 ======================= */

/** Esquema: JavaScript → tuberías → vertex shader → mezcla → fragment shader. */
const PATHS: Record<Pipe, number[][][]> = {
  attribute: [[[128, 44], [128, 76], [72, 76], [72, 112]]],
  uniform: [[[152, 44], [152, 86], [96, 86], [96, 112]], [[172, 44], [172, 86], [242, 86], [242, 112]]],
  varying: [[[122, 130], [138, 130]], [[186, 130], [202, 130]]],
}
const along = (pts: number[][], t: number) => {
  const seg = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]))
  let d = t * seg.reduce((a, b) => a + b, 0)
  for (let i = 0; i < seg.length; i++) {
    if (d <= seg[i]) return [pts[i][0] + ((pts[i + 1][0] - pts[i][0]) * d) / seg[i], pts[i][1] + ((pts[i + 1][1] - pts[i][1]) * d) / seg[i]]
    d -= seg[i]
  }
  return pts[pts.length - 1]
}

const BASE_COLS = [rgbOf(0), rgbOf(4), rgbOf(2)]
const PREVIEW_TRI: Array<[number, number]> = [[-1, -0.8], [1, -0.8], [0, 0.85]]

function Schematic({ flow, trap }: { flow: { pipe: Pipe; t: number } | null; trap: string | null }) {
  const box = (x: number, y: number, w: number, label: string, tone = '#18181b', bad = false) => (
    <g>
      <rect x={x} y={y} width={w} height={30} rx={8} fill={bad ? '#fee2e2' : 'white'} stroke={bad ? '#f87171' : '#d4d4d8'} strokeWidth={1.5} />
      <text x={x + w / 2} y={y + 19.5} textAnchor="middle" fontSize={11.5} fontWeight={600} fill={tone} className="font-mono">
        {label}
      </text>
    </g>
  )
  const line = (pipe: Pipe) =>
    PATHS[pipe].map((pts, i) => (
      <polyline key={`${pipe}${i}`} points={pts.map((p) => p.join(',')).join(' ')} fill="none" stroke={PIPE_COLOR[pipe]} strokeWidth={flow?.pipe === pipe ? 7 : 5} strokeOpacity={flow?.pipe === pipe ? 0.9 : 0.35} strokeLinecap="round" strokeLinejoin="round" style={{ transition: 'stroke-width 150ms' }} />
    ))
  return (
    <svg viewBox="0 0 300 160" className="w-full" aria-hidden>
      {line('attribute')}
      {line('uniform')}
      {line('varying')}
      {box(100, 14, 100, 'JavaScript', '#18181b', trap === 'js-as-varying')}
      {box(22, 114, 100, 'vertex shader')}
      {box(138, 114, 48, 'GPU', C.r)}
      <text x={162} y={158} textAnchor="middle" fontSize={10} fill="#71717a" className="font-mono">
        mezcla
      </text>
      {box(202, 114, 92, 'fragment', '#18181b', trap === 'varying-as-input')}
      {flow &&
        PATHS[flow.pipe].map((pts, i) => {
          const [x, y] = along(pts, flow.t)
          return <circle key={i} cx={x} cy={y} r={6} fill={PIPE_COLOR[flow.pipe]} stroke="white" strokeWidth={2} />
        })}
      {trap === 'js-as-varying' && (
        <g>
          <line x1={150} y1={46} x2={160} y2={112} stroke="#f87171" strokeWidth={2} strokeDasharray="4 3" />
          <text x={162} y={80} fontSize={18} fill="#ef4444" fontWeight={700}>
            ✗
          </text>
        </g>
      )}
      {trap === 'varying-as-input' && (
        <g>
          <line x1={122} y1={124} x2={200} y2={124} stroke="#f87171" strokeWidth={2} strokeDasharray="4 3" />
          <text x={248} y={108} fontSize={18} fill="#ef4444" fontWeight={700} textAnchor="middle">
            ✗
          </text>
        </g>
      )}
    </svg>
  )
}

function Preview({ trap }: { trap: string | null }) {
  // fantasmas: un valor global mandado por attribute (solo una esquina cambia) o un color por vértice mandado por uniform (todo de un color)
  let cols: ReadonlyArray<readonly number[]> = BASE_COLS
  let label = 'bien ruteado'
  if (trap === 'uniform-as-attribute') {
    cols = BASE_COLS.map((c, i) => (i === 0 ? c : c.map((v) => v * 0.35)))
    label = 'brillo por attribute: solo cambió A'
  } else if (trap === 'attribute-as-uniform') {
    cols = [BASE_COLS[0], BASE_COLS[0], BASE_COLS[0]]
    label = 'color por uniform: uno para todos'
  }
  return (
    <figure className={cn('mx-auto w-[150px]', trap && (trap === 'uniform-as-attribute' || trap === 'attribute-as-uniform') && 'rounded-lg outline-2 outline-dashed outline-rose-400')}>
      <TriCanvas tris={[{ p: PREVIEW_TRI, c: cols }]} view={{ x: [-1.1, 1.1], y: [-0.95, 0.95] }} res={[66, 57]} background={[1, 1, 1]} ariaLabel="Triángulo resultante" />
      <figcaption className={cn('mt-1 text-center font-mono text-[10.5px]', trap ? 'text-rose-600' : 'text-zinc-400')}>{label}</figcaption>
    </figure>
  )
}

function Clasificar({ api }: { api: GameProps['api'] }) {
  const [idx, setIdx] = useState(0)
  const [routing, setRouting] = useState<Routing>([])
  const [y, setY] = useState(0)
  const [combo, setCombo] = useState(0)
  const [points, setPoints] = useState(0)
  const [flash, setFlash] = useState<{ bin: string; ok: boolean } | null>(null)
  const [flow, setFlow] = useState<{ pipe: Pipe; t: number } | null>(null)
  const [reveal, setReveal] = useState<{ name: string; pipe: Pipe; ok: boolean } | null>(null)
  const [over, setOver] = useState<'lost' | null>(null)
  const anim = useAnimator(api.reduced, 0.4)
  const yRef = useRef(0)
  const paused = !api.playing || api.trap !== null || over !== null || idx >= DECK.length
  const card = DECK[idx]

  const route = useCallback(
    (pipe: Pipe | null) => {
      if (paused || !card) return
      const next: Routing = [...routing, [card.id, pipe]]
      const ok = pipe === card.pipe
      setRouting(next)
      setReveal({ name: card.name, pipe: card.pipe, ok })
      if (pipe) setFlash({ bin: pipe, ok })
      setTimeout(() => setFlash(null), 400)
      if (ok) {
        api.sfx.play('gurgle', { rate: 0.9 + Math.min(combo, 6) * 0.06 })
        setCombo((c) => c + 1)
        setPoints((p) => p + 100 * (combo + 1))
        void anim.run(0.6, (t) => setFlow({ pipe: card.pipe, t })).then(() => setFlow(null))
      } else {
        api.attempt()
        setCombo(0)
        const trap = detectTrap(META.levels[0].traps, next)
        api.fail(trap?.id ?? null)
      }
      yRef.current = 0
      setY(0)
      const errs = routingErrors(next)
      if (errs > MAX_ERRORS) {
        setOver('lost')
        return
      }
      if (idx + 1 >= DECK.length) {
        setIdx(idx + 1)
        if (META.levels[0].check(next)) setTimeout(() => api.win(), 500)
        return
      }
      setIdx(idx + 1)
    },
    [paused, card, routing, combo, idx, api, anim],
  )

  // la caída
  useEffect(() => {
    if (paused) return
    let raf = 0
    let last = performance.now()
    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      yRef.current = Math.min(1, yRef.current + dt / fallTime(idx))
      setY(yRef.current)
      if (yRef.current >= 1) return route(null)
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [paused, idx, route])

  const errs = routingErrors(routing)
  return (
    <div className="grid h-full gap-4 p-4 sm:grid-cols-[1.25fr_1fr] sm:p-5">
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between font-mono text-[12px] text-zinc-500">
          <span>
            carta {Math.min(idx + 1, DECK.length)}/{DECK.length}
          </span>
          <span className={cn('font-semibold', combo > 1 ? 'text-emerald-600' : 'text-zinc-400')}>{combo > 1 ? `combo ×${combo}` : '·'}</span>
          <span>{points} pts</span>
          <span className={errs ? 'text-rose-600' : ''}>
            errores {errs}/{MAX_ERRORS}
          </span>
        </div>
        <div className="relative h-[190px] overflow-hidden rounded-xl bg-[linear-gradient(to_bottom,#fafafa,#f4f4f5)] ring-1 ring-inset ring-zinc-200">
          {card && !over && (
            <div
              draggable
              onDragStart={(e) => e.dataTransfer.setData('text/plain', card.id)}
              aria-live="polite"
              className="absolute left-1/2 w-[86%] max-w-[340px] -translate-x-1/2 cursor-grab rounded-xl bg-white px-4 py-3 text-center text-[14.5px] font-medium leading-snug text-zinc-900 shadow-[0_10px_24px_-12px_rgba(0,0,0,0.35)] ring-1 ring-zinc-200"
              style={{ top: api.reduced ? 56 : `${8 + y * 120}px` }}
            >
              {card.text}
              <div className="mt-2 h-1 overflow-hidden rounded-full bg-zinc-100">
                <div className={cn('h-full rounded-full', y > 0.75 ? 'bg-rose-500' : 'bg-amber-400')} style={{ width: `${(1 - y) * 100}%` }} />
              </div>
            </div>
          )}
          {over && (
            <div className="absolute inset-0 grid place-items-center p-4 text-center">
              <div>
                <p className="text-[15px] font-semibold text-zinc-900">Más de {MAX_ERRORS} errores.</p>
                <p className="mt-1 text-[13px] text-zinc-600">Repasá las tarjetas rojas y volvé a intentarlo.</p>
              </div>
            </div>
          )}
          {idx >= DECK.length && !over && <div className="absolute inset-0 grid place-items-center text-[15px] font-semibold text-emerald-700">¡Todas ruteadas!</div>}
          <div className="absolute inset-x-0 bottom-0 h-1 bg-rose-300/60" />
        </div>
        <RouteBins bins={PIPES.map((p) => ({ id: p.id, label: p.label, sub: p.sub, color: PIPE_COLOR[p.id] }))} onRoute={(b) => route(b as Pipe)} disabled={paused} flash={flash} />
        <p className="text-[11.5px] text-zinc-500">Clic, arrastrar o teclas 1 · 2 · 3. Si llega al piso, cuenta como error.</p>
      </div>
      <div className="flex flex-col items-center gap-2">
        <Schematic flow={flow} trap={api.trap?.id ?? null} />
        <Preview trap={api.trap?.id ?? null} />
        {reveal && (
          <div key={routing.length} className={cn('pg-pop rounded-lg px-3 py-1.5 font-mono text-[12px]', reveal.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800')}>
            {reveal.ok ? '✓' : '✗'} era <b style={{ color: PIPE_COLOR[reveal.pipe] }}>{reveal.pipe}</b> · en el shader: {reveal.name}
          </div>
        )}
        <ol className="flex flex-wrap justify-center gap-1" aria-label="Historial">
          {routing.map(([id, p], i) => {
            const c = DECK.find((d) => d.id === id)!
            return <li key={i} title={c.text} className={cn('h-2.5 w-2.5 rounded-full', c.pipe === p ? 'bg-emerald-500' : 'bg-rose-500')} />
          })}
        </ol>
      </div>
    </div>
  )
}

/* ======================= Nivel 2 ======================= */

const VIEW2 = { x: [-1.25, 1.25] as [number, number], y: [-0.95, 1.08] as [number, number] }
const W2 = 520, H2 = 422
const sx2 = (x: number) => ((x - VIEW2.x[0]) / (VIEW2.x[1] - VIEW2.x[0])) * W2
const sy2 = (y: number) => ((VIEW2.y[1] - y) / (VIEW2.y[1] - VIEW2.y[0])) * H2
const frac = (w: number) => (Math.abs(w - 0.5) < 1e-6 ? '½' : Math.abs(w - 1 / 3) < 1e-6 ? '⅓' : w === 0 ? '0' : String(w))

function TresGotas({ api }: { api: GameProps['api'] }) {
  const [input, setInput] = useState<PaintInput>({ corners: [3, 3, 3], predict: null })
  const [sel, setSel] = useState(0)
  const [tested, setTested] = useState<[number, number, number] | null>(null)
  const anim = useAnimator(api.reduced)
  const [reveal, setReveal] = useState(1)
  const level = META.levels[1]
  const predicted = input.predict !== null
  const trapId = api.trap?.id ?? null

  const pick = (id: string) => {
    const p = id as PaintInput['predict']
    setInput((s) => ({ ...s, predict: p }))
    const ok = p === 'w0'
    api.predicted(ok)
    if (ok) api.sfx.play('chime')
    else api.fail(detectTrap(level.traps, { ...input, predict: p })?.id ?? null)
  }
  const selRef = useRef(sel)
  selRef.current = sel
  const paint = (k: number) => {
    if (!predicted || !api.playing) return
    setInput((s) => {
      const c = s.corners.slice() as [number, number, number]
      c[selRef.current] = k
      return { ...s, corners: c }
    })
    api.sfx.play('pop')
  }
  const test = async () => {
    api.attempt()
    setTested(input.corners)
    setReveal(0)
    api.sfx.play('whoosh')
    await anim.run(0.7, setReveal)
    const ok = level.check(input)
    if (ok) {
      api.sfx.play('chime')
      setTimeout(() => api.win(), 450)
    } else api.fail(null)
  }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!predicted || !api.playing) return
      const n = Number(e.key)
      if (n >= 1 && n <= PALETTE.length) paint(n - 1)
      else if (e.key.toLowerCase() === 'a') setSel((selRef.current = 0))
      else if (e.key.toLowerCase() === 'b') setSel((selRef.current = 1))
      else if (e.key.toLowerCase() === 'c') setSel((selRef.current = 2))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
  const matches = tested ? probesMatch(tested) : null
  const stale = tested && tested.join() !== input.corners.join()
  return (
    <div className="grid gap-4 p-4 sm:grid-cols-[1.4fr_1fr] sm:p-5">
      <div className="relative">
        <div className="relative overflow-hidden rounded-xl bg-zinc-50 ring-1 ring-inset ring-zinc-200">
          {tested && (
            <div className={cn('absolute inset-0 transition-opacity', stale && 'opacity-25')} style={{ clipPath: `inset(0 ${(1 - reveal) * 100}% 0 0)` }}>
              <TriCanvas tris={[{ p: TRI, c: tested.map(rgbOf) }]} view={VIEW2} res={[130, 100]} background={[0.98, 0.98, 0.98]} ariaLabel="Tu triángulo" />
            </div>
          )}
          <svg viewBox={`0 0 ${W2} ${H2}`} className="relative block w-full" role="group" aria-label="Triángulo con sondas">
            <polygon points={TRI.map(([x, y]) => `${sx2(x)},${sy2(y)}`).join(' ')} fill="none" stroke="#18181b" strokeOpacity={0.35} strokeDasharray="5 5" strokeWidth={1.5} />
            {PROBES.map((p, i) => {
              const [x, y] = probeAt(p.w)
              const X = sx2(x), Y = sy2(y)
              const target = probeColor(TARGET_CORNERS, p.w)
              const mine = tested ? probeColor(tested, p.w) : null
              return (
                <g key={p.id}>
                  <circle cx={X} cy={Y} r={4} fill="#18181b" />
                  <g transform={`translate(${X + (i === 0 ? -18 : 12)}, ${Y + (i === 0 ? 12 : -13)})`}>
                    <rect width={36} height={26} rx={6} fill={css(target)} stroke="#18181b" strokeOpacity={0.25} />
                    {mine && <rect x={18} width={18} height={26} rx={0} fill={css(mine)} stroke="#18181b" strokeOpacity={0.25} />}
                    {matches && !stale && (
                      <text x={18} y={44} textAnchor="middle" fontSize={14} fontWeight={700} fill={matches[i] ? '#059669' : '#e11d48'}>
                        {matches[i] ? '✓' : '✗'}
                      </text>
                    )}
                    <text x={i === 0 ? 46 : 18} y={i === 0 ? 17 : -7} textAnchor={i === 0 ? 'start' : 'middle'} fontSize={12} fill="#3f3f46" className="font-mono">
                      {predicted ? `${frac(p.w[0])}A ${frac(p.w[1])}B ${frac(p.w[2])}C` : p.label}
                    </text>
                  </g>
                </g>
              )
            })}
            {(trapId === 'avg-three' || trapId === 'half-c') && (
              <AvgGhost from={probeAt(PROBES[0].w)} w={trapId === 'avg-three' ? [1 / 3, 1 / 3, 1 / 3] : [0.25, 0.25, 0.5]} />
            )}
            {TRI.map(([x, y], k) => (
              <g key={k} onClick={() => predicted && setSel(k)} className={predicted ? 'cursor-pointer' : ''}>
                <circle cx={sx2(x)} cy={sy2(y)} r={20} fill={css(rgbOf(input.corners[k]))} stroke={sel === k && predicted ? '#f59e0b' : '#18181b'} strokeWidth={sel === k && predicted ? 4 : 1.5} />
                <text x={sx2(x)} y={sy2(y) + (k === 2 ? -30 : 38)} textAnchor="middle" fontSize={14} fontWeight={700} fill="#18181b" className="font-mono">
                  {CORNER_NAMES[k]}
                </text>
              </g>
            ))}
          </svg>
        </div>
      </div>
      <div className="space-y-3">
        {!predicted && api.playing && <PredictPrompt question={level.text![0]} options={PREDICT_W} onPick={pick} />}
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-zinc-400">Esquina elegida</div>
          <div className="mt-1.5 flex gap-1.5" role="radiogroup" aria-label="Esquina">
            {CORNER_NAMES.map((n, k) => (
              <button key={n} type="button" role="radio" aria-checked={sel === k} disabled={!predicted} onClick={() => setSel(k)} className={cn('h-9 w-12 rounded-lg font-mono text-[14px] font-semibold ring-1', sel === k ? 'bg-zinc-900 text-white ring-zinc-900' : 'bg-white text-zinc-700 ring-zinc-200')}>
                {n}
              </button>
            ))}
          </div>
        </div>
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-zinc-400">Gota de color (attribute de {CORNER_NAMES[sel]})</div>
          <div className="mt-1.5 grid grid-cols-3 gap-1.5">
            {PALETTE.map((c, k) => (
              <button key={c.id} type="button" disabled={!predicted || !api.playing} onClick={() => paint(k)} className="flex items-center gap-2 rounded-lg bg-white px-2 py-1.5 text-[12.5px] text-zinc-700 ring-1 ring-zinc-200 hover:ring-zinc-400 disabled:opacity-40">
                <span className="h-4 w-4 shrink-0 rounded ring-1 ring-black/15" style={{ background: css(c.rgb) }} />
                {c.name}
                <span className="ml-auto font-mono text-[10px] text-zinc-400">{k + 1}</span>
              </button>
            ))}
          </div>
        </div>
        <Pill tone="dark" disabled={!predicted || !api.playing} onClick={test}>
          Probar colores
        </Pill>
        <p className="text-[11.5px] leading-snug text-zinc-500">Cada sonda: izquierda el objetivo, derecha lo tuyo. Teclas A · B · C eligen esquina, 1–6 pintan.</p>
      </div>
    </div>
  )
}


/** Fantasma de la trampa de N2: los pesos que pensabas contra los de verdad, en la mitad de AB. */
function AvgGhost({ from, w }: { from: [number, number]; w: number[] }) {
  const rows = [
    { t: 'lo que pensabas', w, c: '#e11d48' },
    { t: 'lo que es (mitad de AB)', w: PROBES[0].w as number[], c: '#059669' },
  ]
  return (
    <g>
      <polyline points={`${sx2(from[0])},${sy2(from[1])} ${sx2(from[0])},${300} 120,300 120,122`} fill="none" stroke="#f43f5e" strokeWidth={1.25} strokeDasharray="4 4" />
      <g className="pg-pop">
        <rect x={6} y={6} width={212} height={118} rx={10} fill="white" stroke="#f43f5e" strokeWidth={1.5} strokeDasharray="5 4" />
        {rows.map((row, r) => (
          <g key={r} transform={`translate(16, ${20 + r * 52})`}>
            <text x={0} y={0} fontSize={11.5} fontWeight={600} fill={row.c} className="font-mono">
              {row.t}
            </text>
            {row.w.map((wk, k) => (
              <g key={k} transform={`translate(${k * 46}, 9)`}>
                <rect width={40} height={7} rx={3.5} fill="#f4f4f5" />
                <rect width={40 * wk} height={7} rx={3.5} fill={row.c} />
                <text x={0} y={21} fontSize={10.5} fill="#52525b" className="font-mono">
                  {CORNER_NAMES[k]} {frac(wk)}
                </text>
              </g>
            ))}
            <rect x={146} y={4} width={46} height={26} rx={6} fill={css(probeColor(TARGET_CORNERS, row.w))} stroke={row.c} strokeWidth={2} />
          </g>
        ))}
      </g>
    </g>
  )
}

/* ======================= Nivel 3 ======================= */

const VIEW3 = { x: [-1.5, 1.5] as [number, number], y: [-0.85, 0.85] as [number, number] }
const W3 = 600, H3 = 340
/** El editor de vértices: más bajo que las imágenes (mismo ancho, menos alto). */
const VE = { x: [-1.55, 1.55] as [number, number], y: [-0.95, 0.95] as [number, number] }
const WE = 600, HE = 230
const sxe = (x: number) => ((x - VE.x[0]) / (VE.x[1] - VE.x[0])) * WE
const sye = (y: number) => ((VE.y[1] - y) / (VE.y[1] - VE.y[0])) * HE
const sx3 = (x: number) => ((x - VIEW3.x[0]) / (VIEW3.x[1] - VIEW3.x[0])) * W3
const sy3 = (y: number) => ((VIEW3.y[1] - y) / (VIEW3.y[1] - VIEW3.y[0])) * H3
const stripTris = (s: FlatInput, mode: 'gl' | 'first' = 'gl') =>
  STRIP_T.map((t) => {
    const c = t.map((v) => rgbOf(s.colors[v]))
    return { p: t.map((v) => STRIP_V[v]), c: mode === 'first' ? [c[0], c[0], c[0]] : c, flat: s.flat }
  })
const TARGET_TRIS = STRIP_T.map((t, i) => ({ p: t.map((v) => STRIP_V[v]), c: [rgbOf(STRIP_TARGET[i]), rgbOf(STRIP_TARGET[i]), rgbOf(STRIP_TARGET[i])] }))

function SinMezclar({ api }: { api: GameProps['api'] }) {
  const [s, setS] = useState<FlatInput>({ flat: false, colors: STRIP_START.slice() })
  const [sel, setSel] = useState<number | null>(null)
  const [drawn, setDrawn] = useState<FlatInput | null>(null)
  const level = META.levels[2]
  const trapId = api.trap?.id ?? null
  const paint = (k: number) => {
    if (sel === null || !api.playing) return
    setS((x) => ({ ...x, colors: x.colors.map((c, i) => (i === sel ? k : c)) }))
    api.sfx.play('pop')
  }
  const draw = () => {
    api.attempt()
    setDrawn(s)
    api.sfx.play('stamp')
    if (level.check(s)) {
      api.sfx.play('chime')
      setTimeout(() => api.win(), 500)
    } else api.fail(detectTrap(level.traps, s)?.id ?? null)
  }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const n = Number(e.key)
      if (n >= 1 && n <= PALETTE.length) paint(n - 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
  const stale = drawn && JSON.stringify(drawn) !== JSON.stringify(s)
  return (
    <div className="space-y-3 p-4 sm:p-5">
      <div className="grid gap-3 sm:grid-cols-2">
        <figure>
          <figcaption className="mb-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-zinc-400">Objetivo</figcaption>
          <div className="overflow-hidden rounded-xl ring-1 ring-zinc-200">
            <TriCanvas tris={TARGET_TRIS} view={VIEW3} res={[150, 85]} ariaLabel="Tira objetivo: rojo, amarillo, azul y verde" />
          </div>
        </figure>
        <figure>
          <figcaption className="mb-1 flex justify-between text-[11px] font-semibold uppercase tracking-[0.08em] text-zinc-400">
            <span>Lo que dibujó la GPU</span>
            {stale && <span className="normal-case tracking-normal text-zinc-400">cambiaste algo: dibujá de nuevo</span>}
          </figcaption>
          <div className={cn('relative overflow-hidden rounded-xl ring-1 ring-zinc-200', stale && 'opacity-40')}>
            {drawn ? <TriCanvas tris={stripTris(drawn)} view={VIEW3} res={[150, 85]} ariaLabel="Tu tira" /> : <div className="grid aspect-[150/85] place-items-center bg-zinc-50 text-[12.5px] text-zinc-400">todavía no dibujaste</div>}
            {trapId === 'first-vertex' && drawn && (
              <div className="pg-pop absolute right-1.5 top-1.5 w-[42%] rounded-md bg-white p-1 outline-2 outline-dashed outline-rose-400">
                <TriCanvas tris={stripTris(drawn, 'first')} view={VIEW3} res={[150, 85]} ariaLabel="Lo que esperabas" />
                <div className="mt-0.5 text-center font-mono text-[9.5px] text-rose-600">si mandara el primero</div>
              </div>
            )}
          </div>
        </figure>
      </div>
      <div className="relative overflow-hidden rounded-xl bg-zinc-50 ring-1 ring-inset ring-zinc-200">
        <svg viewBox={`0 0 ${WE} ${HE}`} className="block w-full" role="group" aria-label="Vértices de la tira">
          {STRIP_T.map((t, i) => (
            <g key={i}>
              <polygon points={t.map((v) => `${sxe(STRIP_V[v][0])},${sye(STRIP_V[v][1])}`).join(' ')} fill="none" stroke="#a1a1aa" strokeWidth={1.25} />
              <text x={t.reduce((a, v) => a + sxe(STRIP_V[v][0]), 0) / 3} y={t.reduce((a, v) => a + sye(STRIP_V[v][1]), 0) / 3 + 4} textAnchor="middle" fontSize={12} fill="#71717a" className="font-mono">
                T{i + 1}
              </text>
            </g>
          ))}
          {STRIP_V.map(([x, y], v) => {
            const provoking = STRIP_T.some((t) => t[2] === v)
            return (
              <g key={v}>
                {trapId === 'first-vertex' && provoking && <circle cx={sxe(x)} cy={sye(y)} r={26} fill="none" stroke="#f43f5e" strokeWidth={2.5} strokeDasharray="5 4" className="pg-blink" />}
                <circle cx={sxe(x)} cy={sye(y)} r={16} fill={css(rgbOf(s.colors[v]))} stroke={sel === v ? '#f59e0b' : '#18181b'} strokeWidth={sel === v ? 4 : 1.5} />
                <text x={sxe(x)} y={sye(y) + (y > 0 ? -22 : 32)} textAnchor="middle" fontSize={13} fontWeight={700} fill="#18181b" className="font-mono">
                  v{v}
                </text>
              </g>
            )
          })}
        </svg>
        <div className="absolute inset-0">
          {/* zonas de clic accesibles para cada vértice */}
          {STRIP_V.map(([x, y], v) => (
            <button
              key={v}
              type="button"
              aria-label={`Vértice v${v}, color ${PALETTE[s.colors[v]].name}`}
              aria-pressed={sel === v}
              onClick={() => setSel(v)}
              className="absolute h-12 w-12 -translate-x-1/2 -translate-y-1/2 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
              style={{ left: `${(sxe(x) / WE) * 100}%`, top: `${(sye(y) / HE) * 100}%` }}
            />
          ))}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex gap-1">
          {PALETTE.map((c, k) => (
            <button key={c.id} type="button" disabled={sel === null || !api.playing} onClick={() => paint(k)} aria-label={`Pintar de ${c.name}`} className="h-8 w-8 rounded-lg ring-1 ring-black/15 transition-transform hover:scale-105 disabled:opacity-40" style={{ background: css(c.rgb) }} />
          ))}
        </div>
        <button type="button" role="switch" aria-checked={s.flat} disabled={!api.playing} onClick={() => setS((x) => ({ ...x, flat: !x.flat }))} className={cn('rounded-full px-3 py-1.5 font-mono text-[12.5px] font-semibold ring-1', s.flat ? 'bg-zinc-900 text-white ring-zinc-900' : 'bg-white text-zinc-600 ring-zinc-200')}>
          {s.flat ? 'flat out vec3 vColor;' : 'out vec3 vColor;'}
        </button>
        <Pill tone="dark" disabled={!api.playing} onClick={draw} className="ml-auto">
          Dibujar
        </Pill>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-[12px] text-zinc-600">
        <span className="text-zinc-400">índices:</span>
        {STRIP_T.map((t, i) => (
          <span key={i}>
            T{i + 1} = {t.map((v, k) => (
              <span key={k} className={cn(trapId === 'first-vertex' && k === 2 && 'rounded bg-rose-100 px-0.5 font-bold text-rose-700')}>
                v{v}
                {k < 2 ? ', ' : ''}
              </span>
            ))}
          </span>
        ))}
      </div>
    </div>
  )
}
