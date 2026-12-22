'use client'
import { useEffect, useState } from 'react'
import { ease, smoothstep } from '@pg/math'
import { Dot, FunctionPlot, Plot2D, Polygon, Segment, Text } from '@/components/viz/plot2d'
import { Big, Eq, PanelSection, Segmented, Slider } from '@/components/viz/controls'
import { C, fmt } from '@/components/viz/colors'
import { Mini } from '@/components/viz/mini'
import { defineLesson, type DemoProps } from '../types'

type FnId = 'linear' | 'easeIn' | 'easeOut' | 'smoothstep' | 'power' | 'gain' | 'impulse' | 'parabola' | 'pulse'
type S = { fn: FnId; k: number; linear: boolean; play: boolean }
const initial: S = { fn: 'linear', k: 2, linear: false, play: true }

interface FnDef {
  label: string
  formula: string
  f: (x: number, k: number) => number
  k?: { min: number; max: number; label: string }
  use: string
}
const FNS: Record<FnId, FnDef> = {
  linear: { label: 'lineal', formula: 'f(x) = x', f: (x) => x, use: 'Velocidad constante: se siente mecánico.' },
  easeIn: { label: 'ease in', formula: 'f(x) = x²', f: (x) => ease.easeInQuad(x), use: 'Arranca lento y acelera: algo que se cae.' },
  easeOut: { label: 'ease out', formula: 'f(x) = 1 − (1 − x)²', f: (x) => ease.easeOutQuad(x), use: 'Arranca rápido y frena: lo más natural para UI.' },
  smoothstep: { label: 'smoothstep', formula: 'f(x) = x²(3 − 2x)', f: (x) => smoothstep(0, 1, x), use: 'Arranca y termina con pendiente 0: transiciones suaves, bordes con AA.' },
  power: { label: 'potencia', formula: 'f(x) = xᵏ', f: (x, k) => ease.power(x, k), k: { min: 0.2, max: 5, label: 'k' }, use: 'Una perilla para curvar: k > 1 arranca lento, k < 1 arranca rápido.' },
  gain: { label: 'gain', formula: 'gain(x, k) — S con contraste', f: (x, k) => ease.gain(x, k), k: { min: 0.2, max: 6, label: 'k' }, use: 'Contraste: k > 1 empuja hacia los extremos. gain(0.5) = 0.5 siempre.' },
  impulse: { label: 'impulso', formula: 'f(x) = kx·e^(1 − kx)', f: (x, k) => ease.expImpulse(x, k), k: { min: 1, max: 20, label: 'k' }, use: 'Ataque rápido y caída lenta: un golpe, un pulso de luz. Máximo en x = 1/k.' },
  parabola: { label: 'parábola', formula: 'f(x) = (4x(1 − x))ᵏ', f: (x, k) => ease.parabola(x, k), k: { min: 0.2, max: 6, label: 'k' }, use: 'Sube y baja: un salto, una respiración.' },
  pulse: { label: 'pulso cúbico', formula: 'cubicPulse(0.5, w, x)', f: (x, k) => ease.cubicPulse(0.5, k, x), k: { min: 0.05, max: 0.5, label: 'ancho w' }, use: 'Una "campana" barata: resaltar una franja, un anillo.' },
}
const evalFn = (id: FnId, k: number, x: number) => FNS[id].f(x, k)

/** Error medio entre dos curvas, muestreado. */
export function curveError(a: { fn: FnId; k: number }, b: { fn: FnId; k: number }) {
  let e = 0
  const n = 64
  for (let i = 0; i <= n; i++) e += Math.abs(evalFn(a.fn, a.k, i / n) - evalFn(b.fn, b.k, i / n))
  return e / (n + 1)
}

