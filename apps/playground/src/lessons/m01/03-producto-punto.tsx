'use client'
import { vec2 } from '@pg/math'
import { Arc, Arrow, Dot, Handle, InfiniteLine, Plot2D, Polygon, RightAngle, Segment, TargetRing, Text } from '@/components/viz/plot2d'
import { Big, DemoNote, Eq, PanelSection, V } from '@/components/viz/controls'
import { C, fmt, fmtDeg } from '@/components/viz/colors'
import { Mini, MiniArrow } from '@/components/viz/mini'
import { useState } from 'react'
import { defineLesson, type DemoProps } from '../types'

type S = {
  a: number[]
  b: number[]
  proj: boolean
  unit: boolean
  half: boolean
}

const initial: S = { a: [3, 1], b: [1, 2.5], proj: false, unit: false, half: false }

/** Si `unit`, la demo muestra (y calcula con) los vectores normalizados. */
const eff = (s: S) => (s.unit ? { a: vec2.normalize([0, 0], s.a), b: vec2.normalize([0, 0], s.b) } : { a: s.a, b: s.b })
const dotOf = (s: S) => {
  const { a, b } = eff(s)
  return vec2.dot(a, b)
}
const cosOf = (s: S) => {
  const la = vec2.length(s.a), lb = vec2.length(s.b)
  return la > 1e-6 && lb > 1e-6 ? vec2.dot(s.a, s.b) / (la * lb) : 0
}

function Demo({ state: s, set, challenge }: DemoProps<S>) {
  const { a, b } = eff(s)
  const P = vec2.project([0, 0], a, b)
  const d = vec2.dot(a, b)
  const angA = Math.atan2(a[1], a[0]), angB = Math.atan2(b[1], b[0])
  let sweep = angA - angB
  while (sweep > Math.PI) sweep -= 2 * Math.PI
  while (sweep < -Math.PI) sweep += 2 * Math.PI
  const bn = vec2.normalize([0, 0], b)
  const perp = [-bn[1], bn[0]]
  const big = 20
  const marker = challenge?.target?.shadow as number | undefined
  return (
    <Plot2D view={{ x: [-4.5, 4.5], y: [-3, 3] }} width={720} height={480} ariaLabel="Producto punto entre a y b">
      {s.half && (
        <>
          <Polygon points={[[perp[0] * big, perp[1] * big], [perp[0] * big + bn[0] * big, perp[1] * big + bn[1] * big], [-perp[0] * big + bn[0] * big, -perp[1] * big + bn[1] * big], [-perp[0] * big, -perp[1] * big]]} fill={C.r} stroke="none" opacity={0.07} />
          <InfiniteLine p={[0, 0]} d={perp} color={C.r} />
          <Text at={[bn[0] * 2.6 + perp[0] * 1.8, bn[1] * 2.6 + perp[1] * 1.8]} color={C.r} anchor="middle">a·b &gt; 0</Text>
          <Text at={[-bn[0] * 2.6 + perp[0] * 1.8, -bn[1] * 2.6 + perp[1] * 1.8]} color={C.muted} anchor="middle">a·b &lt; 0</Text>
        </>
      )}
      {(s.proj || marker !== undefined) && <InfiniteLine p={[0, 0]} d={b} color={C.faint} dashed={false} width={1} />}
      {s.unit && <Arc r={1} start={0} end={Math.PI * 2 - 1e-3} color={C.muted} width={1} />}
      <Arc r={0.6} start={angB} end={angB + sweep} color={C.ink} fill="rgba(24,24,27,0.05)" label={fmtDeg(Math.abs(sweep))} labelR={0.95} />
      {marker !== undefined && <TargetRing at={[bn[0] * marker, bn[1] * marker]} r={0.22} />}
      <Arrow to={b} color={C.b} label="b" />
      <Arrow to={a} color={C.a} label="a" />
      {s.proj && (
        <>
          <Segment a={a} b={P} color={C.muted} dashed width={1.5} />
          {vec2.length(P) > 0.2 && Math.abs(vec2.cross(a, b)) > 0.05 && <RightAngle at={P} u={[a[0] - P[0], a[1] - P[1]]} v={vec2.scale([0, 0], P, -1)} size={0.18} color={C.muted} />}
          <Arrow to={P} color={C.r} width={6} />
          <Text at={P} color={C.r} dx={8} dy={20}>sombra = {fmt(d / (vec2.length(b) || 1))}</Text>
        </>
      )}
      <Dot at={[0, 0]} r={3.5} />
      {!s.unit && (
        <>
          <Handle at={s.b} color={C.b} snap={0.05} onChange={(p) => set({ b: p })} />
          <Handle at={s.a} color={C.a} snap={0.05} onChange={(p) => set({ a: p })} />
        </>
      )}
      {s.unit && (
        <>
          {/* normalizados: arrastrar solo cambia la dirección, el largo guardado se conserva */}
          <Handle at={b} color={C.b} onChange={(p) => set({ b: Array.from(vec2.scale([0, 0], vec2.normalize([0, 0], p), vec2.length(s.b))) })} />
          <Handle at={a} color={C.a} onChange={(p) => set({ a: Array.from(vec2.scale([0, 0], vec2.normalize([0, 0], p), vec2.length(s.a))) })} />
        </>
      )}
    </Plot2D>
  )
}

