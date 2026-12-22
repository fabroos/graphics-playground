'use client'
import { mat4 } from '@pg/math'
import { MeshStage, meshStateDiff, type MeshDef } from '@/components/viz/mesh'
import { Plot2D, Polygon, Segment, Text, Dot } from '@/components/viz/plot2d'
import { DemoNote, PanelSection, Segmented, Slider, Toggle } from '@/components/viz/controls'
import { C, fmt } from '@/components/viz/colors'
import { Mat4View } from '@/components/viz/matrix'
import { targetState } from '@/components/viz/shader'
import { box, checkerFloor, merge, mulPoint, toMesh } from '@/lib/meshes'
import { useRef, useState } from 'react'
import { defineLesson, type DemoProps } from '../types'

type Proj = 'persp' | 'ortho'
type S = { proj: Proj; fov: number; dist: number; frame: number; dolly: boolean; focus: string }
const initial: S = { proj: 'persp', fov: 50, dist: 3.2, frame: 3, dolly: true, focus: '' }

const ASPECT = 1.5
const PITCH = 0.25
/** Un poco de giro: así las juntas del piso no quedan horizontales en pantalla. */
const YAW = 0.16
/** El punto que mira la cámara: el centro de la cara de adelante del cubo rojo. */
const T = [0, 0.5, 0.5] as const

/** Con dolly, la distancia sale del fov: el alto visible en el plano del cubo queda fijo. */
export const distOf = (s: S) => (s.dolly && s.proj === 'persp' ? s.frame / (2 * Math.tan((s.fov * Math.PI) / 360)) : s.dist)
/** Alto visible en el plano del cubo (lo que fija la ortográfica). */
export const frameOf = (s: S) => (s.proj === 'ortho' || s.dolly ? s.frame : 2 * s.dist * Math.tan((s.fov * Math.PI) / 360))

export function eyeOf(s: S) {
  const d = distOf(s)
  return [T[0] + d * Math.cos(PITCH) * Math.sin(YAW), T[1] + d * Math.sin(PITCH), T[2] + d * Math.cos(PITCH) * Math.cos(YAW)]
}
export function viewOf(s: S) {
  return mat4.lookAt(mat4.create(), eyeOf(s), T, [0, 1, 0])
}
export function projOf(s: S) {
  const d = distOf(s)
  const near = Math.max(0.05, d - 3), far = d + 16
  if (s.proj === 'ortho') {
    const h = s.frame / 2
    return mat4.ortho(mat4.create(), -h * ASPECT, h * ASPECT, -h, h, near, far)
  }
  return mat4.perspective(mat4.create(), (s.fov * Math.PI) / 180, ASPECT, near, far)
}

/* ---------------- La escena ---------------- */

const RED = [0.9, 0.32, 0.3], BLUE = [0.3, 0.45, 0.88], AMBER = [0.93, 0.66, 0.25]
const COLS: [number, number][] = [-1.6, 1.6].flatMap((x) => [-1, -4, -7, -10].map((z) => [x, z] as [number, number]))
const GEO = merge(
  checkerFloor(-4.137, 3.863, -12.213, 7.787, 1, [0.86, 0.86, 0.88], [0.95, 0.95, 0.96]),
  box([0, 0.5, 0], [1, 1, 1], RED),
  ...COLS.map(([x, z], i) => box([x, 0.8, z], [0.6, 1.6, 0.6], i % 2 ? AMBER : BLUE)),
)
const MESH = toMesh(GEO, 'm04.03')
const LIGHT = (() => {
  const l = [0.45, 0.8, 0.4], n = Math.hypot(...l)
  return l.map((v) => v / n)
})()

