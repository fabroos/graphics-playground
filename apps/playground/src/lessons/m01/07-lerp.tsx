'use client'
import { useEffect, useRef, useState } from 'react'
import { damp, lerp, vec2 } from '@pg/math'
import { Dot, Handle, Plot2D, Segment, TargetRing, Text } from '@/components/viz/plot2d'
import { Big, Eq, PanelSection, Slider, V } from '@/components/viz/controls'
import { C, fmt, fp } from '@/components/viz/colors'
import { defineLesson, type DemoProps } from '../types'

type S = { A: number[]; B: number[]; t: number; color: boolean; chase: 'off' | 'naive' | 'damp'; lambda: number }
const initial: S = { A: [-3, 1.6], B: [3, 2.4], t: 0.3, color: false, chase: 'off', lambda: 6 }

const lerpP = (s: S) => vec2.lerp([0, 0], s.A, s.B, s.t)
const CA = [229, 72, 77], CB = [62, 99, 221]
const lerpColor = (t: number) => CA.map((c, i) => Math.round(Math.max(0, Math.min(255, lerp(c, CB[i], t)))))

/** Dos seguidores persiguen al mismo objetivo: uno corre a 20 fps y otro a 144 fps. */
function Chase({ mode, lambda }: { mode: 'naive' | 'damp'; lambda: number }) {
  const [, force] = useState(0)
  const sim = useRef({ t: 0, target: 3.2, slow: { x: -3.2, acc: 0 }, fast: { x: -3.2, acc: 0 } })
  useEffect(() => {
    let raf = 0
    let last = performance.now()
    const s = sim.current
    s.slow.x = s.fast.x = -3.2
    s.t = 0
    const step = (f: { x: number; acc: number }, dt: number) => {
      // naive: el mismo factor por frame, sin mirar dt (el bug clásico)
      f.x = mode === 'naive' ? lerp(f.x, s.target, 0.1) : damp(f.x, s.target, lambda, dt)
    }
    const loop = (now: number) => {
      const real = Math.min(0.1, (now - last) / 1000)
      last = now
      s.t += real
      s.target = Math.floor(s.t / 1.8) % 2 === 0 ? 3.2 : -3.2
      for (const [f, hz] of [[s.slow, 20], [s.fast, 144]] as const) {
        f.acc += real
        while (f.acc >= 1 / hz) {
          f.acc -= 1 / hz
          step(f, 1 / hz)
        }
      }
      force((n) => n + 1)
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [mode, lambda])
  const s = sim.current
  return (
    <>
      <Segment a={[-3.6, -1.1]} b={[3.6, -1.1]} color={C.faint} width={1} />
      <Segment a={[-3.6, -2.2]} b={[3.6, -2.2]} color={C.faint} width={1} />
      <Dot at={[s.target, -1.1]} color={C.muted} r={9} hollow />
      <Dot at={[s.target, -2.2]} color={C.muted} r={9} hollow />
      <Dot at={[s.slow.x, -1.1]} color={C.d} r={7} />
      <Dot at={[s.fast.x, -2.2]} color={C.e} r={7} />
      <Text at={[-4.3, -1.1]} dy={4} color={C.d}>20 fps</Text>
      <Text at={[-4.3, -2.2]} dy={4} color={C.e}>144 fps</Text>
      <Text at={[0, -0.6]} anchor="middle" color={C.ink} weight={600}>{mode === 'naive' ? 'x = lerp(x, objetivo, 0.1) cada frame' : 'x = damp(x, objetivo, λ, dt)'}</Text>
    </>
  )
}

function Demo({ state: s, set, challenge }: DemoProps<S>) {
  const P = lerpP(s)
  const target = challenge?.target?.point as number[] | undefined
  const [r, g, b] = lerpColor(s.t)
  const yOff = (p: number[]) => [p[0], p[1] - (s.chase === 'off' ? 1.4 : 0)]
  const A = yOff(s.A), B = yOff(s.B), PP = yOff(P)
  return (
    <Plot2D view={{ x: [-4.5, 4.5], y: [-3, 3] }} width={720} height={480} axes={false} grid={0.5} ariaLabel="Interpolación lineal">
      <Segment a={vec2.lerp([0, 0], A, B, -0.6)} b={vec2.lerp([0, 0], A, B, 1.6)} color={C.faint} width={1.25} dashed />
      <Segment a={A} b={B} color={C.ink} width={2} />
      {target && <TargetRing at={yOff(target)} r={0.22} />}
      {[0, 0.25, 0.5, 0.75, 1].map((k) => {
        const q = vec2.lerp([0, 0], A, B, k)
        return <Text key={k} at={q} dy={-12} anchor="middle" color={C.muted} size={10.5}>{k}</Text>
      })}
      <Dot at={PP} r={s.color ? 13 : 8} color={s.color ? `rgb(${r},${g},${b})` : C.r} />
      <Text at={PP} dy={30} anchor="middle" color={C.r} weight={600}>t = {fmt(s.t)}</Text>
      <Text at={A} dx={-14} dy={5} anchor="end" color={C.a} weight={700}>A</Text>
      <Text at={B} dx={14} dy={5} color={C.b} weight={700}>B</Text>
      <Handle at={A} color={C.a} snap={0.05} onChange={(p) => set({ A: [p[0], p[1] + (s.chase === 'off' ? 1.4 : 0)] })} />
      <Handle at={B} color={C.b} snap={0.05} onChange={(p) => set({ B: [p[0], p[1] + (s.chase === 'off' ? 1.4 : 0)] })} />
      {s.chase !== 'off' && <Chase mode={s.chase} lambda={s.lambda} />}
    </Plot2D>
  )
}

function Panel({ state: s, set }: DemoProps<S>) {
  const P = lerpP(s)
  const [r, g, b] = lerpColor(s.t)
  return (
    <div className="space-y-4">
      <PanelSection title="lerp(A, B, t) = A + (B − A)·t">
        <Big c={C.r}>({fmt(P[0])}, {fmt(P[1])})</Big>
        <Eq>
          x = {fp(s.A[0])} + ({fp(s.B[0])} − {fp(s.A[0])})·{fp(s.t)}
        </Eq>
        <Slider label="t" value={s.t} min={-0.5} max={1.5} step={0.01} color={C.r} onChange={(t) => set({ t })} hint={s.t < 0 || s.t > 1 ? 'Fuera de [0, 1]: extrapola, sigue de largo.' : undefined} />
      </PanelSection>
      {s.color && (
        <PanelSection title="Lerp de colores (canal por canal)">
          <div className="relative h-6 rounded-md" style={{ background: `linear-gradient(to right, rgb(${CA}), rgb(${CB}))` }}>
            <div className="absolute top-[-3px] h-[30px] w-1 -translate-x-1/2 rounded bg-zinc-900" style={{ left: `${Math.max(0, Math.min(1, s.t)) * 100}%` }} />
          </div>
          <Eq>
            rgb(<V c={C.a}>{r}</V>, {g}, <V c={C.b}>{b}</V>)
          </Eq>
        </PanelSection>
      )}
      {s.chase !== 'off' && (
        <PanelSection title="Suavizado en el loop">
          {s.chase === 'damp' && <Slider label="λ (qué tan rápido alcanza)" value={s.lambda} min={1} max={15} step={0.5} onChange={(lambda) => set({ lambda })} />}
          <p className="text-[12.5px] leading-snug text-zinc-600">
            {s.chase === 'naive' ? 'Con un factor fijo por frame, el de 144 fps llega mucho antes: tu animación depende de la pantalla.' : 'damp usa 1 − e^(−λ·dt): los dos llegan igual, sin importar los fps.'}
          </p>
        </PanelSection>
      )}
    </div>
  )
}

export default defineLesson<S>({
  id: 'm01.07',
  module: 'm01',
  slug: 'lerp',
  number: '01.07',
  title: 'Interpolación lineal (lerp)',
  intro: (
    <>
      <b>lerp(A, B, t)</b> recorre el camino recto de A a B: t = 0 es A, t = 1 es B, t = 0.5 es la mitad. Sirve para posiciones, colores, cámaras y cualquier cosa que quieras mezclar.
    </>
  ),
  initial,
  Demo,
  Panel,
  steps: [
    { caption: <>Dos puntos, A y B, y un número <b>t</b>.</>, state: { ...initial, t: 0 }, duration: 3 },
    { caption: <>A medida que t va de 0 a 1, el punto viaja de A a B en línea recta.</>, state: { t: 1 }, duration: 4.5, tween: 4.5 },
    { caption: <>La fórmula: <code>A + (B − A)·t</code>. Arrancás en A y avanzás una fracción t del camino.</>, state: { t: 0.5 }, duration: 5, tween: 1.5 },
    { caption: <>Con t fuera de [0, 1] el punto sigue de largo: eso es <b>extrapolar</b>.</>, state: { t: 1.45 }, duration: 4, tween: 2 },
    { caption: <>…también para atrás, con t negativo.</>, state: { t: -0.4 }, duration: 3.5, tween: 2 },
    { caption: <>Los colores son vectores (r, g, b): se interpolan igual, canal por canal.</>, state: { t: 0.5, color: true }, duration: 5 },
    { caption: <>En un loop de animación es común hacer <code>x = lerp(x, objetivo, 0.1)</code> cada frame. Mirá los dos seguidores: uno a 20 fps y otro a 144.</>, state: { color: false, chase: 'naive' }, duration: 7 },
    { caption: <>El de 144 fps llega mucho antes. <code>damp(x, objetivo, λ, dt)</code> usa el tiempo real y los dos se mueven igual.</>, state: { chase: 'damp' }, duration: 7 },
  ],
  comparisons: [
    { id: 'chase', label: 'Suavizado en el loop', options: [{ label: 'Apagado', state: { chase: 'off' } }, { label: 'lerp por frame', state: { chase: 'naive' }, note: 'Romperlo: el resultado depende de los fps.' }, { label: 'damp', state: { chase: 'damp' } }] },
    { id: 'color', label: 'Colores', options: [{ label: 'Solo posición', state: { color: false } }, { label: 'Mezclar color', state: { color: true } }] },
  ],
  challenges: [
    {
      id: 'marker',
      goal: <>Con el slider <b>t</b>, dejá el punto justo en el marcador.</>,
      setup: { t: 0, A: [-3, 1.6], B: [3, 2.4] },
      target: { point: [1.2, 2.16] },
      score: (s) => 1 - Math.min(1, Math.abs(s.t - 0.7) / 0.7),
      solved: (s) => vec2.distance(lerpP(s), [1.2, 2.16]) < 0.06,
      readout: (s) => <>t = {fmt(s.t)}</>,
      hints: ['El marcador está entre la marca 0.5 y la 0.75.', 'Está a 4.2 unidades de A en x, de un total de 6.'],
      solution: { t: 0.7 },
    },
    {
      id: 'behind',
      goal: <>Llegá al marcador que está <b>detrás de A</b> (pista: t no tiene por qué estar entre 0 y 1).</>,
      setup: { t: 0.5, A: [-1, 2], B: [2, 2.6] },
      target: { point: [-2.2, 1.76] },
      score: (s) => 1 - Math.min(1, vec2.distance(lerpP(s), [-2.2, 1.76]) / 3),
      solved: (s) => vec2.distance(lerpP(s), [-2.2, 1.76]) < 0.06 && vec2.distance(s.A, [-1, 2]) < 0.06,
      readout: (s) => <>t = {fmt(s.t)}</>,
      hints: ['Para ir hacia atrás de A, t tiene que ser negativo.', 'A → B mide 3 en x; el marcador está 1.2 antes de A.'],
      solution: { t: -0.4 },
    },
    {
      id: 'fps',
      goal: <>Elegí el modo de suavizado donde los seguidores de <b>20 y 144 fps</b> se mueven igual.</>,
      setup: { chase: 'naive' },
      score: (s) => (s.chase === 'damp' ? 1 : 0),
      solved: (s) => s.chase === 'damp',
      readout: (s) => <>modo: {s.chase}</>,
      hints: ['Usá las opciones de "Suavizado en el loop" del panel.', 'El que mira dt (el tiempo real de cada frame) es el que no depende de los fps.'],
      solution: { chase: 'damp' },
    },
  ],
  questions: [
    {
      id: 'half',
      prompt: '¿Cuánto vale lerp(10, 20, 0.25)?',
      step: 2,
      options: [
        { id: '12.5', label: '12.5', correct: true, why: '10 + (20 − 10)·0.25 = 12.5.' },
        { id: '15', label: '15', why: 'Eso es t = 0.5.' },
        { id: '5', label: '5', why: 'Olvidaste sumar A: lerp arranca en 10.' },
        { id: '17.5', label: '17.5', why: 'Eso es t = 0.75 (o arrancar desde B).' },
      ],
    },
    {
      id: 'extra',
      prompt: '¿Qué pasa con t = 2?',
      step: 3,
      options: [
        { id: 'past', label: 'El punto queda pasando B, a la misma distancia que A–B', correct: true, why: 'A + 2(B − A) = B + (B − A): extrapola.' },
        { id: 'clamp', label: 'Se queda en B', why: 'lerp no limita t: con t > 1 sigue de largo. Para frenarlo hay que recortar t a [0, 1] antes, con clamp (la próxima lección).' },
        { id: 'a', label: 'Vuelve a A', why: 'No es periódico: sigue en línea recta.' },
      ],
    },
    {
      id: 'damp',
      prompt: '¿Por qué x = lerp(x, objetivo, 0.1) por frame se ve distinto a 60 y a 144 Hz?',
      step: 6,
      options: [
        { id: 'frames', label: 'Porque a 144 Hz se aplica más veces por segundo', correct: true, why: 'El mismo factor 0.1, más frames por segundo: converge más rápido. damp corrige con dt.' },
        { id: 'prec', label: 'Por precisión de punto flotante', why: 'El punto flotante (cómo guarda la computadora los números con decimales) se equivoca en decimales lejanos; esta diferencia es enorme y sistemática.' },
        { id: 'lerp', label: 'Porque lerp está mal implementado', why: 'lerp está bien; el problema es usar un factor fijo por frame.' },
      ],
    },
  ],
  video: { title: 'Lerp smoothing is broken', source: 'Freya Holmér', url: 'https://www.youtube.com/watch?v=LSNQuFEDOyQ', youtubeId: 'LSNQuFEDOyQ' },
  links: [{ label: "Freya Holmér — The Simple Yet Powerful Math We Don't Talk About", url: 'https://www.youtube.com/watch?v=NzjF1pdlK7Y' }],
})