function Panel({ state: s }: DemoProps<S>) {
  const { a, b } = eff(s)
  const d = vec2.dot(a, b)
  const c = cosOf(s)
  const verdict = Math.abs(c) < 0.03 ? 'perpendiculares' : c > 0 ? 'apuntan para el mismo lado' : 'apuntan para lados opuestos'
  return (
    <div className="space-y-4">
      <PanelSection title="Producto punto">
        <Big c={Math.abs(c) < 0.03 ? C.ink : d > 0 ? C.r : C.a}>a · b = {fmt(d)}</Big>
        <p className="text-[13px] text-zinc-600">a y b {verdict}.</p>
      </PanelSection>
      <PanelSection title="Componente a componente">
        <Eq>
          <V c={C.a}>{fmt(a[0])}</V>·<V c={C.b}>{fmt(b[0])}</V> + <V c={C.a}>{fmt(a[1])}</V>·<V c={C.b}>{fmt(b[1])}</V> = {fmt(d)}
        </Eq>
        <p className="text-[12.5px] leading-snug text-zinc-500">
          Un perpendicular a b gratis: (−by, bx) = ({fmt(-b[1])}, {fmt(b[0])}) es b girado 90°. Su punto con b da bx·(−by) + by·bx = 0 siempre.
        </p>
      </PanelSection>
      <PanelSection title="Geométrico">
        <Eq>
          |<V c={C.a}>a</V>| |<V c={C.b}>b</V>| cos θ = {fmt(vec2.length(a))} · {fmt(vec2.length(b))} · {fmt(c)}
        </Eq>
        <Eq className="text-zinc-500">θ = {fmtDeg(Math.acos(Math.max(-1, Math.min(1, c))))}</Eq>
        <p className="text-[12.5px] leading-snug text-zinc-500">
          cos θ es un número que depende solo del ángulo: vale 1 a 0°, 0 a 90° y −1 a 180° (positivo por debajo de 90°, negativo por encima). Lo vemos a fondo en la lección de trigonometría.
        </p>
      </PanelSection>
    </div>
  )
}

/* ---------- ¿Dónde se usa? ---------- */

