'use client'
import { useEffect, useId, useRef, useState } from 'react'
import { Handle, Plot2D, Text } from '@/components/viz/plot2d'
import { DemoNote, PanelSection, Segmented } from '@/components/viz/controls'
import { fmt } from '@/components/viz/colors'
import { compileErrors, ShaderCode, ShaderStage, stateDiff, targetState, type CompileError, type ShaderDef } from '@/components/viz/shader'
import { defineLesson, type DemoProps } from '../types'

/**
 * Tipos y constructores de GLSL. Cada línea del shader se elige de un menú; algunas opciones no
 * compilan. Qué compila y qué no está escrito acá (para el gemelo y los desafíos), y un test de
 * navegador verifica contra el compilador real que esas marcas sean ciertas.
 */
type K = '1.0 / 2.0' | '1 / 2' | 'float(1 / 2)' | 'float(1) / 2.0'
type Ctor = 'vec3(p, k)' | 'vec3(k, p)' | 'vec3(p.x)' | 'vec3(p)' | 'vec3(p, k, 1.0)'
type Op = 'col' | 'col * 0.6' | 'col * vec3(1.0, 0.6, 0.3)' | 'col * 2' | 'col * vec2(1.0)'
type S = { k: K; ctor: Ctor; op: Op; probe: number[]; focus: string }
const initial: S = { k: '1.0 / 2.0', ctor: 'vec3(p, k)', op: 'col', probe: [0.72, 0.3], focus: '' }

type Opt = { type: string; why?: string; error?: string }
const K_OPTS: Record<K, Opt & { value?: number }> = {
  '1.0 / 2.0': { type: 'float / float → float', value: 0.5 },
  '1 / 2': { type: 'int / int → int', error: 'int / int da un int, y GLSL no convierte un int en float por su cuenta.' },
  'float(1 / 2)': { type: 'float(int / int) → float(0)', value: 0, why: 'Compila, pero 1 / 2 ya se dividió como enteros: da 0, no 0.5.' },
  'float(1) / 2.0': { type: 'float / float → float', value: 0.5 },
}
const CTOR_OPTS: Record<Ctor, Opt> = {
  'vec3(p, k)': { type: 'vec2 + float → vec3' },
  'vec3(k, p)': { type: 'float + vec2 → vec3' },
  'vec3(p.x)': { type: 'un float → se copia a los 3' },
  'vec3(p)': { type: 'vec2 → faltan datos', error: 'p aporta 2 componentes y un vec3 necesita 3.' },
  'vec3(p, k, 1.0)': { type: 'vec2 + float + float → sobra', error: 'Con p y k ya hay 3 componentes: el 1.0 sobra, y eso también es un error.' },
}
const OP_OPTS: Record<Op, Opt> = {
  col: { type: 'vec3' },
  'col * 0.6': { type: 'vec3 * float → vec3' },
  'col * vec3(1.0, 0.6, 0.3)': { type: 'vec3 * vec3 → vec3 (por componente)' },
  'col * 2': { type: 'vec3 * int → no existe', error: '2 es un int: no hay vec3 * int. Con 2.0 compila.' },
  'col * vec2(1.0)': { type: 'vec3 * vec2 → no existe', error: 'Los vectores tienen que ser del mismo tamaño.' },
}
export const K_LIST = Object.keys(K_OPTS) as K[]
export const CTOR_LIST = Object.keys(CTOR_OPTS) as Ctor[]
export const OP_LIST = Object.keys(OP_OPTS) as Op[]

/** Las líneas que no compilan en este estado (por marca: 'k', 'ctor', 'op'). */
export const badLines = (s: S) => (['k', 'ctor', 'op'] as const).filter((t) => (t === 'k' ? K_OPTS[s.k] : t === 'ctor' ? CTOR_OPTS[s.ctor] : OP_OPTS[s.op]).error)
export const compiles = (s: S) => badLines(s).length === 0
/** Todas las combinaciones, para verificar `compiles` contra el compilador real. */
export const variants: S[] = K_LIST.flatMap((k) => CTOR_LIST.flatMap((ctor) => OP_LIST.map((op) => ({ ...initial, k, ctor, op }))))

