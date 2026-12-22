'use client'
import { vec2 } from '@pg/math'
import { Arc, Arrow, Circle, Dot, Handle, Plot2D, Polygon, Polyline, Segment, TargetRing, Text } from '@/components/viz/plot2d'
import { Big, DemoNote, Eq, PanelSection, Slider, V } from '@/components/viz/controls'
import { C, fmt, fmtDeg } from '@/components/viz/colors'
import { useState } from 'react'
import { defineLesson, type DemoProps } from '../types'

type S = { p: number[]; t: number[]; facing: number; diff: boolean; dist: boolean; dir: boolean; angle: boolean; naive: boolean; turn: boolean }
const initial: S = { p: [-2, -1], t: [2, 1.5], facing: 0, diff: false, dist: false, dir: false, angle: false, naive: false, turn: false }

const rad = (d: number) => (d * Math.PI) / 180
const d = (s: S) => vec2.sub([0, 0], s.t, s.p)
/** atan(dy/dx): el error clásico, solo cubre −90°..90°. */
const naiveAngle = (v: number[]) => (Math.abs(v[0]) < 1e-9 ? Math.sign(v[1]) * (Math.PI / 2) : Math.atan(v[1] / v[0]))
const turnOf = (s: S) => vec2.signedAngle([Math.cos(rad(s.facing)), Math.sin(rad(s.facing))], d(s))

function Turret({ at, angle }: { at: number[]; angle: number }) {
  const c = Math.cos(angle), s = Math.sin(angle)
  const pts = [[0.5, 0], [-0.3, 0.3], [-0.15, 0], [-0.3, -0.3]].map(([x, y]) => [at[0] + x * c - y * s, at[1] + x * s + y * c])
  return <Polygon points={pts} fill={C.ink} stroke={C.ink} width={1} />
}

function Demo({ state: s, set, challenge }: DemoProps<S>) {
  const v = d(s)
  const len = vec2.length(v)
  const n = vec2.normalize([0, 0], v)
  const ang = Math.atan2(v[1], v[0])
  const ring = challenge?.target?.ring as number | undefined
  const facingDir = [Math.cos(rad(s.facing)), Math.sin(rad(s.facing))]
  const turn = turnOf(s)
  return (
    <Plot2D view={{ x: [-4.5, 4.5], y: [-3, 3] }} width={720} height={480} ariaLabel="Distancia, dirección y ángulo">
      {ring !== undefined && <Circle c={s.p} r={ring} color={C.d} dashed width={1.5} />}
      {challenge?.target?.deg !== undefined && <TargetRing at={[s.p[0] + Math.cos(rad(challenge.target.deg as number)) * 2.2, s.p[1] + Math.sin(rad(challenge.target.deg as number)) * 2.2]} r={0.25} />}
      {s.angle && (
        <>
          <Segment a={s.p} b={[s.p[0] + 1.6, s.p[1]]} color={C.muted} dashed width={1.25} />
          <Arc c={s.p} r={0.75} start={0} end={ang} color={C.d} fill="rgba(217,130,43,0.1)" label={`atan2 = ${fmtDeg(ang)}`} labelR={1.25} />
          {s.naive && <Arc c={s.p} r={1.25} start={0} end={naiveAngle(v)} color={C.e} width={2} label={`atan(y/x) = ${fmtDeg(naiveAngle(v))}`} labelR={1.75} />}
          {s.naive && <Arrow from={s.p} to={[s.p[0] + Math.cos(naiveAngle(v)) * 1.6, s.p[1] + Math.sin(naiveAngle(v)) * 1.6]} color={C.e} dashed width={2} />}
        </>
      )}
      {s.turn && (
        <>
          <Arrow from={s.p} to={vec2.scaleAndAdd([0, 0], s.p, facingDir, 1.3)} color={C.muted} width={2} />
          <Arc c={s.p} r={0.95} start={rad(s.facing)} end={rad(s.facing) + turn} color={turn > 0 ? C.r : C.a} width={2.5} label={`${turn > 0 ? 'izq' : 'der'} ${fmtDeg(Math.abs(turn))}`} labelR={1.45} />
        </>
      )}
      {s.diff && <Arrow from={s.p} to={s.t} color={C.b} label={s.dist ? `|t − p| = ${fmt(len)}` : 't − p'} labelOffset={[-40, -16]} opacity={s.dir ? 0.35 : 1} />}
      {s.dir && <Arrow from={s.p} to={vec2.add([0, 0], s.p, n)} color={C.r} width={4} label="dirección" labelOffset={[6, 18]} />}
      <Turret at={s.p} angle={s.turn ? rad(s.facing) : ang} />
      <Dot at={s.t} color={C.a} r={6} />
      <Text at={s.t} dx={12} dy={20} color={C.a}>objetivo t</Text>
      <Text at={s.p} dx={-12} dy={26} anchor="end">torreta p</Text>
      <Handle at={s.p} color={C.ink} snap={0.05} onChange={(p) => set({ p })} />
      <Handle at={s.t} color={C.a} snap={0.05} onChange={(t) => set({ t })} />
    </Plot2D>
  )
}

