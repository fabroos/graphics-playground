'use client'
import { useState, type ReactNode } from 'react'
import { mat4, quat, vec3 } from '@pg/math'
import { Arrow3, Line3, Scene3D, Wire3, type P3 } from '@/components/viz/scene3d'
import { Big, DemoNote, Eq, PanelSection, Segmented, Slider, V } from '@/components/viz/controls'
import { Arrow, Dot, Handle, Plot2D, Polyline, Text } from '@/components/viz/plot2d'
import { C, fmt } from '@/components/viz/colors'
import { defineLesson, type DemoProps } from '../types'

type Interp = 'none' | 'euler' | 'slerp'
type S = { x: number; y: number; z: number; rings: boolean; interp: Interp; s: number; axis: boolean; yaw: number; pitch: number }
const initial: S = { x: 0, y: 0, z: 0, rings: true, interp: 'none', s: 0, axis: false, yaw: 0.75, pitch: 0.35 }

const rad = (d: number) => (d * Math.PI) / 180
/** Orientaciones de la comparación de interpolación (en grados, orden XYZ). */
const EA = [0, 0, 0]
const EB = [160, 20, 170]
const qFrom = (e: number[]) => quat.fromEulerXYZ(quat.create(), rad(e[0]), rad(e[1]), rad(e[2]))

export function orientation(s: S) {
  if (s.interp === 'euler') return qFrom(EA.map((a, i) => a + (EB[i] - a) * s.s))
  if (s.interp === 'slerp') return quat.slerp(quat.create(), qFrom(EA), qFrom(EB), s.s)
  return qFrom([s.x, s.y, s.z])
}

const PLANE_V: P3[] = [[0, 0, 1.4], [0, 0, -1.1], [-1.3, 0, 0.1], [1.3, 0, 0.1], [0, 0, 0.4], [0, 0.55, -1.1], [-0.45, 0, -1.0], [0.45, 0, -1.0]]
const PLANE_E: [number, number][] = [[0, 1], [2, 3], [2, 4], [3, 4], [1, 5], [6, 7], [0, 2], [0, 3]]

function ring(radius: number, plane: 'yz' | 'xz' | 'xy', m: ArrayLike<number>) {
  const pts: number[][] = []
  for (let i = 0; i <= 64; i++) {
    const a = (i / 64) * Math.PI * 2
    const c = Math.cos(a) * radius, s = Math.sin(a) * radius
    const p = plane === 'yz' ? [0, c, s] : plane === 'xz' ? [c, 0, s] : [c, s, 0]
    pts.push(Array.from(vec3.transformMat4([0, 0, 0], p, m)))
  }
  return pts
}

function Ring({ pts, color, width }: { pts: number[][]; color: string; width: number }) {
  const out: ReactNode[] = []
  for (let i = 0; i < pts.length - 1; i++) out.push(<Line3 key={i} a={pts[i]} b={pts[i + 1]} color={color} width={width} />)
  return <>{out}</>
}

function trail(kind: 'euler' | 'slerp') {
  const pts: number[][] = []
  for (let i = 0; i <= 40; i++) {
    const q = orientation({ ...initial, interp: kind, s: i / 40 })
    pts.push(Array.from(vec3.transformQuat([0, 0, 0], [0, 0, 1.4], q)))
  }
  return pts
}
const TRAILS = { euler: trail('euler'), slerp: trail('slerp') }