/** Lo que vale cada variable en un píxel (solo si compila). */
export function evalAt(s: S, u: number, v: number) {
  const p = [u, v]
  const k = K_OPTS[s.k].value ?? 0
  const col = s.ctor === 'vec3(p, k)' ? [u, v, k] : s.ctor === 'vec3(k, p)' ? [k, u, v] : [u, u, u]
  const m = s.op === 'col * 0.6' ? [0.6, 0.6, 0.6] : s.op === 'col * vec3(1.0, 0.6, 0.3)' ? [1, 0.6, 0.3] : [1, 1, 1]
  return { p, k, col, out: col.map((c, i) => c * m[i]) }
}

export const shader: ShaderDef<S> = {
  aspect: 1.5,
  body: (s) => `
void main() {
  vec2 p = vUv;  //@p
  float k = ${s.k};  //@k
  vec3 col = ${s.ctor};  //@ctor
  outColor = vec4(${s.op}, 1.0);  //@op
}`,
  uniforms: () => ({}),
  twin: (s) => (u, v) => evalAt(s, u, v).out,
}

/** Un estado que compila para mostrar de fondo cuando el actual no compila. */
const fallback = (s: S): S => ({ ...s, k: K_OPTS[s.k].error ? '1.0 / 2.0' : s.k, ctor: CTOR_OPTS[s.ctor].error ? 'vec3(p, k)' : s.ctor, op: OP_OPTS[s.op].error ? 'col' : s.op })
const errorText = (s: S) => badLines(s).map((t) => (t === 'k' ? K_OPTS[s.k] : t === 'ctor' ? CTOR_OPTS[s.ctor] : OP_OPTS[s.op]).error!)
const vec = (v: readonly number[]) => `(${v.map((x) => fmt(x, 2)).join(', ')})`

/** Los errores que da el compilador real del navegador (se piden después de montar). */
function useCompiler(body: string, ok: boolean) {
  const [log, setLog] = useState<{ body: string; errors: CompileError[] } | null>(null)
  useEffect(() => {
    if (!ok) setLog({ body, errors: compileErrors(body) })
  }, [body, ok])
  return !ok && log?.body === body ? log.errors : null
}

