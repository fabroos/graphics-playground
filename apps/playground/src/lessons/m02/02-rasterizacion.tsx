'use client'
import { edge, rasterize, type CullMode } from '@pg/gl/soft'
import { useState } from 'react'
import { Arrow, Dot, Handle, Plot2D, Polygon, Text, usePlot } from '@/components/viz/plot2d'
import { PixelGrid } from '@/components/viz/pixels'
import { DemoNote, Eq, PanelSection, Segmented, Toggle, V } from '@/components/viz/controls'
import { C, fmt } from '@/components/viz/colors'
import { cn } from '@/lib/cn'
import { defineLesson, type DemoProps } from '../types'

type EdgeView = 'none' | 'bc' | 'ca' | 'ab'
type S = { a: number[]; b: number[]; c: number[]; p: number[]; cull: CullMode; fill: 'none' | 'gray' | 'bary'; edgeView: EdgeView; probe: boolean }
const initial: S = { a: [2.6, 1.7], b: [15.2, 4.1], c: [7.4, 10.6], p: [8.5, 5.5], cull: 'none', fill: 'bary', edgeView: 'none', probe: true }

const W = 18, H = 12
const RECT = { x0: 0, y0: 0, x1: W, y1: H, cols: W, rows: H }
const RGB = [[229, 72, 77], [47, 158, 107], [62, 99, 221]]
const VC = [C.a, C.r, C.b]

export function raster(s: S) {
  return rasterize([s.a, s.b, s.c], W, H, s.cull)
}
/** Edge functions del punto de prueba, en el orden (BC, CA, AB) = pesos de (A, B, C). */
export function weights(s: S) {
  const e = [edge(s.b, s.c, s.p), edge(s.c, s.a, s.p), edge(s.a, s.b, s.p)]
  const area = edge(s.a, s.b, s.c)
  return { e, area, bary: e.map((v) => v / (area || 1)) }
}
const EDGES: Record<Exclude<EdgeView, 'none'>, [keyof S, keyof S, number]> = { bc: ['b', 'c', 0], ca: ['c', 'a', 1], ab: ['a', 'b', 2] }

function Demo({ state: s, set }: DemoProps<S>) {
  const r = raster(s)
  const area = edge(s.a, s.b, s.c)
  const pts = [s.a, s.b, s.c] as [number, number][]
  const cells = []
  for (const f of r.fragments) {
    const col = s.fill === 'bary' ? RGB.reduce((acc, c, k) => acc.map((v, j) => v + c[j] * f.bary[k]), [0, 0, 0]).map(Math.round) : [212, 212, 216]
    cells.push(<Polygon key={`${f.x},${f.y}`} points={[[f.x, f.y], [f.x + 1, f.y], [f.x + 1, f.y + 1], [f.x, f.y + 1]]} fill={`rgb(${col.join(',')})`} stroke="none" width={0} opacity={s.fill === 'none' ? 0 : 0.9} />)
  }
  const half = []
  if (s.edgeView !== 'none') {
    const [ka, kb] = EDGES[s.edgeView]
    const sign = area >= 0 ? 1 : -1
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const e = edge(s[ka] as number[], s[kb] as number[], [x + 0.5, y + 0.5]) * sign
        half.push(<Polygon key={`h${x},${y}`} points={[[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]]} fill={e > 0 ? 'rgba(47,158,107,0.16)' : 'rgba(229,72,77,0.08)'} stroke="none" width={0} />)
      }
  }
  const w = weights(s)
  const inside = w.e.every((v) => (area > 0 ? v > 0 : v < 0))
  return (
    <Plot2D view={{ x: [0, W], y: [0, H] }} width={720} height={480} grid={false} axes={false} ariaLabel="Rasterización de un triángulo">
      {half}
      {cells}
      <PixelGrid rect={RECT} centers color="#e4e4e7" />
      <Polygon points={pts} stroke={r.culled ? C.muted : C.ink} width={r.culled ? 1.5 : 2} dashed={r.culled} />
      {/* sentido de recorrido A → B → C */}
      {pts.map((p, i) => {
        const q = pts[(i + 1) % 3]
        return <Arrow key={i} from={[p[0] + (q[0] - p[0]) * 0.42, p[1] + (q[1] - p[1]) * 0.42]} to={[p[0] + (q[0] - p[0]) * 0.58, p[1] + (q[1] - p[1]) * 0.58]} color={r.culled ? C.muted : '#52525b'} width={2} />
      })}
      {r.culled && (
        <Text at={[W / 2, H - 0.6]} anchor="middle" color={C.a} weight={600} mono={false}>
          Descartado: vértices en sentido horario (de espaldas) y culling activo
        </Text>
      )}
      {s.probe && (
        <>
          <Dot at={s.p} r={5} color={inside ? C.ink : '#a1a1aa'} hollow={!inside} />
          <Text at={s.p} dx={10} dy={-10} size={11.5} color={C.ink}>
            {inside ? 'adentro' : 'afuera'}
          </Text>
          <Handle at={s.p} color={C.ink} r={6} snap={0.05} onChange={(p) => set({ p })} />
        </>
      )}
      {(['a', 'b', 'c'] as const).map((k, i) => (
        <g key={k}>
          <Text at={s[k]} dx={10} dy={i === 2 ? -10 : 18} color={VC[i]} weight={700}>
            {k.toUpperCase()}
          </Text>
          <Handle at={s[k]} color={VC[i]} snap={0.1} onChange={(p) => set({ [k]: [Math.max(0, Math.min(W, p[0])), Math.max(0, Math.min(H, p[1]))] } as Partial<S>)} />
        </g>
      ))}
    </Plot2D>
  )
}

