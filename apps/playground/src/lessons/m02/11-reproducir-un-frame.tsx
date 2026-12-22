'use client'
import { useState } from 'react'
import { createFramebuffer, drawTriangles, type ClipVertex, type Framebuffer } from '@pg/gl/soft'
import { FramebufferCanvas } from '@/components/viz/pixels'
import { DemoNote, Eq, PanelSection, Segmented, Slider, Toggle } from '@/components/viz/controls'
import { C, fmt } from '@/components/viz/colors'
import { defineLesson, type DemoProps } from '../types'

type Order = 'b2f' | 'f2b'
type Src = 'mine' | 'gpuB'
/** Estado del pipeline (lo que define el frame) + el test (cómo se compara). */
type Pipe = { depth: boolean; cull: boolean; blend: boolean; alpha: number; order: Order }
type S = Pipe & { src: Src; tol: number; maxBad: number }

const GOLDEN: Pipe = { depth: true, cull: true, blend: true, alpha: 0.7, order: 'b2f' }
const initial: S = { ...GOLDEN, src: 'mine', tol: 0, maxBad: 0 }

export const FW = 96, FH = 64
/** La "otra GPU": mismo frame, con los bordes corridos una fracción de píxel y otro redondeo. */
const SHIFT = [0.2, 0.15] as const
const NOISE = 2

/** Tres triángulos a z constante. El verde tiene el winding al revés (horario = cara de atrás). */
const TRIS = [
  { name: 'naranja', z: 0.5, rgb: [0.93, 0.55, 0.2], p: [[-0.88, -0.82], [0.3, -0.82], [-0.3, 0.86]] },
  { name: 'verde', z: 0, rgb: [0.2, 0.66, 0.44], p: [[-0.05, -0.62], [0.32, 0.82], [0.9, -0.3]] },
  { name: 'azul', z: -0.4, rgb: [0.27, 0.4, 0.88], p: [[-0.55, -0.25], [0.6, -0.58], [0.18, 0.6]] },
] as const
export const drawOrder = (o: Order) => (o === 'b2f' ? [0, 1, 2] : [2, 1, 0])

/** Renderiza el frame y lo cuantiza a 8 bits por canal (como el canvas de verdad). */
export function render(p: Pipe, gpu: Src = 'mine'): Uint8ClampedArray {
  const fb = createFramebuffer(FW, FH)
  for (let y = 0; y < FH; y++)
    for (let x = 0; x < FW; x++) {
      const g = (Math.floor(x / 8) + Math.floor(y / 8)) % 2 ? 0.88 : 0.96
      fb.color.set([g, g, g, 1], (y * FW + x) * 4)
    }
  const vp = gpu === 'gpuB' ? { x: SHIFT[0], y: SHIFT[1], w: FW, h: FH } : { x: 0, y: 0, w: FW, h: FH }
  for (const k of drawOrder(p.order)) {
    const t = TRIS[k]
    const verts: ClipVertex[] = t.p.map(([x, y]) => ({ pos: [x, y, t.z, 1], attrs: [...t.rgb, p.blend ? p.alpha : 1] }))
    drawTriangles(fb, verts, { width: FW, height: FH, viewport: vp, depth: p.depth ? 'less' : false, cull: p.cull ? 'back' : 'none', blend: p.blend ? 'alpha' : 'replace' })
  }
  const out = new Uint8ClampedArray(FW * FH * 3)
  for (let i = 0; i < FW * FH; i++)
    for (let c = 0; c < 3; c++) {
      let v = Math.round(Math.max(0, Math.min(1, fb.color[i * 4 + c])) * 255)
      if (gpu === 'gpuB') v += (hash(i * 3 + c) % (2 * NOISE + 1)) - NOISE
      out[i * 3 + c] = v
    }
  return out
}
function hash(n: number) {
  let x = (n + 0x9e3779b9) >>> 0
  x = Math.imul(x ^ (x >>> 16), 0x21f0aaad) >>> 0
  x = Math.imul(x ^ (x >>> 15), 0x735a2d97) >>> 0
  return (x ^ (x >>> 15)) >>> 0
}