/* ---------- ¿Dónde se usa? ---------- */

const r2 = (v: number) => Math.round(v * 100) / 100
const EYES: [number, number][] = [[230, 120], [330, 120]]
/** Ojos que siguen al cursor: atan2 da el ángulo, la distancia (con tope) cuánto se corre la pupila. */
function Eyes() {
  const W = 560, H = 240
  const [m, setM] = useState<[number, number]>([470, 50])
  const look = EYES.map(([x, y]) => {
    const dx = m[0] - x, dy = m[1] - y
    const ang = Math.atan2(dy, dx), dist = Math.min(Math.hypot(dx, dy), 20)
    return { x, y, ang, px: r2(x + Math.cos(ang) * dist), py: r2(y + Math.sin(ang) * dist) }
  })
  return (
    <div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="block w-full touch-none select-none"
        role="img"
        aria-label="Dos ojos que miran hacia el cursor"
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          setM([((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H])
        }}
      >
        <rect width={W} height={H} fill="#fff" />
        {look.map((e) => (
          <g key={e.x}>
            <line x1={e.x} y1={e.y} x2={r2(m[0])} y2={r2(m[1])} stroke={C.faint} strokeDasharray="4 4" />
            <circle cx={e.x} cy={e.y} r={40} fill="#fff" stroke={C.ink} strokeWidth={2.5} />
            <circle cx={e.px} cy={e.py} r={14} fill={C.ink} />
            <circle cx={r2(e.px + 4)} cy={r2(e.py - 4)} r={3.5} fill="#fff" />
          </g>
        ))}
        <circle cx={r2(m[0])} cy={r2(m[1])} r={5} fill={C.a} />
        {/* en pantalla y crece hacia abajo: se invierte el signo para mostrar el ángulo "matemático" */}
        <text x={14} y={H - 16} fontSize={12.5} className="font-mono" fill={C.d}>
          atan2 (ojo izquierdo) = {fmtDeg(-look[0].ang)} · pupila corrida min(distancia, 20) px
        </text>
      </svg>
      <DemoNote>mové el cursor · cada ojo calcula atan2(dy, dx) hacia el cursor y corre la pupila en esa dirección, con un tope</DemoNote>
    </div>
  )
}

