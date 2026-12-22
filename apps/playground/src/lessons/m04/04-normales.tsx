'use client'
import { mat4 } from '@pg/math'
import { MeshStage, meshStateDiff, type Mesh, type MeshDef } from '@/components/viz/mesh'
import { Plot2D, Polygon, Segment, Dot, Text } from '@/components/viz/plot2d'
import { Eq, PanelSection, Segmented, Slider } from '@/components/viz/controls'
import { C, fmt } from '@/components/viz/colors'
import { ShaderCode, targetState } from '@/components/viz/shader'
import { creasedNormals, cubeSoup, cylinderSoup, faceCross, mulPoint, sphereSoup, uniquePositions, uniqueVertices, type Soup } from '@/lib/meshes'
import { defineLesson, type DemoProps } from '../types'

type Shape = 'sphere' | 'cylinder' | 'cube'
type Show = 'none' | 'face' | 'vertex'
type S = { shape: Shape; segs: number; crease: number; show: Show; rotY: number; rotX: number; focus: string }
const initial: S = { shape: 'sphere', segs: 12, crease: 0, show: 'face', rotY: 0.3, rotX: 0.25, focus: '' }

const ASPECT = 1.5
const EYE = [0, 0.6, 4]
const VIEW = mat4.lookAt(mat4.create(), EYE, [0, 0, 0], [0, 1, 0])
const PROJ = mat4.perspective(mat4.create(), (40 * Math.PI) / 180, ASPECT, 0.5, 20)
const PV = mat4.multiply(mat4.create(), PROJ, VIEW)
const unit = (v: number[]) => {
  const l = Math.hypot(v[0], v[1], v[2])
  return v.map((x) => x / l)
}
export const LIGHT = unit([-0.5, 0.7, 0.6])
const HALF = unit([LIGHT[0] + 0, LIGHT[1] + 0.6 / Math.hypot(0.6, 4), LIGHT[2] + 4 / Math.hypot(0.6, 4)])
const BASE = [0.36, 0.55, 0.9]

const SEGS = (s: S) => Math.max(3, Math.round(s.segs))
const soupCache = new Map<string, { soup: Soup; normals: number[] }>()
export function geometry(s: S) {
  const crease = Math.round(s.crease)
  const key = `${s.shape}:${s.shape === 'cube' ? 0 : SEGS(s)}:${crease}`
  let g = soupCache.get(key)
  if (!g) {
    const soup = s.shape === 'sphere' ? sphereSoup(SEGS(s), Math.max(2, Math.round(SEGS(s) / 2))) : s.shape === 'cylinder' ? cylinderSoup(SEGS(s)) : cubeSoup()
    g = { soup, normals: creasedNormals(soup, crease) }
    if (soupCache.size > 40) soupCache.clear()
    soupCache.set(key, g)
  }
  return { ...g, key }
}
export const modelOf = (s: S) => mat4.multiply(mat4.create(), mat4.fromRotationX(mat4.create(), s.rotX), mat4.fromRotationY(mat4.create(), s.rotY))
const rot = (m: ArrayLike<number>, v: ArrayLike<number>) => [m[0] * v[0] + m[4] * v[1] + m[8] * v[2], m[1] * v[0] + m[5] * v[1] + m[9] * v[2], m[2] * v[0] + m[6] * v[1] + m[10] * v[2]]

const meshCache = new Map<string, Mesh>()
const FRAG = `in vec3 vNormal;
uniform vec3 uLight;
uniform vec3 uHalf;
out vec4 outColor;

void main() {
  vec3 n = normalize(vNormal);  //@n
  float diff = max(dot(n, uLight), 0.0);  //@n
  float spec = pow(max(dot(n, uHalf), 0.0), 48.0);
  vec3 base = vec3(0.36, 0.55, 0.90);
  outColor = vec4(base * (0.22 + 0.78 * diff) + 0.4 * spec, 1.0);
}`

