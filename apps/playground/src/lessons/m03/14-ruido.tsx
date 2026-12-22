'use client'
import { Dot, FunctionPlot, Handle, Plot2D, Segment, Text } from '@/components/viz/plot2d'
import { DemoNote, PanelSection, Segmented, Slider, Toggle } from '@/components/viz/controls'
import { fmt } from '@/components/viz/colors'
import { ShaderCode, ShaderStage, stateDiff, targetState, type ShaderDef } from '@/components/viz/shader'
import { f32, fract, mix, mix3 } from '@/lib/glsl'
import { useRef, useState } from 'react'
import { defineLesson, type DemoProps } from '../types'
import { lowbias32 } from './13-azar-y-hashing'
import { useVisibleFrames } from '@/components/viz/frames'

type Kind = 'cells' | 'value' | 'gradient'
type Interp = 'linear' | 'cubic' | 'quintic'
type S = { kind: Kind; interp: Interp; scale: number; grid: boolean; row: number; focus: string }
const initial: S = { kind: 'cells', interp: 'linear', scale: 6, grid: true, row: 2, focus: '' }
const ASPECT = 1.5
const TAU = 6.2831853

/** Igual que en 03.13: un número en [0, 1] por punto entero de la grilla. */
export const hash = (ix: number, iy: number) => f32(f32(lowbias32(ix ^ lowbias32(iy))) / 4294967295)
const FADE: Record<Interp, { glsl: string; ts: (t: number) => number; label: string }> = {
  linear: { glsl: 'f', ts: (t) => t, label: 'lineal' },
  cubic: { glsl: 'f * f * (3.0 - 2.0 * f)', ts: (t) => t * t * (3 - 2 * t), label: 'cúbica' },
  quintic: { glsl: 'f * f * f * (f * (f * 6.0 - 15.0) + 10.0)', ts: (t) => t * t * t * (t * (t * 6 - 15) + 10), label: 'quíntica' },
}
const grad = (ix: number, iy: number): [number, number] => {
  const a = TAU * hash(ix, iy)
  return [Math.cos(a), Math.sin(a)]
}
/** El ruido elegido en el punto (x, y) de la grilla, en [0, 1]. */
export function noise(s: Pick<S, 'kind' | 'interp'>, x: number, y: number) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = fract(x), fy = fract(y)
  if (s.kind === 'cells') return hash(ix, iy)
  const ux = FADE[s.interp].ts(fx), uy = FADE[s.interp].ts(fy)
  if (s.kind === 'value') return mix(mix(hash(ix, iy), hash(ix + 1, iy), ux), mix(hash(ix, iy + 1), hash(ix + 1, iy + 1), ux), uy)
  const g = (dx: number, dy: number) => {
    const [gx, gy] = grad(ix + dx, iy + dy)
    return gx * (fx - dx) + gy * (fy - dy)
  }
  return 0.5 + 0.7071 * mix(mix(g(0, 0), g(1, 0), ux), mix(g(0, 1), g(1, 1), ux), uy)
}

const KIND_GLSL: Record<Kind, string> = {
  cells: `float noise(vec2 p) {  //@kind
  return hash(floor(p));  //@kind
}  //@kind`,
  value: `float noise(vec2 p) {  //@kind
  vec2 i = floor(p), f = fract(p);  //@kind
  vec2 u = FADE;  //@interp
  float a = hash(i), b = hash(i + vec2(1, 0));  //@kind
  float c = hash(i + vec2(0, 1)), d = hash(i + vec2(1, 1));  //@kind
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);  //@kind
}  //@kind`,
  gradient: `vec2 grad(vec2 i) {  //@kind
  float a = 6.2831853 * hash(i);  //@kind
  return vec2(cos(a), sin(a));  //@kind
}  //@kind
float noise(vec2 p) {  //@kind
  vec2 i = floor(p), f = fract(p);  //@kind
  vec2 u = FADE;  //@interp
  float a = dot(grad(i), f);  //@kind
  float b = dot(grad(i + vec2(1, 0)), f - vec2(1, 0));  //@kind
  float c = dot(grad(i + vec2(0, 1)), f - vec2(0, 1));  //@kind
  float d = dot(grad(i + vec2(1, 1)), f - vec2(1, 1));  //@kind
  return 0.5 + 0.7071 * mix(mix(a, b, u.x), mix(c, d, u.x), u.y);  //@kind
}  //@kind`,
}
const LO = [0.06, 0.08, 0.16], HI = [0.98, 0.92, 0.8]