function Panel({ state: s, set }: DemoProps<S>) {
  const r = raster(s)
  const w = weights(s)
  const ccw = w.area > 0
  const names = ['BC', 'CA', 'AB']
  return (
    <div className="space-y-4">
      <PanelSection title="Edge functions del punto">
        {w.e.map((v, i) => (
          <Eq key={i}>
            E<sub>{names[i]}</sub> = <span className={cn(v * (ccw ? 1 : -1) > 0 ? 'text-emerald-700' : 'text-rose-700')}>{fmt(v, 1)}</span>
            <span className="text-zinc-400"> → λ<V c={VC[i]}>{'ABC'[i]}</V> = {fmt(w.bary[i], 2)}</span>
          </Eq>
        ))}
        <Eq className="text-[12.5px] text-zinc-500">
          suma = {fmt(w.e[0] + w.e[1] + w.e[2], 1)} = 2 × área (con signo), siempre
        </Eq>
        <p className="text-[12.5px] leading-snug text-zinc-600">Adentro si las tres tienen el mismo signo. Divididas por el área dan las baricéntricas (suman 1).</p>
      </PanelSection>
      <PanelSection title="Triángulo">
        <Eq>
          área = {fmt(Math.abs(w.area) / 2, 1)} px² · {ccw ? 'antihorario (de frente)' : 'horario (de espaldas)'}
        </Eq>
        <Eq>fragmentos: {r.fragments.length}</Eq>
        <button type="button" onClick={() => set({ b: s.c, c: s.b })} className="mt-1 rounded-lg bg-zinc-100 px-3 py-1.5 text-[12.5px] font-medium text-zinc-800 ring-1 ring-inset ring-zinc-200 transition hover:bg-zinc-200 active:scale-[0.98]">
          Invertir el orden (A, C, B)
        </button>
      </PanelSection>
      <PanelSection title="Culling">
        <Segmented value={s.cull} onChange={(cull) => set({ cull })} size="sm" options={[{ value: 'none', label: 'Ninguno' }, { value: 'back', label: 'Caras traseras' }, { value: 'front', label: 'Delanteras' }]} />
      </PanelSection>
      <PanelSection title="Ver">
        <Segmented value={s.edgeView} onChange={(edgeView) => set({ edgeView })} size="sm" options={[{ value: 'none', label: 'Sin borde' }, { value: 'bc', label: 'BC' }, { value: 'ca', label: 'CA' }, { value: 'ab', label: 'AB' }]} />
        <Segmented value={s.fill} onChange={(fill) => set({ fill })} size="sm" options={[{ value: 'none', label: 'Sin pintar' }, { value: 'gray', label: 'Cobertura' }, { value: 'bary', label: 'Interpolado' }]} />
        <Toggle label="Punto de prueba" value={s.probe} onChange={(probe) => set({ probe })} />
      </PanelSection>
    </div>
  )
}