const MISSILE: [number, number] = [-2.2, -1.3]
const HEAD0 = (150 * Math.PI) / 180
/** Misil teledirigido: cada paso gira hacia el objetivo como mucho `max` grados (ángulo con signo, recortado). */
function Homing() {
  const [goal, setGoal] = useState<[number, number]>([2.4, 0.9])
  const [max, setMax] = useState(4)
  const path: number[][] = [MISSILE]
  let pos = [...MISSILE], head = HEAD0, hit = -1
  for (let i = 1; i <= 160; i++) {
    const turn = vec2.signedAngle([Math.cos(head), Math.sin(head)], vec2.sub([0, 0], goal, pos))
    head += Math.max(-rad(max), Math.min(rad(max), turn))
    pos = [pos[0] + Math.cos(head) * 0.07, pos[1] + Math.sin(head) * 0.07]
    path.push(pos)
    if (vec2.distance(pos, goal) < 0.12) {
      hit = i
      break
    }
  }
  return (
    <div>
      <Plot2D view={{ x: [-4, 4], y: [-2, 2] }} width={560} height={280} axes={false} ticks={false} ariaLabel="Un misil que gira hacia el objetivo con un giro máximo por paso">
        <Polyline points={path} color={hit > 0 ? C.r : C.a} width={2} />
        <Arrow from={MISSILE} to={[MISSILE[0] + Math.cos(HEAD0) * 0.6, MISSILE[1] + Math.sin(HEAD0) * 0.6]} color={C.ink} width={3} />
        <Dot at={MISSILE} r={6} color={C.ink} />
        <Text at={MISSILE} dx={10} dy={20} mono={false} color={C.muted}>misil</Text>
        <Dot at={goal} r={7} color={C.a} />
        <Text at={goal} dx={12} dy={-10} color={C.a} mono={false}>objetivo</Text>
        <Text at={[-3.85, 1.65]} size={13} weight={650} color={hit > 0 ? C.r : C.a}>
          {hit > 0 ? `llega en ${hit} pasos` : 'no llega en 160 pasos: gira poco y da vueltas'}
        </Text>
        <Handle at={goal} color={C.a} snap={0.05} onChange={setGoal} />
      </Plot2D>
      <div className="px-4 pt-2">
        <Slider label="giro máximo por paso" value={max} min={1} max={15} step={0.5} format={(v) => `${v.toFixed(1)}°`} onChange={setMax} />
      </div>
      <DemoNote>arrastrá el objetivo y bajá el giro máximo · en cada paso: ángulo con signo hacia el objetivo, recortado a ±máximo</DemoNote>
    </div>
  )
}

function Panel({ state: s, set }: DemoProps<S>) {
  const v = d(s)
  const len = vec2.length(v)
  const n = vec2.normalize([0, 0], v)
  return (
    <div className="space-y-4">
      <PanelSection title="Distancia">
        <Big c={C.b}>{fmt(len)}</Big>
        <Eq>
          <V c={C.b}>t − p</V> = ({fmt(v[0])}, {fmt(v[1])})
        </Eq>
      </PanelSection>
      <PanelSection title="Dirección y ángulo">
        <Eq>
          <V c={C.r}>dir</V> = (t − p) / |t − p| = ({fmt(n[0])}, {fmt(n[1])})
        </Eq>
        <Eq>
          <V c={C.d}>atan2</V>({fmt(v[1])}, {fmt(v[0])}) = {fmtDeg(Math.atan2(v[1], v[0]), 1)}
        </Eq>
        <p className="text-[12.5px] leading-snug text-zinc-500">atan2(y, x) devuelve el ángulo de la flecha (x, y) medido desde +x, entre −180° y 180°. Recibe y y x por separado, así que ve sus signos.</p>
        {s.naive && (
          <>
            <Eq>
              <V c={C.e}>atan</V>({fmt(v[1])} / {fmt(v[0])}) = {fmtDeg(naiveAngle(v), 1)}
            </Eq>
            <p className="text-[12.5px] leading-snug text-zinc-500">
              atan solo ve el cociente y/x: (2, 2) y (−2, −2) dan los dos 1, y atan(1) = 45°. Por eso solo devuelve ángulos entre −90° y 90° (la mitad derecha).
            </p>
          </>
        )}
      </PanelSection>
      {s.turn && (
        <PanelSection title="Girar hacia el objetivo">
          <Slider label="hacia dónde mira la torreta" value={s.facing} min={-180} max={180} step={1} format={(x) => `${x.toFixed(0)}°`} onChange={(facing) => set({ facing })} />
          <Eq>
            ángulo con signo = {fmtDeg(turnOf(s), 1)} {turnOf(s) > 0 ? '(izquierda)' : '(derecha)'}
          </Eq>
        </PanelSection>
      )}
    </div>
  )
}