export const mesh: MeshDef<S> = {
  aspect: ASPECT,
  background: [0.98, 0.98, 0.97],
  mesh: (s) => {
    const g = geometry(s)
    let m = meshCache.get(g.key)
    if (!m) {
      m = { key: g.key, attribs: { aPos: { size: 3, data: g.soup }, aNormal: { size: 3, data: g.normals } }, index: Array.from({ length: g.soup.length / 3 }, (_, i) => i) }
      if (meshCache.size > 40) meshCache.clear()
      meshCache.set(g.key, m)
    }
    return m
  },
  cull: () => true,
  depth: () => true,
  vertex: () => `in vec3 aPos;
in vec3 aNormal;
uniform mat4 uModel;
uniform mat4 uViewProj;
out vec3 vNormal;

void main() {
  vNormal = mat3(uModel) * aNormal;  //@n
  gl_Position = uViewProj * uModel * vec4(aPos, 1.0);
}`,
  fragment: () => FRAG,
  uniforms: (s) => ({ uModel: Array.from(modelOf(s)), uViewProj: Array.from(PV), uLight: LIGHT, uHalf: HALF }),
  twinVertex: (s, a) => {
    const M = modelOf(s)
    const p = mulPoint(M, a('aPos'))
    return { pos: mulPoint(PV, p), out: rot(M, a('aNormal')) }
  },
  twinFragment: (_s, v) => {
    const n = unit(v)
    const diff = Math.max(n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2], 0)
    const spec = Math.pow(Math.max(n[0] * HALF[0] + n[1] * HALF[1] + n[2] * HALF[2], 0), 48)
    return BASE.map((b) => b * (0.22 + 0.78 * diff) + 0.4 * spec)
  },
}

/* ---------------- Las normales, dibujadas ---------------- */