/** Diferencia por píxel: el canal que más difiere, en unidades de 1/255. */
export function pixelDiff(a: Uint8ClampedArray, b: Uint8ClampedArray) {
  const d = new Uint8Array(FW * FH)
  for (let i = 0; i < FW * FH; i++) d[i] = Math.max(Math.abs(a[i * 3] - b[i * 3]), Math.abs(a[i * 3 + 1] - b[i * 3 + 1]), Math.abs(a[i * 3 + 2] - b[i * 3 + 2]))
  return d
}
/** Fracción de píxeles que difieren en más de `tol`. */
export function badFraction(d: Uint8Array, tol: number) {
  let n = 0
  for (const v of d) if (v > tol) n++
  return n / d.length
}

const cache = new Map<string, Uint8ClampedArray>()
const frame = (p: Pipe, gpu: Src = 'mine') => {
  const key = `${gpu}|${+p.depth}${+p.cull}${+p.blend}|${p.blend ? p.alpha.toFixed(3) : 1}|${p.order}`
  let f = cache.get(key)
  if (!f) {
    if (cache.size > 64) cache.clear()
    f = render(p, gpu)
    cache.set(key, f)
  }
  return f
}
const pipeOf = (s: Pipe): Pipe => ({ depth: s.depth, cull: s.cull, blend: s.blend, alpha: s.alpha, order: s.order })

/* ---------------- Desafíos: los frames objetivo ---------------- */

const TARGETS: Record<string, Pipe> = {
  reproduce: { depth: true, cull: true, blend: false, alpha: 1, order: 'f2b' },
  alpha: { depth: true, cull: false, blend: true, alpha: 0.55, order: 'b2f' },
}
const targetPipe = (id?: string | null) => (id && TARGETS[id]) || GOLDEN
/** El test de los desafíos de "reproducir": estricto, fijo. */
const STRICT = { tol: 2, maxBad: 0.005 }
const badVs = (s: Pipe, id: string) => badFraction(pixelDiff(frame(pipeOf(s)), frame(targetPipe(id))), STRICT.tol)
const meanVs = (s: Pipe, id: string) => pixelDiff(frame(pipeOf(s)), frame(targetPipe(id))).reduce((a, v) => a + v, 0) / (FW * FH)
const BUG: Partial<Pipe> = { depth: false, order: 'f2b' }

/** Veredictos del desafío del test: la otra GPU (con el frame correcto) y tu frame. */
function verdicts(s: S) {
  const gold = frame(GOLDEN)
  const b = badFraction(pixelDiff(frame(GOLDEN, 'gpuB'), gold), s.tol)
  const m = badFraction(pixelDiff(frame(pipeOf(s)), gold), s.tol)
  return { b, m, passB: b <= s.maxBad / 100 + 1e-9, failM: m > s.maxBad / 100 + 1e-9 }
}

/* ---------------- Dibujo ---------------- */

function toFb(px: Uint8ClampedArray): Framebuffer {
  const fb = createFramebuffer(FW, FH)
  for (let i = 0; i < FW * FH; i++) fb.color.set([px[i * 3] / 255, px[i * 3 + 1] / 255, px[i * 3 + 2] / 255, 1], i * 4)
  return fb
}

const OK = [0.62, 0.62, 0.66], TOL = [0.98, 0.8, 0.36], BAD0 = [0.97, 0.66, 0.72], BAD1 = [0.82, 0.07, 0.33]
/** Mapa de diferencias: gris = igual (con la imagen apenas visible), ámbar = dentro de la tolerancia, rojo = distinto. */
function diffFb(d: Uint8Array, ref: Uint8ClampedArray, tol: number): Framebuffer {
  const fb = createFramebuffer(FW, FH)
  for (let i = 0; i < FW * FH; i++) {
    const v = d[i]
    let c: number[]
    if (v === 0) {
      const l = (0.3 * ref[i * 3] + 0.59 * ref[i * 3 + 1] + 0.11 * ref[i * 3 + 2]) / 255
      const g = 0.82 + 0.15 * l
      c = [g, g, g]
    } else if (v <= tol) c = TOL
    else {
      const t = Math.min(1, v / 96)
      c = BAD0.map((a, k) => a + (BAD1[k] - a) * t)
    }
    fb.color.set([c[0], c[1], c[2], 1], i * 4)
  }
  return fb
}
const css = (c: number[]) => `rgb(${c.map((v) => Math.round(v * 255)).join(',')})`

