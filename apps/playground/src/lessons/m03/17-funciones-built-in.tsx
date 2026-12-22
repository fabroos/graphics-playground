'use client'
import { Handle, Plot2D, Polyline, Segment, Text, Dot } from '@/components/viz/plot2d'
import { DemoNote, PanelSection, Segmented, Slider, Toggle } from '@/components/viz/controls'
import { fmt } from '@/components/viz/colors'
import { ShaderCode, ShaderStage, stateDiff, targetState, type ShaderDef } from '@/components/viz/shader'
import { clamp, fract, mix3, mod, smoothstep } from '@/lib/glsl'
import { useState } from 'react'
import { defineLesson, type DemoProps } from '../types'

/** Hasta qué línea del shader se muestra el resultado. */
type Stage = 'r' | 'h' | 'rgb' | 'final'
/** probe: un punto de la rueda (en las coordenadas p del shader). rot: giro del tono, en grados. */
type S = { stage: Stage; steps: number; pow: number; rot: number; gray: boolean; probe: [number, number]; focus: string }
const initial: S = { stage: 'final', steps: 0, pow: 1, rot: 0, gray: false, probe: [0.55, 0.4], focus: '' }

const ASPECT = 1.5
/** Centro y radio de la rueda, en uv (el radio en unidades de alto). */
const CX = 0.31, R = 0.42
/** Desde dónde (en x de uv) empieza el gráfico de la derecha. */
const SPLIT = 0.62
const BG = 0.98
const STEPS = (s: S) => Math.round(s.steps)
const ROT = (s: S) => Math.round(s.rot / 15) * 15
const TAU = 6.2831853

/* ---------------- El shader ---------------- */