const toNdc = (p: number[]): [number, number] => {
  const c = mulPoint(PV, p)
  return [c[0] / c[3], c[1] / c[3]]
}
const add = (a: number[], b: number[], k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const facing = (p: number[], n: number[]) => (EYE[0] - p[0]) * n[0] + (EYE[1] - p[1]) * n[1] + (EYE[2] - p[2]) * n[2] > 0

function Normals({ s, mark }: { s: S; mark?: number | null }) {
  const { soup, normals } = geometry(s)
  const M = modelOf(s)
  const L = 0.28
  const items: { a: [number, number]; b: [number, number] }[] = []
  const nt = soup.length / 9
  const P = (i: number) => mulPoint(M, soup.slice(i * 3, i * 3 + 3)).slice(0, 3)
  if (s.show === 'face')
    for (let t = 0; t < nt; t++) {
      const n = unit(rot(M, faceCross(soup, t)))
      const c = [0, 1, 2].map((k) => (P(t * 3)[k] + P(t * 3 + 1)[k] + P(t * 3 + 2)[k]) / 3)
      if (facing(c, n)) items.push({ a: toNdc(c), b: toNdc(add(c, n, L)) })
    }
  if (s.show === 'vertex') {
    const seen = new Set<string>()
    for (let i = 0; i < soup.length / 3; i++) {
      const p = P(i), n = rot(M, normals.slice(i * 3, i * 3 + 3))
      const k = [...p, ...n].map((v) => Math.round(v * 1e3)).join(',')
      if (seen.has(k) || !facing(p, n)) continue
      seen.add(k)
      items.push({ a: toNdc(p), b: toNdc(add(p, n, L)) })
    }
  }
  const marked = mark != null && mark < nt ? [0, 1, 2].map((k) => toNdc(P(mark * 3 + k))) : null
  const markN = marked ? (() => {
    const n = unit(rot(M, faceCross(soup, mark!)))
    const c = [0, 1, 2].map((k) => (P(mark! * 3)[k] + P(mark! * 3 + 1)[k] + P(mark! * 3 + 2)[k]) / 3)
    return { a: toNdc(c), b: toNdc(add(c, n, 0.55)) }
  })() : null
    return (
    <Plot2D view={{ x: [-1, 1], y: [-1, 1] }} width={720} height={480} grid={false} axes={false} transparent ariaLabel="Normales">
      {items.map((it, k) => (
        <g key={k}>
          <Segment a={it.a} b={it.b} color={s.show === 'face' ? '#b45309' : '#7c3aed'} width={1.4} />
          <Dot at={it.a} r={1.6} color={s.show === 'face' ? '#b45309' : '#7c3aed'} />
        </g>
      ))}
      {marked && <Polygon points={marked} stroke="#facc15" width={2.5} fill="none" />}
      {markN && <Segment a={markN.a} b={markN.b} color="#ca8a04" width={3} />}
      {/* De dónde viene la luz (arriba a la izquierda y de frente) */}
      <Dot at={[-0.86, 0.78]} r={9} color="#facc15" />
      {[0, 1, 2, 3, 4, 5, 6, 7].map((k) => {
        const a = (k * Math.PI) / 4
        return <Segment key={k} a={[-0.86 + 0.045 * Math.cos(a), 0.78 + 0.065 * Math.sin(a)]} b={[-0.86 + 0.07 * Math.cos(a), 0.78 + 0.1 * Math.sin(a)]} color="#eab308" width={1.5} />
      })}
      <Segment a={[-0.78, 0.68]} b={[-0.62, 0.48]} color="#eab308" width={2} />
      <Text at={[-0.86, 0.6]} size={11} color="#a16207" anchor="middle">
        luz
      </Text>
    </Plot2D>
  )
}

function Demo({ state: s, challenge }: DemoProps<S>) {
  const target = targetState(challenge, initial)
  const g = geometry(s)
  const mark = challenge?.id === 'face' ? MARK : null
  return (
    <div className="relative">
      <MeshStage def={mesh} s={s} target={target} overlay={s.show !== 'none' || mark != null ? <Normals s={s} mark={mark} /> : null} />
      {!target && (
        <div className="pointer-events-none absolute bottom-3 left-3 space-y-0.5 rounded-xl bg-white/90 px-3 py-2 font-mono text-[12px] text-zinc-700 ring-1 ring-zinc-200">
          <div>triángulos: {g.soup.length / 9}</div>
          <div>posiciones distintas: {uniquePositions(g.soup)}</div>
          <div>
            vértices (posición + normal): <b>{uniqueVertices(g.soup, g.normals)}</b>
          </div>
        </div>
      )}
    </div>
  )
}

function Panel({ state: s, set }: DemoProps<S>) {
  return (
    <div className="space-y-4">
      <PanelSection title="Normales">
        <Eq className="text-[12px]">de cara: normalize(cross(b − a, c − a))</Eq>
        <Eq className="text-[12px]">de vértice: normalize(Σ caras vecinas)</Eq>
        <Slider label="Ángulo de corte" value={s.crease} min={0} max={180} step={1} format={(v) => (v < 0.5 ? '0° · flat' : v > 179.5 ? '180° · todo suave' : `${fmt(v, 0)}°`)} onChange={(crease) => set({ crease, focus: 'n' })} hint="Se promedian las caras que no se doblan más que este ángulo." />
        <Segmented value={s.show} onChange={(show) => set({ show })} size="sm" options={[{ value: 'none', label: 'Sin flechas' }, { value: 'face', label: 'De cara' }, { value: 'vertex', label: 'De vértice' }]} />
      </PanelSection>
      <PanelSection title="Fragment shader">
        <ShaderCode body={FRAG} focus={s.focus} uniforms={{}} />
      </PanelSection>
      <PanelSection title="Malla">
        <Segmented value={s.shape} onChange={(shape) => set({ shape })} size="sm" options={[{ value: 'sphere', label: 'Esfera' }, { value: 'cylinder', label: 'Cilindro' }, { value: 'cube', label: 'Cubo' }]} />
        {s.shape !== 'cube' && <Slider label="Segmentos" value={s.segs} min={4} max={64} step={1} format={(v) => `${Math.round(v)}`} onChange={(segs) => set({ segs })} />}
        <Slider label="Girar (y)" value={s.rotY} min={-3.14} max={3.14} step={0.01} onChange={(rotY) => set({ rotY })} />
        <Slider label="Inclinar (x)" value={s.rotX} min={-1.57} max={1.57} step={0.01} onChange={(rotX) => set({ rotX })} />
      </PanelSection>
    </div>
  )
}

/* ---------------- Desafíos ---------------- */

const diffTo = (t: Partial<S>) => (s: S) => meshStateDiff(mesh, s, { ...initial, ...t })
const CYL: Partial<S> = { shape: 'cylinder', segs: 16, crease: 45, show: 'none', rotY: 0.3, rotX: 0.35 }
const SPH: Partial<S> = { shape: 'sphere', segs: 12, crease: 180, show: 'none', rotY: 0.3, rotX: 0.25 }
/** La cara marcada: un triángulo de la esfera de 12 segmentos, en flat. */
const MARK = 40
const markAngle = (s: S) => {
  const { soup } = geometry({ ...s, shape: 'sphere', segs: 12 })
  const n = unit(rot(modelOf(s), faceCross(soup, MARK)))
  return (Math.acos(Math.max(-1, Math.min(1, n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]))) * 180) / Math.PI
}
/** Giro que apunta la cara marcada a la luz (búsqueda en grilla y después fina). */
export const FACE_SOL = (() => {
  let best = { rotY: 0, rotX: 0, a: 999 }
  const tryAt = (rotY: number, rotX: number) => {
    const a = markAngle({ ...initial, rotY, rotX })
    if (a < best.a) best = { rotY, rotX, a }
  }
  for (let y = -3.14; y <= 3.14; y += 0.05) for (let x = -1.57; x <= 1.57; x += 0.05) tryAt(y, x)
  const c = { ...best }
  for (let y = c.rotY - 0.05; y <= c.rotY + 0.05; y += 0.002) for (let x = c.rotX - 0.05; x <= c.rotX + 0.05; x += 0.002) tryAt(y, x)
  return { rotY: Math.round(best.rotY * 100) / 100, rotX: Math.round(best.rotX * 100) / 100 }
})()