export const shader: ShaderDef<S> = {
  aspect: ASPECT,
  body: (s) => `
uniform float uScale;

uint lowbias32(uint x) {
  x ^= x >> 16; x *= 0x7feb352du;
  x ^= x >> 15; x *= 0x846ca68bu;
  x ^= x >> 16;
  return x;
}
float hash(vec2 i) {
  uvec2 q = uvec2(i);
  return float(lowbias32(q.x ^ lowbias32(q.y))) / 4294967295.0;
}

${KIND_GLSL[s.kind].replace('FADE', FADE[s.interp].glsl)}

void main() {
  float aspect = uResolution.x / uResolution.y;
  vec2 p = vUv * vec2(aspect, 1.0) * uScale;  //@p
  float n = noise(p);
  outColor = vec4(mix(vec3(0.06, 0.08, 0.16), vec3(0.98, 0.92, 0.80), n), 1.0);
}`,
  uniforms: (s) => ({ uScale: s.scale }),
  twin: (s) => (u, v, res) => mix3(LO, HI, noise(s, u * (res[0] / res[1]) * s.scale, v * s.scale)),
}

function Demo({ state: s, set, challenge }: DemoProps<S>) {
  const target = targetState(challenge, initial)
  const n = s.scale
  const W = ASPECT * n
  const overlay = target ? null : (
    <Plot2D view={{ x: [0, W], y: [0, n] }} width={720} height={480} grid={false} axes={false} transparent ariaLabel="Grilla del ruido y corte">
      {s.grid && Array.from({ length: Math.floor(W) + 1 }, (_, i) => <Segment key={`v${i}`} a={[i, 0]} b={[i, n]} color="rgba(255,255,255,0.45)" width={1} dashed />)}
      {s.grid && Array.from({ length: Math.floor(n) + 1 }, (_, i) => <Segment key={`h${i}`} a={[0, i]} b={[W, i]} color="rgba(255,255,255,0.45)" width={1} dashed />)}
      {s.grid && s.kind === 'gradient' &&
        Array.from({ length: Math.floor(W) + 1 }, (_, ix) =>
          Array.from({ length: Math.floor(n) + 1 }, (_, iy) => {
            const g = grad(ix, iy)
            return <Segment key={`g${ix}-${iy}`} a={[ix, iy]} b={[ix + g[0] * 0.4, iy + g[1] * 0.4]} color="#f97316" width={2} />
          }),
        )}
      <Segment a={[0, s.row]} b={[W, s.row]} color="#38bdf8" width={2} />
      <Handle at={[W - 0.35, s.row]} color="#0284c7" r={7} onChange={(q) => set({ row: Math.round(Math.max(0.1, Math.min(n - 0.1, q[1])) * 20) / 20, focus: 'p' })} />
      <Text at={[0.15, s.row]} dy={-8} color="#e0f2fe" halo="rgba(0,0,0,0.6)" size={11.5} weight={600}>corte</Text>
    </Plot2D>
  )
  return <ShaderStage def={shader} s={s} target={target} overlay={overlay} />
}

/** El ruido a lo largo del corte, con los puntos de la grilla marcados. */
function Slice({ s }: { s: S }) {
  const X = Math.min(ASPECT * s.scale, 9)
  const onLattice = Math.abs(s.row - Math.round(s.row)) < 1e-6
  return (
    <Plot2D view={{ x: [-0.2, X + 0.2], y: [-0.12, 1.08] }} width={320} height={150} grid={false} axes={false} ariaLabel="El ruido a lo largo del corte">
      <Segment a={[0, 0.5]} b={[X, 0.5]} color="#e4e4e7" width={1} dashed />
      {Array.from({ length: Math.floor(X) + 1 }, (_, i) => <Segment key={i} a={[i, -0.04]} b={[i, 1.02]} color="#e4e4e7" width={1} />)}
      <FunctionPlot f={(x) => noise(s, x, s.row)} x0={0} x1={X} n={s.kind === 'cells' ? 900 : 400} color="#0f172a" width={2} />
      {s.kind !== 'cells' && Array.from({ length: Math.floor(X) + 1 }, (_, i) => <Dot key={i} at={[i, noise(s, i, s.row)]} r={3.5} color={s.kind === 'gradient' ? '#ea580c' : '#0284c7'} />)}
      <Text at={[X, -0.1]} anchor="end" size={10} color="#71717a" weight={400}>
        {onLattice ? `fila ${fmt(s.row, 0)} de la grilla` : `y = ${fmt(s.row, 2)} (entre filas)`}
      </Text>
    </Plot2D>
  )
}