function Demo({ state: s, set, challenge }: DemoProps<S>) {
  const q = orientation(s)
  const M = mat4.fromQuat(mat4.create(), q)
  const useEuler = s.interp === 'none'
  const mx = mat4.fromRotationX(mat4.create(), rad(s.x))
  const mxy = mat4.multiply(mat4.create(), mx, mat4.fromRotationY(mat4.create(), rad(s.y)))
  const locked = useEuler && Math.abs(Math.cos(rad(s.y))) < 0.03
  const axis = [0, 0, 0]
  const angle = quat.toAxisAngle(axis, q)
  const ghost = challenge?.target?.euler as number[] | undefined
  return (
    <Scene3D width={720} height={480} yaw={s.yaw} pitch={s.pitch} distance={8} onOrbit={(yaw, pitch) => set({ yaw, pitch })} grid>
      {ghost && <Wire3 vertices={PLANE_V} edges={PLANE_E} matrix={mat4.fromQuat(mat4.create(), qFrom(ghost))} color={C.d} width={5} opacity={0.35} />}
      {useEuler && s.rings && (
        <>
          <Ring pts={ring(2.3, 'yz', mx)} color={locked ? C.a : '#f2a5a7'} width={locked ? 4 : 3} />
          <Ring pts={ring(2.0, 'xz', mxy)} color="#8fd1b2" width={3} />
          <Ring pts={ring(1.7, 'xy', M)} color={locked ? C.a : '#a9bbf2'} width={locked ? 4 : 3} />
        </>
      )}
      {s.interp !== 'none' && (
        <>
          <Ring pts={TRAILS.euler} color={C.e} width={s.interp === 'euler' ? 3 : 1.5} />
          <Ring pts={TRAILS.slerp} color={C.r} width={s.interp === 'slerp' ? 3 : 1.5} />
        </>
      )}
      {s.axis && angle > 1e-3 && (
        <>
          <Line3 a={vec3.scale([0, 0, 0], axis, -2.6)} b={vec3.scale([0, 0, 0], axis, 2.6)} color={C.e} dashed width={1.5} />
          <Arrow3 to={vec3.scale([0, 0, 0], axis, 2.6)} color={C.e} width={2} label={`eje · ${fmt((angle * 180) / Math.PI, 0)}°`} />
        </>
      )}
      <Wire3 vertices={PLANE_V} edges={PLANE_E} matrix={M} color={C.ink} width={2.5} />
      <Arrow3 to={Array.from(vec3.transformQuat([0, 0, 0], [0, 0, 1.9], q))} color={C.b} width={2} />
    </Scene3D>
  )
}

function Panel({ state: s, set }: DemoProps<S>) {
  const q = orientation(s)
  const axis = [0, 0, 0]
  const angle = quat.toAxisAngle(axis, q)
  const locked = s.interp === 'none' && Math.abs(Math.cos(rad(s.y))) < 0.03
  return (
    <div className="space-y-4">
      {s.interp === 'none' ? (
        <PanelSection title="Euler (orden XYZ)">
          <Slider label={<V c={C.a}>x</V>} value={s.x} min={-180} max={180} step={1} color={C.a} format={(v) => `${v.toFixed(0)}°`} onChange={(x) => set({ x })} />
          <Slider label={<V c={C.r}>y</V>} value={s.y} min={-90} max={90} step={1} color={C.r} format={(v) => `${v.toFixed(0)}°`} onChange={(y) => set({ y })} />
          <Slider label={<V c={C.b}>z</V>} value={s.z} min={-180} max={180} step={1} color={C.b} format={(v) => `${v.toFixed(0)}°`} onChange={(z) => set({ z })} />
          {locked && <p className="rounded-lg bg-rose-50 px-3 py-2 text-[12.5px] font-medium text-rose-800">Gimbal lock: el anillo de x y el de z quedaron alineados. Mové x o z: hacen lo mismo.</p>}
        </PanelSection>
      ) : (
        <PanelSection title="Interpolar de A a B">
          <Slider label="s" value={s.s} min={0} max={1} step={0.005} onChange={(v) => set({ s: v })} />
          <p className="text-[12.5px] leading-snug text-zinc-600">
            <V c={C.e}>Violeta</V>: interpolar los 3 ángulos de Euler. <V c={C.r}>Verde</V>: slerp de cuaterniones (el arco más corto).
          </p>
        </PanelSection>
      )}
      <PanelSection title="El mismo giro como cuaternión">
        <Big>
          <span className="text-[17px]">
            ({fmt(q[0])}, {fmt(q[1])}, {fmt(q[2])}, {fmt(q[3])})
          </span>
        </Big>
        <Eq>
          = giro de {fmt((angle * 180) / Math.PI, 1)}° alrededor de ({fmt(axis[0])}, {fmt(axis[1])}, {fmt(axis[2])})
        </Eq>
        <p className="text-[12.5px] leading-snug text-zinc-600">(x, y, z) = eje · sin(θ/2), w = cos(θ/2). Siempre mide 1.</p>
      </PanelSection>
      <PanelSection title="Modo">
        <Segmented value={s.interp} onChange={(interp) => set({ interp })} size="sm" options={[{ value: 'none', label: 'Euler' }, { value: 'euler', label: 'Lerp Euler' }, { value: 'slerp', label: 'Slerp' }]} />
      </PanelSection>
    </div>
  )
}

