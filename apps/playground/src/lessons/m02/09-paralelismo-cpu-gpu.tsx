'use client'
import { useEffect, useRef, useState } from 'react'
import type { Framebuffer } from '@pg/gl/soft'
import { FramebufferCanvas } from '@/components/viz/pixels'
import { DemoNote, PanelSection, Segmented, Slider, Toggle } from '@/components/viz/controls'
import { C, fmt } from '@/components/viz/colors'
import { defineLesson, type DemoProps } from '../types'

/** chain: cada píxel necesita el resultado del anterior (no hay nada para repartir). */
type S = { t: number; cores: number; lanes: number; branch: boolean; edge: number; warps: boolean; chain: boolean }
const initial: S = { t: 6, cores: 8, lanes: 1024, branch: false, edge: 20, warps: false, chain: false }

/** La imagen: 64×40 = 2560 píxeles. Un warp = 32 lanes = un bloque de 8×4 píxeles. */
export const GW = 64, GH = 40, N = GW * GH
export const TW = 8, TH = 4, WARP = TW * TH
/** Ciclos por píxel. Un núcleo de CPU es más rápido que un lane de GPU; la rama cara cuesta 6×. */
export const CPU_COST = 1, GPU_COST = 4, EXPENSIVE = 6

const expensive = (s: S, x: number) => s.branch && x < s.edge

/** Planificación "al primero que se libere": devuelve cuándo empieza y termina cada píxel. */
function listSchedule(jobs: { cost: number; pixels: number[] }[], workers: number) {
  const free = new Float64Array(workers)
  const start = new Float64Array(N), end = new Float64Array(N)
  const who = new Int16Array(N)
  let total = 0
  for (const j of jobs) {
    let w = 0
    for (let i = 1; i < workers; i++) if (free[i] < free[w]) w = i
    const t0 = free[w], t1 = t0 + j.cost
    free[w] = t1
    total = Math.max(total, t1)
    for (const p of j.pixels) {
      start[p] = t0
      end[p] = t1
      who[p] = w
    }
  }
  return { start, end, who, total }
}

/** CPU: un píxel por tarea, en orden de barrido. */
export function cpuSchedule(s: S) {
  const jobs = []
  for (let k = 0; k < N; k++) jobs.push({ cost: CPU_COST * (expensive(s, k % GW) ? EXPENSIVE : 1), pixels: [k] })
  // con dependencias, cada píxel espera al anterior: trabaja un solo núcleo
  return listSchedule(jobs, s.chain ? 1 : Math.max(1, Math.round(s.cores)))
}

/** Píxeles de cada warp (bloques de 8×4, de izquierda a derecha y de arriba a abajo). */
export const warpPixels = (w: number) => {
  const tx = w % (GW / TW), ty = Math.floor(w / (GW / TW))
  const out: number[] = []
  for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) out.push((ty * TH + y) * GW + tx * TW + x)
  return out
}
/** ¿El warp tiene píxeles en las dos ramas del if? */
export const divergent = (s: S, w: number) => {
  const xs = warpPixels(w).map((p) => expensive(s, p % GW))
  return xs.some(Boolean) && xs.some((v) => !v)
}
export const divergentCount = (s: S) => Array.from({ length: N / WARP }, (_, w) => divergent(s, w)).filter(Boolean).length

/** GPU: un warp por tarea. Si el warp diverge, ejecuta las dos ramas (una después de la otra). */
export function gpuSchedule(s: S) {
  // con dependencias, un píxel por vez en un solo lane (más lento que un núcleo de CPU)
  if (s.chain) return listSchedule(Array.from({ length: N }, (_, k) => ({ cost: GPU_COST * (expensive(s, k % GW) ? EXPENSIVE : 1), pixels: [k] })), 1)
  const jobs = Array.from({ length: N / WARP }, (_, w) => {
    const px = warpPixels(w)
    const anyExp = px.some((p) => expensive(s, p % GW)), anyCheap = px.some((p) => !expensive(s, p % GW))
    return { cost: (anyCheap ? GPU_COST : 0) + (anyExp ? GPU_COST * EXPENSIVE : 0), pixels: px }
  })
  return listSchedule(jobs, Math.max(1, Math.floor(s.lanes / WARP)))
}