function Panel({ state: s, set }: DemoProps<S>) {
  return (
    <div className="space-y-4">
      <PanelSection title="El fragment shader">
        <ShaderCode body={shader.body(s)} focus={s.focus} uniforms={shader.uniforms(s)} />
      </PanelSection>
      <PanelSection title="Ruido">
        <Segmented value={s.kind} onChange={(kind) => set({ kind, focus: 'kind' })} size="sm" options={[{ value: 'cells', label: 'por celda' }, { value: 'value', label: 'value noise' }, { value: 'gradient', label: 'gradient noise' }]} />
        {s.kind !== 'cells' && <Segmented value={s.interp} onChange={(interp) => set({ interp, focus: 'interp' })} size="sm" options={(Object.keys(FADE) as Interp[]).map((k) => ({ value: k, label: FADE[k].label }))} />}
        {s.kind !== 'cells' && (
          <p className="text-[12px] leading-relaxed text-zinc-500">
            {s.interp === 'linear' && 'Lineal: la pendiente cambia de golpe al cruzar cada borde de celda. Ese quiebre es el pliegue.'}
            {s.interp === 'cubic' && 'Cúbica, f²(3 − 2f): llega a 0 y a 1 plana (pendiente 0), así que de una celda a la otra la pendiente no salta. La curvatura sí salta un poco.'}
            {s.interp === 'quintic' && 'Quíntica: llega plana y además sin curvatura. Ni pliegues ni quiebres de brillo en los bordes.'}
          </p>
        )}
        <Slider label="uScale (celdas de alto)" value={s.scale} min={2} max={16} step={1} format={(v) => fmt(v, 0)} onChange={(scale) => set({ scale, row: Math.min(s.row, scale - 0.1), focus: 'p' })} />
        <Toggle label="Mostrar la grilla" value={s.grid} onChange={(grid) => set({ grid })} hint={s.kind === 'gradient' ? 'Las flechas son la pendiente al azar de cada esquina' : undefined} />
      </PanelSection>
      <PanelSection title="El corte, de perfil">
        <Slice s={s} />
        <p className="text-[12px] leading-relaxed text-zinc-500">
          {s.kind === 'cells' && 'Un valor por celda: escalones.'}
          {s.kind === 'value' && 'Los puntos son los valores al azar de cada esquina; entre ellos se interpola.'}
          {s.kind === 'gradient' && 'En las esquinas no hay un valor sino una pendiente: sobre una fila de la grilla, la curva pasa por 0.5 en cada punto.'}
        </p>
      </PanelSection>
    </div>
  )
}

/* ---------- ¿Dónde se usa? ---------- */

const TERRAIN_KINDS: { value: Kind; label: string }[] = [
  { value: 'cells', label: 'por celda' },
  { value: 'value', label: 'value' },
  { value: 'gradient', label: 'gradient' },
]

