'use client'
import { MeshStage, meshStateDiff, type Mesh, type MeshDef } from '@/components/viz/mesh'
import { Arrow, Dot, Handle, Plot2D, Polygon, Segment, Text } from '@/components/viz/plot2d'
import { DemoNote, Eq, PanelSection, Segmented, Slider, Toggle } from '@/components/viz/controls'
import { fmt } from '@/components/viz/colors'
import { ShaderCode, targetState } from '@/components/viz/shader'
import { useState } from 'react'
import { defineLesson, type DemoProps } from '../types'

type P2 = [number, number]
type Fill = 'interp' | 'none'
/** A, B, C: el triángulo. P: el punto. iso: la grilla de pesos. frame: los ejes B − A y C − A. */
type S = { A: P2; B: P2; C: P2; P: P2; fill: Fill; wire: number; areas: boolean; iso: boolean; frame: boolean; focus: string }

const ASPECT = 1.5
const VIEW = { x: [-ASPECT, ASPECT] as [number, number], y: [-1, 1] as [number, number] }
const A0: P2 = [-1.0, -0.66], B0: P2 = [1.05, -0.52], C0: P2 = [0.05, 0.78]
const initial: S = { A: A0, B: B0, C: C0, P: [0.12, -0.08], fill: 'none', wire: 0, areas: true, iso: false, frame: false, focus: '' }

/** Colores de los vértices (y de sus pesos). */
const CA = [0.9, 0.36, 0.31], CB = [0.16, 0.6, 0.53], CC = [0.37, 0.42, 0.9]
const hex = (c: number[]) => `#${c.map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('')}`
const COL = { a: hex(CA), b: hex(CB), c: hex(CC) }

/* ---------------- Las cuentas ---------------- */

/** Área con signo (la mitad del producto cruz): positiva si a → b → c gira antihorario. */
export const area = (a: P2, b: P2, c: P2) => ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2
/** Las baricéntricas de p: cada peso es el área del triángulo opuesto sobre el área total. */
export function bary(s: Pick<S, 'A' | 'B' | 'C'>, p: P2): [number, number, number] {
  const T = area(s.A, s.B, s.C)
  if (Math.abs(T) < 1e-9) return [1 / 3, 1 / 3, 1 / 3]
  return [area(p, s.B, s.C) / T, area(s.A, p, s.C) / T, area(s.A, s.B, p) / T]
}
/** El punto con pesos (α, β, γ). */
export const fromBary = (s: Pick<S, 'A' | 'B' | 'C'>, [a, b, c]: number[]): P2 => [a * s.A[0] + b * s.B[0] + c * s.C[0], a * s.A[1] + b * s.B[1] + c * s.C[1]]
const r2 = (v: number) => Math.round(v * 100) / 100
const clampView = (p: P2): P2 => [r2(Math.max(-ASPECT, Math.min(ASPECT, p[0]))), r2(Math.max(-1, Math.min(1, p[1])))]

/* ---------------- El triángulo en la GPU ---------------- */

const WIRE = (s: S) => Math.max(0, s.wire)
const FRAG = (s: S) => `in vec3 vBary;  // (α, β, γ), interpolado por la GPU
out vec4 outColor;

void main() {
${
  s.fill === 'interp'
    ? `  vec3 color = vBary.x * vec3(${CA.join(', ')})   //@interp
              + vBary.y * vec3(${CB.join(', ')})   //@interp
              + vBary.z * vec3(${CC.join(', ')});  //@interp`
    : `  vec3 color = vec3(1.0);`
}
${
  WIRE(s) > 0.001
    ? `  float d = min(min(vBary.x, vBary.y), vBary.z);  //@wire
  float edge = 1.0 - smoothstep(${fmt(WIRE(s) * 0.5, 3)}, ${fmt(WIRE(s), 3)}, d);  //@wire
  color = mix(color, vec3(0.1), edge);  //@wire`
    : '  // sin wireframe'
}
  outColor = vec4(color, 1.0);
}`
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
export const mesh: MeshDef<S> = {
  aspect: ASPECT,
  background: [0.98, 0.98, 0.97],
  mesh: (s): Mesh => ({
    key: `tri:${[...s.A, ...s.B, ...s.C].join(',')}`,
    attribs: { aPos: { size: 2, data: [...s.A, ...s.B, ...s.C] }, aBary: { size: 3, data: [1, 0, 0, 0, 1, 0, 0, 0, 1] } },
    index: [0, 1, 2],
  }),
  vertex: () => `in vec2 aPos;