/** El "shader": anillos con una paleta coseno. */
function shade(k: number) {
  const u = (k % GW) / GW, v = Math.floor(k / GW) / GH
  const d = Math.hypot((u - 0.5) * 1.6, v - 0.5)
  return [0, 0.1, 0.2].map((ph) => 0.55 + 0.4 * Math.cos(6.2832 * (d * 1.6 + ph + 0.15)))
}
const SHADED = Array.from({ length: N }, (_, k) => shade(k))
const CORE_COLORS = [[0.9, 0.28, 0.3], [0.24, 0.39, 0.87], [0.18, 0.62, 0.42], [0.95, 0.6, 0.15], [0.55, 0.3, 0.8], [0.1, 0.65, 0.75], [0.85, 0.35, 0.6], [0.45, 0.45, 0.45]]

function image(sched: ReturnType<typeof cpuSchedule>, t: number, active: (p: number) => number[]): Framebuffer {
  const color = new Float32Array(N * 4)
  for (let k = 0; k < N; k++) {
    const row = GH - 1 - Math.floor(k / GW) // fila 0 de GL abajo
    const i = (row * GW + (k % GW)) * 4
    const c = sched.end[k] <= t ? SHADED[k] : sched.start[k] <= t ? active(k) : [0.9, 0.9, 0.91]
    color.set([c[0], c[1], c[2], 1], i)
  }
  return { width: GW, height: GH, color, depth: new Float32Array(N) }
}

function Grid({ s, title, sub, fb, gpu }: { s: S; title: string; sub: string; fb: Framebuffer; gpu: boolean }) {
  const showWarps = gpu && (s.warps || s.branch)
  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between">
        <span className="text-[13px] font-semibold text-zinc-800">{title}</span>
        <span className="font-mono text-[11.5px] text-zinc-500">{sub}</span>
      </div>
      <div className="relative overflow-hidden rounded-lg ring-1 ring-zinc-200">
        <FramebufferCanvas fb={fb} className="block aspect-[64/40] w-full" />
        <svg viewBox={`0 0 ${GW} ${GH}`} preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full">
          {showWarps &&
            Array.from({ length: N / WARP }, (_, w) => {
              const tx = w % (GW / TW), ty = Math.floor(w / (GW / TW))
              const div = s.branch && divergent(s, w)
              return <rect key={w} x={tx * TW} y={ty * TH} width={TW} height={TH} fill={div ? 'rgba(220,38,38,0.12)' : 'none'} stroke={div ? '#dc2626' : 'rgba(24,24,27,0.35)'} strokeWidth={div ? 0.35 : 0.15} />
            })}
          {s.branch && <line x1={s.edge} x2={s.edge} y1={0} y2={GH} stroke="#18181b" strokeWidth={0.4} strokeDasharray="1 0.8" />}
        </svg>
      </div>
    </div>
  )
}

function Timeline({ s, cpu, gpu }: { s: S; cpu: number; gpu: number }) {
  const T = Math.max(cpu, gpu) * 1.04
  const x = (v: number) => 64 + (Math.min(v, T) / T) * 600
  const bar = (y: number, label: string, total: number, color: string) => {
    const done = Math.min(total, s.t)
    return (
      <g>
        <text x={8} y={y + 15} fontSize={12} fill="#3f3f46" fontFamily="var(--font-mono)" fontWeight={600}>
          {label}
        </text>
        <rect x={x(0)} y={y} width={x(total) - x(0)} height={22} rx={4} fill={color} fillOpacity={0.15} />
        <rect x={x(0)} y={y} width={Math.max(done > 0 ? 1.5 : 0, x(done) - x(0))} height={22} rx={4} fill={color} />
        <text x={Math.min(x(total) + 6, 600)} y={y + 15} fontSize={11.5} fill={color} fontFamily="var(--font-mono)" fontWeight={600}>
          {fmt(total, 0)} ciclos{s.t >= total ? ' · listo' : ''}
        </text>
      </g>
    )
  }
  return (
    <svg viewBox="0 0 720 96" className="block w-full" role="img" aria-label="Tiempo de CPU y GPU">
      {bar(10, 'CPU', cpu, C.b)}
      {bar(44, 'GPU', gpu, C.r)}
      <line x1={x(s.t)} x2={x(s.t)} y1={4} y2={74} stroke="#18181b" strokeWidth={1.75} />
      <text x={x(s.t)} y={90} fontSize={11} textAnchor={x(s.t) > 620 ? 'end' : 'middle'} fill="#18181b" fontFamily="var(--font-mono)">
        t = {fmt(s.t, 1)}
      </text>
    </svg>
  )
}