const GUARD: [number, number] = [-2.4, -0.5]
const FOV_COS = 0.77 // cos 40°: 40° a cada lado de la mirada
const RANGE = 2.8
/** Cono de visión: el guardia te ve si f · d > 0.77 (d = dirección normalizada hacia vos) y estás en rango. */
function VisionCone() {
  const [f, setF] = useState<[number, number]>([0.94, 0.34])
  const [p, setP] = useState<[number, number]>([-0.3, 0.9])
  const to = [p[0] - GUARD[0], p[1] - GUARD[1]]
  const dist = vec2.length(to)
  const d = vec2.normalize([0, 0], to)
  const fd = vec2.dot(f, d)
  const seen = fd > FOV_COS && dist < RANGE
  const ang = Math.atan2(f[1], f[0]), half = Math.acos(FOV_COS)
  return (
    <div>
      <Plot2D view={{ x: [-4, 4], y: [-2, 2] }} width={560} height={280} axes={false} ticks={false} ariaLabel="Cono de visión de un guardia">
        {/* Polygon (y no Arc) porque redondea las coordenadas: así el SSR y el navegador coinciden */}
        <Polygon
          points={[GUARD, ...Array.from({ length: 25 }, (_, i) => { const t = ang - half + (2 * half * i) / 24; return [GUARD[0] + RANGE * Math.cos(t), GUARD[1] + RANGE * Math.sin(t)] })]}
          fill={seen ? 'rgba(229,72,77,0.16)' : 'rgba(161,161,170,0.12)'}
          stroke={seen ? C.a : C.muted}
          width={1}
        />
        <Segment a={GUARD} b={p} color={seen ? C.a : C.muted} dashed width={1.25} />
        <Arrow from={GUARD} to={[GUARD[0] + f[0], GUARD[1] + f[1]]} color={C.b} label="f" />
        <Dot at={GUARD} r={8} color={C.ink} />
        <Text at={GUARD} dy={24} anchor="middle" mono={false} color={C.muted}>guardia</Text>
        <Text at={p} dx={14} dy={-12} color={seen ? C.a : C.ink} weight={650}>
          f·d = {fmt(fd)} {seen ? '→ ¡te ve!' : fd > FOV_COS ? '→ lejos' : '→ no te ve'}
        </Text>
        <Handle at={[GUARD[0] + f[0], GUARD[1] + f[1]]} color={C.b} onChange={(q) => setF(vec2.normalize([0, 0], [q[0] - GUARD[0], q[1] - GUARD[1]]) as [number, number])} />
        <Handle at={p} color={C.r} snap={0.05} onChange={setP} />
      </Plot2D>
      <DemoNote>arrastrá al jugador (verde) y la mirada f · te ve si f·d &gt; 0.77 (cos 40°) y estás a menos de {RANGE}: un punto y una comparación</DemoNote>
    </div>
  )
}

const SEG = 36
const R0 = 1.3
const mixHex = (t: number) => {
  const a = [39, 39, 42], b = [245, 176, 65]
  return `rgb(${a.map((x, i) => Math.round(x + (b[i] - x) * t)).join(',')})`
}
/** Luz difusa (Lambert): cada cara del círculo se pinta con max(0, n·l). */
function Lambert() {
  const [light, setLight] = useState<[number, number]>([2.6, 1.3])
  const l = vec2.normalize([0, 0], light)
  const faces = Array.from({ length: SEG }, (_, i) => {
    const a0 = (i / SEG) * Math.PI * 2, a1 = ((i + 1) / SEG) * Math.PI * 2, am = (a0 + a1) / 2
    const n = [Math.cos(am), Math.sin(am)]
    return { pts: [[0, 0], [R0 * Math.cos(a0), R0 * Math.sin(a0)], [R0 * Math.cos(a1), R0 * Math.sin(a1)]], n, i: Math.max(0, vec2.dot(n, l)) }
  })
  const probe = faces[(Math.floor(((Math.atan2(l[1], l[0]) - 1.0) / (Math.PI * 2)) * SEG) + SEG * 2) % SEG]
  const pm = [probe.n[0] * R0, probe.n[1] * R0]
  return (
    <div>
      <Plot2D view={{ x: [-4, 4], y: [-2, 2] }} width={560} height={280} axes={false} ticks={false} ariaLabel="Iluminación difusa: cada cara se ilumina según n·l">
        {faces.map((f, k) => (
          <Polygon key={k} points={f.pts} fill={mixHex(f.i)} stroke={mixHex(f.i)} width={0.6} />
        ))}
        <Arrow from={pm} to={[pm[0] + probe.n[0] * 0.5, pm[1] + probe.n[1] * 0.5]} color={C.b} width={2.25} label={`n · l = ${fmt(vec2.dot(probe.n, l))}`} labelOffset={[8, -6]} />
        <Arrow from={[0, 0]} to={[l[0] * 1.2, l[1] * 1.2]} color={C.ink} width={1.5} dashed />
        <Dot at={light} r={11} color={C.d} />
        <Handle at={light} color={C.d} snap={0.05} onChange={(q) => setLight(vec2.length(q) > 0.3 ? q : light)} />
      </Plot2D>
      <DemoNote>arrastrá la luz · cada cara vale max(0, n·l): 1 de frente, 0 de costado, y lo de atrás queda en 0 (no negativo)</DemoNote>
    </div>
  )
}