in vec3 aBary;
out vec3 vBary;

void main() {
  vBary = aBary;
  gl_Position = vec4(aPos.x / ${ASPECT.toFixed(1)}, aPos.y, 0.0, 1.0);
}`,
  fragment: FRAG,
  uniforms: () => ({}),
  twinVertex: (_s, a) => {
    const p = a('aPos')
    return { pos: [p[0] / ASPECT, p[1], 0, 1], out: a('aBary') }
  },
  twinFragment: (s, v) => {
    let col = s.fill === 'interp' ? [0, 1, 2].map((k) => v[0] * CA[k] + v[1] * CB[k] + v[2] * CC[k]) : [1, 1, 1]
    const w = WIRE(s)
    if (w > 0.001) {
      const w0 = Number(fmt(w * 0.5, 3)), w1 = Number(fmt(w, 3))
      const e = 1 - smooth(w0, w1, Math.min(v[0], v[1], v[2]))
      col = col.map((c) => c + (0.1 - c) * e)
    }
    return col
  },
}

/* ---------------- Overlay ---------------- */

/** Recta donde el peso del vértice k vale t: paralela al lado opuesto. */
function isoLine(s: S, k: 0 | 1 | 2, t: number): [P2, P2] {
  const w = (o: number) => {
    const x = [0, 0, 0]
    x[k] = t
    const others = [0, 1, 2].filter((j) => j !== k)
    x[others[0]] = (1 - t) * o
    x[others[1]] = (1 - t) * (1 - o)
    return fromBary(s, x)
  }
  return [w(-6), w(7)]
}
/** Qué significa cada peso negativo: de qué lado se salió P. */
const OUT_SIDE = ['α < 0 (cruzó BC, lejos de A)', 'β < 0 (cruzó AC, lejos de B)', 'γ < 0 (cruzó AB, lejos de C)']
const ISO_T = [-1, -0.75, -0.5, -0.25, 0.25, 0.5, 0.75, 1.25, 1.5, 1.75]

function Overlay({ s, set, challenge }: { s: S; set: DemoProps<S>['set']; challenge: DemoProps<S>['challenge'] }) {
  const [a, b, c] = bary(s, s.P)
  const inside = a >= 0 && b >= 0 && c >= 0
  const mid = (p: P2, q: P2, r: P2): P2 => [(p[0] + q[0] + r[0]) / 3, (p[1] + q[1] + r[1]) / 3]
  const target = challenge?.id === 'weights' ? fromBary(s, W_GOAL) : challenge?.id === 'outside' ? fromBary(s, OUT_GOAL) : null
  const vertex = (key: 'A' | 'B' | 'C', color: string) => (
    <Handle at={s[key]} color={color} r={6} label={key} onChange={(p) => set({ [key]: clampView(p) } as Partial<S>)} />
  )
  return (
    <Plot2D view={VIEW} width={720} height={480} grid={false} axes={false} transparent ariaLabel="Triángulo y punto P">
      {s.iso &&
        ([0, 1, 2] as const).map((k) =>
          ISO_T.map((t) => {
            const [p, q] = isoLine(s, k, t)
            return <Segment key={`${k}:${t}`} a={p} b={q} color={[COL.a, COL.b, COL.c][k]} width={t === 0.5 ? 1.6 : 1.1} opacity={0.6} dashed={t < 0 || t > 1} />
          }),
        )}
      {s.areas && (
        <>
          <Polygon points={[s.P, s.B, s.C]} fill={COL.a} stroke={COL.a} width={1} opacity={0.22} />
          <Polygon points={[s.A, s.P, s.C]} fill={COL.b} stroke={COL.b} width={1} opacity={0.22} />
          <Polygon points={[s.A, s.B, s.P]} fill={COL.c} stroke={COL.c} width={1} opacity={0.22} />
          <Text at={mid(s.P, s.B, s.C)} size={13} color={COL.a} anchor="middle" weight={700}>{`α ${fmt(a, 2)}`}</Text>
          <Text at={mid(s.A, s.P, s.C)} size={13} color={COL.b} anchor="middle" weight={700}>{`β ${fmt(b, 2)}`}</Text>
          <Text at={mid(s.A, s.B, s.P)} size={13} color={COL.c} anchor="middle" weight={700}>{`γ ${fmt(c, 2)}`}</Text>
        </>
      )}
      <Polygon points={[s.A, s.B, s.C]} stroke="#18181b" width={1.6} />
      {s.frame && (
        <>
          <Arrow from={s.A} to={[s.A[0] + b * (s.B[0] - s.A[0]), s.A[1] + b * (s.B[1] - s.A[1])]} color={COL.b} width={2.6} />
          <Arrow from={[s.A[0] + b * (s.B[0] - s.A[0]), s.A[1] + b * (s.B[1] - s.A[1])]} to={s.P} color={COL.c} width={2.6} />
          <Segment a={s.A} b={s.B} color={COL.b} width={1} dashed />
          <Segment a={s.A} b={s.C} color={COL.c} width={1} dashed />
        </>
      )}
      {target && <Dot at={target} r={9} color="#d97706" hollow />}
      {vertex('A', COL.a)}
      {vertex('B', COL.b)}
      {vertex('C', COL.c)}
      <Handle at={s.P} color="#18181b" r={6} label="P" onChange={(p) => set({ P: clampView(p), focus: 'areas' })} />
      {!inside && (
        <Text at={[-1.44, 0.9]} size={12} color="#b91c1c">
          {`P está afuera: ${OUT_SIDE.filter((_, k) => [a, b, c][k] < 0).join(' y ')}`}
        </Text>
      )}
    </Plot2D>
  )
}

function Demo({ state: s, set, challenge }: DemoProps<S>) {
  const target = challenge?.id === 'wire' ? targetState(challenge, initial) : null
  return <MeshStage def={mesh} s={s} target={target} overlay={<Overlay s={s} set={set} challenge={challenge} />} />
}

/* ---------------- Panel ---------------- */

function Bar({ label, v, color }: { label: string; v: number; color: string }) {
  const x = Math.max(-1, Math.min(1.5, v))
  const zero = 40 // % donde está el 0 (la barra va de −1 a 1.5)
  const left = x >= 0 ? zero : zero + (x / 2.5) * 100
  const width = (Math.abs(x) / 2.5) * 100
  return (
    <div className="flex items-center gap-2 font-mono text-[12px] tabular-nums">
      <span className="w-3 font-semibold" style={{ color }}>
        {label}
      </span>
      <div className="relative h-3 flex-1 rounded-full bg-zinc-100">
        <div className="absolute top-0 h-3 rounded-full" style={{ left: `${left}%`, width: `${width}%`, background: v < 0 ? '#ef4444' : color }} />
        <div className="absolute top-[-2px] h-4 w-px bg-zinc-400" style={{ left: `${zero}%` }} />
        <div className="absolute top-[-2px] h-4 w-px bg-zinc-300" style={{ left: `${zero + 40}%` }} />
      </div>
      <span className={`w-12 text-right ${v < 0 ? 'text-red-600' : 'text-zinc-700'}`}>{fmt(v, 2)}</span>
    </div>
  )
}

function Panel({ state: s, set }: DemoProps<S>) {
  const [a, b, c] = bary(s, s.P)
  const setBG = (nb: number, nc: number) => set({ P: clampView(fromBary(s, [1 - nb - nc, nb, nc])), focus: 'frame' })
  return (
    <div className="space-y-4">
      <PanelSection title="Los pesos de P">
        <Eq className="text-[12px]">P = α·A + β·B + γ·C,  α + β + γ = 1</Eq>
        <div className="space-y-1.5 pt-1">
          <Bar label="α" v={a} color={COL.a} />
          <Bar label="β" v={b} color={COL.b} />
          <Bar label="γ" v={c} color={COL.c} />
        </div>
        <p className="text-[12px] leading-5 text-zinc-500">
          α = área(P, B, C) / área(A, B, C) = {fmt(area(s.P, s.B, s.C), 3)} / {fmt(area(s.A, s.B, s.C), 3)}
        </p>
      </PanelSection>
      <PanelSection title="Como coordenadas">
        <Eq className="text-[12px]">P = A + β·(B − A) + γ·(C − A)</Eq>
        <Slider label="β" value={b} min={-1} max={1.5} step={0.01} color={COL.b} onChange={(nb) => setBG(nb, c)} />
        <Slider label="γ" value={c} min={-1} max={1.5} step={0.01} color={COL.c} onChange={(nc) => setBG(b, nc)} />
        <Toggle label="Ver los ejes B − A y C − A" value={s.frame} onChange={(frame) => set({ frame, focus: 'frame' })} />
        <Toggle label="Ver la grilla de pesos" value={s.iso} onChange={(iso) => set({ iso })} hint="Rectas donde un peso vale −1, −0.75, … 1.75. Punteadas: afuera del triángulo." />
        <Toggle label="Ver las tres áreas" value={s.areas} onChange={(areas) => set({ areas, focus: 'areas' })} />
      </PanelSection>
      <PanelSection title="En el fragment shader">
        <Segmented value={s.fill} onChange={(fill) => set({ fill, focus: fill === 'interp' ? 'interp' : '' })} size="sm" options={[{ value: 'none', label: 'Sin color' }, { value: 'interp', label: 'Interpolar colores' }]} />
        <Slider label="Wireframe (en pesos)" value={s.wire} min={0} max={0.2} step={0.01} format={(v) => (v < 0.005 ? 'apagado' : fmt(v, 2))} onChange={(wire) => set({ wire, focus: 'wire' })} />
        <ShaderCode body={FRAG(s)} focus={s.focus} uniforms={{}} />
      </PanelSection>
    </div>
  )
}

/* ---------------- Desafíos ---------------- */

const W_GOAL = [0.2, 0.5, 0.3]
const OUT_GOAL = [1, -0.5, 0.5]
const dev = (goal: number[]) => (s: S) => {
  const w = bary(s, s.P)
  return Math.max(...w.map((x, i) => Math.abs(x - goal[i])))
}
const WIRE_T: Partial<S> = { fill: 'none', wire: 0.08, areas: false, iso: false, frame: false }
const diffWire = (s: S) => meshStateDiff(mesh, s, { ...s, ...WIRE_T })
const CENTROID: P2 = [r2((A0[0] + B0[0] + C0[0]) / 3), r2((A0[1] + B0[1] + C0[1]) / 3)]
const near = (k: number): P2 => clampView(fromBary(initial, [k, (1 - k) / 2, (1 - k) / 2]))

/* ---------------- ¿Dónde se usa? ---------------- */

/** Un terreno chico visto desde arriba: 4 × 3 vértices con altura, 12 triángulos. */
const TV: { p: P2; h: number }[] = [
  [-2.4, -1.2, 0.2], [-0.8, -1.25, 0.5], [0.85, -1.15, 0.3], [2.4, -1.2, 0.1],
  [-2.35, 0.05, 0.6], [-0.7, -0.1, 1.8], [0.75, 0.15, 1.1], [2.35, -0.05, 0.4],
  [-2.4, 1.2, 0.3], [-0.85, 1.15, 0.9], [0.8, 1.25, 2.2], [2.4, 1.2, 0.8],
].map(([x, y, h]) => ({ p: [x, y] as P2, h }))
const TT: [number, number, number][] = []
for (let j = 0; j < 2; j++)
  for (let i = 0; i < 3; i++) {
    const a = j * 4 + i
    TT.push([a, a + 1, a + 5], [a, a + 5, a + 4])
  }
const hColor = (h: number) => {
  const t = Math.min(1, h / 2.2)
  return `rgb(${Math.round(120 + 110 * t)},${Math.round(175 - 20 * t)},${Math.round(110 - 30 * t)})`
}

function TerrainHeight() {
  const [P, setP] = useState<P2>([0.35, 0.25])
  let found = -1, w: [number, number, number] = [0, 0, 0]
  TT.forEach((t, i) => {
    const b = bary({ A: TV[t[0]].p, B: TV[t[1]].p, C: TV[t[2]].p }, P)
    if (found < 0 && b.every((x) => x >= -1e-9)) [found, w] = [i, b]
  })
  const tri = found >= 0 ? TT[found] : null
  const h = tri ? w[0] * TV[tri[0]].h + w[1] * TV[tri[1]].h + w[2] * TV[tri[2]].h : 0
  return (
    <div>
      <Plot2D view={{ x: [-2.8, 2.8], y: [-1.4, 1.4] }} width={560} height={280} axes={false} grid={false} ariaLabel="La altura del jugador sobre un terreno de triángulos">
        {TT.map((t, i) => (
          <Polygon key={i} points={t.map((k) => TV[k].p)} fill={hColor((TV[t[0]].h + TV[t[1]].h + TV[t[2]].h) / 3)} stroke="#fff" width={1.5} opacity={i === found ? 1 : 0.55} />
        ))}
        {tri && <Polygon points={tri.map((k) => TV[k].p)} stroke="#18181b" width={2} />}
        {tri && tri.map((k, j) => <Segment key={j} a={P} b={TV[k].p} color="#18181b" width={1} dashed />)}
        {TV.map((v, k) => (
          <g key={k}>
            <Dot at={v.p} r={3.5} color="#18181b" />
            <Text at={v.p} dx={k % 4 === 3 ? -6 : 6} dy={k < 4 ? 14 : -7} anchor={k % 4 === 3 ? 'end' : 'start'} size={11} color={tri?.includes(k) ? '#18181b' : '#52525b'} weight={tri?.includes(k) ? 700 : 500}>
              {`h ${fmt(v.h, 1)}`}
            </Text>
          </g>
        ))}
        <Handle at={P} color="#d97706" r={7} snap={0.02} onChange={(p) => setP([Math.max(-2.7, Math.min(2.7, p[0])), Math.max(-1.35, Math.min(1.35, p[1]))])} />
        {tri && (
          <Text at={P} dx={12} dy={-12} size={12.5} color="#b45309" weight={700}>
            {`altura ${fmt(h, 2)}`}
          </Text>
        )}
      </Plot2D>
      <DemoNote>
        arrastrá al jugador ·{' '}
        {tri
          ? `pesos (${fmt(w[0], 2)}, ${fmt(w[1], 2)}, ${fmt(w[2], 2)}) → altura = ${fmt(w[0], 2)}·${fmt(TV[tri[0]].h, 1)} + ${fmt(w[1], 2)}·${fmt(TV[tri[1]].h, 1)} + ${fmt(w[2], 2)}·${fmt(TV[tri[2]].h, 1)} = ${fmt(h, 2)}`
          : 'fuera del terreno: ningún triángulo tiene los tres pesos ≥ 0'}
      </DemoNote>
    </div>
  )
}

export default defineLesson<S>({
  id: 'm04.08',
  module: 'm04',
  slug: 'baricentricas',
  number: '04.08',
  title: 'Coordenadas baricéntricas',
  intro: (
    <>
      Un triángulo trae su propio sistema de coordenadas: cada punto es una <b>mezcla</b> de los tres vértices, con pesos que suman 1. Con esos pesos la GPU interpola todo y decide qué está adentro.
    </>
  ),
  initial,
  Demo,
  Panel,
  steps: [
    { caption: <>Cualquier punto se escribe con los tres vértices: <b>P = α·A + β·B + γ·C</b>, con α + β + γ = 1. Esos tres números son sus coordenadas baricéntricas.</>, state: { ...initial }, duration: 6 },
    { caption: <>Cada peso es un área: α es el triángulo (P, B, C), el que <b>no toca</b> a A, dividido por el área total. Cuanto más cerca de A, más grande.</>, state: { P: near(0.8), focus: 'areas' }, duration: 6.5, tween: 2 },
    { caption: <>En A mismo, α = 1 y los otros dos valen 0. En el centroide, los tres valen 1/3.</>, state: { P: CENTROID }, duration: 5.5, tween: 2 },
    { caption: <>Las rectas donde α no cambia son <b>paralelas al lado BC</b>. Con los tres pesos sale una grilla propia del triángulo.</>, state: { iso: true, areas: false }, duration: 6.5 },
    { caption: <>Como α = 1 − β − γ, alcanzan dos números: <b>P = A + β·(B − A) + γ·(C − A)</b>. Son ejes con origen en A, torcidos según el triángulo.</>, state: { frame: true, P: clampView(fromBary(initial, [0.25, 0.45, 0.3])), focus: 'frame' }, duration: 7, tween: 2 },
    { caption: <>Afuera también funciona, pero algún peso queda <b>negativo</b>. Acá β &lt; 0: P cruzó la recta AC y quedó del lado opuesto a B. "Adentro" es exactamente "los tres ≥ 0": el test del rasterizador.</>, state: { P: clampView(fromBary(initial, [0.7, -0.35, 0.65])) }, duration: 6.5, tween: 2 },
    { caption: <>Interpolar es usar los pesos: <b>color = α·cA + β·cB + γ·cC</b>. Lo mismo con uv, normales y cualquier varying (en 3D, con corrección de perspectiva).</>, state: { frame: false, iso: false, areas: true, P: CENTROID, fill: 'interp', focus: 'interp' }, duration: 7, tween: 1 },
    { caption: <>Con un atributo (1, 0, 0), (0, 1, 0), (0, 0, 1), el shader recibe (α, β, γ). Si el menor es chico, el píxel está cerca de un borde: un <b>wireframe</b> sin dibujar líneas.</>, state: { fill: 'none', wire: 0.08, areas: false, focus: 'wire' }, duration: 7, tween: 1 },
    { caption: <>Ojo: el grosor está en pesos, no en píxeles. En un triángulo más grande, el borde engorda (con <code>fwidth()</code> se puede pasar a píxeles).</>, state: { A: [-1.4, -0.9], B: [1.4, -0.8], C: [0.1, 0.95] }, duration: 6, tween: 2 },
  ],
  comparisons: [
    { id: 'fill', label: 'Fragment shader', options: [{ label: 'Sin color', state: { fill: 'none' as Fill } }, { label: 'Interpolar', state: { fill: 'interp' as Fill } }] },
    { id: 'view', label: 'Ver', options: [{ label: 'Áreas', state: { areas: true, iso: false, frame: false } }, { label: 'Grilla', state: { areas: false, iso: true, frame: false } }, { label: 'Ejes', state: { areas: false, iso: false, frame: true } }] },
  ],
  challenges: [
    {
      id: 'weights',
      goal: <>Llevá P al punto con pesos <b>(α, β, γ) = (0.2, 0.5, 0.3)</b>. El anillo naranja lo marca.</>,
      setup: { ...initial },
      score: (s) => Math.max(0, 1 - dev(W_GOAL)(s) / dev(W_GOAL)(initial)),
      solved: (s) => dev(W_GOAL)(s) < 0.02,
      readout: (s) => <>diferencia máxima con los pesos pedidos: {fmt(dev(W_GOAL)(s), 3)}</>,
      hints: ['β = 0.5: P está a mitad de camino entre la recta BC… y B.', 'Usá los sliders de β y γ del panel.', 'β = 0.5 y γ = 0.3 (α sale solo: 0.2).'],
      solution: { P: clampView(fromBary(initial, W_GOAL)) },
    },
    {
      id: 'outside',
      goal: <>Ubicá P donde <b>β = −0.5 y γ = 0.5</b>. Está afuera del triángulo.</>,
      setup: { ...initial, iso: true, areas: false },
      score: (s) => Math.max(0, 1 - dev(OUT_GOAL)(s) / dev(OUT_GOAL)({ ...initial })),
      solved: (s) => dev(OUT_GOAL)(s) < 0.02,
      readout: (s) => {
        const [a, b, c] = bary(s, s.P)
        return <>α {fmt(a, 2)} · β {fmt(b, 2)} · γ {fmt(c, 2)}</>
      },
      hints: ['α = 1 − β − γ: tiene que dar 1. P está sobre la recta paralela a BC que pasa por A.', 'β negativo: del lado opuesto a B.', 'Con los ejes: P = A − 0.5·(B − A) + 0.5·(C − A).'],
      solution: { P: clampView(fromBary(initial, OUT_GOAL)) },
    },
    {
      id: 'wire',
      goal: <>Hacé que el triángulo se vea como el objetivo: <b>solo los bordes</b>, dibujados por el fragment shader.</>,
      setup: { ...initial, fill: 'interp', wire: 0, areas: false },
      target: { state: WIRE_T },
      score: (s) => Math.max(0, 1 - diffWire(s) / diffWire({ ...initial, fill: 'interp', wire: 0, areas: false })),
      solved: (s) => diffWire(s) < 0.005,
      readout: (s) => <>{fmt((1 - diffWire(s)) * 100, 1)}% de los píxeles iguales</>,
      hints: ['El objetivo no tiene color: solo bordes.', 'El grosor del borde es un umbral sobre el menor de los pesos.', 'Sin color y wireframe 0.08.'],
      solution: { fill: 'none', wire: 0.08 },
    },
  ],
  questions: [
    {
      id: 'sum',
      prompt: '¿Cuánto suman siempre α + β + γ?',
      step: 0,
      options: [
        { id: '1', label: '1', correct: true, why: 'Son proporciones de un mismo total: las tres áreas suman el área del triángulo.' },
        { id: '3', label: '3', why: 'Cada uno vale a lo sumo 1 adentro, pero juntos reparten un solo total.' },
        { id: 'dep', label: 'Depende de dónde esté P', why: 'Siempre 1, adentro y afuera (afuera hay un peso negativo).' },
      ],
    },
    {
      id: 'iso',
      prompt: '¿Dónde están los puntos con α = 0.5?',
      step: 3,
      options: [
        { id: 'par', label: 'En una recta paralela al lado BC', correct: true, why: 'α mide la distancia a BC (relativa a la de A): constante sobre paralelas a BC.' },
        { id: 'circ', label: 'En un círculo alrededor de A', why: 'Los pesos son lineales: sus curvas de nivel son rectas.' },
        { id: 'med', label: 'En la mediana que sale de A', why: 'Sobre la mediana (la recta de A al punto medio de BC), β = γ, pero α cambia.' },
      ],
    },
    {
      id: 'out',
      prompt: 'Un punto tiene pesos (0.6, −0.1, 0.5). ¿Dónde está?',
      step: 5,
      options: [
        { id: 'outB', label: 'Afuera, del lado opuesto a B (pasando el lado AC)', correct: true, why: 'β < 0 significa cruzar la recta AC, alejándose de B.' },
        { id: 'in', label: 'Adentro, cerca de A', why: 'Adentro los tres pesos son ≥ 0.' },
        { id: 'edge', label: 'Justo sobre el lado AC', why: 'Sobre AC, β vale exactamente 0.' },
      ],
    },
    {
      id: 'uv',
      prompt: 'Un rayo pega en un triángulo con β = 0.2 y γ = 0.3. Las uv son A (0, 0), B (1, 0) y C (0, 1). ¿Qué uv tiene el punto?',
      step: 6,
      options: [
        { id: 'ok', label: '(0.2, 0.3)', correct: true, why: 'uv = α·(0,0) + β·(1,0) + γ·(0,1) = (β, γ).' },
        { id: 'half', label: '(0.5, 0.5)', why: 'α = 0.5, pero A tiene uv (0, 0): no suma nada.' },
        { id: 'swap', label: '(0.3, 0.2)', why: 'β multiplica a B, que tiene u = 1: u = β.' },
      ],
    },
  ],
  uses: [
    {
      tag: 'Juegos',
      title: '¿A qué altura está el jugador?',
      body: <>Para apoyar un personaje sobre un terreno de triángulos: se busca el triángulo donde los tres pesos son ≥ 0 (el mismo test del rasterizador) y la altura es la mezcla de las de sus vértices. Lo mismo sirve para interpolar cualquier dato: temperatura, color, uv.</>,
      Demo: TerrainHeight,
    },
    {
      tag: 'Creative dev',
      title: 'Un wireframe grueso y animable',
      body: <>WebGL dibuja las líneas de 1 píxel, sin importar el <code>linewidth</code>. Con un atributo (1, 0, 0), (0, 1, 0), (0, 0, 1) por triángulo, el fragment shader sabe qué tan cerca está de un borde: bordes gruesos, suaves y animables, como los que se revelan en un hero. Con <code>fwidth()</code> el grosor queda en píxeles.</>,
      code: 'float d = min(min(vBary.x, vBary.y), vBary.z);\nfloat edge = 1.0 - smoothstep(0.0, fwidth(d) * 1.5, d); // ~1.5 px\noutColor = vec4(mix(uFill, uLine, edge), 1.0);',
    },
    {
      tag: 'Web',
      title: 'Partículas sobre la superficie de un modelo',
      body: <>Para que miles de partículas formen un logo 3D, <code>MeshSurfaceSampler</code> elige un triángulo (más chance a los más grandes) y dos pesos al azar u, v (si u + v &gt; 1, los refleja): el punto es A + u·(B − A) + v·(C − A). Está en <code>three/addons/math/MeshSurfaceSampler.js</code>.</>,
      code: 'const sampler = new MeshSurfaceSampler(mesh).build()\nfor (let i = 0; i < count; i++) {\n  sampler.sample(p, n) // posición y normal\n}',
    },
  ],
  video: { title: 'Barycentric Coordinates', source: 'Scratchapixel (artículo en inglés)', url: 'https://www.scratchapixel.com/lessons/3d-basic-rendering/ray-tracing-rendering-a-triangle/barycentric-coordinates.html' },
  links: [{ label: 'Wikipedia — Coordenadas baricéntricas', url: 'https://es.wikipedia.org/wiki/Coordenadas_baric%C3%A9ntricas' }],
})