export const shader: ShaderDef<S> = {
  aspect: ASPECT,
  body: (s) => {
    const upTo = (st: Stage) => ['r', 'h', 'rgb', 'final'].indexOf(s.stage) >= ['r', 'h', 'rgb', 'final'].indexOf(st)
    const lines = [
      `uniform float uRot;   // giro, en vueltas
uniform float uPow;

vec3 hue2rgb(float h) {
  vec3 k = mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0);  //@mod
  return clamp(abs(k - 3.0) - 1.0, 0.0, 1.0);  //@clamp
}

void main() {
  vec2 p = vec2((vUv.x - ${CX}) * ${ASPECT.toFixed(1)}, vUv.y - 0.5) / ${R};
  float r = length(p);  //@len`,
    ]
    if (upTo('h')) {
      lines.push(`  float a = atan(p.y, p.x);  //@atan
  float h = fract(a / ${TAU} + 0.5 + uRot);  //@h`)
      if (STEPS(s) > 0) lines.push(`  h = floor(h * ${STEPS(s)}.0) / ${STEPS(s)}.0;  //@floor`)
    }
    if (upTo('rgb')) lines.push('  vec3 rgb = hue2rgb(h);  //@mod')
    if (upTo('final'))
      lines.push(`  vec3 col = mix(vec3(1.0), rgb, pow(min(r, 1.0), uPow));  //@pow
  col = mix(col, vec3(${BG}), smoothstep(0.97, 1.0, r));  // afuera del disco${
    s.gray
      ? `
  col = vec3(dot(col, vec3(0.2126, 0.7152, 0.0722)));  //@dot`
      : ''
  }`)
    const out = s.stage === 'r' ? 'vec3(r)' : s.stage === 'h' ? 'vec3(h)' : s.stage === 'rgb' ? 'rgb' : 'col'
    lines.push(`  vec3 outc = ${out};
  if (vUv.x > ${SPLIT}) outc = vec3(${BG});  // a la derecha va el gráfico
  outColor = vec4(outc, 1.0);
}`)
    return lines.join('\n')
  },
  uniforms: (s) => ({ uRot: ROT(s) / 360, uPow: s.pow }),
  twin: (s) => (u, v) => {
    if (u > SPLIT) return [BG, BG, BG]
    const p: [number, number] = [((u - CX) * ASPECT) / R, (v - 0.5) / R]
    const w = wheelAt(s, p)
    const c = s.stage === 'r' ? [w.r, w.r, w.r] : s.stage === 'h' ? [w.h, w.h, w.h] : s.stage === 'rgb' ? w.rgb : w.col
    return c.map((x) => clamp(x, 0, 1))
  },
}

export const hue2rgb = (h: number) => [0, 4, 2].map((o) => clamp(Math.abs(mod(h * 6 + o, 6) - 3) - 1, 0, 1))
/** Todo lo que calcula el shader en un punto p. */
export function wheelAt(s: S, p: [number, number]) {
  const r = Math.hypot(p[0], p[1])
  const a = Math.atan2(p[1], p[0])
  let h = fract(a / TAU + 0.5 + ROT(s) / 360)
  if (STEPS(s) > 0) h = Math.floor(h * STEPS(s)) / STEPS(s)
  const rgb = hue2rgb(h)
  let col: number[] = mix3([1, 1, 1], rgb, Math.pow(Math.min(r, 1), s.pow))
  col = mix3(col, [BG, BG, BG], smoothstep(0.97, 1, r))
  if (s.gray) {
    const y = col[0] * 0.2126 + col[1] * 0.7152 + col[2] * 0.0722
    col = [y, y, y]
  }
  return { r, a, h, rgb, col }
}

/* ---------------- El gráfico de la derecha ---------------- */

/** El lienzo entero en coordenadas (x de 0 a 1.5, y de 0 a 1). */
const FULL = { x: [0, ASPECT] as [number, number], y: [0, 1] as [number, number] }
/** Caja del gráfico, dentro del lienzo. */
const BOX = { x0: SPLIT * ASPECT + 0.07, x1: ASPECT - 0.05, y0: 0.2, y1: 0.8 }
const toWheel = (p: [number, number]): [number, number] => [(CX + (p[0] * R) / ASPECT) * ASPECT, 0.5 + p[1] * R]
const fromWheel = (q: [number, number]): [number, number] => [(q[0] / ASPECT - CX) * ASPECT / R, (q[1] - 0.5) / R]
const r2 = (v: number) => Math.round(v * 100) / 100

type Graph = { xr: [number, number]; yr: [number, number]; xl: string; yl: string; legend?: string; curves: { pts: [number, number][]; color: string; dashed?: boolean; width?: number }[]; marker?: number; ticks: { x: number[]; y: number[] } }
const sample = (x0: number, x1: number, f: (x: number) => number, n = 160): [number, number][] => Array.from({ length: n + 1 }, (_, i) => {
  const x = x0 + ((x1 - x0) * i) / n
  return [x, f(x)]
})
/** Corta una curva donde salta (para no dibujar la línea vertical del salto). */
const split = (pts: [number, number][], jump: number) => {
  const out: [number, number][][] = [[]]
  pts.forEach((p, i) => {
    if (i && Math.abs(p[1] - pts[i - 1][1]) > jump) out.push([])
    out[out.length - 1].push(p)
  })
  return out
}

function graphOf(s: S): Graph {
  const w = wheelAt(s, s.probe)
  if (s.stage === 'r')
    return {
      xr: [-1.4, 1.4], yr: [0, 1.4], xl: 'x (sobre y = 0)', yl: 'length(p)', legend: 'punteada: sobre la fila de p',
      curves: [{ pts: sample(-1.4, 1.4, (x) => Math.abs(x)), color: '#18181b', width: 2.4 }, { pts: sample(-1.4, 1.4, (x) => Math.hypot(x, s.probe[1])), color: '#7c3aed', dashed: true }],
      marker: s.probe[0], ticks: { x: [-1, 0, 1], y: [0, 1] },
    }
  if (s.stage === 'h') {
    const deg = (x: number) => (x * Math.PI) / 180
    const hOf = (t: number) => wheelAt(s, [Math.cos(deg(t)), Math.sin(deg(t))]).h
    return {
      xr: [-180, 180], yr: [0, 1.1], xl: 'dirección de p (grados)', yl: 'h', legend: 'punteada: con atan(y / x)',
      curves: [
        ...split(sample(-179.9, 179.9, (t) => fract(Math.atan(Math.tan(deg(t))) / TAU + 0.5 + ROT(s) / 360)), 0.3).map((pts) => ({ pts, color: '#a1a1aa', dashed: true })),
        ...split(sample(-179.9, 179.9, hOf, 720), 0.5).map((pts) => ({ pts, color: '#18181b', width: 2.4 })),
      ],
      marker: (w.a * 180) / Math.PI, ticks: { x: [-180, -90, 0, 90, 180], y: [0, 0.5, 1] },
    }
  }
  if (s.stage === 'rgb') {
    const raw = (o: number) => (h: number) => Math.abs(mod(h * 6 + o, 6) - 3) - 1
    const cols = ['#dc2626', '#16a34a', '#2563eb']
    return {
      xr: [0, 1], yr: [-1.2, 2.2], xl: 'h', yl: 'canal', legend: s.focus === 'clamp' || s.focus === 'mod' ? 'punteadas: antes del clamp' : undefined,
      curves: [
        ...(s.focus === 'clamp' || s.focus === 'mod' ? [0, 4, 2].map((o, i) => ({ pts: sample(0, 1, raw(o), 240), color: cols[i], dashed: true, width: 1.2 })) : []),
        ...[0, 1, 2].map((i) => ({ pts: sample(0, 1, (h) => hue2rgb(h)[i], 240), color: cols[i], width: 2.4 })),
      ],
      marker: w.h, ticks: { x: [0, 0.5, 1], y: [0, 1] },
    }
  }
  return {
    xr: [0, 1], yr: [0, 1.1], xl: 'r (distancia al centro)', yl: 'saturación', legend: 'punteada: uPow = 1',
    curves: [{ pts: sample(0, 1, (r) => Math.pow(r, s.pow)), color: '#18181b', width: 2.4 }, { pts: sample(0, 1, (r) => r), color: '#a1a1aa', dashed: true, width: 1.2 }],
    marker: Math.min(1, w.r), ticks: { x: [0, 0.5, 1], y: [0, 1] },
  }
}

function GraphBox({ s }: { s: S }) {
  const g = graphOf(s)
  const M = (x: number, y: number): [number, number] => [BOX.x0 + ((x - g.xr[0]) / (g.xr[1] - g.xr[0])) * (BOX.x1 - BOX.x0), BOX.y0 + ((Math.max(g.yr[0], Math.min(g.yr[1], y)) - g.yr[0]) / (g.yr[1] - g.yr[0])) * (BOX.y1 - BOX.y0)]
  return (
    <g>
      <Segment a={M(g.xr[0], 0)} b={M(g.xr[1], 0)} color="#d4d4d8" width={1} />
      {g.ticks.y.filter((y) => y !== 0).map((y) => (
        <Segment key={`gy${y}`} a={M(g.xr[0], y)} b={M(g.xr[1], y)} color="#e4e4e7" width={1} dashed />
      ))}
      {g.ticks.x.map((x) => (
        <Text key={`tx${x}`} at={M(x, g.yr[0])} dy={14} anchor="middle" size={10} color="#71717a">
          {fmt(x, Number.isInteger(x) ? 0 : 1)}
        </Text>
      ))}
      {g.ticks.y.map((y) => (
        <Text key={`ty${y}`} at={M(g.xr[0], y)} dx={-5} dy={3} anchor="end" size={10} color="#71717a">
          {fmt(y, Number.isInteger(y) ? 0 : 1)}
        </Text>
      ))}
      {g.curves.map((c, i) => (
        <Polyline key={i} points={c.pts.map(([x, y]) => M(x, y))} color={c.color} width={c.width ?? 1.6} dashed={c.dashed} />
      ))}
      {g.marker != null && <Segment a={M(g.marker, g.yr[0])} b={M(g.marker, g.yr[1])} color="#d97706" width={1.4} dashed />}
      <Text at={[(BOX.x0 + BOX.x1) / 2, BOX.y0]} dy={30} anchor="middle" size={11} color="#52525b">
        {g.xl}
      </Text>
      {g.legend && (
        <Text at={[(BOX.x0 + BOX.x1) / 2, BOX.y0]} dy={46} anchor="middle" size={10.5} color="#a1a1aa">
          {g.legend}
        </Text>
      )}
      <Text at={[BOX.x0, BOX.y1]} dy={-12} size={11.5} color="#18181b" weight={700}>
        {g.yl}
      </Text>
    </g>
  )
}

function Demo({ state: s, set, challenge }: DemoProps<S>) {
  const target = targetState(challenge, initial)
  const overlay = (
    <Plot2D view={FULL} width={720} height={480} grid={false} axes={false} transparent ariaLabel="Rueda de color y gráfico">
      {!target && <GraphBox s={s} />}
      {!target && <Dot at={toWheel([0, 0])} r={2.5} color="#71717a" />}
      <Handle at={toWheel(s.probe)} color="#18181b" r={6} label="p" onChange={(q) => {
        const p = fromWheel(q)
        const l = Math.hypot(p[0], p[1])
        const k = l > 1.3 ? 1.3 / l : 1
        set({ probe: [r2(p[0] * k), r2(p[1] * k)], focus: s.stage === 'r' ? 'len' : s.stage === 'h' ? 'atan' : s.stage === 'rgb' ? 'mod' : 'pow' })
      }} />
    </Plot2D>
  )
  return <ShaderStage def={shader} s={s} target={target} overlay={overlay} />
}

/* ---------------- Panel ---------------- */

const STAGES: { value: Stage; label: string }[] = [
  { value: 'r', label: 'length' },
  { value: 'h', label: 'atan → h' },
  { value: 'rgb', label: 'hue2rgb' },
  { value: 'final', label: 'final' },
]

function Panel({ state: s, set }: DemoProps<S>) {
  const w = wheelAt(s, s.probe)
  const row = (k: string, v: string, c = 'text-zinc-800') => (
    <div className="flex justify-between gap-3">
      <span className="text-zinc-500">{k}</span>
      <span className={c}>{v}</span>
    </div>
  )
  return (
    <div className="space-y-4">
      <PanelSection title="Mostrar hasta">
        <Segmented value={s.stage} onChange={(stage) => set({ stage, focus: stage === 'r' ? 'len' : stage === 'h' ? 'atan' : stage === 'rgb' ? 'mod' : 'pow' })} size="sm" options={STAGES} />
      </PanelSection>
      <PanelSection title="El fragment shader">
        <ShaderCode body={shader.body(s)} focus={s.focus} uniforms={shader.uniforms(s)} />
      </PanelSection>
      <PanelSection title="En el punto p">
        <div className="space-y-0.5 font-mono text-[12px] tabular-nums">
          {row('p', `(${fmt(s.probe[0], 2)}, ${fmt(s.probe[1], 2)})`)}
          {row('length(p)', fmt(w.r, 3))}
          {row('atan(p.y, p.x)', `${fmt(w.a, 3)} rad = ${fmt((w.a * 180) / Math.PI, 0)}°`)}
          {row('h', fmt(w.h, 3))}
          {row('hue2rgb(h)', `(${w.rgb.map((x) => fmt(x, 2)).join(', ')})`)}
          {row('pow(r, uPow)', fmt(Math.pow(Math.min(1, w.r), s.pow), 3))}
        </div>
      </PanelSection>
      <PanelSection title="Uniforms y variantes">
        <Slider label="uPow (saturación según el radio)" value={s.pow} min={0.2} max={4} step={0.1} onChange={(pow) => set({ pow, stage: 'final', focus: 'pow' })} />
        <Slider label="Escalones de tono (floor)" value={s.steps} min={0} max={16} step={1} format={(v) => (Math.round(v) ? `${Math.round(v)}` : 'sin floor')} onChange={(steps) => set({ steps, focus: 'floor' })} />
        <Slider label="Girar el tono (uRot)" value={s.rot} min={0} max={345} step={15} format={(v) => `${Math.round(v)}°`} onChange={(rot) => set({ rot, focus: 'h' })} />
        <Toggle label="Escala de grises con dot()" value={s.gray} onChange={(gray) => set({ gray, stage: 'final', focus: 'dot' })} />
      </PanelSection>
    </div>
  )
}

/* ---------- ¿Dónde se usa? ---------- */

const hex = (c: number[]) => '#' + c.map((x) => Math.round(clamp(x, 0, 1) * 255).toString(16).padStart(2, '0')).join('')
const PICK_R = 100, PICK_C: [number, number] = [130, 125]

/** Selector de color: atan da el tono y length la saturación del punto tocado. */
function ColorPicker() {
  const [p, setP] = useState<[number, number]>([0.55, 0.62])
  const wedges = Array.from({ length: 72 }, (_, i) => {
    const a0 = (i / 72) * TAU, a1 = ((i + 1.04) / 72) * TAU
    const pt = (a: number) => `${(PICK_C[0] + PICK_R * Math.cos(a)).toFixed(2)},${(PICK_C[1] - PICK_R * Math.sin(a)).toFixed(2)}`
    return <polygon key={i} points={`${PICK_C[0]},${PICK_C[1]} ${pt(a0)} ${pt(a1)}`} fill={hex(hue2rgb((i + 0.5) / 72))} />
  })
  const a = Math.atan2(p[1], p[0])
  const h = fract(a / TAU)
  const sat = Math.min(Math.hypot(p[0], p[1]), 1)
  const col = mix3([1, 1, 1], hue2rgb(h), sat)
  const pick = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const x = ((e.clientX - r.left) / r.width) * 560, y = ((e.clientY - r.top) / r.height) * 250
    const q: [number, number] = [(x - PICK_C[0]) / PICK_R, -(y - PICK_C[1]) / PICK_R]
    const l = Math.hypot(q[0], q[1])
    setP(l > 1 ? [q[0] / l, q[1] / l] : q)
  }
  const hx = PICK_C[0] + p[0] * PICK_R, hy = PICK_C[1] - p[1] * PICK_R
  return (
    <div>
      <svg
        viewBox="0 0 560 250"
        className="block w-full cursor-crosshair touch-none select-none"
        role="img"
        aria-label="Selector de color con atan y length"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          pick(e)
        }}
        onPointerMove={(e) => e.buttons && pick(e)}
      >
        <defs>
          <radialGradient id="pg-picker-white">
            <stop offset="0" stopColor="#fff" stopOpacity={1} />
            <stop offset="1" stopColor="#fff" stopOpacity={0} />
          </radialGradient>
        </defs>
        <rect width={560} height={250} fill="#fafafa" />
        {wedges}
        <circle cx={PICK_C[0]} cy={PICK_C[1]} r={PICK_R} fill="url(#pg-picker-white)" />
        <line x1={PICK_C[0]} y1={PICK_C[1]} x2={hx.toFixed(2)} y2={hy.toFixed(2)} stroke="#18181b" strokeWidth={1.5} strokeDasharray="3 3" />
        <circle cx={hx.toFixed(2)} cy={hy.toFixed(2)} r={9} fill={hex(col)} stroke="#18181b" strokeWidth={2} />
        <rect x={270} y={28} width={64} height={64} rx={12} fill={hex(col)} stroke="#e4e4e7" />
        <text x={348} y={56} fontSize={20} fontWeight={700} fill="#18181b" fontFamily="var(--font-mono)">{hex(col)}</text>
        <text x={348} y={80} fontSize={11.5} fill="#71717a" fontFamily="var(--font-mono)">mix(blanco, hue2rgb(h), s)</text>
        <g fontSize={12.5} fontFamily="var(--font-mono)" fill="#3f3f46">
          <text x={270} y={130}>atan(p.y, p.x) = {fmt((a * 180) / Math.PI, 0)}°</text>
          <text x={270} y={152}>h = {fmt(h, 3)}</text>
          <text x={270} y={182}>length(p) = {fmt(Math.hypot(p[0], p[1]), 2)}</text>
          <text x={270} y={204}>s = min(length(p), 1.0) = {fmt(sat, 2)}</text>
        </g>
      </svg>
      <DemoNote>tocá o arrastrá sobre la rueda · el ángulo elige el tono y la distancia al centro, la saturación</DemoNote>
    </div>
  )
}

const SWATCHES: [string, number[]][] = [
  ['rojo', [1, 0, 0]],
  ['amarillo', [1, 1, 0]],
  ['verde', [0, 1, 0]],
  ['cian', [0, 1, 1]],
  ['azul', [0, 0, 1]],
  ['magenta', [1, 0, 1]],
]
type GrayMode = 'avg' | 'dot'

/** Escala de grises: promedio contra dot con los pesos de luminancia. */
function GrayScale() {
  const [mode, setMode] = useState<GrayMode>('dot')
  const gray = (c: number[]) => (mode === 'avg' ? (c[0] + c[1] + c[2]) / 3 : c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722)
  const SW = 80, GAP = 12, X0 = (560 - (SW * 6 + GAP * 5)) / 2
  return (
    <div>
      <svg viewBox="0 0 560 230" className="block w-full" role="img" aria-label="Colores puros y su gris">
        <rect width={560} height={230} fill="#fafafa" />
        {SWATCHES.map(([name, c], i) => {
          const x = X0 + i * (SW + GAP)
          const g = gray(c)
          return (
            <g key={name}>
              <rect x={x} y={20} width={SW} height={70} rx={10} fill={hex(c)} />
              <rect x={x} y={100} width={SW} height={70} rx={10} fill={hex([g, g, g])} stroke="#e4e4e7" />
              <text x={x + SW / 2} y={190} fontSize={11.5} textAnchor="middle" fill="#52525b">{name}</text>
              <text x={x + SW / 2} y={208} fontSize={12} textAnchor="middle" fill="#18181b" fontFamily="var(--font-mono)" fontWeight={600}>{fmt(g, 2)}</text>
            </g>
          )
        })}
      </svg>
      <div className="px-4">
        <Segmented value={mode} onChange={setMode} size="sm" options={[{ value: 'avg', label: '(r + g + b) / 3' }, { value: 'dot', label: 'dot(c, vec3(0.2126, 0.7152, 0.0722))' }]} />
      </div>
      <DemoNote>con el promedio rojo, verde y azul dan el mismo gris (0.33); con dot el verde queda casi blanco y el azul casi negro, como los ve el ojo</DemoNote>
    </div>
  )
}

/* ---------------- Desafíos ---------------- */

const diffTo = (t: Partial<S>) => (s: S) => stateDiff(shader, s, { ...initial, ...t })
const STEP_T: Partial<S> = { stage: 'final', steps: 6, pow: 1, rot: 0, gray: false }
const POW_T: Partial<S> = { stage: 'final', steps: 0, pow: 3, rot: 0, gray: false }
/** El tono que queda arriba (dirección 90°). */
const topHue = (s: S) => wheelAt({ ...s, steps: 0 }, [0, 1]).h
const BLUE = 2 / 3
const hueDist = (s: S) => {
  const d = Math.abs(topHue(s) - BLUE)
  return Math.min(d, 1 - d)
}

export default defineLesson<S>({
  id: 'm03.17',
  module: 'm03',
  slug: 'funciones-built-in',
  number: '03.17',
  title: 'Funciones built-in',
  intro: (
    <>
      GLSL trae funciones como <code>length</code>, <code>atan</code>, <code>mod</code>, <code>abs</code>, <code>clamp</code>, <code>pow</code>, <code>floor</code> y <code>dot</code>. Con ocho de ellas se arma una <b>rueda de color</b>: cada una hace una sola cosa.
    </>
  ),
  initial,
  Demo,
  Panel,
  steps: [
    { caption: <><code>length(p)</code>: la distancia al centro. Negro en el centro, blanco a distancia 1. Sobre la línea horizontal es <code>abs(x)</code>: una V.</>, state: { ...initial, stage: 'r', focus: 'len' }, duration: 6.5 },
    { caption: <><code>atan(p.y, p.x)</code> da la <b>dirección</b> de p, de −π a π. Dividido por 2π y corrido 0.5, queda un tono h de 0 a 1 (gris = h).</>, state: { stage: 'h', focus: 'atan' }, duration: 7 },
    { caption: <>Con un solo argumento, <code>atan(y / x)</code> no distingue p de −p: solo va de −90° a 90° (la punteada). Por eso existe la versión de dos.</>, state: { probe: [-0.6, -0.35] }, duration: 6.5, tween: 2 },
    { caption: <><code>hue2rgb</code>: <code>mod</code> arma dientes de sierra, <code>abs(k − 3) − 1</code> los vuelve triángulos (punteados)…</>, state: { stage: 'rgb', focus: 'mod', probe: [0.55, 0.4] }, duration: 7 },
    { caption: <>…y <code>clamp(…, 0, 1)</code> los recorta: trapecios. Desfasados un tercio, son el rojo, el verde y el azul del arco iris.</>, state: { focus: 'clamp' }, duration: 6.5 },
    { caption: <><code>mix</code> con el blanco según el radio da la saturación: blanco en el centro, color puro en el borde. <code>pow(r, uPow)</code> cambia cómo crece.</>, state: { stage: 'final', focus: 'pow' }, duration: 6.5 },
    { caption: <>Con uPow = 0.4 el color llega enseguida; con 3, el centro se queda blanco.</>, state: { pow: 3 }, duration: 6, tween: 3 },
    { caption: <><code>floor(h · 8) / 8</code>: el tono en <b>escalones</b>. floor redondea para abajo.</>, state: { pow: 1, steps: 8, focus: 'floor' }, duration: 6 },
    { caption: <><code>dot(color, (0.21, 0.72, 0.07))</code>: el brillo que percibimos. El amarillo (1, 1, 0) da 0.21 + 0.72 = 0.93 y el azul (0, 0, 1) solo 0.07, aunque los dos son "puros": el ojo es mucho más sensible al verde.</>, state: { steps: 0, gray: true, focus: 'dot' }, duration: 8 },
  ],
  comparisons: [
    { id: 'stage', label: 'Mostrar', options: STAGES.map((o) => ({ label: o.label, state: { stage: o.value } })) },
    { id: 'gray', label: 'Color', options: [{ label: 'Color', state: { gray: false, stage: 'final' as Stage } }, { label: 'dot() → gris', state: { gray: true, stage: 'final' as Stage } }] },
  ],
  challenges: [
    {
      id: 'steps',
      goal: <>Hacé la rueda <b>en escalones</b>, como el objetivo.</>,
      setup: { ...initial },
      target: { state: STEP_T },
      score: (s) => Math.max(0, 1 - diffTo(STEP_T)(s) / diffTo(STEP_T)({ ...initial })),
      solved: (s) => diffTo(STEP_T)(s) < 0.01,
      readout: (s) => <>{fmt((1 - diffTo(STEP_T)(s)) * 100, 1)}% de los píxeles iguales</>,
      hints: ['Es floor sobre el tono.', 'Contá los colores del objetivo.', 'Son 6 escalones.'],
      solution: { steps: 6 },
    },
    {
      id: 'pow',
      goal: <>En el objetivo, el centro blanco es más grande. Igualalo <b>sin tocar el tono</b>.</>,
      setup: { ...initial },
      target: { state: POW_T },
      score: (s) => Math.max(0, 1 - diffTo(POW_T)(s) / diffTo(POW_T)({ ...initial })),
      solved: (s) => diffTo(POW_T)(s) < 0.01,
      readout: (s) => <>{fmt((1 - diffTo(POW_T)(s)) * 100, 1)}% de los píxeles iguales · uPow {fmt(s.pow, 1)}</>,
      hints: ['La saturación es pow(r, uPow).', 'Con uPow > 1 la curva arranca más plana: el centro tarda en tomar color.', 'uPow = 3.'],
      solution: { pow: 3 },
    },
    {
      id: 'blue',
      goal: <>Girá el tono para que el <b>azul puro</b> quede arriba (p apuntando a 90°).</>,
      setup: { ...initial, stage: 'final', rot: 0 },
      score: (s) => Math.max(0, 1 - hueDist(s) / hueDist({ ...initial, rot: 0 })),
      solved: (s) => hueDist(s) < 0.01,
      readout: (s) => <>tono arriba: h = {fmt(topHue(s), 3)} (el azul es {fmt(BLUE, 3)})</>,
      hints: ['Arriba, atan da π/2: h = 0.25 + 0.5 + uRot = 0.75 + uRot.', 'En hue2rgb, el azul puro está en h = 2/3.', 'uRot = 2/3 − 0.75 = −1/12 de vuelta: −30°, o sea 330°.'],
      solution: { rot: 330 },
    },
  ],
  questions: [
    {
      id: 'atan',
      prompt: '¿Por qué se usa atan(p.y, p.x) y no atan(p.y / p.x)?',
      step: 2,
      options: [
        { id: 'quad', label: 'Porque con dos argumentos sabe en qué cuadrante está p', correct: true, why: 'p.y / p.x es igual para p y −p: con un solo número no hay forma de distinguirlos.' },
        { id: 'fast', label: 'Porque es más rápida', why: 'No se elige por velocidad: da otro resultado.' },
        { id: 'deg', label: 'Porque devuelve grados en lugar de radianes', why: 'Las dos devuelven radianes.' },
      ],
    },
    {
      id: 'clamp',
      prompt: '¿Qué devuelve clamp(1.7, 0.0, 1.0)?',
      step: 4,
      options: [
        { id: '1', label: '1.0', correct: true, why: 'clamp recorta al rango: lo que pasa de 1 queda en 1.' },
        { id: '0.7', label: '0.7', why: 'Eso sería fract: clamp no da la vuelta.' },
        { id: '1.7', label: '1.7', why: 'clamp no deja salir del rango [0, 1].' },
      ],
    },
    {
      id: 'len',
      prompt: '¿Cuánto vale length(vec2(3.0, 4.0))?',
      step: 0,
      options: [
        { id: '5', label: '5', correct: true, why: '√(3² + 4²) = √25 = 5.' },
        { id: '7', label: '7', why: 'Eso es la suma: length es la hipotenusa.' },
        { id: '25', label: '25', why: 'Eso es dot(p, p): falta la raíz.' },
      ],
    },
    {
      id: 'dot',
      prompt: 'En gris con dot, ¿por qué el amarillo (1, 1, 0) queda más claro que el azul (0, 0, 1)?',
      step: 8,
      options: [
        { id: 'w', label: 'Porque el verde pesa 0.72 y el azul solo 0.07', correct: true, why: 'El ojo es mucho más sensible al verde: dot pondera cada canal.' },
        { id: 'sum', label: 'Porque tiene más canales encendidos y dot los cuenta', why: 'Si pesaran igual, el amarillo sería el doble que el azul. Es mucho más que eso: 0.93 contra 0.07.' },
        { id: 'hue', label: 'Porque el amarillo es un color más saturado', why: 'Los dos son puros (saturados al máximo). La diferencia está en los pesos de dot.' },
      ],
    },
  ],
  uses: [
    {
      tag: 'Web',
      title: 'Un selector de color',
      body: (
        <>
          La rueda de un color picker es esta lección al revés: del punto tocado, <code>atan</code> da el tono y <code>length</code> la saturación. Las mismas funciones existen en JS (<code>Math.atan2</code>, <code>Math.hypot</code>), así que la UI y el shader que la dibuja dan el mismo color.
        </>
      ),
      code: 'const h = (Math.atan2(y, x) / (2 * Math.PI) + 1) % 1\nconst s = Math.min(Math.hypot(x, y), 1)',
      Demo: ColorPicker,
    },
    {
      tag: 'Creative dev',
      title: 'Blanco y negro que respeta el brillo',
      body: (
        <>
          Pasar una imagen a gris con el promedio deja el rojo, el verde y el azul iguales. Con <code>dot</code> y los pesos de luminancia (los mismos que usa <code>filter: grayscale(1)</code> en CSS) cada color queda tan claro como se percibe.
        </>
      ),
      code: 'float y = dot(col, vec3(0.2126, 0.7152, 0.0722));\noutColor = vec4(vec3(y), 1.0);',
      Demo: GrayScale,
    },
    {
      tag: 'Motores 3D',
      title: 'Fresnel: bordes que brillan',
      body: (
        <>
          El brillo en el borde de un holograma, una burbuja o un escudo sale de <code>dot</code> entre la normal y la dirección a la cámara: vale 1 de frente y 0 en el borde. Se invierte, se recorta con <code>clamp</code> y <code>pow</code> lo afina a una línea.
        </>
      ),
      code: 'vec3 n = normalize(vNormal), v = normalize(vViewDir);\nfloat facing = clamp(dot(n, v), 0.0, 1.0);\nfloat rim = pow(1.0 - facing, 3.0);\ncol += uRimColor * rim;',
    },
  ],
  video: { title: 'Colors (la rueda HSB)', source: 'The Book of Shaders, cap. 6', url: 'https://thebookofshaders.com/06/?lan=es' },
  links: [
    { label: 'docs.gl — atan y el resto de las funciones de GLSL ES 3 (en inglés)', url: 'https://docs.gl/el3/atan' },
    { label: 'The Book of Shaders — glosario de funciones (en inglés)', url: 'https://thebookofshaders.com/glossary/?search=atan' },
  ],
})