function Demo({ state: s }: DemoProps<S>) {
  const cpu = cpuSchedule(s), gpu = gpuSchedule(s)
  const cpuDone = cpu.end.filter((e) => e <= s.t).length, gpuDone = gpu.end.filter((e) => e <= s.t).length
  const cpuImg = image(cpu, s.t, (k) => CORE_COLORS[cpu.who[k] % CORE_COLORS.length])
  const gpuImg = image(gpu, s.t, () => [0.98, 0.76, 0.22])
  return (
    <div className="space-y-4 bg-[#fafaf9] p-5">
      <div className="grid grid-cols-2 gap-5">
        <Grid s={s} gpu={false} fb={cpuImg} title={`CPU · ${Math.round(s.cores)} núcleos${s.chain ? ' (trabaja 1)' : ''}`} sub={`${cpuDone.toLocaleString('es-AR')} / ${N.toLocaleString('es-AR')} px`} />
        <Grid s={s} gpu fb={gpuImg} title={`GPU · ${Math.round(s.lanes).toLocaleString('es-AR')} lanes ${s.chain ? '(trabaja 1)' : `(${Math.floor(s.lanes / WARP)} warps)`}`} sub={`${gpuDone.toLocaleString('es-AR')} / ${N.toLocaleString('es-AR')} px`} />
      </div>
      <Timeline s={s} cpu={cpu.total} gpu={gpu.total} />
    </div>
  )
}

function Panel({ state: s, set }: DemoProps<S>) {
  const cpu = cpuSchedule(s).total, gpu = gpuSchedule(s).total
  const ratio = cpu / gpu
  return (
    <div className="space-y-4">
      <PanelSection title={s.chain ? 'Cada píxel depende del anterior' : 'El mismo programa para cada píxel'}>
        <pre className="overflow-x-auto rounded-xl bg-zinc-50 p-3 font-mono text-[11.5px] leading-[1.65] text-zinc-800 ring-1 ring-inset ring-zinc-200/70">
          {s.chain ? (
            <>
              {'vec3 c = semilla;\nfor (int i = 0; i < 2560; i++) {\n  c = paso(c);  '}
              <span className="text-zinc-400">{'// necesita el anterior'}</span>
              {'\n  pixel[i] = c;\n}'}
            </>
          ) : (
            <>
          {'vec3 shade(vec2 uv) {\n'}
          {s.branch ? (
            <>
              {'  '}
              <span className="rounded bg-amber-50 px-0.5">{`if (uv.x < ${fmt(s.edge / GW, 3)}) {`}</span>
              {'\n    return luzCara(uv);  '}
              <span className="text-zinc-400">{`// ${EXPENSIVE}× más lenta`}</span>
              {'\n  }\n'}
            </>
          ) : null}
          {'  return anillos(uv);\n}'}
            </>
          )}
        </pre>
        <div className="font-mono text-[12.5px] leading-6 text-zinc-700">
          CPU: {fmt(cpu, 0)} ciclos · GPU: {fmt(gpu, 0)} ciclos
          <br />
          {ratio >= 1 ? <>la GPU termina <b>{fmt(ratio, 1)}×</b> antes</> : <>la CPU termina <b>{fmt(1 / ratio, 1)}×</b> antes</>}
        </div>
      </PanelSection>
      <PanelSection title="Hardware">
        <Slider label="núcleos de CPU" value={s.cores} min={1} max={256} step={1} format={(v) => `${Math.round(v)}`} onChange={(cores) => set({ cores })} />
        <Slider label="lanes de GPU" value={s.lanes} min={32} max={2048} step={32} format={(v) => `${Math.round(v)} (${Math.floor(v / WARP)} warps)`} onChange={(lanes) => set({ lanes })} />
        <Slider label="reloj" value={Math.min(s.t, Math.ceil(Math.max(cpu, gpu)))} min={0} max={Math.ceil(Math.max(cpu, gpu))} step={0.5} format={(v) => `${fmt(v, 1)} ciclos`} onChange={(t) => set({ t })} />
        <p className="text-[11.5px] leading-5 text-zinc-500">Modelo: un píxel cuesta {CPU_COST} ciclo en un núcleo de CPU y {GPU_COST} en un lane de GPU (más simple y más lento). Un warp son {WARP} lanes que ejecutan la misma instrucción a la vez.</p>
      </PanelSection>
      <PanelSection title="Dependencias">
        <Toggle label="Cada píxel depende del anterior" value={s.chain} onChange={(chain) => set({ chain })} hint="Una cadena: no se puede empezar uno sin terminar el otro." />
      </PanelSection>
      <PanelSection title="Ramas">
        <Toggle label="Mostrar warps" value={s.warps} onChange={(warps) => set({ warps })} />
        <Toggle label="Shader con if" value={s.branch} onChange={(branch) => set({ branch })} />
        {s.branch && <Slider label="borde del if (px)" value={s.edge} min={0} max={GW} step={1} format={(v) => `${v} · ${divergentCount(s)} warps divergentes`} onChange={(edge) => set({ edge })} />}
      </PanelSection>
    </div>
  )
}