export const mesh: MeshDef<S> = {
  aspect: ASPECT,
  background: [0.98, 0.98, 0.97],
  mesh: () => MESH,
  cull: () => true,
  depth: () => true,
  vertex: () => `in vec3 aPos;
in vec3 aNormal;
in vec3 aColor;
uniform mat4 uView;
uniform mat4 uProj;  //@proj
out vec3 vNormal;
out vec3 vColor;

void main() {
  vNormal = aNormal;
  vColor = aColor;
  gl_Position = uProj * uView * vec4(aPos, 1.0);  //@proj
}`,
  fragment: () => `in vec3 vNormal;
in vec3 vColor;
uniform vec3 uLight;
out vec4 outColor;

void main() {
  float l = 0.55 + 0.45 * max(dot(normalize(vNormal), uLight), 0.0);
  outColor = vec4(vColor * l, 1.0);
}`,
  uniforms: (s) => ({ uView: Array.from(viewOf(s)), uProj: Array.from(projOf(s)), uLight: LIGHT }),
  twinVertex: (s, a) => {
    const pv = mat4.multiply(mat4.create(), projOf(s), viewOf(s))
    const p = a('aPos')
    return { pos: mulPoint(pv, p), out: [...a('aNormal'), ...a('aColor')] }
  },
  twinFragment: (_s, v) => {
    const n = Math.hypot(v[0], v[1], v[2]) || 1
    const l = 0.55 + 0.45 * Math.max((v[0] * LIGHT[0] + v[1] * LIGHT[1] + v[2] * LIGHT[2]) / n, 0)
    return [v[3] * l, v[4] * l, v[5] * l]
  },
}

/** Alto del cubo rojo en pantalla, como fracción del alto de la imagen. */
export function cubeHeight(s: S) {
  const pv = mat4.multiply(mat4.create(), projOf(s), viewOf(s))
  const a = mulPoint(pv, [0, 0, 0.5]), b = mulPoint(pv, [0, 1, 0.5])
  return (b[1] / b[3] - a[1] / a[3]) / 2
}

/* ---------------- Vista de arriba ---------------- */

const X0 = -13, X1 = 9
function TopView({ s }: { s: S }) {
  const d = distOf(s)
  // Vista de arriba: x de la lámina = −z del mundo (lejos a la derecha), y de la lámina = x del mundo.
  const P = (x: number, z: number): [number, number] => [-z, x]
  // La cámara, sobre el piso: hacia adelante f, a la derecha r. Si está muy lejos, se la dibuja en el borde.
  const f = [-Math.sin(YAW), -Math.cos(YAW)], r = [Math.cos(YAW), -Math.sin(YAW)]
  const dh = d * Math.cos(PITCH)
  const maxShown = (-(X0 + 0.5) - T[2]) / Math.cos(YAW)
  const shown = Math.min(dh, maxShown)
  const visible = dh <= maxShown
  const E = [T[0] - f[0] * shown, T[2] - f[1] * shown]
  const eye = P(E[0], E[1])
  const half = (t: number) => (s.proj === 'ortho' ? (frameOf(s) * ASPECT) / 2 : t * Math.tan((s.fov * Math.PI) / 360) * ASPECT)
  const reach = shown + 14
  const at = (t: number, side: number) => P(E[0] + f[0] * t + r[0] * side, E[1] + f[1] * t + r[1] * side)
  const ends = [-1, 1].map((sg) => at(reach, sg * half(s.proj === 'ortho' ? 0 : dh - shown + reach)))
  const start = [-1, 1].map((sg) => at(0, sg * half(s.proj === 'ortho' ? 0 : dh - shown)))
  const target = COLS[3]
  return (
    <Plot2D view={{ x: [X0, X1], y: [-3.6, 3.6] }} width={720} height={236} grid={false} axes={false} ariaLabel="La escena vista de arriba">
      {[-12, -9, -6, -3, 0].map((z) => (
        <Segment key={z} a={P(-3, z)} b={P(3, z)} color={C.grid} width={1} />
      ))}
      <Polygon points={[start[0], ends[0], ends[1], start[1]]} fill="#d9822b" stroke="#d9822b" opacity={0.12} />
      <Segment a={start[0]} b={ends[0]} color={C.d} width={1.75} />
      <Segment a={start[1]} b={ends[1]} color={C.d} width={1.75} />
      {/* Rayos de proyección desde la columna más lejana de la derecha */}
      {[-0.3, 0.3].map((dx) => {
        const p = P(target[0] + dx, target[1])
        const back = (target[0] + dx - E[0]) * f[0] + (target[1] - E[1]) * f[1]
        const q = s.proj === 'ortho' ? P(target[0] + dx - f[0] * back, target[1] - f[1] * back) : eye
        return <Segment key={dx} a={p} b={q} color={C.e} width={1.1} dashed />
      })}
      <Polygon points={[P(-0.5, -0.5), P(0.5, -0.5), P(0.5, 0.5), P(-0.5, 0.5)]} fill="#e5484d" stroke="#b91c1c" opacity={0.85} />
      {COLS.map(([x, z], i) => (
        <Polygon key={i} points={[P(x - 0.3, z - 0.3), P(x + 0.3, z - 0.3), P(x + 0.3, z + 0.3), P(x - 0.3, z + 0.3)]} fill={i % 2 ? '#eea840' : '#4c73e0'} stroke="none" opacity={0.9} />
      ))}
      {s.proj === 'persp' && visible && <Dot at={eye} r={5} color={C.ink} />}
      <Text at={[eye[0] + 0.3, eye[1] + 0.45]} size={11} color={C.ink}>
        {visible ? 'cámara' : `cámara a ${fmt(d, 0)} ←`}
      </Text>
      <Text at={[X1 - 0.2, 3.1]} size={11} anchor="end" color="#71717a">
        vista de arriba
      </Text>
    </Plot2D>
  )
}