function useLoop(active: boolean) {
  const [t, setT] = useState(0)
  useEffect(() => {
    if (!active) return
    let raf = 0
    const t0 = performance.now()
    const loop = (now: number) => {
      const c = ((now - t0) / 1000 / 1.8) % 1.4
      setT(Math.min(1, c))
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [active])
  return t
}

function Demo({ state: s, challenge }: DemoProps<S>) {
  const t = useLoop(s.play)
  const y = evalFn(s.fn, s.k, t)
  const ghost = challenge?.target as { fn: FnId; k: number } | undefined
  const EX = 1.55 // columna del "ascensor"
  return (
    <Plot2D view={{ x: [-0.2, 2.2], y: [-0.3, 1.3] }} width={720} height={480} grid={0.25} axes={false} ariaLabel="Funciones de forma">
      <Polygon points={[[0, 0], [1, 0], [1, 1], [0, 1]]} stroke="#d4d4d8" width={1.25} />
      {[0, 0.5, 1].map((v) => (
        <g key={v}>
          <Text at={[v, 0]} dy={18} anchor="middle" color={C.muted} size={11}>{v}</Text>
          <Text at={[0, v]} dx={-8} dy={4} anchor="end" color={C.muted} size={11}>{v}</Text>
        </g>
      ))}
      <Text at={[0.5, 0]} dy={38} anchor="middle" color={C.muted} size={11} mono={false}>x (tiempo / progreso)</Text>
      {s.linear && <FunctionPlot f={(x) => x} x0={0} x1={1} color={C.muted} width={1.5} dashed />}
      {ghost && <FunctionPlot f={(x) => evalFn(ghost.fn, ghost.k, x)} x0={0} x1={1} color={C.d} width={9} opacity={0.28} n={160} />}
      <FunctionPlot f={(x) => evalFn(s.fn, s.k, x)} x0={0} x1={1} color={C.b} width={2.75} n={240} />
      {s.play && (
        <>
          <Segment a={[t, 0]} b={[t, y]} color={C.muted} dashed width={1} />
          <Segment a={[t, y]} b={[EX, y]} color={C.muted} dashed width={1} />
          <Dot at={[t, y]} color={C.b} r={5} />
        </>
      )}
      <Segment a={[EX, 0]} b={[EX, 1]} color={C.faint} width={8} />
      <Dot at={[EX, s.play ? y : 0.5]} color={C.a} r={13} />
      {s.linear && s.play && <Dot at={[EX + 0.28, t]} color={C.muted} r={9} hollow />}
      <Text at={[EX, 1]} dy={-16} anchor="middle" color={C.muted} size={11} mono={false}>así se siente</Text>
      {s.linear && <Text at={[EX + 0.28, 1]} dy={-16} anchor="middle" color={C.muted} size={11} mono={false}>lineal</Text>}
    </Plot2D>
  )
}

function Panel({ state: s, set }: DemoProps<S>) {
  const def = FNS[s.fn]
  return (
    <div className="space-y-4">
      <PanelSection title="Función">
        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(FNS) as FnId[]).map((id) => (
            <button key={id} type="button" onClick={() => set({ fn: id })} className={`rounded-full px-2.5 py-1 text-[12.5px] font-medium ring-1 transition-colors ${s.fn === id ? 'bg-zinc-900 text-white ring-zinc-900' : 'bg-white text-zinc-600 ring-zinc-200 hover:ring-zinc-300'}`}>
              {FNS[id].label}
            </button>
          ))}
        </div>
        <Eq className="pt-1">{def.formula}</Eq>
        <p className="text-[12.5px] leading-snug text-zinc-600">{def.use}</p>
      </PanelSection>
      {def.k && (
        <PanelSection title="Parámetro">
          <Slider label={def.k.label} value={s.k} min={def.k.min} max={def.k.max} step={0.01} color={C.b} onChange={(k) => set({ k })} />
        </PanelSection>
      )}
      <PanelSection title="Valores">
        <Big c={C.b}>f(0.25) = {fmt(evalFn(s.fn, s.k, 0.25))}</Big>
        <Eq className="text-zinc-500">
          f(0) = {fmt(evalFn(s.fn, s.k, 0))} · f(0.5) = {fmt(evalFn(s.fn, s.k, 0.5))} · f(1) = {fmt(evalFn(s.fn, s.k, 1))}
        </Eq>
      </PanelSection>
      <PanelSection title="Animación">
        <Segmented value={s.play ? 'on' : 'off'} onChange={(v) => set({ play: v === 'on' })} options={[{ value: 'on', label: 'Animar' }, { value: 'off', label: 'Quieta' }]} size="sm" />
      </PanelSection>
    </div>
  )
}

const curveOpt = (f: (x: number) => number) => {
  const pts = Array.from({ length: 41 }, (_, i) => `${(i / 40) * 4 - 2},${f(i / 40) * 4 - 2}`).join(' ')
  return (
    <Mini view={2.4}>
      <polyline points={pts} fill="none" stroke={C.b} strokeWidth={0.14} strokeLinecap="round" />
    </Mini>
  )
}

const matchChallenge = (id: string, goalText: string, target: { fn: FnId; k: number }, setup: Partial<S>, hints: string[]) => ({
  id,
  goal: <>{goalText}</>,
  setup: { play: true, linear: false, ...setup },
  target,
  score: (s: S) => 1 - Math.min(1, curveError(s, target) * 6),
  solved: (s: S) => curveError(s, target) < 0.012,
  readout: (s: S) => <>error medio = {fmt(curveError(s, target), 3)}</>,
  hints,
  solution: { fn: target.fn, k: target.k },
})

