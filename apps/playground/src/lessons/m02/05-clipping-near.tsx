'use client'
import { useId, type ReactNode } from 'react'
import { mat4, vec4 } from '@pg/math'
import { clipPolygon, type ClipVertex } from '@pg/gl/soft'
import { Dot, Handle, Plot2D, Polygon, Segment, Text, usePlot } from '@/components/viz/plot2d'
import { Eq, PanelSection, Segmented, Slider } from '@/components/viz/controls'
import { C, fmt } from '@/components/viz/colors'
import { cn } from '@/lib/cn'
import { defineLesson, type DemoProps } from '../types'

/** Vértices en espacio de cámara, vistos desde arriba: [x, z] (la cámara mira hacia −z). El piso está en y = −1. */
type S = { a: number[]; b: number[]; c: number[]; clip: boolean; near: number }
const initial: S = { a: [-1.6, -4.2], b: [1.7, -3.6], c: [0.3, 1.4], clip: true, near: 0.5 }

const FOV = 60
const ASPECT = 1.5
const FLOOR = -1
const VC = [C.a, C.r, C.b]

export function project(s: S) {
  const P = mat4.perspective(mat4.create(), (FOV * Math.PI) / 180, ASPECT, s.near, 50)
  const clip: ClipVertex[] = [s.a, s.b, s.c].map((v) => ({ pos: Array.from(vec4.transformMat4([0, 0, 0, 0], [v[0], FLOOR, v[1], 1], P)), attrs: [] }))
  const ndc = (p: readonly number[]) => {
    const w = Math.abs(p[3]) < 1e-3 ? Math.sign(p[3] || 1) * 1e-3 : p[3]
    return [p[0] / w, p[1] / w] as [number, number]
  }
  const raw = clip.map((v) => ndc(v.pos))
  const poly = clipPolygon(clip, [4]) // solo el plano near
  const clipped = poly.map((v) => ndc(v.pos))
  const behindCam = clip.filter((v) => v.pos[3] <= 0).length
  const beforeNear = [s.a, s.b, s.c].filter((v) => v[1] > -s.near).length
  // vértices nuevos (sobre el plano near), en coordenadas de cámara para dibujarlos arriba
  const P2 = poly.filter((v) => !clip.some((o) => o.pos === v.pos))
  const added = P2.map((v) => {
    // z de vista desde w (w = −z)
    const z = -v.pos[3]
    const x = (v.pos[0] / P[0]) // x_clip = P[0]·x
    return [x, z] as [number, number]
  })
  return { clip, raw, poly, clipped, behindCam, beforeNear, added }
}

