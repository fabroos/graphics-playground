'use client'
import { mat4 } from '@pg/math'
import { MeshStage, meshStateDiff, type Mesh, type MeshDef } from '@/components/viz/mesh'
import { Plot2D, Segment, Dot, Text } from '@/components/viz/plot2d'
import { DemoNote, Eq, PanelSection, Segmented, Slider, Toggle } from '@/components/viz/controls'
import { C, fmt } from '@/components/viz/colors'
import { Mat4View } from '@/components/viz/matrix'
import { ShaderCode, targetState } from '@/components/viz/shader'
import { computeTangents, mulPoint } from '@/lib/meshes'
import { useEffect, useRef, useState } from 'react'
import { defineLesson, type DemoProps } from '../types'

type Shape = 'plane' | 'cylinder'
type Mode = 'tbn' | 'noW' | 'world' | 'none'
type S = { shape: Shape; mode: Mode; mirror: boolean; rotY: number; light: number; gizmo: boolean; focus: string }
const initial: S = { shape: 'cylinder', mode: 'tbn', mirror: false, rotY: 0, light: -0.5, gizmo: true, focus: '' }

const ASPECT = 1.5
const EYE = [0, 0.7, 4.2]
const PV = mat4.multiply(mat4.create(), mat4.perspective(mat4.create(), (40 * Math.PI) / 180, ASPECT, 0.5, 20), mat4.lookAt(mat4.create(), EYE, [0, 0, 0], [0, 1, 0]))
const unit = (v: number[]) => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1
  return v.map((x) => x / l)
}
const ELEV = 0.35
export const lightDir = (s: S) => [Math.sin(s.light) * Math.cos(ELEV), Math.sin(ELEV), Math.cos(s.light) * Math.cos(ELEV)]
export const modelOf = (s: S) => mat4.fromRotationY(mat4.create(), s.rotY)
const rot = (m: ArrayLike<number>, v: ArrayLike<number>) => [m[0] * v[0] + m[4] * v[1] + m[8] * v[2], m[1] * v[0] + m[5] * v[1] + m[9] * v[2], m[2] * v[0] + m[6] * v[1] + m[10] * v[2]]

/* ---------------- Mallas con uv, normales y tangentes ---------------- */

const N_AROUND = 24
/**
 * Con uv espejadas, la segunda mitad recorre la textura al revés. En la costura entre las dos
 * mitades los vértices se duplican: tienen la misma posición pero tangentes opuestas.
 */
function buildMesh(shape: Shape, mirror: boolean) {
  const pos: number[] = [], normal: number[] = [], uv: number[] = [], index: number[] = []
  const cols = shape === 'cylinder' ? N_AROUND : 4
  const rows = 2
  const halves: [number, number][] = mirror ? [[0, cols / 2], [cols / 2, cols]] : [[0, cols]]
  for (const [i0, i1] of halves) {
    const base = pos.length / 3, w = i1 - i0 + 1
    for (let j = 0; j <= rows; j++)
      for (let i = i0; i <= i1; i++) {
        const t = i / cols
        if (shape === 'cylinder') {
          const a = t * Math.PI * 2 - Math.PI
          pos.push(0.95 * Math.sin(a), -0.85 + (1.7 * j) / rows, 0.95 * Math.cos(a))
          normal.push(Math.sin(a), 0, Math.cos(a))
          uv.push(mirror && i0 > 0 ? (1 - t) * 3 : t * 3, j / rows)
        } else {
          pos.push(-1.2 + 2.4 * t, -0.8 + (1.6 * j) / rows, 0)
          normal.push(0, 0, 1)
          uv.push(mirror && i0 > 0 ? (1 - t) * 2 : t * 2, ((j / rows) * 4) / 3)
        }
      }
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < w - 1; i++) {
        const a = base + j * w + i, b = a + 1, c = a + w + 1, d = a + w
        index.push(a, b, c, a, c, d)
      }
  }
  const tangent = computeTangents(pos, normal, uv, index)
  return { pos, normal, uv, index, tangent }
}
const geoCache = new Map<string, ReturnType<typeof buildMesh>>()
export function geometry(s: S) {
  const key = `${s.shape}:${s.mirror}`
  let g = geoCache.get(key)
  if (!g) geoCache.set(key, (g = buildMesh(s.shape, s.mirror)))
  return { ...g, key }
}
const meshCache = new Map<string, Mesh>()