function Demo({ state: s, challenge }: DemoProps<S>) {
  const target = targetState(challenge, initial)
  return (
    <div>
      <MeshStage def={mesh} s={s} target={target} />
      <div className="border-t border-zinc-100">
        <TopView s={s} />
      </div>
    </div>
  )
}

function Panel({ state: s, set }: DemoProps<S>) {
  const P = projOf(s)
  return (
    <div className="space-y-4">
      <PanelSection title="La matriz de proyección">
        <Mat4View m={P} tone={(r) => (r === 3 ? C.e : undefined)} />
        <p className="text-[12px] leading-snug text-zinc-600">
          {s.proj === 'persp' ? (
            <>
              Última fila <b className="font-mono">(0, 0, −1, 0)</b>: w = −z. Al dividir por w, lo lejano se achica.
            </>
          ) : (
            <>
              Última fila <b className="font-mono">(0, 0, 0, 1)</b>: w = 1. Dividir no cambia nada: el tamaño no depende de la distancia.
            </>
          )}
        </p>
      </PanelSection>
      <PanelSection title="Proyección">
        <Segmented value={s.proj} onChange={(proj) => set({ proj, focus: 'proj' })} options={[{ value: 'persp', label: 'Perspectiva' }, { value: 'ortho', label: 'Ortográfica' }]} />
        {s.proj === 'persp' && <Slider label="fov vertical" value={s.fov} min={0.3} max={100} step={0.1} format={(v) => `${fmt(v, 1)}°`} onChange={(fov) => set({ fov })} />}
        {s.proj === 'persp' && <Toggle label="Dolly zoom (el cubo mide siempre lo mismo)" value={s.dolly} onChange={(dolly) => set(dolly ? { dolly, frame: frameOf(s) } : { dolly, dist: distOf(s) })} />}
        {s.proj === 'persp' && !s.dolly && <Slider label="Distancia de la cámara" value={s.dist} min={1.2} max={12} step={0.05} onChange={(dist) => set({ dist })} />}
        {(s.proj === 'ortho' || s.dolly) && <Slider label="Alto visible en el cubo" value={s.frame} min={1.5} max={8} step={0.05} onChange={(frame) => set({ frame })} />}
      </PanelSection>
      <PanelSection title="Medidas">
        <div className="space-y-1 font-mono text-[12px] text-zinc-700">
          <div>distancia al cubo: {fmt(distOf(s), 2)}</div>
          <div>
            alto visible en el plano del cubo: {s.proj === 'persp' ? <>2·d·tan(fov/2) = </> : <>fijo, </>}
            {fmt(frameOf(s), 2)}
          </div>
          <div>
            el cubo mide 1 → ocupa ≈ 1 / {fmt(frameOf(s), 2)} del alto
          </div>
          <div>alto del cubo en pantalla: {fmt(cubeHeight(s) * 100, 1)}%</div>
        </div>
      </PanelSection>
    </div>
  )
}