function Frame({ label, sub, px, fb, accent }: { label: string; sub?: string; px?: Uint8ClampedArray; fb?: Framebuffer; accent?: string }) {
  return (
    <figure className="min-w-0">
      <figcaption className="mb-1.5 flex items-baseline justify-between gap-2 text-[12px]">
        <span className="shrink-0 whitespace-nowrap font-medium text-zinc-800" style={accent ? { color: accent } : undefined}>
          {label}
        </span>
        {sub && <span className="min-w-0 truncate text-[11px] text-zinc-500">{sub}</span>}
      </figcaption>
      <div className="overflow-hidden rounded-md ring-1 ring-black/10">
        <FramebufferCanvas fb={fb ?? toFb(px!)} />
      </div>
    </figure>
  )
}

function describe(p: Pipe) {
  return [p.depth ? 'depth' : 'sin depth', p.cull ? 'cull' : 'sin cull', p.blend ? `α ${fmt(p.alpha, 2)}` : 'opaco', p.order === 'b2f' ? 'atrás→adelante' : 'adelante→atrás'].join(' · ')
}

function Demo({ state: s, challenge }: DemoProps<S>) {
  const testing = challenge?.id === 'test'
  const tgt = targetPipe(challenge?.id)
  const target = frame(tgt)
  const src: Src = s.src
  const mine = src === 'gpuB' ? frame(GOLDEN, 'gpuB') : frame(pipeOf(s))
  const tol = challenge && !testing ? STRICT.tol : Math.round(s.tol)
  const maxBad = challenge && !testing ? STRICT.maxBad : s.maxBad / 100
  const d = pixelDiff(mine, target)
  const bad = badFraction(d, tol)
  const pass = bad <= maxBad + 1e-9
  return (
    <div className="space-y-3 px-1 pt-1">
      <div className="grid grid-cols-3 gap-3">
        <Frame label={src === 'gpuB' ? 'Otra GPU' : 'Tu frame'} sub={src === 'gpuB' ? 'mismo estado, otro hardware' : describe(pipeOf(s))} px={mine} accent={src === 'gpuB' ? C.e : undefined} />
        <Frame label="Objetivo" sub={challenge && !testing ? '¿con qué estado?' : 'golden image'} px={target} />
        <Frame label="Diferencia" sub={`tolerancia ${tol}/255`} fb={diffFb(d, target, tol)} />
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg bg-zinc-50 px-3 py-2 text-[12.5px] ring-1 ring-inset ring-black/5" data-verdict={pass ? 'pass' : 'fail'}>
        <span className={`rounded px-2 py-0.5 text-[11.5px] font-semibold tracking-wide ${pass ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}`}>{pass ? 'PASA' : 'FALLA'}</span>
        <span className="text-zinc-700">
          píxeles distintos: <b className="font-mono">{fmt(bad * 100, 2)}%</b> <span className="text-zinc-400">de {FW * FH}</span>
        </span>
        <span className="text-zinc-500">
          permitido: <span className="font-mono">{fmt(maxBad * 100, 1)}%</span>
        </span>
        <span className="ml-auto flex items-center gap-3 text-[11.5px] text-zinc-500">
          <Swatch c={[0.86, 0.86, 0.88]} /> igual
          <Swatch c={TOL} /> ≤ tolerancia
          <Swatch c={BAD1} /> distinto
        </span>
      </div>
    </div>
  )
}
const Swatch = ({ c }: { c: number[] }) => <span className="-mr-2 inline-block h-3 w-3 rounded-sm ring-1 ring-inset ring-black/10" style={{ background: css(c) }} />

/** Histograma de |diferencia| por píxel, en cubetas logarítmicas. */
const BUCKETS = [[0, 0], [1, 2], [3, 4], [5, 8], [9, 16], [17, 32], [33, 64], [65, 128], [129, 255]] as const
function Histogram({ d, tol }: { d: Uint8Array; tol: number }) {
  const counts = BUCKETS.map(([a, b]) => d.reduce((n, v) => n + (v >= a && v <= b ? 1 : 0), 0))
  const W = 300, H = 104, bw = W / BUCKETS.length
  const hgt = (n: number) => (n ? 8 + (Math.log10(n) / Math.log10(FW * FH)) * (H - 40) : 0)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Histograma de diferencias">
      {counts.map((n, i) => {
        const [a, b] = BUCKETS[i]
        const fill = b === 0 ? '#d4d4d8' : b <= tol ? css(TOL) : a > tol ? css(BAD1) : css(BAD0)
        const h = hgt(n)
        return (
          <g key={i}>
            <rect x={i * bw + 3} y={H - 16 - h} width={bw - 6} height={h} rx={2} fill={fill} />
            {n > 0 && (
              <text x={i * bw + bw / 2} y={H - 20 - h} textAnchor="middle" fontSize={9.5} fill="#52525b" className="font-mono">
                {n}
              </text>
            )}
            <text x={i * bw + bw / 2} y={H - 4} textAnchor="middle" fontSize={9} fill="#71717a" className="font-mono">
              {a === b ? a : b === 255 ? `${a}+` : `≤${b}`}
            </text>
          </g>
        )
      })}
    </svg>
  )
}