const edgeScore = (s: S) => (s.edge < 16 || s.edge > 48 ? 0 : 1 - Math.min(4, Math.abs(s.edge - Math.round(s.edge / TW) * TW)) / 4)

/* ---------- ¿Dónde se usa? ---------- */

/** Ondas que siguen al cursor, calculadas en JS píxel por píxel (un solo hilo). Mide cuánto tarda de verdad. */
function JsPerPixel() {
  const ref = useRef<HTMLCanvasElement>(null)
  const mouse = useRef<[number, number]>([0.62, 0.45])
  const [res, setRes] = useState<'140' | '280' | '560'>('280')
  const [ms, setMs] = useState<number | null>(null)
  const W = Number(res), H = Math.round(W * 0.4)
  useEffect(() => {
    const cv = ref.current
    const ctx = cv?.getContext('2d')
    if (!cv || !ctx) return
    const img = ctx.createImageData(W, H)
    let raf = 0, avg = 0, frames = 0, visible = true
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting))
    io.observe(cv)
    const t0 = performance.now()
    setMs(null)
    const loop = () => {
      raf = requestAnimationFrame(loop)
      if (!visible) return
      const start = performance.now()
      const time = (start - t0) / 1000
      const [mx, my] = mouse.current
      const d = img.data
      for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++) {
          const u = x / W, v = y / H
          const k = 0.5 + 0.5 * Math.cos(Math.hypot((u - mx) * 2.5, v - my) * 28 - time * 4)
          const i = (y * W + x) * 4
          d[i] = 40 + 190 * k
          d[i + 1] = 50 + 110 * k * (1 - v)
          d[i + 2] = 210 - 90 * k
          d[i + 3] = 255
        }
      ctx.putImageData(img, 0, 0)
      const dt = performance.now() - start
      avg = frames ? avg * 0.9 + dt * 0.1 : dt
      if (++frames % 12 === 0) setMs(avg)
    }
    raf = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(raf)
      io.disconnect()
    }
  }, [W, H])
  const full = ms === null ? null : (ms * 1920 * 1080) / (W * H)
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 pb-2 pt-3">
        <Segmented size="sm" value={res} onChange={setRes} options={[{ value: '140', label: '140×56' }, { value: '280', label: '280×112' }, { value: '560', label: '560×224' }]} />
        <span className="font-mono text-[12px] text-zinc-600">{ms === null ? 'midiendo…' : <>JS: <b className="text-zinc-900">{fmt(ms, 2)} ms</b> por frame</>}</span>
      </div>
      <canvas
        ref={ref}
        width={W}
        height={H}
        className="block aspect-[5/2] w-full touch-none bg-[#28325a]"
        style={{ imageRendering: 'pixelated' }}
        aria-label="Ondas calculadas en JavaScript, píxel por píxel"
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          mouse.current = [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]
        }}
      />
      <DemoNote>
        mové el cursor y subí la resolución · {(W * H).toLocaleString('es-AR')} px en un solo hilo
        {full !== null && <> → a 1920×1080 serían ~{fmt(full, 0)} ms por frame ({fmt(Math.min(60, 1000 / full), 0)} fps); en un fragment shader, una fracción de milisegundo</>}
      </DemoNote>
    </div>
  )
}