/* ---------------- Desafíos ---------------- */

const diffTo = (t: Partial<S>) => (s: S) => meshStateDiff(mesh, s, { ...initial, ...t })
const ORTHO_T: Partial<S> = { proj: 'ortho', frame: 3 }
/** Distancia (con fov 40°) a la que el cubo ocupa la mitad del alto: se busca por bisección. */
export const HALF_DIST = (() => {
  let lo = 1.2, hi = 12
  for (let i = 0; i < 60; i++) {
    const m = (lo + hi) / 2
    if (cubeHeight({ ...initial, proj: 'persp', fov: 40, dolly: false, dist: m }) > 0.5) lo = m
    else hi = m
  }
  return (lo + hi) / 2
})()
const VERTIGO_H = cubeHeight({ ...initial, fov: 40, dolly: true, frame: 3 })

/* ---------------- ¿Dónde se usa? ---------------- */

const IW = 560, IH = 280
const ISO_YAW = Math.PI / 4, ISO_PITCH = Math.atan(1 / Math.SQRT2)
const ISO_HALF = 3.3
const BUILDINGS: [number, number, number, number[]][] = [
  [-2, -2, 1.3, BLUE], [0, -2, 0.6, AMBER], [2, -2, 1.6, RED],
  [-2, 0, 0.6, AMBER], [0, 0, 1, BLUE], [2, 0, 0.6, AMBER],
  [-2, 2, 1.6, RED], [0, 2, 0.6, AMBER], [2, 2, 1.3, BLUE],
]
/** Las 6 caras de una caja: normal y 4 esquinas. */
const BOX_FACES: [number[], number[][]][] = [
  [[0, 1, 0], [[0, 1, 0], [1, 1, 0], [1, 1, 1], [0, 1, 1]]],
  [[1, 0, 0], [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]]],
  [[-1, 0, 0], [[0, 0, 0], [0, 1, 0], [0, 1, 1], [0, 0, 1]]],
  [[0, 0, 1], [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]]],
  [[0, 0, -1], [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]]],
]
const r1 = (v: number) => Math.round(v * 10) / 10
const shadeOf = (c: number[], n: number[]) => {
  const l = 0.62 + 0.38 * Math.max(0, n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2])
  return `rgb(${c.map((v) => Math.round(v * l * 255)).join(',')})`
}