function Panel({ state: s, set, challenge }: DemoProps<S>) {
  const testing = challenge?.id === 'test'
  const fixedTest = challenge && !testing
  const tgt = targetPipe(challenge?.id)
  const mine = s.src === 'gpuB' ? frame(GOLDEN, 'gpuB') : frame(pipeOf(s))
  const tol = fixedTest ? STRICT.tol : Math.round(s.tol)
  const d = pixelDiff(mine, frame(tgt))
  return (
    <div className="space-y-4">
      <PanelSection title="El estado del pipeline">
        <Toggle label="DEPTH_TEST" value={s.depth} onChange={(depth) => set({ depth })} />
        <Toggle label="CULL_FACE (atrás)" value={s.cull} onChange={(cull) => set({ cull })} hint="El verde tiene el winding horario." />
        <Toggle label="BLEND (alpha)" value={s.blend} onChange={(blend) => set({ blend })} />
        {s.blend && <Slider label="α" value={s.alpha} min={0.2} max={1} step={0.05} onChange={(alpha) => set({ alpha })} />}
        <Segmented value={s.order} onChange={(order) => set({ order })} size="sm" options={[{ value: 'b2f', label: 'Atrás → adelante' }, { value: 'f2b', label: 'Adelante → atrás' }]} />
      </PanelSection>
      <PanelSection title="El test">
        {fixedTest ? (
          <p className="text-[12.5px] text-zinc-600">
            Test fijo para este desafío: tolerancia <b>{STRICT.tol}/255</b> por canal y hasta <b>{fmt(STRICT.maxBad * 100, 1)}%</b> de píxeles distintos.
          </p>
        ) : (
          <>
            <Segmented value={s.src} onChange={(src) => set({ src })} size="sm" options={[{ value: 'mine', label: 'Tu frame' }, { value: 'gpuB', label: 'Otra GPU' }]} />
            <Slider label="Tolerancia por canal" value={s.tol} min={0} max={24} step={1} onChange={(tol) => set({ tol })} format={(v) => `${Math.round(v)}/255`} />
            <Slider label="Píxeles distintos permitidos" value={s.maxBad} min={0} max={10} step={0.5} onChange={(maxBad) => set({ maxBad })} format={(v) => `${fmt(v, 1)}%`} />
          </>
        )}
        <Eq className="text-[12px]">pasa ⇔ %(|Δ| &gt; tol) ≤ permitido</Eq>
      </PanelSection>
      <PanelSection title="Histograma: cuántos píxeles difieren y por cuánto (|Δ| en /255)">
        <Histogram d={d} tol={tol} />
        <p className="text-[11.5px] leading-snug text-zinc-500">Escala logarítmica. Los bordes corridos caen a la derecha (cambian de color entero); el redondeo, a la izquierda.</p>
      </PanelSection>
    </div>
  )
}

/* ---------------- Lección ---------------- */

/** Puntaje: mitad por píxeles distintos, mitad por |Δ| promedio (para que α tenga gradiente). */
const reproScore = (id: string) => {
  const setup = { ...GOLDEN, ...challengeSetups[id] } as Pipe
  const bad0 = badVs(setup, id) || 1, mean0 = meanVs(setup, id) || 1
  return (s: S) => 0.5 * Math.max(0, 1 - badVs(s, id) / bad0) + 0.5 * Math.max(0, 1 - meanVs(s, id) / mean0)
}
const challengeSetups: Record<string, Partial<S>> = {
  reproduce: { depth: false, cull: false, blend: false, alpha: 1, order: 'f2b', src: 'mine' },
  alpha: { depth: true, cull: false, blend: false, alpha: 1, order: 'f2b', src: 'mine' },
  test: { ...GOLDEN, ...BUG, src: 'gpuB', tol: 0, maxBad: 0 },
}
const testScore = (s: S) => {
  const { b, passB, failM } = verdicts(s)
  const b0 = verdicts({ ...s, tol: 0, maxBad: 0 }).b || 1
  return (failM ? 0.5 : 0) + (passB ? 0.5 : 0.5 * Math.max(0, Math.min(1, 1 - (b - s.maxBad / 100) / b0)) * 0.8)
}