/** El perfil de un nivel 2D: la altura del piso es ruido en x. */
function NoiseTerrain() {
  const [kind, setKind] = useState<Kind>('gradient')
  const [off, setOff] = useState(3.3)
  const drag = useRef<{ x: number; off: number } | null>(null)
  const W = 560, H = 230, CELLS = 7, k = W / CELLS
  const s = { kind, interp: 'quintic' as const }
  const yOf = (n: number) => 36 + (1 - n) * 160
  const pts: string[] = []
  for (let i = 0; i <= 280; i++) {
    const x = (i / 280) * CELLS
    pts.push(`${(x * k).toFixed(1)},${yOf(noise(s, off + x, 0.37)).toFixed(1)}`)
  }
  const first = Math.ceil(off)
  const lattice = Array.from({ length: CELLS + 1 }, (_, i) => first + i).filter((x) => x - off <= CELLS)
  const px = W * 0.3
  const py = yOf(noise(s, off + px / k, 0.37))
  return (
    <div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="block w-full cursor-grab touch-none select-none active:cursor-grabbing"
        role="img"
        aria-label="Terreno de un juego 2D hecho con ruido"
        onPointerDown={(e) => {
          drag.current = { x: e.clientX, off }
          e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerMove={(e) => {
          if (!drag.current) return
          const r = e.currentTarget.getBoundingClientRect()
          setOff(Math.max(0, drag.current.off - ((e.clientX - drag.current.x) / r.width) * CELLS))
        }}
        onPointerUp={() => (drag.current = null)}
      >
        <rect width={W} height={H} fill="#e0f2fe" />
        <polygon points={`0,${H} ${pts.join(' ')} ${W},${H}`} fill="#65a30d" />
        <polyline points={pts.join(' ')} fill="none" stroke="#3f6212" strokeWidth={3} strokeLinejoin="round" />
        {kind !== 'cells' &&
          lattice.map((x) => (
            <g key={x}>
              <line x1={((x - off) * k).toFixed(1)} x2={((x - off) * k).toFixed(1)} y1={0} y2={H} stroke="#0369a1" strokeOpacity={0.18} strokeDasharray="4 4" />
              <circle cx={((x - off) * k).toFixed(1)} cy={yOf(noise(s, x, 0.37)).toFixed(1)} r={4} fill="#0369a1" />
            </g>
          ))}
        <rect x={px - 9} y={(py - 22).toFixed(1)} width={18} height={22} rx={4} fill="#be123c" />
      </svg>
      <div className="px-4 pt-2">
        <Segmented value={kind} onChange={setKind} size="sm" options={TERRAIN_KINDS} />
      </div>
      <DemoNote>arrastrá el piso para avanzar · los puntos son las esquinas de la grilla · por celda el personaje tendría que saltar escalones</DemoNote>
    </div>
  )
}


type Shake = 'cells' | 'gradient'
const SHAKE_FREQ = 9
/** Desplazamiento de la cámara en el tiempo t (en [-1, 1]), para un canal (x, y o giro). */
const shakeAt = (kind: Shake, t: number, ch: number) => (noise({ kind, interp: 'quintic' }, 1 + t * SHAKE_FREQ, 0.37 + ch * 7) - 0.5) * 2
const HIT_EVERY = 2.6
const trauma = (t: number, hit: number) => Math.max(0, 1 - (t - hit) / 1.1)

/** Sacudón de cámara: azar a saltos (un hash por instante) contra ruido. */
function CameraShake() {
  const ref = useRef<HTMLDivElement>(null)
  const [kind, setKind] = useState<Shake>('gradient')
  const [t, setT] = useState(0.18)
  const [hit, setHit] = useState(0)
  useVisibleFrames(ref, (now) => {
    const time = 0.18 + now
    setT(time)
    setHit((h) => (time - h > HIT_EVERY ? time : h))
  })
  const W = 560, H = 230, GH = 52
  const a = trauma(t, hit) ** 2
  const dx = 22 * a * shakeAt(kind, t, 0), dy = 14 * a * shakeAt(kind, t, 1), rot = 3 * a * shakeAt(kind, t, 2)
  const graph: string[] = []
  for (let i = 0; i <= 160; i++) {
    const ti = t - 2 + (i / 160) * 2
    const v = ti < 0 ? 0 : trauma(ti, ti >= hit ? hit : hit - HIT_EVERY) ** 2 * shakeAt(kind, ti, 0)
    graph.push(`${((i / 160) * W).toFixed(1)},${(H - GH / 2 - v * (GH / 2 - 4)).toFixed(1)}`)
  }
  return (
    <div ref={ref}>
      <svg viewBox={`0 0 ${W} ${H}`} className="block w-full select-none" role="img" aria-label="Cámara que tiembla con azar o con ruido" onClick={() => setHit(t)}>
        <rect width={W} height={H - GH} fill="#1e1b4b" />
        <g transform={`translate(${(W / 2 + dx).toFixed(2)} ${(88 + dy).toFixed(2)}) rotate(${rot.toFixed(2)}) translate(${-W / 2} -88)`}>
          <rect x={-40} y={120} width={W + 80} height={80} fill="#312e81" />
          <rect x={60} y={80} width={90} height={40} rx={4} fill="#4338ca" />
          <rect x={380} y={60} width={120} height={60} rx={4} fill="#4338ca" />
          <rect x={250} y={92} width={24} height={28} rx={5} fill="#fb7185" />
          <circle cx={460} cy={34} r={14} fill="#fde68a" />
        </g>
        <rect y={H - GH} width={W} height={GH} fill="#fafafa" />
        <line x1={0} x2={W} y1={H - GH / 2} y2={H - GH / 2} stroke="#e4e4e7" />
        <polyline points={graph.join(' ')} fill="none" stroke={kind === 'gradient' ? '#0f766e' : '#c2410c'} strokeWidth={1.8} />
        <text x={8} y={H - GH + 12} fontSize={10} fill="#71717a" fontFamily="var(--font-mono)">desplazamiento en x, últimos 2 s</text>
      </svg>
      <div className="flex flex-wrap items-center gap-3 px-4 pt-2">
        <Segmented value={kind} onChange={setKind} size="sm" options={[{ value: 'cells', label: 'hash por instante' }, { value: 'gradient', label: 'gradient noise' }]} />
      </div>
      <DemoNote>tocá la escena para otro golpe · con hash la cámara salta entre posiciones; con ruido se sacude, pero sin teletransportarse</DemoNote>
    </div>
  )
}

const diffTo = (t: Partial<S>) => (s: S) => stateDiff(shader, s, { ...initial, ...t })
const pixelChallenge = (id: string, goal: React.ReactNode, setup: Partial<S>, t: Partial<S>, hints: string[], solution: Partial<S>) => ({
  id,
  goal,
  setup,
  target: { state: t },
  score: (s: S) => 1 - diffTo(t)(s),
  solved: (s: S) => diffTo(t)(s) < 0.02,
  readout: (s: S) => <>{fmt((1 - diffTo(t)(s)) * 100, 1)}% de los píxeles iguales</>,
  hints,
  solution,
})

export default defineLesson<S>({
  id: 'm03.14',
  module: 'm03',
  slug: 'ruido',
  number: '03.14',
  title: 'Ruido: value y gradient noise',
  intro: (
    <>
      El <b>ruido</b> es azar suave: valores al azar en los puntos de una grilla, interpolados en el medio. Con un valor por esquina es <b>value noise</b>; con una pendiente por esquina, <b>gradient noise</b> (la idea de Perlin), que se ve menos cuadriculado.
    </>
  ),
  initial,
  Demo,
  Panel,
  steps: [
    { caption: <>El hash de la lección anterior da un valor por celda. Es azar, pero a saltos: el corte de perfil es una escalera.</>, state: { ...initial, focus: 'kind' }, duration: 6 },
    { caption: <><b>Value noise</b>: el valor al azar vive en las esquinas y en el medio se interpola. Sin saltos, pero con interpolación lineal se ven pliegues.</>, state: { kind: 'value', interp: 'linear', focus: 'kind' }, duration: 7 },
    { caption: <>La lineal cambia de pendiente de golpe en cada borde de celda: eso es el pliegue. Con una curva que llega <b>plana</b> a 0 y a 1, <code>f²(3 − 2f)</code>, la pendiente no salta y los pliegues desaparecen.</>, state: { interp: 'cubic', focus: 'interp' }, duration: 7.5 },
    { caption: <>Igual se nota la grilla: los máximos y mínimos caen en las esquinas.</>, state: { focus: 'kind' }, duration: 4.5 },
    { caption: <><b>Gradient noise</b>: en cada esquina hay una pendiente al azar (las flechas). Cada esquina aporta <code>dot(pendiente, distancia)</code> y se interpola con la quíntica.</>, state: { kind: 'gradient', interp: 'quintic', focus: 'kind' }, duration: 7.5 },
    { caption: <>En el corte sobre una fila de la grilla: justo en la esquina la distancia es 0, así que <code>dot(pendiente, distancia)</code> = 0 y el ruido vale 0.5. Después sube o baja según la flecha. Los extremos quedan entre esquinas: se ve menos la grilla.</>, state: { focus: 'interp' }, duration: 8.5 },
    { caption: <>Sin la grilla y más chico ya parece una textura. La lección siguiente lo apila en capas.</>, state: { grid: false, scale: 12, row: 6, focus: 'p' }, duration: 5.5, tween: 3 },
  ],
  comparisons: [
    { id: 'kind', label: 'Ruido', options: [{ label: 'Por celda', state: { kind: 'cells' } }, { label: 'Value', state: { kind: 'value' } }, { label: 'Gradient', state: { kind: 'gradient' } }] },
    { id: 'interp', label: 'Rompelo', options: [{ label: 'Quíntica', state: { interp: 'quintic' } }, { label: 'Lineal', state: { interp: 'linear' } }] },
  ],
  challenges: [
    pixelChallenge('smooth', <>Este ruido tiene <b>pliegues</b> en la grilla. Dejalo como el objetivo.</>, { kind: 'gradient', interp: 'linear', grid: false }, { kind: 'gradient', interp: 'quintic', grid: false }, ['Los pliegues salen de cómo se interpola entre esquinas.', 'Usá la quíntica: llega a las esquinas sin pendiente ni curvatura.'], { interp: 'quintic' }),
    pixelChallenge('kind', <>Mismo hash, misma grilla. <b>¿Qué ruido</b> es el objetivo?</>, { kind: 'gradient', interp: 'cubic', grid: false }, { kind: 'value', interp: 'cubic', grid: false }, ['Fijate dónde caen los blancos y negros más fuertes.', 'Caen justo en las esquinas de la grilla: es value noise.'], { kind: 'value' }),
    pixelChallenge('zoom', <>Mismo ruido, <b>otro zoom</b>. Ajustalo al objetivo.</>, { kind: 'gradient', interp: 'quintic', scale: 9, grid: false }, { kind: 'gradient', interp: 'quintic', scale: 4, grid: false }, ['Hay menos manchas: menos celdas.', 'uScale = 4.'], { scale: 4 }),
  ],
  questions: [
    {
      id: 'corner',
      prompt: 'En value noise, ¿cuánto vale el ruido justo en un punto de la grilla?',
      step: 1,
      options: [
        { id: 'hash', label: 'El valor al azar de esa esquina', correct: true, why: 'Ahí f = 0: la interpolación da exactamente el valor de la esquina.' },
        { id: 'half', label: 'Siempre 0.5', why: 'Eso pasa en gradient noise, no en value noise.' },
        { id: 'avg', label: 'El promedio de las cuatro esquinas', why: 'El promedio aparece en el centro de la celda (con interpolación lineal), no en la esquina.' },
      ],
    },
    {
      id: 'grad',
      prompt: 'En gradient noise, ¿cuánto vale dot(pendiente, distancia) justo en la esquina?',
      step: 5,
      options: [
        { id: 'zero', label: '0: la distancia a la esquina es cero', correct: true, why: 'Por eso el ruido pasa por su valor medio en cada punto de la grilla.' },
        { id: 'one', label: '1', why: 'El producto punto con un vector nulo es 0.' },
        { id: 'rand', label: 'Un valor al azar', why: 'Lo al azar es la pendiente; el valor en la esquina siempre es 0.' },
      ],
    },
    {
      id: 'fade',
      prompt: '¿Por qué interpolar con una curva suave y no en línea recta?',
      step: 2,
      options: [
        { id: 'crease', label: 'Para que la pendiente no salte al cruzar de celda: sin pliegues', correct: true, why: 'La lineal cambia de pendiente de golpe en cada borde; la cúbica y la quíntica llegan planas.' },
        { id: 'fast', label: 'Porque es más rápida', why: 'Es un poco más cara; se usa porque se ve mejor.' },
        { id: 'range', label: 'Para que el resultado quede entre 0 y 1', why: 'La lineal también queda entre los valores de las esquinas.' },
      ],
    },
  ],
  uses: [
    {
      tag: 'Juegos',
      title: 'El piso de un nivel infinito',
      body: (
        <>
          Los juegos 2D de correr sin fin (y los mapas de altura en 3D) sacan la altura del piso de un ruido en x: nunca se repite, no hay que guardarlo y es continuo, así que el personaje puede caminarlo. Con un valor por celda serían escalones.
        </>
      ),
      Demo: NoiseTerrain,
    },
    {
      tag: 'Juegos',
      title: 'Sacudón de cámara',
      body: (
        <>
          Un golpe o una explosión sacuden la cámara. Con un número al azar nuevo por frame la imagen salta; con ruido evaluado en el tiempo se sacude suave. La amplitud se multiplica por un "trauma" que baja solo.
        </>
      ),
      code: "import { SimplexNoise } from 'three/addons/math/SimplexNoise.js'\nconst simplex = new SimplexNoise()\nconst shake = simplex.noise(t * 9, 0) // entre −1 y 1, suave en t\ncamera.position.x = base.x + amp * trauma ** 2 * shake",
      Demo: CameraShake,
    },
    {
      tag: 'Motores 3D',
      title: 'Que no se note la textura repetida',
      body: (
        <>
          Una textura de pasto repetida en un terreno grande forma una grilla que el ojo detecta enseguida. Mezclarla con tierra según un ruido de baja frecuencia rompe la repetición con manchas que no se repiten.
        </>
      ),
      code: 'float n = noise(vUv * 4.0);\nvec3 col = mix(grass, dirt, smoothstep(0.4, 0.6, n));',
    },
  ],
  video: { title: 'Noise', source: 'The Book of Shaders, cap. 11 (en inglés)', url: 'https://thebookofshaders.com/11/' },
  links: [{ label: 'Íñigo Quílez: gradient noise y sus derivadas (en inglés)', url: 'https://iquilezles.org/articles/gradientnoise/' }],
})