function ScreenClip({ children }: { children: ReactNode }) {
  const { sx, sy } = usePlot()
  const id = `scr-${useId().replace(/:/g, '')}`
  return (
    <>
      <defs>
        <clipPath id={id}>
          <rect x={sx(-1)} y={sy(1)} width={sx(1) - sx(-1)} height={sy(-1) - sy(1)} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${id})`}>{children}</g>
    </>
  )
}

function Demo({ state: s, set }: DemoProps<S>) {
  const r = project(s)
  const half = Math.tan((FOV * Math.PI) / 360) * ASPECT
  const D = 7
  const top = (v: readonly number[]) => [v[0], -v[1]] as [number, number]
  const shown = s.clip ? r.clipped : r.raw
  const broken = !s.clip && r.beforeNear > 0
  return (
    <div className="grid grid-cols-[1.25fr_1fr]">
      <div className="border-r border-zinc-100">
        <Plot2D view={{ x: [-3.4, 3.4], y: [-2.2, 6.2] }} width={400} height={494} grid={false} axes={false} ariaLabel="Vista desde arriba">
          {/* frustum */}
          <Polygon points={[[0, 0], [-half * D, D], [half * D, D]]} fill="rgba(62,99,221,0.06)" stroke="none" width={0} />
          <Segment a={[0, 0]} b={[-half * D, D]} color="#a5b4fc" width={1.25} />
          <Segment a={[0, 0]} b={[half * D, D]} color="#a5b4fc" width={1.25} />
          <Segment a={[-3.4, s.near]} b={[3.4, s.near]} color={C.d} width={1.5} dashed />
          <Text at={[3.3, s.near]} anchor="end" dy={-6} color={C.d} size={11.5}>
            plano near (z = −{fmt(s.near, 2)})
          </Text>
          <Text at={[-3.3, -0.3]} color="#a1a1aa" size={11.5}>detrás de la cámara (w &lt; 0)</Text>
          <Polygon points={[[-3.4, 0], [3.4, 0], [3.4, -2.2], [-3.4, -2.2]]} fill="rgba(229,72,77,0.05)" stroke="none" width={0} />
          {/* cámara */}
          <Polygon points={[[0, 0.05], [-0.16, -0.25], [0.16, -0.25]]} fill={C.ink} stroke="none" width={0} />
          <Text at={[0, 0]} dx={12} dy={14} color={C.ink} size={11.5} mono={false} weight={600}>cámara</Text>
          {/* triángulo */}
          <Polygon points={[s.a, s.b, s.c].map(top)} fill={s.clip ? 'none' : 'rgba(24,24,27,0.05)'} stroke={C.ink} width={1.25} dashed={s.clip} />
          {s.clip && r.poly.length >= 3 && (
            <Polygon
              points={r.poly.map((v) => [v.pos[0] / mat4.perspective(mat4.create(), (FOV * Math.PI) / 180, ASPECT, s.near, 50)[0], v.pos[3]] as [number, number])}
              fill="rgba(62,99,221,0.14)"
              stroke={C.b}
              width={2}
            />
          )}
          {s.clip && r.added.map((p, i) => <Dot key={i} at={top(p)} r={5} color={C.d} hollow />)}
          {([s.a, s.b, s.c] as number[][]).map((v, i) => (
            <g key={i}>
              <Text at={top(v)} dx={10} dy={-10} color={VC[i]} weight={700} size={12}>
                {'ABC'[i]} · w = {fmt(-v[1], 1)}
              </Text>
              <Handle at={top(v)} color={VC[i]} snap={0.05} onChange={(p) => set({ ['abc'[i]]: [Math.max(-3.3, Math.min(3.3, p[0])), -Math.max(-2.1, Math.min(6.1, p[1]))] } as Partial<S>)} />
            </g>
          ))}
          <Text at={[-3.3, 6]} color={C.ink} weight={600} mono={false} size={13}>Vista desde arriba</Text>
        </Plot2D>
      </div>
      <div>
        <Plot2D view={{ x: [-1.36, 1.36], y: [-2.1, 1.25] }} width={320} height={394} grid={false} axes={false} ariaLabel="Pantalla">
          <Polygon points={[[-1, -1], [1, -1], [1, 1], [-1, 1]]} fill="#fafafa" stroke="#a1a1aa" width={1.25} />
          <Segment a={[-1, 0]} b={[1, 0]} color="#e4e4e7" width={1} />
          <Text at={[-1, 1]} dy={-8} color={C.ink} weight={600} mono={false} size={13}>Pantalla</Text>
          {shown.length >= 3 && (
            <ScreenClip>
              <Polygon points={shown} fill={broken ? 'rgba(229,72,77,0.22)' : 'rgba(62,99,221,0.22)'} stroke={broken ? C.a : C.b} width={2} />
            </ScreenClip>
          )}
          {!s.clip &&
            r.raw.map((p, i) =>
              Math.abs(p[0]) <= 1.25 && Math.abs(p[1]) <= 1.25 ? <Dot key={i} at={p} r={4.5} color={VC[i]} /> : null,
            )}
          <Text at={[0, -1.25]} anchor="middle" color={broken ? C.a : '#52525b'} size={12} mono={false} weight={broken ? 600 : 500}>
            {broken ? 'Sin clipping: dividir por w ≤ 0 rompe todo' : s.clip ? `Recortado: ${r.poly.length} vértices` : 'Todo adelante: no hace falta recortar'}
          </Text>
          <Text at={[0, -1.5]} anchor="middle" color="#a1a1aa" size={11} mono={false}>
            (el piso que tenés adelante, visto por la cámara)
          </Text>
        </Plot2D>
      </div>
    </div>
  )
}

function Panel({ state: s, set }: DemoProps<S>) {
  const r = project(s)
  return (
    <div className="space-y-4">
      <PanelSection title="Clip space">
        {r.clip.map((v, i) => (
          <Eq key={i}>
            <span style={{ color: VC[i] }} className="font-semibold">{'ABC'[i]}</span> w = {fmt(v.pos[3], 2)}{' '}
            <span className={cn(v.pos[3] <= 0 ? 'text-rose-700' : 'text-zinc-400')}>{v.pos[3] <= 0 ? '→ detrás' : `→ x/w = ${fmt(v.pos[0] / v.pos[3], 2)}`}</span>
          </Eq>
        ))}
        <p className="text-[12.5px] leading-snug text-zinc-600">En perspectiva, w es la distancia hacia adelante (−z). Detrás de la cámara, w es negativo y x/w cambia de signo.</p>
      </PanelSection>
      <PanelSection title="Recortar contra near">
        <Segmented value={s.clip ? 'on' : 'off'} onChange={(v) => set({ clip: v === 'on' })} options={[{ value: 'on', label: 'Recortar' }, { value: 'off', label: 'Dividir directo' }]} />
        <Slider label={<span style={{ color: C.d }}>near</span>} value={s.near} min={0.1} max={3} step={0.05} color={C.d} onChange={(near) => set({ near })} />
        <Eq>
          vértices tras recortar: {r.poly.length}
        </Eq>
      </PanelSection>
    </div>
  )
}

const nBefore = (s: S) => [s.a, s.b, s.c].filter((v) => v[1] > -s.near).length

export default defineLesson<S>({
  id: 'm02.05',
  module: 'm02',
  slug: 'clipping-plano-near',
  number: '02.05',
  title: 'Clipping y el plano near',
  intro: (
    <>
      Para pasar a la pantalla se divide por <b>w</b>. Pero un vértice detrás de la cámara tiene w negativo, y uno pegado a ella, w casi cero. Por eso la GPU <b>recorta contra el plano near antes de dividir</b>.
    </>
  ),
  initial,
  Demo,
  Panel,
  steps: [
    { caption: <>Vista desde arriba: la cámara mira hacia adelante y el cono azul es lo que ve. A la derecha, lo que sale en pantalla.</>, state: { ...initial, c: [0.3, -2.4], clip: false, near: 0.5 }, duration: 5 },
    { caption: <>Un triángulo en el piso, todo adelante de la cámara: dividir por w funciona perfecto.</>, state: {}, duration: 4 },
    { caption: <>Llevemos C hacia la cámara. Mirá su w…</>, state: { c: [0.3, -0.6] }, duration: 4, tween: 3 },
    { caption: <>Cuando w se acerca a 0, x/w y y/w <b>explotan</b>: el vértice sale disparado de la pantalla.</>, state: { c: [0.3, -0.08] }, duration: 4, tween: 2.5 },
    { caption: <>Y detrás de la cámara (w &lt; 0) la división <b>invierte</b> el vértice: el triángulo se rompe.</>, state: { c: [0.3, 1.4] }, duration: 5, tween: 2 },
    { caption: <>La GPU recorta en <b>clip space</b>, contra el plano near, antes de dividir. Aparecen dos vértices nuevos (naranja).</>, state: { clip: true }, duration: 5.5 },
    { caption: <>Ahora no importa dónde esté C: lo que queda siempre tiene w &gt; 0 y se proyecta bien.</>, state: { c: [-1.2, 0.8] }, duration: 4.5, tween: 2.5 },
    { caption: <>Si alejamos el plano near, recorta más: lo que está muy cerca desaparece. Por eso near se elige chico, pero nunca 0.</>, state: { near: 2.2 }, duration: 5, tween: 2.5 },
  ],
  comparisons: [
    { id: 'clip', label: 'Rompelo', options: [{ label: 'Recortar', state: { clip: true } }, { label: 'Dividir directo', state: { clip: false } }] },
    { id: 'c', label: 'Dónde está C', options: [{ label: 'Adelante', state: { c: [0.3, -2.4] } }, { label: 'Casi en la cámara', state: { c: [0.3, -0.08] } }, { label: 'Detrás', state: { c: [0.3, 1.4] } }] },
  ],
  challenges: [
    {
      id: 'fix',
      goal: <>La imagen de la derecha está rota. <b>Arreglala sin mover los vértices.</b></>,
      setup: { a: [-1.6, -4.2], b: [1.7, -3.6], c: [0.3, 1.4], clip: false, near: 0.5 },
      score: (s) => (s.clip ? 1 : 0.15),
      solved: (s) => s.clip && s.c[1] > 0,
      readout: (s) => <>{s.clip ? 'recortando contra near' : 'dividiendo directo'}</>,
      hints: ['El problema es dividir por un w negativo.', 'Activá "Recortar".'],
      solution: { clip: true },
    },
    {
      id: 'quad',
      goal: <>Con el recorte activo, mové los vértices para que el triángulo se convierta en un <b>cuadrilátero</b> (4 vértices).</>,
      setup: { a: [-1.6, -4.2], b: [1.7, -3.6], c: [0.3, -2.4], clip: true, near: 0.5 },
      score: (s) => (project(s).poly.length === 4 ? 1 : nBefore(s) === 2 ? 0.6 : 0.3),
      solved: (s) => s.clip && project(s).poly.length === 4,
      readout: (s) => <>{project(s).poly.length} vértices · {nBefore(s)} antes del near</>,
      hints: ['El recorte agrega vértices solo si el triángulo cruza el plano near.', 'Exactamente uno de los tres tiene que quedar del lado de la cámara.'],
      solution: { c: [0.3, 1] },
    },
    {
      id: 'two',
      goal: <>Dejá <b>dos</b> vértices del lado de la cámara (antes del near) y que todavía se vea algo.</>,
      setup: { a: [-1.6, -4.2], b: [1.7, -3.6], c: [0.3, -2.4], clip: true, near: 0.5 },
      score: (s) => (nBefore(s) === 2 && project(s).poly.length === 3 ? 1 : nBefore(s) === 1 ? 0.5 : 0.2),
      solved: (s) => s.clip && nBefore(s) === 2 && project(s).poly.length === 3,
      readout: (s) => <>{nBefore(s)} antes del near → {project(s).poly.length} vértices</>,
      hints: ['Traé dos vértices por detrás de la línea naranja.', 'Con dos afuera, el recorte devuelve otro triángulo (3 vértices), más chico.'],
      solution: { b: [1.2, 0.6], c: [-0.4, 1] },
    },
  ],
  questions: [
    {
      id: 'why',
      prompt: '¿Por qué se recorta antes de dividir por w?',
      step: 4,
      options: [
        { id: 'w', label: 'Porque con w ≤ 0 la división invierte o hace explotar los vértices', correct: true, why: 'Recortando en clip space, todo lo que llega a la división tiene w > 0.' },
        { id: 'speed', label: 'Porque así es más rápido', why: 'La razón es de corrección, no de velocidad.' },
        { id: 'order', label: 'No importa el orden: daría lo mismo', why: 'Mirá "Dividir directo": un vértice detrás de la cámara rompe el triángulo.' },
      ],
    },
    {
      id: 'quad',
      prompt: 'Un triángulo con un solo vértice detrás del plano near, al recortarse, se convierte en…',
      step: 5,
      options: [
        { id: 'quad', label: 'un cuadrilátero (2 triángulos)', correct: true, why: 'Se pierde un vértice y aparecen dos sobre el plano.' },
        { id: 'smaller', label: 'un triángulo más chico', why: 'Eso pasa cuando quedan DOS vértices del otro lado.' },
        { id: 'drop', label: 'nada: se descarta', why: 'Solo se descarta si los tres quedan del otro lado.' },
      ],
    },
    {
      id: 'w',
      prompt: 'Con una proyección en perspectiva, ¿qué representa w en clip space?',
      step: 2,
      options: [
        { id: 'depth', label: 'La distancia hacia adelante desde la cámara (−z de vista)', correct: true, why: 'Por eso dividir por w achica lo lejano: eso es la perspectiva.' },
        { id: 'one', label: 'Siempre vale 1', why: 'Eso pasa en una proyección ortográfica (sin perspectiva: lo lejano no se achica).' },
        { id: 'fov', label: 'El ángulo de visión', why: 'El fov está en la matriz, no en cada vértice.' },
      ],
    },
  ],
  video: { title: 'A trip through the Graphics Pipeline 2011, parte 5: clipping, proyección y viewport', source: 'Fabian Giesen (artículo)', url: 'https://fgiesen.wordpress.com/2011/07/05/a-trip-through-the-graphics-pipeline-2011-part-5/' },
  links: [{ label: 'WebGL2 Fundamentals — perspectiva 3D', url: 'https://webgl2fundamentals.org/webgl/lessons/webgl-3d-perspective.html' }],
})