function Demo({ state: s, set, challenge }: DemoProps<S>) {
  const target = targetState(challenge, initial)
  const ok = compiles(s)
  const body = shader.body(s)
  const real = useCompiler(body, ok)
  const last = useRef<S>(initial)
  if (ok) last.current = s
  const shown = ok ? s : { ...fallback(last.current), probe: s.probe }
  const e = evalAt(shown, s.probe[0], s.probe[1])
  const right = s.probe[0] > 0.55
  const overlay =
    target || !ok ? null : (
      <Plot2D view={{ x: [0, 1], y: [0, 1] }} width={720} height={480} grid={false} axes={false} transparent ariaLabel="Valores en un píxel">
        <Text at={s.probe} dx={right ? -14 : 14} dy={-14} anchor={right ? 'end' : 'start'} color="#fff" halo="rgba(0,0,0,0.7)" size={12.5} weight={600}>
          col = {vec(e.col)}
          {s.op !== 'col' && <> → salida {vec(e.out)}</>}
        </Text>
        <Handle at={s.probe} color="#18181b" r={8} onChange={(q) => set({ probe: [Math.max(0, Math.min(1, q[0])), Math.max(0, Math.min(1, q[1]))] })} />
      </Plot2D>
    )
  return (
    <div className="relative">
      <div className={ok ? '' : 'opacity-35 grayscale'}>
        <ShaderStage def={shader} s={shown} target={target} overlay={overlay} />
      </div>
      {!ok && (
        <div data-compile-error className="absolute inset-x-4 bottom-4 rounded-xl bg-zinc-950/95 p-4 text-[13px] text-zinc-200 shadow-[0_10px_30px_-12px_rgba(0,0,0,0.6)] ring-1 ring-rose-500/40">
          <div className="mb-2 flex items-center gap-2 font-semibold text-rose-300">
            <span className="h-2 w-2 rounded-full bg-rose-400" />
            No compila: la GPU no dibuja nada
          </div>
          <ul className="space-y-1 leading-snug">
            {errorText(s).map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
          <div className="mt-3 border-t border-white/10 pt-2 font-mono text-[11.5px] leading-relaxed text-zinc-400">
            <div className="mb-0.5 font-sans text-[11px] uppercase tracking-wide text-zinc-500">El compilador de tu navegador dice</div>
            {real ? real.map((r, i) => <div key={i}>{r.line ? `línea ${r.line}: ` : ''}{r.message}</div>) : '…'}
          </div>
        </div>
      )}
    </div>
  )
}

const ARG = { p: '#2563eb', k: '#d97706', lit: '#71717a' }
const CH = ['#ef4444', '#22c55e', '#3b82f6']
/** Cómo el constructor vuelca sus argumentos, componente a componente, en el vec3. */
function Packing({ s }: { s: S }) {
  const e = evalAt(fallback(s), s.probe[0], s.probe[1])
  const kv = K_OPTS[s.k].value ?? NaN
  const pieces: Array<{ label: string; v: number; c: string }> = {
    'vec3(p, k)': [{ label: 'p.x', v: e.p[0], c: ARG.p }, { label: 'p.y', v: e.p[1], c: ARG.p }, { label: 'k', v: kv, c: ARG.k }],
    'vec3(k, p)': [{ label: 'k', v: kv, c: ARG.k }, { label: 'p.x', v: e.p[0], c: ARG.p }, { label: 'p.y', v: e.p[1], c: ARG.p }],
    'vec3(p.x)': [{ label: 'p.x', v: e.p[0], c: ARG.p }],
    'vec3(p)': [{ label: 'p.x', v: e.p[0], c: ARG.p }, { label: 'p.y', v: e.p[1], c: ARG.p }],
    'vec3(p, k, 1.0)': [{ label: 'p.x', v: e.p[0], c: ARG.p }, { label: 'p.y', v: e.p[1], c: ARG.p }, { label: 'k', v: kv, c: ARG.k }, { label: '1.0', v: 1, c: ARG.lit }],
  }[s.ctor]
  const W = 66, x = (i: number) => 8 + i * (W + 10)
  const scalar = pieces.length === 1
  return (
    <svg viewBox="0 0 320 132" className="block w-full" role="img" aria-label="Cómo el constructor llena el vec3">
      <text x={8} y={10} fontSize={10.5} fill="#a1a1aa" fontFamily="var(--font-mono)">argumentos</text>
      <text x={8} y={128} fontSize={10.5} fill="#a1a1aa" fontFamily="var(--font-mono)">vec3 col</text>
      {[0, 1, 2].map((j) => {
        const from = scalar ? 0 : j
        const has = from < pieces.length
        return has ? <path key={j} d={`M ${x(from) + W / 2} 46 C ${x(from) + W / 2} 64, ${x(j) + W / 2} 64, ${x(j) + W / 2} 84`} fill="none" stroke={pieces[from].c} strokeWidth={2} opacity={0.8} /> : null
      })}
      {pieces.map((pc, i) => {
        const extra = i >= 3
        return (
          <g key={i}>
            <rect x={x(i)} y={18} width={W} height={28} rx={7} fill={extra ? '#fff1f2' : '#fafafa'} stroke={extra ? '#f43f5e' : '#e4e4e7'} strokeDasharray={extra ? '4 3' : undefined} />
            <text x={x(i) + 8} y={36.5} fontSize={11.5} fill={pc.c} fontFamily="var(--font-mono)" fontWeight={700}>{pc.label}</text>
            <text x={x(i) + W - 7} y={36.5} fontSize={11} fill="#52525b" textAnchor="end" fontFamily="var(--font-mono)">{Number.isNaN(pc.v) ? '?' : fmt(pc.v, 2)}</text>
            {extra && <text x={x(i) + W / 2} y={60} fontSize={10.5} fill="#e11d48" textAnchor="middle" fontWeight={600}>sobra</text>}
          </g>
        )
      })}
      {[0, 1, 2].map((j) => {
        const from = scalar ? 0 : j
        const has = from < pieces.length
        return (
          <g key={j}>
            <rect x={x(j)} y={84} width={W} height={28} rx={7} fill={has ? '#fafafa' : '#fff1f2'} stroke={has ? '#e4e4e7' : '#f43f5e'} strokeDasharray={has ? undefined : '4 3'} />
            <text x={x(j) + 8} y={102.5} fontSize={11.5} fill={CH[j]} fontFamily="var(--font-mono)" fontWeight={700}>{'rgb'[j]}</text>
            <text x={x(j) + W - 7} y={102.5} fontSize={11} fill={has ? '#52525b' : '#e11d48'} textAnchor="end" fontFamily={has ? 'var(--font-mono)' : undefined} fontWeight={has ? 400 : 600}>{!has ? 'falta' : Number.isNaN(pieces[from].v) ? '?' : fmt(pieces[from].v, 2)}</text>
          </g>
        )
      })}
    </svg>
  )
}

function Line<T extends string>({ label, value, list, opts, onChange }: { label: string; value: T; list: T[]; opts: Record<T, Opt>; onChange: (v: T) => void }) {
  const o = opts[value]
  return (
    <div className="space-y-1.5">
      <div className="text-[12px] font-medium text-zinc-500">{label}</div>
      <div className="flex flex-wrap gap-1">
        {list.map((v) => (
          <button
            key={v}
            type="button"
            onClick={() => onChange(v)}
            className={
              'rounded-md px-2 py-0.5 font-mono text-[11.5px] ring-1 ring-inset transition-all duration-150 active:scale-[0.97] ' +
              (v === value ? (opts[v].error ? 'bg-rose-50 text-rose-700 ring-rose-300' : 'bg-white text-zinc-900 shadow-[0_1px_2px_rgba(24,24,27,0.08)] ring-zinc-300') : 'bg-zinc-100 text-zinc-500 ring-zinc-200/70 hover:text-zinc-800')
            }
          >
            {v}
          </button>
        ))}
      </div>
      <div className={'font-mono text-[11.5px] ' + (o.error ? 'text-rose-600' : 'text-zinc-500')}>
        {o.type}
        {o.why && <div className="mt-0.5 font-sans text-[12px] text-amber-700">{o.why}</div>}
      </div>
    </div>
  )
}

function Panel({ state: s, set }: DemoProps<S>) {
  const bad = badLines(s)
  return (
    <div className="space-y-4">
      <PanelSection title="El fragment shader">
        <ShaderCode body={shader.body(s)} focus={s.focus} error={bad[0]} />
      </PanelSection>
      <PanelSection title="Elegí cada línea">
        <Line label="float k =" value={s.k} list={K_LIST} opts={K_OPTS} onChange={(k) => set({ k, focus: 'k' })} />
        <Line label="vec3 col =" value={s.ctor} list={CTOR_LIST} opts={CTOR_OPTS} onChange={(ctor) => set({ ctor, focus: 'ctor' })} />
        <Line label="outColor = vec4(…, 1.0)" value={s.op} list={OP_LIST} opts={OP_OPTS} onChange={(op) => set({ op, focus: 'op' })} />
      </PanelSection>
      <PanelSection title="El constructor, componente por componente">
        <Packing s={s} />
      </PanelSection>
    </div>
  )
}


/* ---------- ¿Dónde se usa? ---------- */

const TINTS = {
  neutro: [1, 1, 1],
  sepia: [1, 0.6, 0.3],
  frío: [0.7, 0.9, 1.15],
  noche: [0.35, 0.45, 0.8],
} as const
type Tint = keyof typeof TINTS

/** Una "foto" vectorial: cielo, sol, montañas y un lago. */
function Landscape({ uid }: { uid: string }) {
  return (
    <>
      <defs>
        <linearGradient id={`${uid}-sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7fb2e5" />
          <stop offset="1" stopColor="#f6dcb4" />
        </linearGradient>
        <linearGradient id={`${uid}-lake`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#6f9cc4" />
          <stop offset="1" stopColor="#3d6489" />
        </linearGradient>
      </defs>
      <rect width={560} height={250} fill={`url(#${uid}-sky)`} />
      <circle cx={400} cy={92} r={34} fill="#fff3c4" />
      <polygon points="0,170 70,110 130,150 210,80 300,160 370,120 450,165 520,105 560,135 560,200 0,200" fill="#8f9fc0" />
      <polygon points="0,200 60,160 150,185 240,140 330,190 420,150 500,185 560,165 560,205 0,205" fill="#4f6d58" />
      <rect y={200} width={560} height={50} fill={`url(#${uid}-lake)`} />
      <rect x={330} y={212} width={140} height={4} rx={2} fill="#fff3c4" opacity={0.7} />
      <rect x={360} y={224} width={90} height={3} rx={1.5} fill="#fff3c4" opacity={0.5} />
    </>
  )
}

/** Post-procesado: col * vec3(r, g, b), a la derecha de una línea que se arrastra. */
function TintPhoto() {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '')
  const [tint, setTint] = useState<Tint>('sepia')
  const [split, setSplit] = useState(250)
  const [r, g, b] = TINTS[tint]
  return (
    <div>
      <svg
        viewBox="0 0 560 250"
        className="block w-full cursor-ew-resize touch-none select-none"
        role="img"
        aria-label="Foto con y sin tinte multiplicado por un vec3"
        onPointerMove={(e) => {
          if (e.pointerType === 'mouse' || e.buttons) {
            const rc = e.currentTarget.getBoundingClientRect()
            setSplit(Math.round(Math.max(0, Math.min(560, ((e.clientX - rc.left) / rc.width) * 560))))
          }
        }}
      >
        <defs>
          <filter id={`${uid}-tint`} colorInterpolationFilters="sRGB">
            <feColorMatrix type="matrix" values={`${r} 0 0 0 0  0 ${g} 0 0 0  0 0 ${b} 0 0  0 0 0 1 0`} />
          </filter>
          <clipPath id={`${uid}-right`}>
            <rect x={split} width={560 - split} height={250} />
          </clipPath>
        </defs>
        <Landscape uid={uid} />
        <g clipPath={`url(#${uid}-right)`} filter={`url(#${uid}-tint)`}>
          <Landscape uid={`${uid}b`} />
        </g>
        <line x1={split} x2={split} y1={0} y2={250} stroke="#fff" strokeWidth={2} />
        <text x={10} y={20} fontSize={11.5} fill="#fff" stroke="rgba(0,0,0,0.45)" strokeWidth={3} paintOrder="stroke" fontFamily="var(--font-mono)">col</text>
        <text x={550} y={20} fontSize={11.5} textAnchor="end" fill="#fff" stroke="rgba(0,0,0,0.45)" strokeWidth={3} paintOrder="stroke" fontFamily="var(--font-mono)">
          col * vec3({r.toFixed(2)}, {g.toFixed(2)}, {b.toFixed(2)})
        </text>
      </svg>
      <div className="flex flex-wrap items-center gap-2 px-4 pt-2">
        <Segmented value={tint} onChange={setTint} size="sm" options={(Object.keys(TINTS) as Tint[]).map((t) => ({ value: t, label: t }))} />
      </div>
      <DemoNote>mové el cursor para correr la línea · elegí un tinte · vec3 * vec3 escala cada canal por separado</DemoNote>
    </div>
  )
}

const diffTo = (t: Partial<S>) => (s: S) => (compiles(s) ? stateDiff(shader, s, { ...initial, ...t }) : 1)
const pixelChallenge = (id: string, goal: React.ReactNode, setup: Partial<S>, t: Partial<S>, hints: string[], solution: Partial<S>) => ({
  id,
  goal,
  setup,
  target: { state: t },
  score: (s: S) => 1 - diffTo(t)(s),
  solved: (s: S) => diffTo(t)(s) < 0.01,
  readout: (s: S) => (compiles(s) ? <>{fmt((1 - diffTo(t)(s)) * 100, 1)}% de los píxeles iguales</> : <>No compila: 0%</>),
  hints,
  solution,
})

export default defineLesson<S>({
  id: 'm03.09',
  module: 'm03',
  slug: 'tipos-y-constructores',
  number: '03.09',
  title: 'Tipos y constructores',
  intro: (
    <>
      En GLSL cada valor tiene un <b>tipo</b> fijo (<code>float</code>, <code>int</code>, <code>vec3</code>…) y el compilador no convierte solo entre ellos: <code>1</code> no es <code>1.0</code>. Los vectores se arman con <b>constructores</b> que vuelcan sus argumentos en orden.
    </>
  ),
  initial,
  Demo,
  Panel,
  steps: [
    { caption: <><code>p</code> es un <code>vec2</code>, <code>k</code> un <code>float</code> y <code>col</code> un <code>vec3</code>. El constructor <code>vec3(p, k)</code> pega los dos componentes de p y después k.</>, state: { ...initial, focus: 'ctor' }, duration: 6.5 },
    { caption: <>Con <code>1 / 2</code> los dos son <code>int</code> y el resultado también. GLSL no convierte un int en float por su cuenta: <b>no compila</b>, y no se dibuja nada.</>, state: { k: '1 / 2', focus: 'k' }, duration: 7 },
    { caption: <>Con <code>float(…)</code> la conversión es explícita y compila. Pero <code>1 / 2</code> ya se dividió como enteros: da 0, y el azul se apaga.</>, state: { k: 'float(1 / 2)' }, duration: 7 },
    { caption: <>Con literales float vuelve el 0.5. Un constructor con <b>un solo escalar</b> lo copia en los tres componentes: gris.</>, state: { k: '1.0 / 2.0', ctor: 'vec3(p.x)', focus: 'ctor' }, duration: 6.5 },
    { caption: <><code>vec3(p)</code> aporta solo dos componentes: <b>falta</b> uno. Un constructor tiene que llenar el vector entero (salvo con un escalar solo).</>, state: { ctor: 'vec3(p)' }, duration: 6.5 },
    { caption: <>Los argumentos se vuelcan <b>en orden</b>: con <code>vec3(k, p)</code> el 0.5 va al rojo y p se corre a verde y azul.</>, state: { ctor: 'vec3(k, p)' }, duration: 6 },
    { caption: <>Vector por escalar multiplica cada componente: <code>col * 0.6</code> oscurece todo por igual.</>, state: { op: 'col * 0.6', focus: 'op' }, duration: 5.5 },
    { caption: <><code>vec3 * vec3</code> multiplica <b>componente a componente</b> (no es producto punto): cada canal se escala distinto.</>, state: { op: 'col * vec3(1.0, 0.6, 0.3)' }, duration: 6 },
    { caption: <>Y <code>col * 2</code> no compila: 2 es un int y no existe vec3 * int. Con <code>2.0</code> sí.</>, state: { op: 'col * 2' }, duration: 6 },
  ],
  comparisons: [
    { id: 'k', label: 'k', options: [{ label: '1.0 / 2.0', state: { k: '1.0 / 2.0' } }, { label: 'float(1 / 2)', state: { k: 'float(1 / 2)' } }, { label: '1 / 2', state: { k: '1 / 2' } }] },
    { id: 'ctor', label: 'Constructor', options: [{ label: 'vec3(p, k)', state: { ctor: 'vec3(p, k)' } }, { label: 'vec3(k, p)', state: { ctor: 'vec3(k, p)' } }, { label: 'vec3(p.x)', state: { ctor: 'vec3(p.x)' } }] },
  ],
  challenges: [
    pixelChallenge('half', <>En el objetivo el azul vale <b>0.5</b> en todo el cuadro, pero acá sale 0. Arreglá la línea de <code>k</code>.</>, { k: 'float(1 / 2)' }, {}, ['Compila, así que el problema no es de tipos sino de cuándo se divide.', '1 / 2 entre enteros es 0; float(0) es 0.0. Hay que dividir floats: 1.0 / 2.0.'], { k: '1.0 / 2.0' }),
    pixelChallenge('order', <>Este constructor <b>no compila</b>. Arreglalo para que dé el objetivo.</>, { ctor: 'vec3(p)' }, { ctor: 'vec3(k, p)' }, ['Falta un componente: hay que sumar k.', 'En el objetivo el rojo es parejo (0.5) y el verde crece hacia la derecha: k va primero.'], { ctor: 'vec3(k, p)' }),
    pixelChallenge('tint', <>Que compile y que dé el <b>objetivo</b>: un degradé gris teñido de sepia.</>, { op: 'col * 2' }, { ctor: 'vec3(p.x)', op: 'col * vec3(1.0, 0.6, 0.3)' }, ['Primero lo gris: un solo escalar en el constructor.', 'Sepia es más rojo que verde y más verde que azul: multiplicá por un vec3 distinto en cada canal.'], { ctor: 'vec3(p.x)', op: 'col * vec3(1.0, 0.6, 0.3)' }),
  ],
  questions: [
    {
      id: 'lit',
      prompt: '¿Compila float x = 1; en GLSL ES 3.00 (WebGL2)?',
      step: 1,
      options: [
        { id: 'no', label: 'No: 1 es un int y no se convierte solo', correct: true, why: 'No hay conversión implícita de int a float. Se escribe 1.0 o float(1).' },
        { id: 'yes', label: 'Sí: el compilador lo pasa a 1.0', why: 'En C sí pasaría; en GLSL ES no, y por eso confunde.' },
        { id: 'zero', label: 'Sí, pero vale 0.0', why: 'No llega a valer nada: es un error de compilación.' },
      ],
    },
    {
      id: 'intdiv',
      prompt: '¿Cuánto vale float(1 / 2)?',
      step: 2,
      options: [
        { id: 'zero', label: '0.0', correct: true, why: 'Primero se divide entre enteros (da 0) y recién después se convierte.' },
        { id: 'half', label: '0.5', why: 'Para 0.5 hay que dividir floats: 1.0 / 2.0.' },
        { id: 'err', label: 'No compila', why: 'float(…) convierte de forma explícita: es legal.' },
      ],
    },
    {
      id: 'scalar',
      prompt: '¿Qué da vec3(0.5)?',
      step: 3,
      options: [
        { id: 'all', label: 'vec3(0.5, 0.5, 0.5)', correct: true, why: 'Un escalar solo se copia en todos los componentes.' },
        { id: 'first', label: 'vec3(0.5, 0.0, 0.0)', why: 'No rellena con ceros: con un escalar solo lo repite.' },
        { id: 'err', label: 'Error: faltan datos', why: 'Faltaría con dos o más argumentos que no alcanzan; un escalar solo es la excepción.' },
      ],
    },
    {
      id: 'mul',
      prompt: '¿Cuánto da vec3(1.0, 2.0, 3.0) * vec3(2.0, 0.5, 1.0)?',
      step: 7,
      options: [
        { id: 'cw', label: 'vec3(2.0, 1.0, 3.0)', correct: true, why: 'Componente a componente: 1·2, 2·0.5, 3·1.' },
        { id: 'dot', label: '6.0', why: 'Eso sería el producto punto (dot en GLSL), que suma los productos. * no suma.' },
        { id: 'err', label: 'No compila', why: 'Son del mismo tamaño: se multiplican componente a componente.' },
      ],
    },
  ],
  uses: [
    {
      tag: 'Creative dev',
      title: 'Teñir la imagen en un post-procesado',
      body: (
        <>
          El último pase de una escena (el que corre sobre la imagen ya dibujada) suele dar el tono: sepia, noche, un frío de película. Es multiplicar el color por un <code>vec3</code> distinto en cada canal; con un escalar solo, oscurece todo por igual.
        </>
      ),
      code: 'vec3 col = texture(tDiffuse, vUv).rgb;\noutColor = vec4(col * vec3(1.0, 0.6, 0.3), 1.0);',
      Demo: TintPhoto,
    },
    {
      tag: 'Creative dev',
      title: 'Portar un shader de Shadertoy',
      body: (
        <>
          En Shadertoy <code>iResolution</code> es un <b>vec3</b>: <code>fragCoord / iResolution</code> divide un vec2 por un vec3 y no compila; va <code>.xy</code>. Y el clásico <code>iTime * 2</code> tampoco: float por int. Son los dos errores que más aparecen al pasarlo a un <code>ShaderMaterial</code>.
        </>
      ),
      code: 'vec2 uv = fragCoord / iResolution.xy;  // vec2 / vec2\nfloat t = iTime * 2.0;                 // float * float',
    },
    {
      tag: 'Motores 3D',
      title: 'De vec3 a vec4 en cada vértice',
      body: (
        <>
          Todo vertex shader de three.js termina así: <code>position</code> es un vec3 y las matrices son de 4×4, así que el constructor arma un <code>vec4</code> pegándole <b>w = 1.0</b> (un punto; con 0.0 sería una dirección y no se trasladaría).
        </>
      ),
      code: 'vec4 p = vec4(position, 1.0); // vec3 + float → vec4\ngl_Position = projectionMatrix * modelViewMatrix * p;',
    },
  ],
  video: { title: 'Hola mundo: tipos, vec4 y por qué escribir 1.0', source: 'The Book of Shaders, cap. 2 (en español)', url: 'https://thebookofshaders.com/02/?lan=es' },
  links: [{ label: 'LearnOpenGL: Shaders (tipos, vectores y constructores, en inglés)', url: 'https://learnopengl.com/Getting-started/Shaders' }],
})