/* ---------- ¿Dónde se usa? ---------- */

const DIALS: [number, number][] = [[-2, -0.1], [2, -0.1]]
const DR = 1.35
const dir = (deg: number) => [Math.cos(rad(deg)), Math.sin(rad(deg))]
const arcPts = (c: number[], r: number, a0: number, a1: number) =>
  Array.from({ length: 49 }, (_, i) => {
    const a = rad(a0 + ((a1 - a0) * i) / 48)
    return [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r]
  })
/** Girar de A a B: lerp del ángulo (puede dar la vuelta larga) contra el camino corto (lo que hace slerp). */
function ShortestTurn() {
  const [A, setA] = useState(150)
  const [B, setB] = useState(-150)
  const [t, setT] = useState(0.5)
  const naive = A + (B - A) * t
  const d = ((((B - A + 180) % 360) + 360) % 360) - 180
  const short = A + d * t
  const onDial = (set: (v: number) => void) => (p: [number, number]) => set(Math.round((Math.atan2(p[1] - DIALS[0][1], p[0] - DIALS[0][0]) * 180) / Math.PI))
  const snap = (p: [number, number]): [number, number] => {
    const a = Math.atan2(p[1] - DIALS[0][1], p[0] - DIALS[0][0])
    return [DIALS[0][0] + Math.cos(a) * DR, DIALS[0][1] + Math.sin(a) * DR]
  }
  const dial = (c: number[], ang: number, from: number, to: number, color: string, title: string) => (
    <>
      <Polyline points={arcPts(c, DR, 0, 360)} color={C.faint} width={1.5} />
      <Polyline points={arcPts(c, DR * 0.55, from, to)} color={color} width={4} opacity={0.5} />
      <Arrow from={c} to={[c[0] + dir(ang)[0] * DR * 0.95, c[1] + dir(ang)[1] * DR * 0.95]} color={color} width={3} />
      <Dot at={[c[0] + dir(A)[0] * DR, c[1] + dir(A)[1] * DR]} r={5} color={C.ink} hollow />
      <Dot at={[c[0] + dir(B)[0] * DR, c[1] + dir(B)[1] * DR]} r={5} color={C.d} />
      <Text at={[c[0], 1.72]} anchor="middle" color={color} weight={650} size={12.5}>{title}</Text>
    </>
  )
  return (
    <div>
      <Plot2D view={{ x: [-4, 4], y: [-2, 2] }} width={560} height={280} axes={false} ticks={false} grid={false} ariaLabel="Interpolar un ángulo: el camino largo contra el corto">
        {dial(DIALS[0], naive, A, naive, C.e, `lerp(A, B, t): giró ${fmt(Math.abs(B - A) * t, 0)}°`)}
        {dial(DIALS[1], short, A, short, C.r, `camino corto: giró ${fmt(Math.abs(d) * t, 0)}°`)}
        <Handle at={[DIALS[0][0] + dir(A)[0] * DR, DIALS[0][1] + dir(A)[1] * DR]} color={C.ink} r={6} constrain={snap} onChange={onDial(setA)} />
        <Handle at={[DIALS[0][0] + dir(B)[0] * DR, DIALS[0][1] + dir(B)[1] * DR]} color={C.d} r={6} constrain={snap} onChange={onDial(setB)} />
        <Text at={[0, -1.85]} anchor="middle" size={11.5} color={C.muted}>A = {A}° (hueco) · B = {B}° (naranja)</Text>
      </Plot2D>
      <div className="px-4 pt-2">
        <Slider label="t" value={t} min={0} max={1} step={0.01} onChange={setT} />
      </div>
      <DemoNote>mové t y arrastrá A o B en el dial izquierdo · de 150° a −150° hay 60° por el lado corto, pero lerp de los números recorre 300°</DemoNote>
    </div>
  )
}