/* ---------- ¿Dónde se usa? ---------- */

/** Una página web chiquita (96×64), en el mismo formato que los frames: RGB, fila 0 abajo. */
type Page = { btnY: number; titleX: number; noise: number }
const REF_PAGE: Page = { btnY: 31, titleX: 8, noise: 0 }
const CASES = [
  { id: 'browser', name: 'Otro navegador', note: 'redondeo ±3/255', page: { ...REF_PAGE, noise: 3 } },
  { id: 'font', name: 'La fuente cargó distinta', note: 'título 1 px a la derecha', page: { ...REF_PAGE, titleX: 9 } },
  { id: 'bug', name: 'Bug: el botón se corrió', note: 'botón 7 px más abajo', page: { ...REF_PAGE, btnY: 38 } },
] as const
function renderPage(p: Page): Uint8ClampedArray {
  const out = new Uint8ClampedArray(FW * FH * 3)
  const roundRect = (x: number, y: number, x0: number, y0: number, x1: number, y1: number, r: number) => {
    const cx = Math.max(x0 + r, Math.min(x1 - r, x)), cy = Math.max(y0 + r, Math.min(y1 - r, y))
    return Math.hypot(x - cx, y - cy) <= r && x >= x0 && x <= x1 && y >= y0 && y <= y1
  }
  for (let y = 0; y < FH; y++)
    for (let x = 0; x < FW; x++) {
      let c = [250, 250, 249]
      if (y < 7) c = [24, 24, 27]
      else if (y >= 13 && y < 17 && x >= p.titleX && x < p.titleX + 42) c = [39, 39, 42]
      else if (y >= 20 && y < 22 && x >= p.titleX && x < p.titleX + 32) c = [161, 161, 170]
      else if (x >= 56 && x < 88 && y >= 12 && y < 46) {
        const t = (x - 56 + y - 12) / 66
        c = [142 + 75 * t, 78 + 52 * t, 198 - 155 * t]
      } else if (y === 55 && x >= 8 && x < 88) c = [228, 228, 231]
      // el botón, con bordes suavizados (4×4 muestras por píxel)
      let cov = 0
      for (let k = 0; k < 16; k++) if (roundRect(x + ((k % 4) + 0.5) / 4, y + (Math.floor(k / 4) + 0.5) / 4, 8, p.btnY, 32, p.btnY + 8, 2.5)) cov++
      if (cov) c = c.map((v, j) => v + ([62, 99, 221][j] - v) * (cov / 16))
      const i = ((FH - 1 - y) * FW + x) * 3
      for (let j = 0; j < 3; j++) {
        const n = p.noise && (c[0] < 245 || c[2] < 245) ? (hash(i + j) % (2 * p.noise + 1)) - p.noise : 0
        out[i + j] = Math.round(c[j]) + n
      }
    }
  return out
}
const REF_PX = renderPage(REF_PAGE)
const CASE_PX = CASES.map((c) => renderPage(c.page))
const CASE_DIFF = CASE_PX.map((px) => pixelDiff(px, REF_PX))