export default defineLesson<S>({
  id: 'm02.09',
  module: 'm02',
  slug: 'paralelismo-cpu-gpu',
  number: '02.09',
  title: 'Paralelismo: CPU vs GPU',
  intro: (
    <>
      Un núcleo de CPU es rápido, pero hay pocos. Una GPU tiene <b>miles de lanes</b> lentos que corren el mismo programa en grupos (<b>warps</b>). Como cada píxel se calcula sin depender de los demás, la GPU los hace todos casi a la vez.
    </>
  ),
  initial,
  Demo,
  Panel,
  steps: [
    { caption: <>La misma imagen de 2560 píxeles, calculada por una CPU de 8 núcleos y por una GPU de 1024 lanes. Cada píxel corre el mismo programa.</>, state: { ...initial, t: 0 }, duration: 5 },
    { caption: <>En cámara lenta: la GPU toma <b>32 warps de 32 píxeles</b> a la vez (en amarillo). En 3 tandas, terminó. La CPU apenas empezó: 8 píxeles por vez.</>, state: { t: 12 }, duration: 6.5, tween: 6 },
    { caption: <>La CPU sigue, de a 8. Termina en 320 ciclos: <b>27 veces</b> más tarde, aunque cada núcleo es 4 veces más rápido que un lane.</>, state: { t: 320 }, duration: 7, tween: 6.5 },
    { caption: <>Ni con 64 núcleos la alcanza. La ventaja no está en la velocidad de cada núcleo: está en la cantidad.</>, state: { cores: 64 }, duration: 5 },
    { caption: <>Al revés: si cada píxel necesita <b>el resultado del anterior</b> (como una simulación que avanza paso a paso), no hay nada para repartir. Va uno por vez, y ahí gana el núcleo más rápido: la CPU termina <b>4 veces antes</b>.</>, state: { cores: 8, chain: true, t: 2600 }, duration: 7, tween: 5.5 },
    { caption: <>Un warp son 32 lanes que ejecutan <b>la misma instrucción</b> al mismo tiempo, cada uno con su píxel.</>, state: { chain: false, warps: true, t: 320 }, duration: 5 },
    { caption: <>Con un <code>if</code>, los píxeles de la izquierda son caros. Los warps cortados por el borde ejecutan <b>las dos ramas</b> (en rojo): divergencia.</>, state: { branch: true, edge: 20, t: 1000 }, duration: 6 },
    { caption: <>Con el borde en 24, alineado con los warps, ninguno diverge: la GPU termina antes, <b>aunque ahora hay más píxeles caros</b>.</>, state: { edge: 24 }, duration: 5 },
  ],
  comparisons: [
    { id: 'lanes', label: 'Rompelo', options: [{ label: '1024 lanes', state: { lanes: 1024, t: 400 } }, { label: '32 lanes (1 warp)', state: { lanes: 32, t: 400 } }] },
    { id: 'chain', label: '¿Dependen entre sí?', options: [{ label: 'Independientes', state: { chain: false, branch: false, t: 400 } }, { label: 'En cadena', state: { chain: true, branch: false, t: 3000 } }] },
    { id: 'div', label: 'Divergencia', options: [{ label: 'Sin if', state: { branch: false } }, { label: 'Borde en 20', state: { branch: true, edge: 20 } }, { label: 'Borde en 24', state: { branch: true, edge: 24 } }] },
  ],
  challenges: [
    {
      id: 'cores',
      goal: <>¿Cuántos núcleos de CPU hacen falta para <b>empatar</b> a la GPU de 1024 lanes? Subí los núcleos hasta que la CPU termine igual o antes.</>,
      setup: { cores: 8, lanes: 1024, branch: false, t: 400 },
      score: (s) => Math.min(1, gpuSchedule(s).total / cpuSchedule(s).total),
      solved: (s) => s.lanes === 1024 && !s.branch && !s.chain && cpuSchedule(s).total <= gpuSchedule(s).total,
      readout: (s) => <>CPU {fmt(cpuSchedule(s).total, 0)} ciclos · GPU {fmt(gpuSchedule(s).total, 0)} ciclos</>,
      hints: ['La GPU tarda 12 ciclos. ¿Cuántos píxeles tiene que hacer cada núcleo de CPU para tardar 12?', '2560 / 12 ≈ 213.'],
      solution: { cores: 220 },
    },
    {
      id: 'lanes',
      goal: <>Con solo 64 lanes (2 warps), la GPU es apenas 2× más rápida que la CPU de 8 núcleos. <b>Dale lanes hasta que sea 10× más rápida.</b></>,
      setup: { cores: 8, lanes: 64, branch: false, t: 400 },
      score: (s) => (s.cores !== 8 ? 0 : Math.min(1, cpuSchedule(s).total / 10 / gpuSchedule(s).total)),
      solved: (s) => s.cores === 8 && !s.chain && gpuSchedule(s).total * 10 <= cpuSchedule(s).total,
      readout: (s) => <>la GPU es {fmt(cpuSchedule(s).total / gpuSchedule(s).total, 1)}× más rápida</>,
      hints: ['Cada tanda de warps tarda 4 ciclos. Hacen falta como mucho 32 ciclos: 8 tandas.', '80 warps en 8 tandas: 10 warps a la vez = 320 lanes.'],
      solution: { lanes: 320 },
    },
    {
      id: 'edge',
      goal: <>El shader tiene un <code>if</code> y hay warps divergentes. <b>Mové el borde</b> (dejándolo entre 16 y 48 px) para que <b>ningún warp diverja</b>.</>,
      setup: { branch: true, edge: 20, warps: true, cores: 8, lanes: 1024, t: 2000 },
      score: edgeScore,
      solved: (s) => s.branch && s.edge >= 16 && s.edge <= 48 && divergentCount(s) === 0,
      readout: (s) => <>{divergentCount(s)} warps divergentes · GPU {fmt(gpuSchedule(s).total, 0)} ciclos</>,
      hints: ['Cada warp cubre 8 píxeles de ancho.', 'Si el borde cae justo entre dos warps, cada warp queda entero de un lado.'],
      solution: { edge: 24 },
    },
  ],
  questions: [
    {
      id: 'why',
      prompt: '¿Por qué la GPU es tan buena pintando píxeles?',
      step: 1,
      options: [
        { id: 'indep', label: 'Porque cada píxel corre el mismo programa sin depender de los otros, y tiene miles de lanes para hacerlos a la vez', correct: true, why: 'Trabajo independiente + muchísimos lanes = paralelismo masivo.' },
        { id: 'fast', label: 'Porque cada núcleo de GPU es mucho más rápido que uno de CPU', why: 'Al revés: cada lane es más simple y más lento. Gana por cantidad.' },
        { id: 'mem', label: 'Porque tiene más memoria', why: 'La memoria ayuda, pero la clave es ejecutar miles de píxeles en paralelo.' },
      ],
    },
    {
      id: 'warp',
      prompt: '¿Qué es un warp?',
      step: 5,
      options: [
        { id: 'group', label: 'Un grupo de lanes (32 en NVIDIA) que ejecutan la misma instrucción a la vez, cada uno con sus datos', correct: true, why: 'En inglés se dice SIMT (una instrucción, muchos hilos). AMD llama wavefront (frente de onda) a lo mismo.' },
        { id: 'core', label: 'Un núcleo independiente que puede correr otro programa', why: 'Los lanes de un warp no van cada uno por su lado: comparten la instrucción.' },
        { id: 'tex', label: 'Una distorsión de la textura', why: 'Es el otro significado de "warp", no este.' },
      ],
    },
    {
      id: 'div',
      prompt: 'En un warp, la mitad de los píxeles entra al if y la otra mitad al else. ¿Qué pasa?',
      step: 6,
      options: [
        { id: 'both', label: 'El warp ejecuta las dos ramas, una después de la otra, apagando los lanes que no corresponden', correct: true, why: 'Por eso la divergencia cuesta: se paga la suma de las ramas.' },
        { id: 'split', label: 'Se divide en dos warps que corren en paralelo', why: 'El warp no se parte: sus lanes comparten una sola instrucción por vez.' },
        { id: 'free', label: 'Nada: cada lane va por su rama al mismo tiempo', why: 'Eso sería un núcleo independiente por lane, que es justo lo que una GPU no tiene.' },
      ],
    },
    {
      id: 'cpu',
      prompt: '¿Qué tarea le conviene más a la CPU?',
      step: 4,
      options: [
        { id: 'seq', label: 'Un cálculo donde cada paso depende del resultado del anterior', correct: true, why: 'No hay nada para paralelizar: gana el núcleo más rápido.' },
        { id: 'px', label: 'Calcular el color de 2 millones de píxeles', why: 'Trabajo independiente y repetido: territorio de la GPU.' },
        { id: 'verts', label: 'Transformar 100 000 vértices con la misma matriz', why: 'También es el mismo programa sobre datos independientes.' },
      ],
    },
  ],
  uses: [
    {
      tag: 'Web',
      title: 'Un efecto por píxel no va en JS',
      body: (
        <>
          Un fondo con ondas que siguen al mouse calcula la misma fórmula en cada píxel, sin que ninguno dependa de otro: trabajo ideal para la GPU. En JS corre en un solo hilo, píxel por píxel (medilo acá); en un fragment shader, miles de lanes lo hacen a la vez.
        </>
      ),
      code: 'float d = length((vUv - uMouse) * vec2(2.5, 1.0));\nfloat k = 0.5 + 0.5 * cos(d * 28.0 - uTime * 4.0);',
      Demo: JsPerPixel,
    },
    {
      tag: 'Creative dev',
      title: 'Un millón de partículas que calcula la GPU',
      body: (
        <>
          Para mover 1 048 576 partículas (1024×1024), sus posiciones se guardan en una textura y un fragment shader calcula la siguiente posición de cada una, todas en paralelo: es GPGPU (usar la GPU para cuentas que no son dibujar). La CPU no toca ni una.
        </>
      ),
      code: "// de three/addons/misc/GPUComputationRenderer.js\nconst gpgpu = new GPUComputationRenderer(1024, 1024, renderer)",
    },
    {
      tag: 'Juegos',
      title: 'Un if en el shader: cuándo cuesta',
      body: (
        <>
          Un if no es malo en sí: si todos los píxeles de un warp van por la misma rama, no hay divergencia. Cuesta cuando una rama cara se corta en zonas finas (un borde, un patrón). Si las dos ramas son baratas, se suele escribir sin if, con <code>step</code> y <code>mix</code>.
        </>
      ),
      code: 'float m = step(0.5, uv.x); // 0 a la izquierda, 1 a la derecha\nvec3 color = mix(colorA, colorB, m);',
    },
  ],
  video: { title: 'A trip through the Graphics Pipeline 2011, parte 8: pixel processing', source: 'Fabian Giesen (artículo)', url: 'https://fgiesen.wordpress.com/2011/07/10/a-trip-through-the-graphics-pipeline-2011-part-8/' },
  links: [{ label: 'WebGL2 Fundamentals: cómo funciona', url: 'https://webgl2fundamentals.org/webgl/lessons/webgl-how-it-works.html' }],
})