const BOX_V: P3[] = [[-0.8, -0.45, -0.1], [0.8, -0.45, -0.1], [0.8, 0.45, -0.1], [-0.8, 0.45, -0.1], [-0.8, -0.45, 0.1], [0.8, -0.45, 0.1], [0.8, 0.45, 0.1], [-0.8, 0.45, 0.1]]
const BOX_E: [number, number][] = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7], [4, 6]]
const POSE_A = qFrom([-25, 35, 0])
const POSE_B = qFrom([70, -150, 40])
/** Un objeto que pasa de una pose a otra según el progreso del scroll, con slerp. */
function ScrollPose() {
  const [p, setP] = useState(0.35)
  const q = quat.slerp(quat.create(), POSE_A, POSE_B, p)
  return (
    <div>
      <Scene3D width={560} height={280} distance={4.2} grid={false} axes={false}>
        <Wire3 vertices={BOX_V} edges={BOX_E} matrix={mat4.fromQuat(mat4.create(), POSE_A)} color={C.muted} width={1.25} opacity={0.4} />
        <Wire3 vertices={BOX_V} edges={BOX_E} matrix={mat4.fromQuat(mat4.create(), POSE_B)} color={C.d} width={1.25} opacity={0.4} />
        <Wire3 vertices={BOX_V} edges={BOX_E} matrix={mat4.fromQuat(mat4.create(), q)} color={C.ink} width={2.5} />
        <Arrow3 to={Array.from(vec3.transformQuat([0, 0, 0], [0, 0, 0.9], q))} color={C.b} width={2.5} label="frente" />
      </Scene3D>
      <div className="px-4 pt-2">
        <Slider label="progreso del scroll" value={p} min={0} max={1} step={0.005} onChange={setP} />
      </div>
      <DemoNote>mové el progreso (o arrastrá el fondo para orbitar) · gris: pose A, naranja: pose B · slerp gira por el arco más corto, sin vueltas de más</DemoNote>
    </div>
  )
}

const angTo = (s: S, e: number[]) => (quat.angleBetween(orientation(s), qFrom(e)) * 180) / Math.PI