const pair = (a: [number, number], b: [number, number]) => (
  <Mini view={3}>
    <MiniArrow to={b} color={C.b} />
    <MiniArrow to={a} color={C.a} />
  </Mini>
)

export default defineLesson<S>({
  id: 'm01.03',
  module: 'm01',
  slug: 'producto-punto',
  number: '01.03',
  title: 'Producto punto',
  intro: (
    <>
      Dos vectores entran, <b>un número</b> sale: cuánto apunta uno en la dirección del otro. Es la operación más usada en gráficos: decide la luz de cada píxel, si un enemigo te ve y de qué lado de un plano estás.
    </>
  ),
  initial,
  Demo,
  Panel,
  steps: [
    { caption: <>Dos vectores, <b>a</b> y <b>b</b>, salen del origen. El producto punto los reduce a un solo número.</>, state: { a: [3, 1], b: [1, 2.5], proj: false, unit: false, half: false }, duration: 4 },
    { caption: <>La receta: multiplicá componente a componente y sumá. <code>a·b = ax·bx + ay·by</code>. Mirá el panel.</>, state: {}, duration: 4.5 },
    { caption: <>Lo que significa: la <b>sombra</b> de a sobre la recta de b, multiplicada por el largo de b.</>, state: { proj: true }, duration: 5 },
    { caption: <>Si a gira hacia b, la sombra crece. Alineados, el punto es máximo: <code>|a|·|b|</code>.</>, state: { a: [1.3, 3.1] }, duration: 4.5, tween: 2 },
    { caption: <>A 90° la sombra desaparece: <b>a·b = 0</b>. Así se detecta que dos vectores son perpendiculares. Truco: (−by, bx) es b girado 90°, así que su punto con b siempre da 0.</>, state: { a: [2.6, -1.04] }, duration: 5, tween: 2 },
    { caption: <>Pasados los 90°, la sombra apunta al revés y el número se vuelve <b>negativo</b>.</>, state: { a: [-1.6, -2.2] }, duration: 4.5, tween: 2 },
    { caption: <>Con vectores <b>unitarios</b>, a·b es directamente cos θ: un "qué tan parecidos" entre −1 y 1.</>, state: { unit: true, a: [2.5, 1.5], b: [1, 2.5] }, duration: 5 },
    { caption: <>El signo parte el plano en dos: todo lo que queda del lado de b da positivo. Así un shader sabe si una cara mira a la luz.</>, state: { half: true, proj: false }, duration: 5.5 },
  ],
  comparisons: [
    { id: 'unit', label: 'Vectores', options: [{ label: 'Con su largo', state: { unit: false } }, { label: 'Normalizados', state: { unit: true }, note: 'Ahora a·b = cos θ: el largo ya no influye, solo el ángulo.' }] },
    { id: 'half', label: 'Ver el signo', options: [{ label: 'Oculto', state: { half: false } }, { label: 'Zona a·b > 0', state: { half: true }, note: 'La recta punteada es perpendicular a b: ahí a·b = 0.' }] },
    { id: 'proj', label: 'Proyección', options: [{ label: 'Oculta', state: { proj: false } }, { label: 'Mostrar sombra', state: { proj: true } }] },
  ],
  challenges: [
    {
      id: 'perpendicular',
      goal: <>Mové <b>a</b> hasta que <b>a · b = 0</b>.</>,
      setup: { a: [2.5, 0.2], b: [1, 2], proj: true },
      score: (s) => 1 - Math.min(1, Math.abs(cosOf(s))),
      solved: (s) => Math.abs(cosOf(s)) < 0.03 && vec2.length(s.a) > 0.5,
      readout: (s) => <>a · b = {fmt(dotOf(s))}</>,
      hints: ['El producto punto es cero cuando la sombra de a sobre b desaparece.', 'Buscá que a y b formen un ángulo recto (90°).', 'Probá con a = (−by, bx): es b rotado 90°.'],
      solution: { a: [-2, 1] },
    },
    {
      id: 'six',
      goal: <>Dejá b quieto y hacé que <b>a · b valga 6</b> (±0.15).</>,
      setup: { a: [0.5, 2], b: [2, 1], proj: true },
      score: (s) => 1 - Math.min(1, Math.abs(dotOf(s) - 6) / 6),
      solved: (s) => Math.abs(dotOf(s) - 6) <= 0.15 && vec2.equals(s.b, [2, 1], 0.06),
      readout: (s) => <>a · b = {fmt(dotOf(s))} (objetivo: 6.00)</>,
      hints: ['|b| ≈ 2.24. Necesitás que la sombra de a mida 6 / 2.24 ≈ 2.68.', 'Cualquier punto sobre una recta perpendicular a b sirve: todos tienen la misma sombra.'],
      solution: { a: [2.4, 1.2] },
    },
    {
      id: 'shadow',
      goal: <>Hacé que la sombra de a sobre b caiga justo en el <b>marcador naranja</b>.</>,
      setup: { a: [-1, 2], b: [3, 1], proj: true },
      target: { shadow: 2.2 },
      score: (s) => {
        const sh = vec2.dot(s.a, s.b) / (vec2.length(s.b) || 1)
        return 1 - Math.min(1, Math.abs(sh - 2.2) / 2.2)
      },
      solved: (s) => Math.abs(vec2.dot(s.a, s.b) / (vec2.length(s.b) || 1) - 2.2) < 0.08 && vec2.equals(s.b, [3, 1], 0.06),
      readout: (s) => <>sombra = a·b / |b| = {fmt(vec2.dot(s.a, s.b) / (vec2.length(s.b) || 1))}</>,
      hints: ['La sombra no depende de qué tan "arriba" esté a, solo de su componente a lo largo de b.', 'Arrastrá a en línea recta paralela a b hasta que la flecha verde termine en el marcador.'],
      solution: { a: [1.39, 2.8] },
    },
  ],
  questions: [
    {
      id: 'sign',
      prompt: 'Si a · b es negativo, ¿cómo es el ángulo entre a y b?',
      step: 5,
      options: [
        { id: 'lt', label: 'Menor que 90°', why: 'Con menos de 90° la sombra cae del lado de b y el producto es positivo.' },
        { id: 'eq', label: 'Exactamente 90°', why: 'A 90° la sombra mide cero, así que a · b = 0, no negativo.' },
        { id: 'gt', label: 'Mayor que 90°', correct: true, why: 'Exacto: la sombra apunta en contra de b, cos θ < 0.' },
        { id: 'len', label: 'Depende de los largos', why: 'Los largos escalan el número, pero nunca le cambian el signo: eso lo decide cos θ.' },
      ],
    },
    {
      id: 'which-zero',
      prompt: '¿En cuál de estos casos a · b = 0?',
      visual: true,
      step: 4,
      options: [
        { id: 'same', label: pair([2, 1], [1.2, 0.6]), why: 'Apuntan igual: el producto es máximo (positivo), no cero.' },
        { id: 'perp', label: pair([2, 1], [-0.8, 1.6]), correct: true, why: 'Forman 90°: la sombra de uno sobre el otro desaparece.' },
        { id: 'opp', label: pair([2, 1], [-1.6, -0.8]), why: 'Opuestos: a · b es lo más negativo posible.' },
        { id: 'acute', label: pair([2, 1], [0.5, 2]), why: 'Forman menos de 90°: hay sombra, a · b > 0.' },
      ],
    },
    {
      id: 'unit-one',
      prompt: 'a y b miden 1 y a · b = 1. ¿Cómo están ubicados?',
      step: 6,
      options: [
        { id: 'same', label: 'Apuntan exactamente igual', correct: true, why: 'Con unitarios a·b = cos θ, y cos θ = 1 solo si θ = 0°.' },
        { id: 'perp', label: 'Son perpendiculares', why: 'Perpendiculares darían 0.' },
        { id: 'opp', label: 'Apuntan en direcciones opuestas', why: 'Opuestos darían −1.' },
        { id: 'double', label: 'Uno es el doble del otro', why: 'Los dos miden 1 por enunciado; con unitarios solo importa el ángulo.' },
      ],
    },
    {
      id: 'live',
      prompt: 'En la demo, mové a hasta que el panel diga a · b = 0. ¿Qué ángulo marca el arco?',
      step: 4,
      options: [
        { id: '0', label: '0°', why: 'A 0° están alineados y el producto es máximo.' },
        { id: '45', label: '45°', why: 'A 45° cos θ ≈ 0.71: todavía hay sombra.' },
        { id: '90', label: '90°', correct: true, why: 'cos 90° = 0, así que a · b = 0 sin importar los largos.' },
        { id: '180', label: '180°', why: 'A 180° están opuestos: a · b = −|a||b|.' },
      ],
    },
  ],
  uses: [
    {
      tag: 'Juegos',
      title: 'Cono de visión en un juego de sigilo',
      body: <>¿El guardia te ve? Se normaliza la dirección hacia el jugador y se hace un punto con la mirada: si da más que cos 40° ≈ 0.77, estás dentro del cono. Sin ángulos ni arcos: una multiplicación y una suma.</>,
      code: 'const d = player.clone().sub(guard).normalize()\nconst seen = d.dot(forward) > Math.cos(fov / 2)',
      Demo: VisionCone,
    },
    {
      tag: 'Creative dev',
      title: 'Luz difusa en un shader',
      body: <>Cada píxel de una esfera iluminada se pinta con <code>max(dot(n, l), 0)</code>: de frente a la luz da 1, de costado 0. Es la base de casi todo material de three.js (Lambert, Phong, Standard).</>,
      code: 'float diffuse = max(dot(normalize(vNormal), lightDir), 0.0);\ncolor = baseColor * diffuse;',
      Demo: Lambert,
    },
    {
      tag: 'Creative dev',
      title: 'Borde brillante (fresnel)',
      body: <>En hero sections con esferas o blobs, el borde que brilla sale de <code>1 − dot(n, v)</code> con v la dirección a la cámara: en el centro la cara te mira (punto ≈ 1, brillo 0) y en el contorno queda de costado (punto ≈ 0, brillo 1).</>,
      code: 'float rim = 1.0 - max(dot(n, v), 0.0); // n, v normalizados\ncolor += rimColor * pow(rim, 3.0);',
    },
  ],
  video: { title: 'Dot products and duality', source: '3Blue1Brown · Essence of linear algebra', url: 'https://www.youtube.com/watch?v=LyGKycYT2v0', youtubeId: 'LyGKycYT2v0' },
  links: [
    { label: '3Blue1Brown — Dot products (lección escrita)', url: 'https://www.3blue1brown.com/lessons/dot-products' },
    { label: 'Scratchapixel — Math operations on points and vectors', url: 'https://www.scratchapixel.com/lessons/mathematics-physics-for-computer-graphics/geometry/math-operations-on-points-and-vectors.html' },
  ],
})