export default defineLesson<S>({
  id: 'm04.04',
  module: 'm04',
  slug: 'normales',
  number: '04.04',
  title: 'Normales de cara y de vértice',
  intro: (
    <>
      La luz se calcula con la <b>normal</b>, no con la forma. Con normales de <b>cara</b> cada triángulo se ve plano; promediándolas en cada <b>vértice</b>, la misma malla se ve lisa.
    </>
  ),
  initial,
  Demo,
  Panel,
  steps: [
    { caption: <>Una esfera de 12 segmentos con normales de <b>cara</b>: cada triángulo tiene una sola normal (las flechas), así que recibe una sola luz. Se ven las facetas.</>, state: { ...initial }, duration: 5.5 },
    { caption: <>Normales de <b>vértice</b>: en cada vértice se promedian las normales de las caras que lo tocan. Las flechas ya no son perpendiculares a las caras.</>, state: { show: 'vertex', crease: 180, focus: 'n' }, duration: 6, tween: 0.5 },
    { caption: <>El fragment shader interpola esas normales en cada píxel: la luz cambia suave y la esfera se ve lisa. <b>La geometría es la misma</b>: mirá la silueta, sigue facetada.</>, state: { show: 'none' }, duration: 6 },
    { caption: <>En un <b>cubo</b>, promediar es un error: las caras dejan de verse planas y aparecen manchas. Las esquinas de un cubo son bordes duros.</>, state: { shape: 'cube', show: 'vertex', rotY: 0.6, rotX: 0.45 }, duration: 6, tween: 1 },
    { caption: <>Con normales de cara, el cubo se ve bien. Pero cada esquina necesita <b>3 normales distintas</b>: 24 vértices en lugar de 8 posiciones.</>, state: { crease: 0, show: 'face' }, duration: 6 },
    { caption: <>El <b>ángulo de corte</b> decide: se promedian solo las caras que se doblan menos que ese ángulo. En el cilindro, con 45°, los costados son lisos y el borde de la tapa queda duro.</>, state: { shape: 'cylinder', segs: 16, crease: 45, show: 'vertex', rotY: 0.3, rotX: 0.35 }, duration: 7, tween: 1 },
    { caption: <>Con 180° todo se promedia y la tapa se "derrite" en el costado; con 0° todo es plano. Mirá cuántos vértices necesita cada opción.</>, state: { crease: 180, show: 'none' }, duration: 6 },
  ],
  comparisons: [
    { id: 'n', label: 'Normales', options: [{ label: 'Flat (0°)', state: { crease: 0 } }, { label: 'Corte 45°', state: { crease: 45 } }, { label: 'Suave (180°)', state: { crease: 180 } }] },
    { id: 'shape', label: 'Malla', options: [{ label: 'Esfera', state: { shape: 'sphere' } }, { label: 'Cilindro', state: { shape: 'cylinder' } }, { label: 'Cubo', state: { shape: 'cube' } }] },
  ],
  challenges: [
    {
      id: 'cylinder',
      goal: <>Hacé que el cilindro tenga los <b>costados lisos</b> y el <b>borde de la tapa duro</b>, como el objetivo.</>,
      setup: { ...initial, ...CYL, crease: 180 },
      target: { state: CYL },
      score: (s) => Math.max(0, 1 - diffTo(CYL)(s) / diffTo(CYL)({ ...initial, ...CYL, crease: 180 })),
      solved: (s) => diffTo(CYL)(s) < 0.01,
      readout: (s) => <>{fmt((1 - diffTo(CYL)(s)) * 100, 1)}% de los píxeles iguales · corte {fmt(s.crease, 0)}°</>,
      hints: ['Con 180° se promedia la tapa con el costado. Con 0°, se pierde lo liso del costado.', 'Entre dos costados vecinos hay 360° / 16 = 22.5°; entre costado y tapa, 90°.', 'Cualquier ángulo entre esos dos sirve.'],
      solution: { crease: 45 },
    },
    {
      id: 'sphere',
      goal: <>El objetivo es la esfera de 12 segmentos <b>suave</b>. Sin promediar normales (flat), ¿cuántos segmentos hacen falta para parecerse (93 %)?</>,
      setup: { ...initial, ...SPH, crease: 0 },
      target: { state: SPH },
      score: (s) => {
        if (s.crease > 0.5) return 0
        const d0 = diffTo(SPH)({ ...initial, ...SPH, crease: 0 })
        return Math.max(0, Math.min(1, (d0 - diffTo(SPH)(s)) / (d0 - 0.06)))
      },
      solved: (s) => s.crease < 0.5 && diffTo(SPH)(s) < 0.07,
      readout: (s) => {
        const g = geometry(s)
        return <>{fmt((1 - diffTo(SPH)(s)) * 100, 1)}% igual · {g.soup.length / 9} triángulos (el objetivo tiene {geometry({ ...initial, ...SPH }).soup.length / 9})</>
      },
      hints: ['Más segmentos, facetas más chicas.', 'Fijate cuántos triángulos necesitás: las normales suaves son mucho más baratas.', 'Hacen falta unos 50 segmentos: más de 4 veces los triángulos.'],
      solution: { segs: 64 },
    },
    {
      id: 'face',
      goal: <>Girá la esfera para que la <b>cara marcada</b> mire directo a la luz (su normal apuntando al sol).</>,
      setup: { ...initial, shape: 'sphere', segs: 12, crease: 0, show: 'none', rotY: 0, rotX: 0 },
      score: (s) => Math.max(0, 1 - markAngle(s) / markAngle({ ...initial, rotY: 0, rotX: 0 })),
      solved: (s) => s.shape === 'sphere' && SEGS(s) === 12 && markAngle(s) < 4,
      readout: (s) => <>ángulo entre la normal y la luz: {fmt(markAngle(s), 1)}°</>,
      hints: ['La flecha amarilla gruesa es la normal de la cara marcada.', 'Cuando la normal apunta a la luz, dot(n, luz) = 1: es la cara más iluminada de todas.', `Cerca de girar ${fmt(FACE_SOL.rotY, 2)} e inclinar ${fmt(FACE_SOL.rotX, 2)}.`],
      solution: FACE_SOL,
    },
  ],
  questions: [
    {
      id: 'smooth',
      prompt: '¿Por qué una esfera con normales de vértice se ve lisa aunque tenga pocas caras?',
      step: 2,
      options: [
        { id: 'interp', label: 'Porque la luz usa la normal interpolada en cada píxel, no la geometría', correct: true, why: 'La forma sigue siendo de facetas (mirá la silueta); solo la iluminación es suave.' },
        { id: 'subdiv', label: 'Porque la GPU subdivide la malla', why: 'Nadie agrega triángulos: la cantidad es la misma.' },
        { id: 'blur', label: 'Porque se aplica un desenfoque', why: 'No hay filtro: es la normal que cambia de a poco entre vértices.' },
      ],
    },
    {
      id: 'cube',
      prompt: '¿Por qué un cubo "bien hecho" tiene 24 vértices y no 8?',
      step: 4,
      options: [
        { id: 'normals', label: 'Porque cada esquina pertenece a 3 caras con normales distintas', correct: true, why: 'Un vértice es posición + normal (+ uv…). Si cambia la normal, es otro vértice.' },
        { id: 'tris', label: 'Porque son 12 triángulos de 2 vértices', why: 'Son 12 triángulos de 3 vértices: 36 esquinas, que con índices se reducen a 24.' },
        { id: 'gpu', label: 'Porque la GPU no acepta vértices compartidos', why: 'Sí los acepta (con índices). El cubo no los comparte por las normales.' },
      ],
    },
    {
      id: 'cross',
      prompt: '¿Qué decide hacia dónde apunta la normal de cara calculada con cross(b − a, c − a)?',
      step: 0,
      options: [
        { id: 'winding', label: 'El orden de los vértices (el winding)', correct: true, why: 'Invertir el orden invierte el producto cruz: la normal apunta para adentro.' },
        { id: 'camera', label: 'La posición de la cámara', why: 'La normal es de la geometría; no depende de quién mira.' },
        { id: 'light', label: 'La dirección de la luz', why: 'La luz se compara con la normal, pero no la define.' },
      ],
    },
    {
      id: 'crease',
      prompt: 'Un cilindro de 16 lados con ángulo de corte de 45°. ¿Qué pasa?',
      step: 5,
      options: [
        { id: 'mix', label: 'Costados lisos y tapas con borde duro', correct: true, why: 'Entre costados hay 22.5° (< 45°: se promedian); entre costado y tapa, 90° (> 45°: no).' },
        { id: 'all', label: 'Todo liso, también el borde de la tapa', why: 'Eso pasa con un ángulo mayor que 90°.' },
        { id: 'none', label: 'Todo facetado', why: 'Eso pasa con un ángulo menor que 22.5°.' },
      ],
    },
  ],
  video: { title: 'Basic Lighting', source: 'LearnOpenGL (artículo en inglés)', url: 'https://learnopengl.com/Lighting/Basic-Lighting' },
  links: [{ label: 'WebGL2 Fundamentals — iluminación direccional (en inglés)', url: 'https://webgl2fundamentals.org/webgl/lessons/webgl-3d-lighting-directional.html' }],
})