const CW = { a: [3, 2], b: [9, 10.5], c: [15.5, 3] }
const centroid = (s: S) => [(s.a[0] + s.b[0] + s.c[0]) / 3, (s.a[1] + s.b[1] + s.c[1]) / 3]

/* ---------- ¿Dónde se usa? ---------- */

/** Posiciones de muestra dentro de un píxel: el centro, el patrón 4× de MSAA, o una grilla de 4×4. */
const SAMPLES: Record<'1' | '4' | '16', [number, number][]> = {
  '1': [[0.5, 0.5]],
  '4': [[0.375, 0.125], [0.875, 0.375], [0.125, 0.625], [0.625, 0.875]],
  '16': Array.from({ length: 16 }, (_, i) => [((i % 4) + 0.5) / 4, (Math.floor(i / 4) + 0.5) / 4] as [number, number]),
}
const AW = 28, AH = 12

function Coverage({ tri, n }: { tri: number[][]; n: '1' | '4' | '16' }) {
  const { sx, sy } = usePlot()
  const sign = edge(tri[0], tri[1], tri[2]) >= 0 ? 1 : -1
  const inside = (x: number, y: number) => [edge(tri[1], tri[2], [x, y]), edge(tri[2], tri[0], [x, y]), edge(tri[0], tri[1], [x, y])].every((e) => e * sign >= 0)
  const cells = []
  for (let y = 0; y < AH; y++)
    for (let x = 0; x < AW; x++) {
      const hits = SAMPLES[n].filter(([u, v]) => inside(x + u, y + v)).length
      if (!hits) continue
      cells.push(<rect key={`${x},${y}`} x={sx(x)} y={sy(y + 1)} width={sx(1) - sx(0) + 0.3} height={sy(0) - sy(1) + 0.3} fill={C.ink} fillOpacity={(0.85 * hits) / SAMPLES[n].length} />)
    }
  return <g pointerEvents="none">{cells}</g>
}

/** Antialiasing: con más muestras por píxel, el borde pasa de escalones a grises. */
function AntialiasDemo() {
  const [n, setN] = useState<'1' | '4' | '16'>('4')
  const [tri, setTri] = useState<number[][]>([[2.3, 1.4], [26.2, 4.6], [9.4, 10.8]])
  return (
    <div>
      <div className="flex items-center justify-between gap-2 px-4 pb-2 pt-3">
        <Segmented size="sm" value={n} onChange={setN} options={[{ value: '1', label: '1 muestra (el centro)' }, { value: '4', label: '4 (MSAA 4×)' }, { value: '16', label: '16' }]} />
      </div>
      <Plot2D view={{ x: [0, AW], y: [0, AH] }} width={560} height={240} grid={false} axes={false} ariaLabel="Un triángulo rasterizado con 1, 4 o 16 muestras por píxel">
        <Coverage tri={tri} n={n} />
        <PixelGrid rect={{ x0: 0, y0: 0, x1: AW, y1: AH, cols: AW, rows: AH }} color="#ececef" />
        <Polygon points={tri} stroke={C.a} width={1.25} dashed />
        {tri.map((p, i) => (
          <Handle key={i} at={p} color={C.a} r={5} snap={0.05} onChange={(q) => setTri(tri.map((v, j) => (j === i ? [Math.max(0, Math.min(AW, q[0])), Math.max(0, Math.min(AH, q[1]))] : v)))} />
        ))}
      </Plot2D>
      <DemoNote>
        arrastrá un vértice para que el borde quede casi horizontal · con {n} {n === '1' ? 'muestra el borde tiene 2 tonos (escalones)' : `muestras hay ${Number(n) + 1} tonos posibles en el borde`}
      </DemoNote>
    </div>
  )
}