function IsoCity() {
  const [proj, setProj] = useState<Proj>('ortho')
  const [pan, setPan] = useState<[number, number]>([0, 0])
  const drag = useRef(false)
  const t = [pan[0], 0.45, pan[1]]
  const back = [Math.cos(ISO_PITCH) * Math.sin(ISO_YAW), Math.sin(ISO_PITCH), Math.cos(ISO_PITCH) * Math.cos(ISO_YAW)]
  const d = proj === 'ortho' ? 30 : ISO_HALF / Math.tan((25 * Math.PI) / 180)
  const eye = t.map((v, k) => v + back[k] * d)
  const P = proj === 'ortho' ? mat4.ortho(mat4.create(), -ISO_HALF * 2, ISO_HALF * 2, -ISO_HALF, ISO_HALF, 0.1, 80) : mat4.perspective(mat4.create(), (50 * Math.PI) / 180, IW / IH, 0.1, 80)
  const pv = mat4.multiply(mat4.create(), P, mat4.lookAt(mat4.create(), eye, t, [0, 1, 0]))
  const scr = (p: number[]) => {
    const c = mulPoint(pv, p)
    return `${r1(((c[0] / c[3] + 1) / 2) * IW)},${r1(((1 - c[1] / c[3]) / 2) * IH)}`
  }
  const dist = (p: number[]) => Math.hypot(p[0] - eye[0], p[1] - eye[1], p[2] - eye[2])
  const order = [...BUILDINGS].sort((a, b) => dist([b[0], b[2] / 2, b[1]]) - dist([a[0], a[2] / 2, a[1]]))
  const lines: number[][][] = []
  for (let i = -3; i <= 3; i++) lines.push([[i, 0, -3], [i, 0, 3]], [[-3, 0, i], [3, 0, i]])
  return (
    <div>
      <svg
        viewBox={`0 0 ${IW} ${IH}`}
        className="block w-full touch-none select-none"
        style={{ cursor: 'grab' }}
        role="img"
        aria-label="Una ciudad isométrica en proyección ortográfica o perspectiva"
        onPointerDown={(e) => {
          drag.current = true
          e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerUp={() => (drag.current = false)}
        onPointerMove={(e) => {
          if (!drag.current) return
          const k = ((2 * ISO_HALF) / e.currentTarget.getBoundingClientRect().height) * 1
          const dx = -e.movementX * k, dy = (e.movementY * k) / Math.sin(ISO_PITCH)
          const right = [Math.cos(ISO_YAW), -Math.sin(ISO_YAW)], fwd = [-Math.sin(ISO_YAW), -Math.cos(ISO_YAW)]
          setPan((p) => [Math.max(-3, Math.min(3, p[0] + right[0] * dx + fwd[0] * dy)), Math.max(-3, Math.min(3, p[1] + right[1] * dx + fwd[1] * dy))])
        }}
      >
        <rect width={IW} height={IH} fill="#fafaf9" />
        <polygon points={[[-3, 0, -3], [3, 0, -3], [3, 0, 3], [-3, 0, 3]].map(scr).join(' ')} fill="#efefef" />
        {lines.map(([a, b], i) => {
          const [x1, y1] = scr(a).split(','), [x2, y2] = scr(b).split(',')
          return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#d4d4d8" strokeWidth={1} />
        })}
        {order.map(([x, z, h, col]) => {
          const o = [x - 0.4, 0, z - 0.4]
          const at = (q: number[]) => [o[0] + q[0] * 0.8, q[1] * h, o[2] + q[2] * 0.8]
          const c = [x, h / 2, z]
          return (
            <g key={`${x},${z}`}>
              {BOX_FACES.filter(([n]) => n[0] * (eye[0] - c[0] - n[0] * 0.4) + n[1] * (eye[1] - c[1] - (n[1] * h) / 2) + n[2] * (eye[2] - c[2] - n[2] * 0.4) > 0).map(([n, q], i) => (
                <polygon key={i} points={q.map((p) => scr(at(p))).join(' ')} fill={shadeOf(col, n)} stroke="#27272a" strokeOpacity={0.35} strokeWidth={0.8} strokeLinejoin="round" />
              ))}
            </g>
          )
        })}
      </svg>
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-3">
        <Segmented value={proj} onChange={setProj} size="sm" options={[{ value: 'ortho', label: 'Ortográfica' }, { value: 'persp', label: 'Perspectiva' }]} />
      </div>
      <DemoNote>
        arrastrá para mover la cámara · {proj === 'ortho' ? 'ortográfica: las casas iguales se ven idénticas en cualquier lugar de la pantalla' : 'perspectiva: cada casa se deforma distinto según dónde quede'}
      </DemoNote>
    </div>
  )
}

export default defineLesson<S>({
  id: 'm04.03',
  module: 'm04',
  slug: 'perspectiva-y-ortografica',
  number: '04.03',
  title: 'Perspectiva y ortográfica',
  intro: (
    <>
      En <b>perspectiva</b> lo lejano se achica y las paralelas convergen; en <b>ortográfica</b> no. Toda la diferencia está en una fila de la matriz: si w es la distancia o si w vale 1.
    </>
  ),
  initial,
  Demo,
  Panel,
  steps: [
    { caption: <><b>Perspectiva</b>: lo que ve la cámara es una pirámide truncada (el frustum). Las columnas del fondo se ven más chicas y las líneas del piso convergen.</>, state: { ...initial }, duration: 5.5 },
    { caption: <><b>Ortográfica</b>: el volumen es una caja. Todas las columnas miden lo mismo, estén cerca o lejos, y las paralelas siguen paralelas.</>, state: { proj: 'ortho', focus: 'proj' }, duration: 5.5 },
    { caption: <>La diferencia está en la última fila de la matriz: en perspectiva <b>w = −z</b>; en ortográfica <b>w = 1</b>. Sin dividir por la distancia, no hay perspectiva.</>, state: { focus: 'proj' }, duration: 6 },
    { caption: <><b>Dolly zoom</b>: abrimos el fov y acercamos la cámara para que el cubo rojo mida lo mismo. El fondo se estira y se aleja.</>, state: { proj: 'persp', fov: 95, focus: '' }, duration: 6, tween: 4 },
    { caption: <>Al revés: cerramos el fov y alejamos la cámara. El fondo se acerca y las columnas se parecen cada vez más entre sí.</>, state: { fov: 12 }, duration: 6, tween: 4.5 },
    { caption: <>Con un fov de 1°, la cámara queda a 170 unidades y la perspectiva casi no se distingue de la ortográfica…</>, state: { fov: 1 }, duration: 5, tween: 3 },
    { caption: <>…porque la ortográfica es eso: una cámara <b>infinitamente lejos</b>, con rayos paralelos.</>, state: { proj: 'ortho' }, duration: 5 },
    { caption: <>Por eso se usa para planos técnicos, juegos isométricos y las sombras de una luz direccional: los rayos del sol llegan paralelos.</>, state: { proj: 'ortho', frame: 5 }, duration: 5.5, tween: 2 },
  ],
  comparisons: [
    { id: 'proj', label: 'Proyección', options: [{ label: 'Perspectiva', state: { proj: 'persp' } }, { label: 'Ortográfica', state: { proj: 'ortho' } }] },
    { id: 'fov', label: 'Dolly zoom', options: [{ label: 'fov 95°', state: { proj: 'persp', dolly: true, fov: 95 } }, { label: 'fov 50°', state: { proj: 'persp', dolly: true, fov: 50 } }, { label: 'fov 10°', state: { proj: 'persp', dolly: true, fov: 10 } }] },
  ],
  challenges: [
    {
      id: 'ortho',
      goal: <>El objetivo es <b>ortográfico</b>. Sin salir de perspectiva, conseguí una imagen casi igual (95 %).</>,
      setup: { ...initial, proj: 'persp', fov: 50, dolly: true, frame: 3 },
      target: { state: ORTHO_T },
      score: (s) => (s.proj !== 'persp' ? 0 : Math.max(0, 1 - diffTo(ORTHO_T)(s) / diffTo(ORTHO_T)({ ...initial, fov: 50 }))),
      solved: (s) => s.proj === 'persp' && diffTo(ORTHO_T)(s) < 0.05,
      readout: (s) => <>{fmt((1 - diffTo(ORTHO_T)(s)) * 100, 1)}% igual · fov {fmt(s.fov, 1)}° · cámara a {fmt(distOf(s), 1)}</>,
      hints: ['¿Qué es una cámara ortográfica? Una perspectiva desde muy lejos.', 'Con el dolly zoom prendido, cerrá el fov: la cámara se aleja sola.', 'Hace falta un fov de menos de 1°: la cámara queda a cientos de unidades.'],
      solution: { fov: 0.4 },
    },
    {
      id: 'half',
      goal: <>Con fov 40° y sin dolly, poné la cámara a la distancia justa para que el cubo rojo ocupe <b>la mitad del alto</b> de la imagen.</>,
      setup: { ...initial, proj: 'persp', fov: 40, dolly: false, dist: 6 },
      score: (s) => Math.max(0, 1 - Math.abs(cubeHeight(s) - 0.5) / 0.35),
      solved: (s) => s.proj === 'persp' && Math.abs(s.fov - 40) < 0.01 && !s.dolly && Math.abs(cubeHeight(s) - 0.5) < 0.01,
      readout: (s) => <>el cubo ocupa {fmt(cubeHeight(s) * 100, 1)}% del alto · distancia {fmt(distOf(s), 2)}</>,
      hints: ['En perspectiva, el tamaño en pantalla va como 1 / distancia.', <>El alto visible a distancia d es 2·d·tan(fov/2). El cubo mide 1.</>, `Ronda los ${fmt(HALF_DIST, 1)}.`],
      solution: { dist: HALF_DIST },
    },
    {
      id: 'vertigo',
      goal: <>Abrí el fov hasta <b>80°</b> sin que el cubo rojo cambie de tamaño en pantalla ({fmt(VERTIGO_H * 100, 0)}% del alto).</>,
      setup: { ...initial, proj: 'persp', fov: 40, dolly: false, dist: 3 / (2 * Math.tan((20 * Math.PI) / 180)), frame: 3 },
      score: (s) => Math.max(0, Math.min(1, (s.fov - 40) / 40)) * 0.5 + 0.5 * Math.max(0, 1 - Math.abs(cubeHeight(s) - VERTIGO_H) / 0.2),
      solved: (s) => s.proj === 'persp' && s.fov >= 79.5 && Math.abs(cubeHeight(s) / VERTIGO_H - 1) < 0.02,
      readout: (s) => <>fov {fmt(s.fov, 1)}° · cubo {fmt(cubeHeight(s) * 100, 1)}% (tiene que quedar en {fmt(VERTIGO_H * 100, 1)}%)</>,
      hints: ['Si abrís el fov, todo se achica. ¿Cómo lo compensás?', 'Acercá la cámara a medida que abrís el fov: es el dolly zoom (el efecto "Vértigo").', 'O prendé el dolly zoom y dejá que la distancia se calcule sola.'],
      solution: { fov: 80, dolly: true, frame: 3 },
    },
  ],
  questions: [
    {
      id: 'row',
      prompt: '¿Qué fila de la matriz distingue la perspectiva de la ortográfica?',
      step: 2,
      options: [
        { id: 'w', label: 'La última: en perspectiva da w = −z; en ortográfica, w = 1', correct: true, why: 'Es la que decide si después se divide por la distancia.' },
        { id: 'x', label: 'La primera: la que escala x', why: 'Las dos escalan x; la diferencia es qué se hace con w.' },
        { id: 'none', label: 'Ninguna: cambian solo near y far', why: 'Near y far cambian la tercera fila; la perspectiva sale de la cuarta.' },
      ],
    },
    {
      id: 'parallel',
      prompt: 'Dos rieles paralelos que se alejan de la cámara. En ortográfica…',
      step: 1,
      options: [
        { id: 'stay', label: 'siguen paralelos en la imagen', correct: true, why: 'Sin división por la distancia no hay punto de fuga.' },
        { id: 'converge', label: 'convergen en un punto de fuga', why: 'Eso es perspectiva: el punto de fuga sale de dividir por w = −z.' },
        { id: 'diverge', label: 'se separan', why: 'La ortográfica conserva las distancias perpendiculares a la mirada: ni se juntan ni se separan.' },
      ],
    },
    {
      id: 'dolly',
      prompt: 'En un dolly zoom (más fov y la cámara más cerca), el sujeto mide lo mismo. ¿Qué le pasa al fondo?',
      step: 3,
      options: [
        { id: 'far', label: 'Se aleja y se achica: la perspectiva se exagera', correct: true, why: 'Con la cámara más cerca, la proporción entre la distancia al sujeto y al fondo crece.' },
        { id: 'same', label: 'Nada: si el sujeto no cambia, nada cambia', why: 'El tamaño depende de la distancia a la cámara, y la distancia al fondo cambia distinto que al sujeto.' },
        { id: 'close', label: 'Se acerca', why: 'Pasa al revés: cerrando el fov y alejando la cámara, el fondo se acerca.' },
      ],
    },
    {
      id: 'sun',
      prompt: '¿Qué proyección se usa para el shadow map (la imagen de profundidad que se renderiza desde la luz para saber qué queda en sombra) de una luz direccional (el sol)?',
      step: 7,
      options: [
        { id: 'ortho', label: 'Ortográfica: los rayos del sol llegan paralelos', correct: true, why: 'Una luz "en el infinito" es justamente una proyección ortográfica.' },
        { id: 'persp', label: 'Perspectiva con fov chico', why: 'Se acerca, pero la ortográfica es exacta y no pierde precisión.' },
        { id: 'any', label: 'Cualquiera da lo mismo', why: 'Con perspectiva, las sombras de objetos lejanos saldrían más chicas: incorrecto para el sol.' },
      ],
    },
  ],
  uses: [
    {
      tag: 'Juegos',
      title: 'La vista isométrica de un juego de estrategia',
      body: <>Los city builders y los RTS usan una cámara <b>ortográfica</b> girada 45° e inclinada unos 35°: un edificio se ve igual en el centro que en el borde, las paralelas siguen paralelas y los sprites encajan en la grilla. Con perspectiva, al mover la cámara todo se deforma.</>,
      code: 'const cam = new THREE.OrthographicCamera(-w, w, h, -h, 0.1, 100)\ncam.position.set(10, 10, 10) // 45° de giro, 35.26° de inclinación\ncam.lookAt(0, 0, 0)',
      Demo: IsoCity,
    },
    {
      tag: 'Creative dev',
      title: 'Dolly zoom en la intro de un sitio',
      body: <>Un hero que al scrollear (en el <code>onUpdate</code> de un ScrollTrigger) cierra el fov mientras la cámara se aleja: el producto queda del mismo tamaño y el fondo se le viene encima. La distancia sale de la misma cuenta de la lección: alto visible = 2·d·tan(fov/2).</>,
      code: 'camera.fov = gsap.utils.interpolate(70, 20, self.progress)\nconst t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))\ncamera.position.z = H / (2 * t)\ncamera.updateProjectionMatrix()',
    },
    {
      tag: 'Web',
      title: 'Una cámara ortográfica de 1 unidad = 1 píxel',
      body: <>Para imágenes WebGL que tienen que coincidir con el DOM (el efecto de hover en una grilla de cards), la cámara ortográfica del tamaño del viewport hace que un plano de 300 × 200 mida 300 × 200 px, esté donde esté.</>,
      code: 'new THREE.OrthographicCamera(-innerWidth / 2, innerWidth / 2,\n  innerHeight / 2, -innerHeight / 2, -1000, 1000)',
    },
  ],
  video: { title: 'OpenGL Projection Matrix', source: 'Song Ho Ahn (artículo en inglés)', url: 'https://www.songho.ca/opengl/gl_projectionmatrix.html' },
  links: [{ label: 'WebGL2 Fundamentals — 3D ortográfico (en inglés)', url: 'https://webgl2fundamentals.org/webgl/lessons/webgl-3d-orthographic.html' }],
})