/* ---------------- Shaders ---------------- */

/** Relieve de almohadillas en el espacio de la textura: alto en el centro, bajo en las juntas. Es suave en todos lados. */
const K = 3
export function height(u: number, v: number) {
  const sx = Math.sin(Math.PI * K * u), sy = Math.sin(Math.PI * K * v)
  return sx * sx * sy * sy
}
const STRENGTH = 0.1
/** La normal en el espacio de la textura, con la pendiente exacta del relieve. */
export function tangentNormal(u: number, v: number) {
  const sx = Math.sin(Math.PI * K * u), sy = Math.sin(Math.PI * K * v)
  const du = Math.PI * K * Math.sin(2 * Math.PI * K * u) * sy * sy
  const dv = Math.PI * K * Math.sin(2 * Math.PI * K * v) * sx * sx
  return unit([-du * STRENGTH, -dv * STRENGTH, 1])
}

const FRAG = (s: S) => `in vec3 vNormal;
in vec4 vTangent;
in vec2 vUv;
uniform vec3 uLight;
out vec4 outColor;

const float K = 3.0;  // almohadillas por unidad de uv
const float PI = 3.14159265;

float height(vec2 uv) {
  vec2 s = sin(PI * K * uv);
  return s.x * s.x * s.y * s.y;
}

void main() {
  // pendiente del relieve: cuánto sube la altura al avanzar en u y en v
  vec2 s = sin(PI * K * vUv);
  vec2 d = PI * K * sin(2.0 * PI * K * vUv);
  float du = d.x * s.y * s.y;
  float dv = d.y * s.x * s.x;
  vec3 nTex = normalize(vec3(-du * 0.1, -dv * 0.1, 1.0));  //@tex
  vec3 N = normalize(vNormal);
${
  s.mode === 'tbn'
    ? `  vec3 T = normalize(vTangent.xyz);  //@tbn
  vec3 B = cross(N, T) * vTangent.w;  //@tbn
  vec3 n = mat3(T, B, N) * nTex;  //@tbn`
    : s.mode === 'noW'
      ? `  vec3 T = normalize(vTangent.xyz);  //@tbn
  vec3 B = cross(N, T);  // sin el signo w  //@tbn
  vec3 n = mat3(T, B, N) * nTex;  //@tbn`
      : s.mode === 'world'
        ? `  vec3 n = nTex;  // ¡como si fuera del mundo!  //@tbn`
        : `  vec3 n = N;  // sin normal map  //@tbn`
}
  float h = height(vUv);
  vec3 albedo = mix(vec3(0.6, 0.41, 0.32), vec3(0.8, 0.54, 0.4), h);
  float diff = max(dot(n, uLight), 0.0);
  outColor = vec4(albedo * (0.18 + 0.82 * diff), 1.0);
}`

export const mesh: MeshDef<S> = {
  aspect: ASPECT,
  background: [0.98, 0.98, 0.97],
  mesh: (s) => {
    const g = geometry(s)
    let m = meshCache.get(g.key)
    if (!m) meshCache.set(g.key, (m = { key: g.key, attribs: { aPos: { size: 3, data: g.pos }, aNormal: { size: 3, data: g.normal }, aTangent: { size: 4, data: g.tangent }, aUv: { size: 2, data: g.uv } }, index: g.index }))
    return m
  },
  cull: () => true,
  depth: () => true,
  vertex: () => `in vec3 aPos;
in vec3 aNormal;
in vec4 aTangent;
in vec2 aUv;
uniform mat4 uModel;
uniform mat4 uViewProj;
out vec3 vNormal;
out vec4 vTangent;
out vec2 vUv;