export default defineLesson<S>({
  id: 'm01.13',
  module: 'm01',
  slug: 'euler-y-cuaterniones',
  number: '01.13',
  title: 'Ángulos de Euler y cuaterniones',
  intro: (
    <>
      Tres ángulos (x, y, z) son la forma intuitiva de orientar algo, pero tienen trampas: el <b>gimbal lock</b> y las interpolaciones raras. Un <b>cuaternión</b> guarda la misma orientación como un solo giro alrededor de un eje, y se interpola limpio.
    </>
  ),
  initial,
  Demo,
  Panel,
  steps: [
    { caption: <>Un avión y tres anillos: cada anillo es un ángulo de Euler. Están anidados: x mueve a todos, y mueve a los de adentro, z solo al avión.</>, state: { ...initial }, duration: 5.5 },
    { caption: <>Girar <b>x</b> mueve el anillo rojo, y con él todo lo de adentro.</>, state: { x: 40 }, duration: 3.5, tween: 2 },
    { caption: <>Girar <b>y</b> mueve el anillo verde.</>, state: { y: 35 }, duration: 3.5, tween: 2 },
    { caption: <>Girar <b>z</b> solo mueve el avión dentro del anillo azul.</>, state: { z: 50 }, duration: 3.5, tween: 2 },
    { caption: <>Ahora llevemos y a 90°…</>, state: { x: 0, z: 0, y: 90 }, duration: 3.5, tween: 2.5 },
    { caption: <>El anillo rojo y el azul quedaron <b>alineados</b>. Girar x…</>, state: { x: 50 }, duration: 3.5, tween: 2 },
    { caption: <>…o girar z hace exactamente lo mismo. Perdimos un grado de libertad: eso es el <b>gimbal lock</b>.</>, state: { x: 0, z: 50 }, duration: 4.5, tween: 2 },
    { caption: <>Cualquier orientación es también <b>un solo giro alrededor de un eje</b>. Un cuaternión guarda ese eje y ese ángulo en 4 números, y siempre mide 1 (mirá el panel).</>, state: { y: 30, x: 30, z: 40, axis: true }, duration: 6 },
    { caption: <>Para ir de A a B, interpolar los ángulos de Euler da un camino largo y raro (violeta)…</>, state: { axis: false, interp: 'euler', s: 0 }, duration: 1.5, tween: 0.5 },
    { caption: <>Interpolando ángulos: el avión da vueltas de más.</>, state: { s: 1 }, duration: 4, tween: 4 },
    { caption: <>…mientras que <b>slerp</b> recorre el arco más corto a velocidad constante (verde). Por eso three interpola rotaciones con cuaterniones.</>, state: { interp: 'slerp', s: 0 }, duration: 1.5, tween: 0.5 },
    { caption: <>Slerp: el camino más corto.</>, state: { s: 1 }, duration: 4, tween: 4 },
  ],
  comparisons: [
    { id: 'interp', label: 'Ir de A a B', options: [{ label: 'Sin interpolar', state: { interp: 'none' } }, { label: 'Lerp Euler', state: { interp: 'euler', s: 0.5 } }, { label: 'Slerp', state: { interp: 'slerp', s: 0.5 } }] },
    { id: 'axis', label: 'Eje del cuaternión', options: [{ label: 'Oculto', state: { axis: false } }, { label: 'Mostrar', state: { axis: true } }] },
    { id: 'lock', label: 'Rompelo', options: [{ label: 'y = 0°', state: { y: 0, interp: 'none' } }, { label: 'y = 90° (lock)', state: { y: 90, interp: 'none' } }] },
  ],
  challenges: [
    {
      id: 'match',
      goal: <>Con los sliders de Euler, llevá el avión a la orientación del <b>fantasma naranja</b> (±3°).</>,
      setup: { x: 0, y: 0, z: 0, interp: 'none', rings: true, axis: false },
      target: { euler: [40, -30, 70] },
      score: (s) => 1 - angTo(s, [40, -30, 70]) / 180,
      solved: (s) => angTo(s, [40, -30, 70]) < 3,
      readout: (s) => <>diferencia = {fmt(angTo(s, [40, -30, 70]), 1)}°</>,
      hints: ['Empezá por y (inclinación): el fantasma tiene la cola un poco hacia arriba.', 'Los valores son múltiplos de 10. y es negativo.'],
      solution: { x: 40, y: -30, z: 70 },
    },
    {
      id: 'lock',
      goal: <>Provocá un <b>gimbal lock</b>: alineá el anillo rojo con el azul.</>,
      setup: { x: 20, y: 10, z: -30, interp: 'none', rings: true },
      score: (s) => 1 - Math.abs(Math.cos(rad(s.y))),
      solved: (s) => s.interp === 'none' && Math.abs(Math.cos(rad(s.y))) < 0.03,
      readout: (s) => <>y = {fmt(s.y, 0)}°</>,
      hints: ['Solo uno de los tres ángulos causa el lock.', 'Es el del medio (y), a ±90°.'],
      solution: { y: 90 },
    },
    {
      id: 'same',
      goal: <>Con y = 90°, encontrá x y z (distintos de 0, |x| ≥ 20°) que dejen el avión <b>igual que con x = z = 0</b>.</>,
      setup: { x: 0, y: 90, z: 30, interp: 'none', rings: true },
      score: (s) => (1 - angTo(s, [0, 90, 0]) / 180) * (Math.abs(s.x) >= 20 ? 1 : 0.5),
      solved: (s) => angTo(s, [0, 90, 0]) < 2 && Math.abs(s.x) >= 20 && Math.abs(s.y - 90) < 0.5,
      readout: (s) => <>x = {fmt(s.x, 0)}° · z = {fmt(s.z, 0)}° · diferencia = {fmt(angTo(s, [0, 90, 0]), 1)}°</>,
      hints: ['En el lock, x y z giran alrededor del mismo eje: sus efectos se suman.', 'Probá que uno deshaga al otro: z = −x.'],
      solution: { x: 45, z: -45 },
    },
  ],
  questions: [
    {
      id: 'lock',
      prompt: '¿Qué es el gimbal lock?',
      step: 6,
      options: [
        { id: 'align', label: 'Dos ejes de rotación quedan alineados y se pierde un grado de libertad', correct: true, why: 'Con y = 90°, x y z giran alrededor del mismo eje.' },
        { id: 'bug', label: 'Un bug de precisión de punto flotante', why: 'Pasa aun con matemática exacta, sin punto flotante (cómo guarda la computadora los números con decimales): es geométrico.' },
        { id: 'limit', label: 'Que los ángulos no pueden pasar de 90°', why: 'Pueden: el problema es la alineación a 90° del eje del medio.' },
      ],
    },
    {
      id: 'slerp',
      prompt: '¿Por qué se interpolan rotaciones con slerp de cuaterniones?',
      step: 10,
      options: [
        { id: 'short', label: 'Recorre el arco más corto a velocidad angular constante', correct: true, why: 'Interpolar ángulos de Euler puede dar vueltas de más y velocidades raras.' },
        { id: 'fast', label: 'Porque es más rápido de calcular', why: 'Es un poco más caro que lerp; se usa por el resultado.' },
        { id: 'none', label: 'Porque los ángulos de Euler no se pueden interpolar', why: 'Se puede, pero el camino suele ser malo (mirá la curva violeta).' },
      ],
    },
    {
      id: 'unit',
      prompt: 'Un cuaternión de rotación siempre…',
      step: 7,
      options: [
        { id: 'one', label: 'mide 1 (es unitario)', correct: true, why: 'x² + y² + z² + w² = 1. Si no, además de rotar escalaría.' },
        { id: 'w0', label: 'tiene w = 0', why: 'w = cos(θ/2): vale 0 solo para giros de 180°.' },
        { id: 'deg', label: 'guarda los ángulos en grados', why: 'Guarda el eje escalado por sin(θ/2) y w = cos(θ/2).' },
      ],
    },
  ],
  uses: [
    {
      tag: 'Juegos',
      title: 'Girar por el lado corto',
      body: <>Una torreta en 150° que tiene que mirar a −150°: interpolando los números gira 300° para el lado equivocado. Hay que llevar la diferencia a [−180°, 180°] antes; en 3D, eso es justamente lo que resuelve slerp con cuaterniones.</>,
      code: 'const d = ((target - angle + 540) % 360) - 180 // diferencia corta\nangle += d * Math.min(1, speed * dt)',
      Demo: ShortestTurn,
    },
    {
      tag: 'Creative dev',
      title: 'Un modelo que cambia de pose con el scroll',
      body: <>En un hero 3D, el producto pasa de una pose a otra mientras scrolleás. Se guardan las dos orientaciones como cuaterniones y el progreso de ScrollTrigger elige el punto intermedio con slerp: nunca da vueltas raras ni se traba en gimbal lock.</>,
      code: 'onUpdate: (self) =>\n  model.quaternion.slerpQuaternions(qA, qB, self.progress)',
      Demo: ScrollPose,
    },
    {
      tag: 'Motores 3D',
      title: 'Una nave que gira de a poco',
      body: <>Para que una nave o una cámara apunte a un objetivo sin teletransportarse, three.js gira el cuaternión actual hacia el objetivo como mucho un ángulo por frame. En los editores (Blender, Unity) por eso las rotaciones se guardan como cuaterniones aunque muestren Euler.</>,
      code: '// aim: un Object3D auxiliar, solo para calcular la orientación\naim.position.copy(ship.position); aim.lookAt(target)\nship.quaternion.rotateTowards(aim.quaternion, 1.5 * dt) // rad/s',
    },
  ],
  video: { title: 'Quaternions and 3d rotation, explained interactively', source: '3Blue1Brown + Ben Eater', url: 'https://www.youtube.com/watch?v=zjMuIxRvygQ', youtubeId: 'zjMuIxRvygQ' },
  links: [
    { label: 'eater.net/quaternions — videos interactivos', url: 'https://eater.net/quaternions' },
    { label: '3Blue1Brown — Visualizing quaternions (4D)', url: 'https://www.youtube.com/watch?v=d4EgbgTm0Bg' },
  ],
})