export default defineLesson<S>({
  id: 'm01.09',
  module: 'm01',
  slug: 'funciones-no-lineales',
  number: '01.09',
  title: 'Funciones lineales y no lineales',
  intro: (
    <>
      Una función toma un progreso x entre 0 y 1 y lo <b>deforma</b>. Lo lineal se ve mecánico; una curva le da peso, inercia o un golpe. Son los easings de tus animaciones y las "shaping functions" de los shaders.
    </>
  ),
  initial,
  Demo,
  Panel,
  steps: [
    { caption: <>Lineal: el punto rojo sube a <b>velocidad constante</b>. Correcto, pero se siente robótico.</>, state: { ...initial, fn: 'linear' }, duration: 4.5 },
    { caption: <><b>ease in</b> (x²): arranca lento y acelera. Comparalo con la referencia lineal punteada.</>, state: { fn: 'easeIn', linear: true }, duration: 5 },
    { caption: <><b>ease out</b>: arranca rápido y frena al llegar. Es lo que se siente "natural" en UI.</>, state: { fn: 'easeOut' }, duration: 5 },
    { caption: <><b>smoothstep</b>: pendiente 0 en las dos puntas. Sin arranques ni frenadas bruscas.</>, state: { fn: 'smoothstep' }, duration: 5 },
    { caption: <>Con un parámetro, una sola función cubre muchas formas. <b>Potencia</b>: k = 3 arranca muy lento…</>, state: { fn: 'power', k: 3 }, duration: 4.5 },
    { caption: <>…y k = 0.3 arranca muy rápido.</>, state: { k: 0.3 }, duration: 4.5, tween: 2.5 },
    { caption: <>No todas van de 0 a 1. Un <b>impulso</b> sube de golpe y se apaga: ideal para un flash.</>, state: { fn: 'impulse', k: 8, linear: false }, duration: 5.5 },
    { caption: <>En un shader, x suele ser una distancia o una coordenada, no el tiempo: la misma curva da forma a un brillo, un borde o una onda.</>, state: { fn: 'pulse', k: 0.2 }, duration: 6 },
  ],
  comparisons: [{ id: 'lin', label: 'Referencia', options: [{ label: 'Sin referencia', state: { linear: false } }, { label: 'Comparar con lineal', state: { linear: true } }] }],
  challenges: [
    matchChallenge('smooth', 'Reproducí la curva naranja: elegí la función que coincide.', { fn: 'smoothstep', k: 2 }, { fn: 'linear' }, ['Tiene pendiente 0 en las dos puntas.', 'Es la función más usada para bordes suaves en shaders.']),
    matchChallenge('pow', 'Reproducí la curva naranja eligiendo la función y su parámetro k.', { fn: 'power', k: 3 }, { fn: 'linear', k: 1 }, ['Arranca muy plana y termina empinada: es de la familia "ease in".', 'Probá la potencia y movés k hasta que se tapen.', 'k es un número entero.']),
    matchChallenge('impulse', 'Reproducí el destello: un impulso con el pico en x = 0.125.', { fn: 'impulse', k: 8 }, { fn: 'impulse', k: 3 }, ['El impulso tiene su máximo en x = 1/k.', '1/k = 0.125 → k = ?']),
  ],
  questions: [
    {
      id: 'ui',
      prompt: '¿Qué curva usarías para un panel que entra rápido y frena suave al llegar?',
      visual: true,
      step: 2,
      options: [
        { id: 'out', label: curveOpt(ease.easeOutQuad), correct: true, why: 'Ease out: pendiente alta al principio, plana al final.' },
        { id: 'in', label: curveOpt(ease.easeInQuad), why: 'Ease in arranca lento y llega a toda velocidad: el panel "choca".' },
        { id: 'lin', label: curveOpt((x) => x), why: 'Lineal: arranca y para de golpe.' },
        { id: 'imp', label: curveOpt((x) => ease.expImpulse(x, 6)), why: 'Un impulso sube y vuelve a 0: el panel se iría.' },
      ],
    },
    {
      id: 'ss',
      prompt: '¿Cuánto vale smoothstep(0, 1, 0.5)?',
      step: 3,
      options: [
        { id: '0.5', label: '0.5', correct: true, why: '0.25 · (3 − 1) = 0.5. Es simétrica alrededor del centro.' },
        { id: '0.25', label: '0.25', why: 'Eso es x² (ease in) en 0.5.' },
        { id: '0.75', label: '0.75', why: 'Eso es ease out en 0.5.' },
        { id: '1', label: '1', why: 'Llega a 1 recién en x = 1.' },
      ],
    },
    {
      id: 'why',
      prompt: '¿Qué tiene de especial smoothstep en las puntas?',
      step: 3,
      options: [
        { id: 'slope', label: 'Su pendiente es 0: no hay arranque ni frenada brusca', correct: true, why: 'Por eso las transiciones con smoothstep no tienen "saltos" de velocidad.' },
        { id: 'zero', label: 'Vale 0 en las dos puntas', why: 'Vale 0 en x = 0 y 1 en x = 1.' },
        { id: 'lin', label: 'Ahí es igual a la lineal', why: 'Coinciden en los valores 0 y 1, pero no en la pendiente.' },
      ],
    },
  ],
  video: { title: 'Fast and Funky 1D Nonlinear Transformations', source: 'Squirrel Eiserloh · GDC Math for Game Programmers', url: 'https://www.youtube.com/watch?v=mr5xkf6zSzk', youtubeId: 'mr5xkf6zSzk' },
  links: [
    { label: 'Inigo Quilez — Remapping functions', url: 'https://iquilezles.org/articles/functions/' },
    { label: 'The Book of Shaders — Shaping functions (cap. 5)', url: 'https://thebookofshaders.com/05/' },
  ],
})