export default defineLesson<S>({
  id: 'm02.02',
  module: 'm02',
  slug: 'rasterizacion',
  number: '02.02',
  title: 'Rasterización',
  intro: (
    <>
      La pantalla es una grilla; el triángulo son 3 puntos con decimales. <b>Rasterizar</b> es decidir qué píxeles cubre: se prueba el <b>centro</b> de cada píxel contra los 3 bordes con una cuenta muy barata, la <b>edge function</b>.
    </>
  ),
  initial,
  Demo,
  Panel,
  steps: [
    { caption: <>Una pantalla de 18×12 píxeles y un triángulo. Los puntitos son los <b>centros</b> de los píxeles: es lo único que se prueba.</>, state: { ...initial, fill: 'none', probe: false, edgeView: 'none', cull: 'none' }, duration: 5 },
    { caption: <>Cada borde parte el plano en dos. La edge function de AB da positivo de un lado (verde) y negativo del otro.</>, state: { edgeView: 'ab' }, duration: 5 },
    { caption: <>Lo mismo con BC…</>, state: { edgeView: 'bc' }, duration: 3 },
    { caption: <>…y con CA.</>, state: { edgeView: 'ca' }, duration: 3 },
    { caption: <>Un píxel está adentro si su centro está del lado de adentro de <b>los tres</b> bordes. Esos son los fragmentos.</>, state: { edgeView: 'none', fill: 'gray' }, duration: 5 },
    { caption: <>Tomemos un punto. Sus tres edge functions, divididas por el área, son las <b>baricéntricas</b>: cuánto pesa cada vértice.</>, state: { probe: true, p: [8.5, 5.5] }, duration: 5 },
    { caption: <>Cerca de A, A pesa casi todo.</>, state: { p: [4.2, 2.7] }, duration: 3.5, tween: 2 },
    { caption: <>Con esos pesos se interpola cualquier cosa: colores, UVs, normales.</>, state: { fill: 'bary', p: [8.5, 5.5] }, duration: 5, tween: 1.5 },
    { caption: <>El orden importa: A → B → C antihorario es "de frente". Si lo invertimos, queda de espaldas…</>, state: { b: initial.c, c: initial.b }, duration: 4.5, tween: 0.5 },
    { caption: <>…y con <b>culling de caras traseras</b> la GPU lo descarta sin rasterizar nada. Así se ahorra la mitad de un modelo cerrado.</>, state: { cull: 'back' }, duration: 5 },
  ],
  comparisons: [
    { id: 'fill', label: 'Pintar', options: [{ label: 'Cobertura', state: { fill: 'gray' } }, { label: 'Interpolado', state: { fill: 'bary' } }] },
    { id: 'cull', label: 'Rompelo', options: [{ label: 'De frente', state: { b: initial.b, c: initial.c, cull: 'back' } }, { label: 'Invertido + culling', state: { b: initial.c, c: initial.b, cull: 'back' } }] },
  ],
  challenges: [
    {
      id: 'fix',
      goal: <>Este triángulo no se dibuja. <b>Arreglalo sin apagar el culling.</b></>,
      setup: { ...CW, cull: 'back', fill: 'bary', probe: false, edgeView: 'none' },
      score: (s) => (s.cull !== 'back' ? 0.2 : raster(s).culled ? 0.3 : 1),
      solved: (s) => s.cull === 'back' && !raster(s).culled && raster(s).fragments.length > 0,
      readout: (s) => <>{raster(s).culled ? 'descartado' : `${raster(s).fragments.length} fragmentos`}</>,
      hints: ['El culling descarta según el sentido de los vértices en pantalla.', 'Usá "Invertir el orden (A, C, B)".'],
      solution: { b: CW.c, c: CW.b },
    },
    {
      id: 'count',
      goal: <>Mové los vértices para que el triángulo cubra <b>exactamente 24 píxeles</b>.</>,
      setup: { a: [2.6, 1.7], b: [15.2, 4.1], c: [7.4, 10.6], cull: 'none', fill: 'gray', probe: false, edgeView: 'none' },
      score: (s) => 1 - Math.min(1, Math.abs(raster(s).fragments.length - 24) / 60),
      solved: (s) => raster(s).fragments.length === 24,
      readout: (s) => <>{raster(s).fragments.length} píxeles</>,
      hints: ['El área en px² es una buena estimación de cuántos píxeles cubre.', 'Probá un triángulo rectángulo de 8 × 6: área 24.'],
      solution: { a: [2, 2], b: [10, 2], c: [2, 8] },
    },
    {
      id: 'centroid',
      goal: <>Llevá el punto de prueba a donde <b>A, B y C pesan lo mismo</b> (λ ≈ ⅓ cada uno).</>,
      setup: { probe: true, p: [4, 9], fill: 'bary', cull: 'none', edgeView: 'none', a: initial.a, b: initial.b, c: initial.c },
      score: (s) => 1 - Math.min(1, Math.max(...weights(s).bary.map((v) => Math.abs(v - 1 / 3))) / 0.8),
      solved: (s) => weights(s).bary.every((v) => Math.abs(v - 1 / 3) < 0.03),
      readout: (s) => <>λ = ({weights(s).bary.map((v) => fmt(v, 2)).join(', ')})</>,
      hints: ['Es el centro de "equilibrio" del triángulo.', 'Es el promedio de los tres vértices, que se llama baricentro (el punto de equilibrio).'],
      solution: { p: centroid({ ...initial }) },
    },
  ],
  questions: [
    {
      id: 'center',
      prompt: '¿Qué se prueba para decidir si un píxel está cubierto?',
      step: 0,
      options: [
        { id: 'center', label: 'Su centro', correct: true, why: 'Un punto por píxel, si no hay MSAA (antialiasing con varias muestras por píxel). Por eso los bordes salen escalonados.' },
        { id: 'any', label: 'Si cualquier parte del píxel toca el triángulo', why: 'Eso pintaría de más: dos triángulos vecinos se pisarían.' },
        { id: 'corners', label: 'Sus 4 esquinas', why: 'Las esquinas se comparten entre píxeles; se usa el centro.' },
      ],
    },
    {
      id: 'inside',
      prompt: 'Un punto está adentro del triángulo si sus 3 edge functions…',
      step: 4,
      options: [
        { id: 'same', label: 'tienen todas el mismo signo', correct: true, why: 'Está del lado de adentro de los tres bordes a la vez.' },
        { id: 'sum', label: 'suman cero', why: 'Suman el doble del área del triángulo, siempre.' },
        { id: 'one', label: 'al menos una es positiva', why: 'Casi todo el plano cumple eso.' },
      ],
    },
    {
      id: 'cull',
      prompt: 'Con culling de caras traseras, ¿qué triángulos se descartan?',
      step: 9,
      options: [
        { id: 'cw', label: 'Los que en pantalla quedan en sentido horario', correct: true, why: 'Por defecto GL toma antihorario (CCW) como "de frente".' },
        { id: 'far', label: 'Los que están más lejos', why: 'Eso lo resuelve el depth test, no el culling.' },
        { id: 'small', label: 'Los que cubren pocos píxeles', why: 'El culling solo mira el sentido de los vértices.' },
      ],
    },
  ],
  uses: [
    {
      tag: 'Web',
      title: 'Bordes serruchados y antialias',
      body: (
        <>
          Probando solo el centro, un píxel está adentro o afuera: un borde casi horizontal sale en escalones que "caminan" cuando el objeto se mueve. <b>MSAA</b> prueba 4 puntos por píxel y pinta según cuántos caen adentro, así que el borde toma tonos intermedios. En WebGL se pide al crear el contexto.
        </>
      ),
      code: "const renderer = new THREE.WebGLRenderer({ antialias: true })\n// WebGL2: getContext('webgl2', { antialias: true })",
      Demo: AntialiasDemo,
    },
    {
      tag: 'Juegos',
      title: 'Pixel art nítido',
      body: (
        <>
          Un juego retro se dibuja a baja resolución (por ejemplo 320×180) y se agranda ×6. Cada píxel rasterizado se vuelve un bloque limpio; lo que no hay que hacer es agrandarlo con filtro suave, que lo deja borroso.
        </>
      ),
      code: "renderer.setPixelRatio(1 / 6) // 6× menos píxeles\nrenderer.domElement.style.imageRendering = 'pixelated'",
    },
    {
      tag: 'Web',
      title: '¿El cursor está sobre este triángulo?',
      body: (
        <>
          Para saber qué cara de un modelo está bajo el mouse, el raycaster de three.js prueba el punto contra cada triángulo con la misma idea de la edge function: los tres bordes tienen que dar el mismo signo.
        </>
      ),
      code: 'const tri = new THREE.Triangle(a, b, c)\nif (tri.containsPoint(p)) highlight(tri)',
    },
  ],
  video: { title: 'Triangle rasterization in practice', source: 'Fabian Giesen (artículo)', url: 'https://fgiesen.wordpress.com/2013/02/08/triangle-rasterization-in-practice/' },
  links: [{ label: 'LearnOpenGL — Face culling', url: 'https://learnopengl.com/Advanced-OpenGL/Face-culling' }],
})