void main() {
  vNormal = mat3(uModel) * aNormal;
  vTangent = vec4(mat3(uModel) * aTangent.xyz, aTangent.w);  //@tbn
  vUv = aUv;
  gl_Position = uViewProj * uModel * vec4(aPos, 1.0);
}`,
  fragment: FRAG,
  uniforms: (s) => ({ uModel: Array.from(modelOf(s)), uViewProj: Array.from(PV), uLight: lightDir(s) }),
  twinVertex: (s, a) => {
    const M = modelOf(s)
    const t = a('aTangent')
    return { pos: mulPoint(PV, mulPoint(M, a('aPos'))), out: [...rot(M, a('aNormal')), ...rot(M, t), t[3], ...a('aUv')] }
  },
  twinFragment: (s, v) => {
    const N = unit(v.slice(0, 3)), uv = [v[7], v[8]]
    const nTex = tangentNormal(uv[0], uv[1])
    let n: number[]
    if (s.mode === 'tbn' || s.mode === 'noW') {
      const T = unit(v.slice(3, 6))
      const w = s.mode === 'tbn' ? v[6] : 1
      const B = [(N[1] * T[2] - N[2] * T[1]) * w, (N[2] * T[0] - N[0] * T[2]) * w, (N[0] * T[1] - N[1] * T[0]) * w]
      n = [0, 1, 2].map((k) => T[k] * nTex[0] + B[k] * nTex[1] + N[k] * nTex[2])
    } else n = s.mode === 'world' ? nTex : N
    const h = height(uv[0], uv[1])
    const L = lightDir(s)
    const diff = Math.max(n[0] * L[0] + n[1] * L[1] + n[2] * L[2], 0)
    const lo = [0.6, 0.41, 0.32], hi = [0.8, 0.54, 0.4]
    return lo.map((c, k) => (c + (hi[k] - c) * h) * (0.18 + 0.82 * diff))
  },
}

/* ---------------- Los ejes T, B, N ---------------- */

const toNdc = (p: number[]): [number, number] => {
  const c = mulPoint(PV, p)
  return [c[0] / c[3], c[1] / c[3]]
}
const add = (a: number[], b: number[], k: number) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]

/** El marco T, B, N de un vértice, en el mundo. */
export function frameAt(s: S, i: number) {
  const g = geometry(s), M = modelOf(s)
  const p = mulPoint(M, g.pos.slice(i * 3, i * 3 + 3)).slice(0, 3)
  const N = unit(rot(M, g.normal.slice(i * 3, i * 3 + 3)))
  const T = unit(rot(M, g.tangent.slice(i * 4, i * 4 + 3)))
  const w = g.tangent[i * 4 + 3]
  const B = [(N[1] * T[2] - N[2] * T[1]) * w, (N[2] * T[0] - N[0] * T[2]) * w, (N[0] * T[1] - N[1] * T[0]) * w]
  return { p, T, B, N, w }
}
const facing = (p: number[], n: number[]) => (EYE[0] - p[0]) * n[0] + (EYE[1] - p[1]) * n[1] + (EYE[2] - p[2]) * n[2] > 0.05

function Gizmos({ s, mark }: { s: S; mark: number }) {
  const g = geometry(s)
  const n = g.pos.length / 3
  // Un gizmo cada tantos vértices de la fila del medio (y = 0).
  const ids = Array.from({ length: n }, (_, i) => i).filter((i) => Math.abs(g.pos[i * 3 + 1]) < 1e-6 && (s.shape === 'plane' || Math.round(((Math.atan2(g.pos[i * 3], g.pos[i * 3 + 2]) + Math.PI * 2) / (Math.PI * 2)) * N_AROUND) % 3 === 0))
  const L = 0.32
  return (
    <Plot2D view={{ x: [-1, 1], y: [-1, 1] }} width={720} height={480} grid={false} axes={false} transparent ariaLabel="Ejes T, B, N">
      {[...ids, mark].map((i, k) => {
        const f = frameAt(s, i)
        if (!facing(f.p, f.N)) return null
        const big = i === mark
        const o = toNdc(f.p), len = big ? L * 1.35 : L
        return (
          <g key={k} opacity={big ? 1 : 0.85}>
            <Segment a={o} b={toNdc(add(f.p, f.T, len))} color={C.a} width={big ? 3 : 2} />
            <Segment a={o} b={toNdc(add(f.p, f.B, len))} color={C.r} width={big ? 3 : 2} />
            <Segment a={o} b={toNdc(add(f.p, f.N, len))} color={C.b} width={big ? 3 : 2} />
            <Dot at={o} r={big ? 4 : 2.5} color={C.ink} />
            {big && (
              <>
                <Text at={toNdc(add(f.p, f.T, len * 1.15))} color={C.a} size={12}>T</Text>
                <Text at={toNdc(add(f.p, f.B, len * 1.15))} color={C.r} size={12}>B</Text>
                <Text at={toNdc(add(f.p, f.N, len * 1.15))} color={C.b} size={12}>N</Text>
              </>
            )}
          </g>
        )
      })}
    </Plot2D>
  )
}

/** El vértice del gizmo grande: en la fila del medio, a la derecha del frente. */
const MARK = (s: S) => {
  const g = geometry(s)
  const want = s.shape === 'cylinder' ? [0.62, 0, 0.75] : [0.6, 0, 0]
  let best = 0, bd = 1e9
  for (let i = 0; i < g.pos.length / 3; i++) {
    const d = Math.hypot(g.pos[i * 3] - want[0], g.pos[i * 3 + 1] - want[1], g.pos[i * 3 + 2] - want[2])
    if (d < bd - 1e-9) (bd = d), (best = i)
  }
  return best
}

function Demo({ state: s, challenge }: DemoProps<S>) {
  const target = targetState(challenge, initial)
  return <MeshStage def={mesh} s={s} target={target} overlay={s.gizmo ? <Gizmos s={s} mark={MARK(s)} /> : null} />
}

function Panel({ state: s, set }: DemoProps<S>) {
  const f = frameAt(s, MARK(s))
  const tbn = [...f.T, ...f.B, ...f.N]
  return (
    <div className="space-y-4">
      <PanelSection title="El marco del vértice grande">
        <div className="flex items-center gap-2">
          <Mat4View n={3} m={tbn} tone={(_r, c) => (c === 0 ? C.a : c === 1 ? C.r : C.b)} label="TBN" />
        </div>
        <p className="text-[12px] leading-snug text-zinc-600">
          Columnas: <b style={{ color: C.a }}>T</b> (hacia donde crece u), <b style={{ color: C.r }}>B</b> (hacia donde crece v) y <b style={{ color: C.b }}>N</b>. Signo w = <b className="font-mono">{f.w > 0 ? '+1' : '−1'}</b>.
        </p>
        <Eq className="text-[12px]">n_mundo = TBN · n_textura</Eq>
        <p className="text-[12px] leading-snug text-zinc-500">
          En un archivo, el normal map guarda n_textura como un color: rgb = n · 0.5 + 0.5. La normal que no se inclina, (0, 0, 1), queda (0.5, 0.5, 1): por eso los normal maps son celestes. El shader lo deshace con rgb · 2 − 1 y recién ahí aplica TBN.
        </p>
      </PanelSection>
      <PanelSection title="Fragment shader">
        <Segmented value={s.mode} onChange={(mode) => set({ mode, focus: 'tbn' })} size="sm" options={[{ value: 'tbn', label: 'TBN' }, { value: 'noW', label: 'Sin w' }, { value: 'world', label: 'Sin TBN' }, { value: 'none', label: 'Sin mapa' }]} />
        <ShaderCode body={FRAG(s)} focus={s.focus} uniforms={{}} />
      </PanelSection>
      <PanelSection title="Escena">
        <Segmented value={s.shape} onChange={(shape) => set({ shape })} size="sm" options={[{ value: 'cylinder', label: 'Cilindro' }, { value: 'plane', label: 'Plano' }]} />
        <Toggle label="UV espejadas en la mitad derecha" value={s.mirror} onChange={(mirror) => set({ mirror })} />
        <Slider label="Girar el objeto" value={s.rotY} min={-3.14} max={3.14} step={0.01} onChange={(rotY) => set({ rotY })} />
        <Slider label="Luz (de dónde viene)" value={s.light} min={-2.6} max={2.6} step={0.01} onChange={(light) => set({ light })} />
        <Toggle label="Ver los ejes T, B, N" value={s.gizmo} onChange={(gizmo) => set({ gizmo })} />
      </PanelSection>
    </div>
  )
}

/* ---------------- Desafíos ---------------- */

const diffTo = (t: Partial<S>) => (s: S) => meshStateDiff(mesh, s, { ...initial, ...t })
const FIX_T: Partial<S> = { shape: 'cylinder', mode: 'tbn', mirror: false, rotY: 0.6, light: -0.9, gizmo: false }
const MIRROR_T: Partial<S> = { shape: 'cylinder', mode: 'tbn', mirror: true, rotY: 0, light: 0.9, gizmo: false }
/** Cuánto difiere "sin TBN" de lo correcto en el plano, con el giro actual. */
const hideErr = (s: S) => meshStateDiff(mesh, { ...s, mode: 'world', gizmo: false }, { ...s, mode: 'tbn', gizmo: false })

/* ---------------- ¿Dónde se usa? ---------------- */

const NM_W = 560, NM_H = 280, NM_RX = 280, NM_RY = 140
type NmView = 'lit' | 'flat' | 'map'
/** Relieve de una billetera de cuero en (u, v) ∈ [0, 2] × [0, 1]: costura, logo grabado, remaches y grano. */
function leather(u: number, v: number) {
  const px = u - 1, py = v - 0.5
  // costura: un rectángulo redondeado, cortado en puntadas
  const b = [0.84, 0.36], r = 0.08
  const qx = Math.abs(px) - b[0] + r, qy = Math.abs(py) - b[1] + r
  const d = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r
  const along = qx > qy ? py : px
  let h = -0.25 * Math.exp(-((d / 0.018) ** 2)) + 0.55 * Math.exp(-((d / 0.011) ** 2)) * (Math.sin(along * 75) > 0 ? 1 : 0)
  // logo: un anillo y un rombo en relieve
  const rr = Math.hypot(px, py)
  h += 0.6 * Math.exp(-(((rr - 0.22) / 0.025) ** 2))
  const diamond = Math.abs(px) * 0.8 + Math.abs(py) - 0.1
  h += 0.5 / (1 + Math.exp(diamond / 0.018))
  // remaches en las esquinas
  for (const [cx, cy] of [[-0.66, -0.22], [0.66, -0.22], [-0.66, 0.22], [0.66, 0.22]]) {
    const q = 1 - ((px - cx) ** 2 + (py - cy) ** 2) / 0.04 ** 2
    if (q > 0) h += 0.9 * Math.sqrt(q)
  }
  // grano del cuero
  return h + 0.008 * (Math.sin(u * 230 + Math.sin(v * 40)) * Math.sin(v * 190 + Math.sin(u * 33)) + Math.sin(u * 97 + v * 143))
}
let nmCache: Float32Array | null = null
/** El normal map: la normal de la superficie en cada texel, en el espacio de la textura. */
function nmData() {
  if (nmCache) return nmCache
  const out = new Float32Array(NM_RX * NM_RY * 3), e = 1 / NM_RX, k = 0.06
  for (let j = 0; j < NM_RY; j++)
    for (let i = 0; i < NM_RX; i++) {
      const u = ((i + 0.5) / NM_RX) * 2, v = 1 - (j + 0.5) / NM_RY
      const du = (leather(u + e, v) - leather(u - e, v)) / (2 * e), dv = (leather(u, v + e) - leather(u, v - e)) / (2 * e)
      out.set(unit([-du * k, -dv * k, 1]), (j * NM_RX + i) * 3)
    }
  return (nmCache = out)
}

function NormalMapProduct() {
  const [light, setLight] = useState<[number, number]>([0.55, 0.78])
  const [view, setView] = useState<NmView>('lit')
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const ctx = ref.current?.getContext('2d')
    if (!ctx) return
    const N = nmData()
    const img = ctx.createImageData(NM_RX, NM_RY)
    const base = [0.56, 0.33, 0.2]
    for (let j = 0; j < NM_RY; j++)
      for (let i = 0; i < NM_RX; i++) {
        const p = j * NM_RX + i
        let n = [N[p * 3], N[p * 3 + 1], N[p * 3 + 2]]
        let rgb: number[]
        if (view === 'map') rgb = n.map((x) => x * 0.5 + 0.5)
        else {
          if (view === 'flat') n = [0, 0, 1]
          const u = ((i + 0.5) / NM_RX) * 2, v = 1 - (j + 0.5) / NM_RY
          const L = unit([light[0] * 2 - u, light[1] - v, 0.45])
          const H = unit([L[0], L[1], L[2] + 1])
          const diff = Math.max(0, n[0] * L[0] + n[1] * L[1] + n[2] * L[2])
          const spec = Math.max(0, n[0] * H[0] + n[1] * H[1] + n[2] * H[2]) ** 40
          rgb = base.map((c) => c * (0.22 + 0.9 * diff) + 0.28 * spec)
        }
        for (let c = 0; c < 3; c++) img.data[p * 4 + c] = Math.min(1, rgb[c]) * 255
        img.data[p * 4 + 3] = 255
      }
    ctx.putImageData(img, 0, 0)
  }, [light, view])
  return (
    <div>
      <div
        className="relative touch-none select-none"
        style={{ aspectRatio: `${NM_W} / ${NM_H}`, cursor: 'crosshair' }}
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          setLight([(e.clientX - r.left) / r.width, 1 - (e.clientY - r.top) / r.height])
        }}
      >
        <canvas ref={ref} width={NM_RX} height={NM_RY} className="absolute inset-0 h-full w-full" aria-label="Una billetera de cuero: dos triángulos con un normal map" />
        {view !== 'map' && (
          <svg viewBox={`0 0 ${NM_W} ${NM_H}`} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden>
            <circle cx={Math.round(light[0] * NM_W)} cy={Math.round((1 - light[1]) * NM_H)} r={8} fill="#fef9c3" stroke="#a16207" strokeWidth={1.5} />
          </svg>
        )}
      </div>
      <div className="px-4 pt-3">
        <Segmented value={view} onChange={setView} size="sm" options={[{ value: 'lit', label: 'Con normal map' }, { value: 'flat', label: 'Sin normal map' }, { value: 'map', label: 'El mapa (rgb)' }]} />
      </div>
      <DemoNote>
        mové la luz · son 2 triángulos: costura, logo y remaches salen de una normal por texel{view === 'map' ? ' · rgb = n · 0.5 + 0.5: lo plano es celeste' : ''}
      </DemoNote>
    </div>
  )
}

export default defineLesson<S>({
  id: 'm04.05',
  module: 'm04',
  slug: 'tangent-space',
  number: '04.05',
  title: 'Tangentes y tangent space',
  intro: (
    <>
      Un normal map guarda normales <b>relativas a la superficie</b>: x hacia donde crece u, y hacia donde crece v, z afuera. Para usarlas hace falta el marco de cada vértice: <b>T, B y N</b>.
    </>
  ),
  initial,
  Demo,
  Panel,
  steps: [
    { caption: <>Un cilindro con relieve de almohadillas. El relieve no está en la geometría: es una normal por píxel, definida en el <b>espacio de la textura</b>.</>, state: { ...initial, gizmo: false }, duration: 5.5 },
    { caption: <>En cada vértice hay un marco: <b style={{ color: C.a }}>T</b> apunta hacia donde crece u, <b style={{ color: C.r }}>B</b> hacia donde crece v y <b style={{ color: C.b }}>N</b> hacia afuera. Sale de comparar las posiciones con las uv de cada triángulo.</>, state: { gizmo: true }, duration: 6.5 },
    { caption: <>La matriz <b>TBN</b> (con T, B y N como columnas) lleva la normal del espacio de la textura al mundo. Mirá las juntas: se iluminan del lado de la luz.</>, state: { focus: 'tbn' }, duration: 6 },
    { caption: <>Sin TBN, la normal de la textura se usa como si fuera del mundo: en el frente del cilindro casi no se nota, pero a los costados el relieve se ilumina como si mirara a la cámara.</>, state: { mode: 'world' }, duration: 6.5 },
    { caption: <>Girando el objeto se ve claro: el relieve sigue iluminado igual, como si estuviera pegado a la pantalla. Falta la rotación que da el marco.</>, state: { rotY: 1.6 }, duration: 6, tween: 3 },
    { caption: <>Con TBN, todo vuelve a su lugar al girar.</>, state: { mode: 'tbn', rotY: 0.6 }, duration: 5, tween: 2 },
    { caption: <>Con las uv <b>espejadas</b> en la mitad derecha, u crece al revés: T se da vuelta y el marco queda "zurdo". El signo <b>w = −1</b> lo guarda.</>, state: { mirror: true, rotY: 0, light: 0.9 }, duration: 6.5, tween: 1.5 },
    { caption: <>Si el shader ignora w y arma B = cross(N, T), en la mitad espejada B apunta para abajo: las juntas horizontales se iluminan al revés y parecen salientes.</>, state: { mode: 'noW', gizmo: false }, duration: 6.5 },
  ],
  comparisons: [
    { id: 'mode', label: 'Rompelo', options: [{ label: 'TBN', state: { mode: 'tbn' } }, { label: 'Sin w', state: { mode: 'noW' } }, { label: 'Sin TBN', state: { mode: 'world' } }, { label: 'Sin mapa', state: { mode: 'none' } }] },
    { id: 'shape', label: 'Malla', options: [{ label: 'Cilindro', state: { shape: 'cylinder' } }, { label: 'Plano', state: { shape: 'plane' } }] },
  ],
  challenges: [
    {
      id: 'fix',
      goal: <>El relieve se ilumina mal en los costados. <b>Arreglalo</b> para que quede como el objetivo.</>,
      setup: { ...initial, ...FIX_T, mode: 'world' },
      target: { state: FIX_T },
      score: (s) => Math.max(0, 1 - diffTo(FIX_T)(s) / diffTo(FIX_T)({ ...initial, ...FIX_T, mode: 'world' })),
      solved: (s) => s.mode !== 'none' && diffTo(FIX_T)(s) < 0.015,
      readout: (s) => <>{fmt((1 - diffTo(FIX_T)(s)) * 100, 1)}% de los píxeles iguales</>,
      hints: ['La normal del normal map está en el espacio de la textura, no en el del mundo.', 'Hay que llevarla al mundo con el marco del vértice: T, B y N.'],
      solution: { mode: 'tbn' },
    },
    {
      id: 'mirror',
      goal: <>Las uv están espejadas en la mitad derecha y ahí el relieve se ve <b>al revés</b>. Arreglalo.</>,
      setup: { ...initial, ...MIRROR_T, mode: 'noW' },
      target: { state: MIRROR_T },
      score: (s) => Math.max(0, 1 - diffTo(MIRROR_T)(s) / diffTo(MIRROR_T)({ ...initial, ...MIRROR_T, mode: 'noW' })),
      solved: (s) => s.mirror && diffTo(MIRROR_T)(s) < 0.015,
      readout: (s) => <>{fmt((1 - diffTo(MIRROR_T)(s)) * 100, 1)}% de los píxeles iguales</>,
      hints: ['Mirá B en la mitad espejada: ¿hacia dónde crece v?', 'B = cross(N, T) asume un marco "derecho". El signo w dice si hay que darlo vuelta.'],
      solution: { mode: 'tbn' },
    },
    {
      id: 'hide',
      goal: <>Con el shader <b>sin TBN</b>, encontrá el giro del plano en el que el error <b>no se nota</b> (98 % igual a lo correcto).</>,
      setup: { ...initial, shape: 'plane', mode: 'world', mirror: false, rotY: 1.0, light: -0.9, gizmo: true },
      score: (s) => (s.mode !== 'world' || s.shape !== 'plane' ? 0 : Math.max(0, 1 - hideErr(s) / hideErr({ ...initial, shape: 'plane', mode: 'world', rotY: 1.0 }))),
      solved: (s) => s.mode === 'world' && s.shape === 'plane' && !s.mirror && hideErr(s) < 0.02,
      readout: (s) => <>diferencia con lo correcto: {fmt(hideErr(s) * 100, 1)}% · giro {fmt(s.rotY, 2)}</>,
      hints: ['¿Cuándo da lo mismo usar la normal de la textura tal cual?', 'Cuando T, B y N coinciden con x, y y z del mundo.', 'Con el plano de frente, sin girar.'],
      solution: { rotY: 0 },
    },
  ],
  questions: [
    {
      id: 'tb',
      prompt: '¿Qué representan T y B en un vértice?',
      step: 1,
      options: [
        { id: 'uv', label: 'Las direcciones sobre la superficie en las que crecen u y v', correct: true, why: 'Por eso se calculan comparando las aristas del triángulo con sus diferencias de uv.' },
        { id: 'any', label: 'Dos direcciones perpendiculares cualquiera a la normal', why: 'Tienen que seguir a la textura; si no, el normal map se aplica girado.' },
        { id: 'light', label: 'La dirección de la luz y la de la cámara', why: 'T y B son de la geometría y sus uv; no dependen de la luz ni de la cámara.' },
      ],
    },
    {
      id: 'why',
      prompt: '¿Por qué un normal map necesita la matriz TBN?',
      step: 2,
      options: [
        { id: 'space', label: 'Porque sus normales son relativas a la superficie y hay que llevarlas al mundo', correct: true, why: 'Así el mismo mapa sirve en cualquier lugar y orientación del objeto.' },
        { id: 'compress', label: 'Para descomprimir la textura', why: 'Decodificar el color (×2 − 1) es aparte; TBN cambia de espacio.' },
        { id: 'uv', label: 'Para calcular las uv', why: 'Las uv vienen de la malla; TBN se calcula a partir de ellas.' },
      ],
    },
    {
      id: 'w',
      prompt: '¿Para qué sirve el signo w de la tangente?',
      step: 6,
      options: [
        { id: 'hand', label: 'Para saber si B = cross(N, T) o −cross(N, T), por ejemplo con uv espejadas', correct: true, why: 'Con uv espejadas el marco es "zurdo": B apunta al revés de lo que da el producto cruz.' },
        { id: 'len', label: 'Es el largo de la tangente', why: 'T se normaliza; w solo guarda el signo.' },
        { id: 'homog', label: 'Es la coordenada homogénea, como en las posiciones', why: 'Una dirección tendría w = 0; acá w vale ±1 y significa otra cosa.' },
      ],
    },
  ],
  uses: [
    {
      tag: 'Web',
      title: 'Relieve en la ficha de un producto',
      body: <>En un e-commerce 3D (una billetera, un reloj, una zapatilla) las costuras, el grano y el logo grabado no son polígonos: son un <b>normal map</b> horneado de un modelo de millones de triángulos. El modelo que baja el navegador tiene unos pocos miles.</>,
      Demo: NormalMapProduct,
    },
    {
      tag: 'Motores 3D',
      title: 'Por qué los normal maps son celestes',
      body: <>Un color va de 0 a 1 y una normal de −1 a 1, así que se guarda como n · 0.5 + 0.5. Lo que no se inclina, (0, 0, 1), queda (0.5, 0.5, 1): celeste. En el shader se deshace y después se lleva al mundo con TBN.</>,
      code: '// el celeste (0.5, 0.5, 1) vuelve a ser (0, 0, 1)\nvec3 n = texture(uNormalMap, vUv).rgb * 2.0 - 1.0;\nn = normalize(mat3(T, B, N) * n);',
    },
    {
      tag: 'Web',
      title: 'Si el relieve se ve hundido, invertí el verde',
      body: <>Hay normal maps con el verde (y, la dirección de B) al revés: la convención de DirectX. Es el mismo problema que el signo w: B apunta para el otro lado. En three.js se arregla con <code>normalScale</code>; <code>computeTangents()</code> agrega T con su w si la malla tiene index, normal y uv.</>,
      code: 'geometry.computeTangents()\nmaterial.normalMap = texture\nmaterial.normalScale.set(1, -1) // verde al revés',
    },
  ],
  video: { title: 'Normal Mapping', source: 'LearnOpenGL (artículo en inglés)', url: 'https://learnopengl.com/Advanced-Lighting/Normal-Mapping' },
  links: [{ label: 'Wikipedia — Normal mapping', url: 'https://es.wikipedia.org/wiki/Normal_mapping' }],
})