/** Un test de regresión visual con threshold y máximo de píxeles distintos, como toHaveScreenshot. */
function ScreenshotTest() {
  const [sel, setSel] = useState(0)
  const [tol, setTol] = useState(2)
  const [maxPct, setMaxPct] = useState(0.5)
  const verdict = (k: number) => {
    const bad = badFraction(CASE_DIFF[k], tol)
    return { bad, pass: bad <= maxPct / 100 + 1e-9 }
  }
  const ok = verdict(0).pass && verdict(1).pass && !verdict(2).pass
  return (
    <div>
    <div className="space-y-3 px-4 pt-3">
      <div className="grid grid-cols-3 gap-3">
        <Frame label="Referencia" sub="la golden image" px={REF_PX} />
        <Frame label="Captura" sub={CASES[sel].note} px={CASE_PX[sel]} />
        <Frame label="Diferencia" sub={`threshold ${tol}/255`} fb={diffFb(CASE_DIFF[sel], REF_PX, tol)} />
      </div>
      <div className="grid gap-1">
        {CASES.map((c, k) => {
          const v = verdict(k)
          return (
            <button key={c.id} type="button" onClick={() => setSel(k)} className={`flex items-center gap-3 rounded-lg px-2.5 py-1 text-left text-[12.5px] ring-1 ring-inset ${k === sel ? 'bg-white ring-zinc-300' : 'ring-transparent hover:bg-white/70'}`}>
              <span className={`w-14 rounded px-1.5 py-0.5 text-center text-[11px] font-semibold ${v.pass ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}`}>{v.pass ? 'PASA' : 'FALLA'}</span>
              <span className="flex-1 font-medium text-zinc-800">{c.name}</span>
              <span className="font-mono text-[11.5px] text-zinc-500">{fmt(v.bad * 100, 2)}% distintos</span>
            </button>
          )
        })}
      </div>
      <div className="grid grid-cols-2 gap-4">
        <Slider label="threshold por canal" value={tol} min={0} max={24} step={1} format={(v) => `${v}/255`} onChange={setTol} />
        <Slider label="máximo de píxeles distintos" value={maxPct} min={0} max={6} step={0.1} format={(v) => `${fmt(v, 1)}%`} onChange={setMaxPct} />
      </div>
    </div>
      <DemoNote>
        {ok ? 'calibrado: el ruido pasa y el bug falla' : 'ajustá los dos sliders hasta que las capturas con ruido pasen y el bug falle'} · tocá cada fila para ver su diferencia
      </DemoNote>
    </div>
  )
}