export default defineLesson<S>({
  id: 'm01.05',
  module: 'm01',
  slug: 'distancia-direccion-angulos',
  number: '01.05',
  title: 'Distancia, dirección y ángulos',
  intro: (
    <>
      ¿Qué tan lejos está? ¿Hacia dónde queda? ¿Cuánto tengo que girar? Las tres preguntas salen de <b>una resta</b>: destino menos origen.
    </>
  ),
  initial,
  Demo,
  Panel,
  steps: [
    { caption: <>Una torreta en <b>p</b> y un objetivo en <b>t</b>. Queremos apuntarle.</>, state: { ...initial }, duration: 3.5 },
    { caption: <>Todo empieza con <code>t − p</code>: la flecha que va <b>de p a t</b> (destino menos origen).</>, state: { diff: true }, duration: 4.5 },
    { caption: <>La <b>distancia</b> es el largo de esa flecha.</>, state: { dist: true }, duration: 4 },
    { caption: <>La <b>dirección</b> es esa flecha normalizada: hacia dónde, sin importar cuán lejos.</>, state: { dir: true }, duration: 4.5 },
    { caption: <>El <b>ángulo</b> sale de <code>atan2(y, x)</code>, medido desde el eje +x.</>, state: { angle: true }, duration: 4.5 },
    { caption: <>¿Por qué atan2 y no <code>atan(y/x)</code>? Mirá qué pasa cuando el objetivo pasa a la izquierda…</>, state: { naive: true, t: [-3.8, 1.2], p: [0, -1] }, duration: 6, tween: 3 },
    { caption: <>atan(y/x) no distingue (−x, −y) de (x, y): apunta 180° mal. atan2 mira los signos de ambos.</>, state: { t: [-3.5, -2.5] }, duration: 5, tween: 2 },
    { caption: <>Si la torreta ya mira hacia algún lado, el <b>ángulo con signo</b> dice cuánto girar y para qué lado: positivo es a la izquierda (antihorario), negativo a la derecha.</>, state: { naive: false, angle: false, dir: false, turn: true, facing: 30, t: [2.5, 2], p: [-1.5, -1] }, duration: 6 },
  ],
  comparisons: [
    { id: 'atan', label: 'Cálculo del ángulo', options: [{ label: 'atan2(y, x)', state: { naive: false, angle: true } }, { label: 'Romperlo: atan(y/x)', state: { naive: true, angle: true }, note: 'Llevá el objetivo a la izquierda de la torreta para ver el error.' }] },
    { id: 'turn', label: 'Giro relativo', options: [{ label: 'Oculto', state: { turn: false } }, { label: 'Ángulo con signo', state: { turn: true } }] },
  ],
  challenges: [
    {
      id: 'dist3',
      goal: <>Poné el objetivo a <b>distancia 3</b> de la torreta (±0.03).</>,
      setup: { diff: true, dist: true },
      target: { ring: 3 },
      score: (s) => 1 - Math.min(1, Math.abs(vec2.distance(s.p, s.t) - 3) / 3),
      solved: (s) => Math.abs(vec2.distance(s.p, s.t) - 3) <= 0.03,
      readout: (s) => <>|t − p| = {fmt(vec2.distance(s.p, s.t), 3)}</>,
      hints: ['Todos los puntos a distancia 3 de p forman el círculo punteado.', 'Probá t = p + (3, 0).'],
      solution: { t: [1, -1] },
    },
    {
      id: 'deg135',
      goal: <>Ubicá el objetivo para que <b>atan2</b> dé <b>135°</b> (±1°).</>,
      setup: { angle: true, diff: true, p: [0, -1], t: [2, 0] },
      target: { deg: 135 },
      score: (s) => {
        const a = Math.atan2(d(s)[1], d(s)[0])
        return 1 - Math.min(1, Math.abs(a - rad(135)) / Math.PI)
      },
      solved: (s) => Math.abs(Math.atan2(d(s)[1], d(s)[0]) - rad(135)) <= rad(1) && vec2.distance(s.p, s.t) > 0.3,
      readout: (s) => <>atan2 = {fmtDeg(Math.atan2(d(s)[1], d(s)[0]), 1)}</>,
      hints: ['135° es arriba a la izquierda: −x, +y.', 'Cualquier t con t − p = (−k, k) sirve.'],
      solution: { t: [-1.6, 0.6] },
    },
    {
      id: 'turn-right',
      goal: <>La torreta mira a 30°. Mové el objetivo para que tenga que girar <b>90° a la derecha</b> (±2°).</>,
      setup: { turn: true, facing: 30, p: [-0.5, 0], t: [2, 2] },
      score: (s) => 1 - Math.min(1, Math.abs(turnOf(s) + Math.PI / 2) / Math.PI),
      solved: (s) => Math.abs(turnOf(s) + Math.PI / 2) <= rad(2) && Math.abs(s.facing - 30) < 0.5,
      readout: (s) => <>giro = {fmtDeg(turnOf(s), 1)}</>,
      hints: ['Girar a la derecha es un ángulo con signo negativo.', '30° − 90° = −60°: el objetivo tiene que quedar en esa dirección desde p.'],
      solution: { t: [0.5, -1.7320508] },
    },
  ],
  questions: [
    {
      id: 'order',
      prompt: '¿Qué vector va desde la torreta p hasta el objetivo t?',
      step: 1,
      options: [
        { id: 'tp', label: 't − p', correct: true, why: 'Destino menos origen.' },
        { id: 'pt', label: 'p − t', why: 'Ese va del objetivo a la torreta: apunta al revés.' },
        { id: 'sum', label: 'p + t', why: 'La suma no tiene sentido geométrico acá.' },
        { id: 'n', label: 'normalize(t)', why: 'Eso ignora dónde está la torreta.' },
      ],
    },
    {
      id: 'atan',
      prompt: 'El objetivo está en (−2, −2) respecto de la torreta. ¿Qué devuelve atan(y/x)?',
      step: 6,
      options: [
        { id: '45', label: '45°: apunta justo al revés', correct: true, why: '−2/−2 = 1 y atan(1) = 45°. El ángulo real es −135°: por eso se usa atan2.' },
        { id: '-135', label: '−135°, el ángulo correcto', why: 'Eso devuelve atan2(−2, −2). atan solo ve el cociente, que es 1.' },
        { id: 'nan', label: 'NaN', why: 'No divide por cero: x = −2.' },
      ],
    },
    {
      id: 'dirlen',
      prompt: '¿Cuánto mide siempre el vector dirección?',
      step: 3,
      options: [
        { id: '1', label: '1', correct: true, why: 'Es t − p normalizado.' },
        { id: 'd', label: 'Lo mismo que la distancia', why: 'Esa es t − p sin normalizar.' },
        { id: '0', label: '0', why: 'Solo si p = t, y en ese caso no hay dirección.' },
      ],
    },
  ],
  uses: [
    {
      tag: 'Creative dev',
      title: 'Ojos (o un ícono) que siguen al cursor',
      body: <>Un personaje en un hero, una flecha que apunta al mouse, un cursor custom que rota según hacia dónde vas: todo es <code>atan2(dy, dx)</code> sobre la resta cursor − centro. La distancia decide cuánto se corre, con un tope.</>,
      code: 'const a = Math.atan2(e.clientY - cy, e.clientX - cx)\nicon.style.transform = `rotate(${a}rad)`',
      Demo: Eyes,
    },
    {
      tag: 'Juegos',
      title: 'Misil teledirigido',
      body: <>Un misil no puede girar de golpe: cada frame calcula el ángulo con signo hacia el objetivo y gira como mucho unos grados. Con poco giro máximo describe curvas amplias o queda dando vueltas alrededor.</>,
      code: 'const turn = Math.atan2(cross(fwd, toTarget), dot(fwd, toTarget))\nheading += Math.max(-maxTurn, Math.min(maxTurn, turn))',
      Demo: Homing,
    },
    {
      tag: 'Web',
      title: 'Botón magnético',
      body: <>El botón mide la distancia del cursor a su centro: si está a menos de 80 px, se corre una fracción de esa resta hacia el cursor. Distancia para decidir, resta para mover.</>,
      code: 'const dx = e.clientX - cx, dy = e.clientY - cy\nif (Math.hypot(dx, dy) < 80)\n  gsap.to(btn, { x: dx * 0.3, y: dy * 0.3 })',
    },
  ],
  video: { title: "The Simple Yet Powerful Math We Don't Talk About", source: 'Freya Holmér · charla', url: 'https://www.youtube.com/watch?v=NzjF1pdlK7Y', youtubeId: 'NzjF1pdlK7Y' },
  links: [{ label: 'Scratchapixel — Math operations on points and vectors', url: 'https://www.scratchapixel.com/lessons/mathematics-physics-for-computer-graphics/geometry/math-operations-on-points-and-vectors.html' }],
})