export default defineLesson<S>({
  id: 'm02.11',
  module: 'm02',
  slug: 'reproducir-un-frame',
  number: '02.11',
  title: 'Reproducir un frame (diff de píxeles)',
  intro: (
    <>
      Para saber si un render está bien, se lo compara <b>píxel a píxel</b> con una imagen de referencia. El mapa de diferencias te dice <b>dónde</b> está el error y, por su forma, muchas veces <b>cuál</b> es.
    </>
  ),
  initial,
  Demo,
  Panel,
  steps: [
    { caption: <>A la izquierda, tu frame; al medio, la imagen de referencia (la <b>golden image</b>); a la derecha, la diferencia píxel a píxel. Son idénticos: todo gris.</>, state: { ...initial }, duration: 5 },
    { caption: <>Apagamos el depth test… <b>y no cambia nada</b>. Dibujando de atrás hacia adelante, el orden ya resuelve quién tapa a quién.</>, state: { depth: false }, duration: 5 },
    { caption: <>Pero si dibujamos de adelante hacia atrás, el naranja de atrás pisa al azul. La mancha roja tiene <b>la forma exacta del error</b>.</>, state: { order: 'f2b' }, duration: 5.5 },
    { caption: <>Arreglado eso, apagamos el culling: aparece el verde, que tiene el winding al revés. Otra vez, la forma de la mancha delata qué falta.</>, state: { depth: true, order: 'b2f', cull: false }, duration: 5.5 },
    { caption: <>Un cambio chico de α (0.7 → 0.6) cambia <b>todos</b> los píxeles de los triángulos, pero poco. Con tolerancia 0 igual falla.</>, state: { cull: true, alpha: 0.6 }, duration: 5 },
    { caption: <>Ahora el frame correcto, pero renderizado en <b>otra GPU</b>: los bordes caen una fracción de píxel corridos y el redondeo es otro. Un test estricto falla.</>, state: { alpha: 0.7, src: 'gpuB' }, duration: 6 },
    { caption: <>Una tolerancia de <b>3/255</b> por canal perdona el redondeo… pero no los bordes: ahí el píxel cambia de color entero.</>, state: { tol: 3 }, duration: 5.5 },
    { caption: <>Por eso además se permite un <b>porcentaje chico</b> de píxeles distintos. Con 3/255 y 1 %, la otra GPU pasa (le difiere un 0.7 %).</>, state: { maxBad: 1 }, duration: 5.5 },
    { caption: <>Y un bug de verdad sigue fallando por mucho. Los tests de este mismo sitio comparan GPU contra su gemelo en TypeScript así: <b>≤ 1 %</b> de píxeles con más de <b>3/255</b>.</>, state: { src: 'mine', depth: false, order: 'f2b' }, duration: 6.5 },
    { caption: <>Pero si aflojamos de más (<b>24/255</b> y <b>10 %</b>), ese mismo bug <b>pasa</b>: ocupa solo el 6 % del frame. El umbral tiene que quedar por encima del ruido entre GPUs (0.7 %) y muy por debajo del bug más chico que te importe.</>, state: { tol: 24, maxBad: 10 }, duration: 7 },
  ],
  comparisons: [
    { id: 'src', label: 'Quién renderiza', options: [{ label: 'Tu frame', state: { src: 'mine' } }, { label: 'Otra GPU', state: { src: 'gpuB' } }] },
    {
      id: 'tol',
      label: 'Test',
      options: [
        { label: 'Estricto', state: { tol: 0, maxBad: 0 } },
        { label: 'Sólo tolerancia', state: { tol: 3, maxBad: 0 } },
        { label: 'Tolerancia + %', state: { tol: 3, maxBad: 1 } },
        { label: 'Demasiado laxo', state: { tol: 24, maxBad: 10 } },
      ],
    },
  ],
  challenges: [
    {
      id: 'reproduce',
      goal: <>Reproducí el <b>frame objetivo</b> tocando sólo el estado del pipeline. Usá el mapa de diferencias para adivinar qué cambiar.</>,
      setup: challengeSetups.reproduce,
      target: { pipe: TARGETS.reproduce },
      score: reproScore('reproduce'),
      solved: (s) => badVs(s, 'reproduce') <= STRICT.maxBad,
      readout: (s) => <>píxeles distintos: {fmt(badVs(s, 'reproduce') * 100, 2)}%</>,
      hints: ['Hay dos manchas: una con la forma del verde y otra donde el naranja pisa al azul.', 'El verde está de espaldas, y lo de atrás no debería tapar lo de adelante.', 'Prendé el culling y el depth test.'],
      solution: { depth: true, cull: true },
    },
    {
      id: 'alpha',
      goal: <>Este objetivo es <b>semitransparente</b>. Encontrá el estado (y el α exacto) que lo reproduce.</>,
      setup: challengeSetups.alpha,
      target: { pipe: TARGETS.alpha },
      score: reproScore('alpha'),
      solved: (s) => badVs(s, 'alpha') <= STRICT.maxBad,
      readout: (s) => <>píxeles distintos: {fmt(badVs(s, 'alpha') * 100, 2)}%</>,
      hints: ['Prendé el blending. ¿Desaparece algo? Mirá el orden de dibujo.', 'Con transparencias hay que dibujar de atrás hacia adelante.', 'Cuando la mancha sea uniforme, ajustá α hasta que el mapa quede gris: está entre 0.5 y 0.6.'],
      solution: { blend: true, alpha: 0.55, order: 'b2f' },
    },
    {
      id: 'test',
      goal: <>Calibrá el test: que el frame de <b>la otra GPU pase</b> y que <b>tu frame, que tiene un bug, falle</b>.</>,
      setup: challengeSetups.test,
      score: testScore,
      solved: (s) => {
        const v = verdicts(s)
        return v.passB && v.failM
      },
      readout: (s) => {
        const v = verdicts(s)
        return (
          <>
            otra GPU: {fmt(v.b * 100, 2)}% → <b className={v.passB ? 'text-emerald-700' : 'text-rose-700'}>{v.passB ? 'pasa' : 'falla'}</b> · tu frame: {fmt(v.m * 100, 1)}% →{' '}
            <b className={v.failM ? 'text-emerald-700' : 'text-rose-700'}>{v.failM ? 'falla' : 'pasa'}</b>
          </>
        )
      },
      hints: ['Con "Tu frame" / "Otra GPU" cambiás qué se compara. Mirá el histograma de cada uno.', 'Una tolerancia por canal de unos pocos /255 se lleva el redondeo.', 'Lo que queda son bordes: permití un porcentaje chico, muy por debajo del error del bug.'],
      solution: { tol: 3, maxBad: 1 },
    },
  ],
  questions: [
    {
      id: 'why-tol',
      prompt: 'El mismo frame, renderizado en dos GPUs distintas, no da exactamente los mismos píxeles. ¿Por qué?',
      step: 5,
      options: [
        { id: 'hw', label: 'Cada GPU redondea y rasteriza los bordes con pequeñas diferencias que la especificación (las reglas escritas de WebGL) permite', correct: true, why: 'La especificación deja margen en precisión y en las reglas de cobertura: los resultados son casi, no exactamente, iguales.' },
        { id: 'bug', label: 'Porque una de las dos tiene un bug en el driver', why: 'Puede pasar, pero diferencias chicas en bordes y redondeo son normales y esperables.' },
        { id: 'random', label: 'Porque la GPU agrega ruido a propósito', why: 'El render es determinista en una misma GPU; la diferencia viene del hardware, no de ruido agregado.' },
      ],
    },
    {
      id: 'edges',
      prompt: 'Subís la tolerancia por canal a 3/255 y la otra GPU sigue fallando en los bordes. ¿Por qué?',
      step: 6,
      options: [
        { id: 'whole', label: 'En el borde, un píxel corrido es de otro triángulo: cambia de color entero, no un poquito', correct: true, why: 'La diferencia en el borde es enorme (decenas o cientos /255); ninguna tolerancia chica la perdona.' },
        { id: 'more', label: 'Porque 3/255 es poco: con 10/255 alcanzaría', why: 'En los bordes la diferencia es de un color a otro; haría falta una tolerancia tan grande que dejaría pasar bugs.' },
        { id: 'alpha', label: 'Porque el blending suma errores en los bordes', why: 'El problema es de cobertura (qué píxeles toca el triángulo), no de mezcla.' },
      ],
    },
    {
      id: 'lax',
      prompt: '¿Qué pasa si el test permite un 10 % de píxeles distintos?',
      step: 9,
      options: [
        { id: 'misses', label: 'Pasan bugs reales: un triángulo que falta o tapa mal puede ocupar menos del 10 % del frame', correct: true, why: 'El umbral tiene que estar por encima del ruido entre GPUs pero muy por debajo de cualquier error visible.' },
        { id: 'better', label: 'Es mejor: el test nunca falla por casualidad', why: 'Un test que nunca falla tampoco detecta nada.' },
        { id: 'same', label: 'Nada: con tolerancia por canal ya se detectan todos los errores', why: 'La tolerancia por canal decide qué píxel cuenta como distinto; el porcentaje decide cuántos se aceptan. Si ese número es alto, pasan errores.' },
      ],
    },
  ],
  uses: [
    {
      tag: 'Web',
      title: 'Tests de regresión visual de un sitio',
      body: (
        <>
          En el CI se saca una captura de cada página y se compara con la aprobada. Distintos navegadores y máquinas redondean distinto, así que hacen falta las mismas dos perillas de esta lección: un <b>threshold</b> de color por píxel y un <b>máximo de píxeles distintos</b>.
        </>
      ),
      code: "await expect(page).toHaveScreenshot('home.png', {\n  threshold: 0.2, // color por píxel, de 0 a 1\n  maxDiffPixelRatio: 0.01, // hasta 1 % de píxeles distintos\n})",
      Demo: ScreenshotTest,
    },
    {
      tag: 'Creative dev',
      title: 'Un hero con WebGL animado en el test',
      body: (
        <>
          Si el fondo es un shader que depende del tiempo, cada captura sale distinta y el test falla siempre. Se congela el tiempo (un <code>uTime</code> fijo cuando corre el test) o se enmascara el canvas y se compara el resto de la página.
        </>
      ),
      code: "await expect(page).toHaveScreenshot('home.png', {\n  mask: [page.locator('canvas')], // se tapa con un color fijo\n})",
    },
    {
      tag: 'Motores 3D',
      title: 'Golden images de un motor',
      body: (
        <>
          Un motor renderiza cientos de escenas de prueba y compara cada una con su imagen de referencia. <code>pixelmatch</code> devuelve cuántos píxeles difieren más que el threshold; el test falla si pasan de un porcentaje chico.
        </>
      ),
      code: "const bad = pixelmatch(ref, img, diff, w, h, { threshold: 0.1 })\nif (bad / (w * h) > 0.01) throw new Error('regresión visual')",
    },
  ],
  video: { title: 'pixelmatch: comparar imágenes píxel a píxel', source: 'Mapbox (GitHub, artículo en inglés)', url: 'https://github.com/mapbox/pixelmatch' },
  links: [{ label: 'Playwright — comparación visual de capturas (en inglés)', url: 'https://playwright.dev/docs/test-snapshots' }],
})
