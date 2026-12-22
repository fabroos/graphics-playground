'use client'
import { useRef, useState, type ReactNode } from 'react'
import { Label3, Line3, Poly3, Scene3D, Dot3, type P3 } from '@/components/viz/scene3d'
import { DemoNote, PanelSection, Slider, Toggle } from '@/components/viz/controls'
import { C, fmt } from '@/components/viz/colors'
import { Mat4View, VecRow } from '@/components/viz/matrix'
import { BOX_EDGES, chain, drawnAt, eyeOf, frustumView, HOUSE, HOUSE_EDGES, HOUSE_FACES, DOOR, modelMatrix, projMatrix, STAGES, viewMatrix, apply, aspectOf, type Rig, type V3 } from '@/lib/spaces'
import { mat4 } from '@pg/math'
import { cn } from '@/lib/cn'
import { defineLesson, type DemoProps } from '../types'

type S = {
  stage: number
  vi: number
  rotY: number
  tx: number
  ty: number
  scale: number
  camDist: number
  camYaw: number
  camPitch: number
  fov: number
  oyaw: number
  opitch: number
  nodiv: boolean
}
const initial: S = { stage: 0, vi: 9, rotY: 0.5, tx: 0, ty: 0, scale: 1, camDist: 6, camYaw: 0.55, camPitch: 0.3, fov: 45, oyaw: 1.35, opitch: 0.45, nodiv: false }

const W = 320, H = 200
export const rigOf = (s: S): Rig => ({ ...s, near: 1, far: 10, W, H })
const VI = (s: S) => Math.max(0, Math.min(HOUSE.length - 1, Math.round(s.vi)))

/** Color de cada espacio (el mismo en la escena, en la tabla y en las fichas). */
const SPACE_COLOR = ['#8e4ec6', '#2f9e6b', '#3e63dd', '#d9822b', '#e5484d'] as const

/** Inverso de la vista: un punto en espacio de cámara → mundo (para dibujar la cámara). */
function camToWorld(r: Rig, p: readonly number[]): V3 {
  const inv = mat4.invert(mat4.create(), viewMatrix(r))!
  const q = apply(inv, p)
  return [q[0], q[1], q[2]]
}

function Scene({ s, target }: { s: S; target?: [number, number] | null }) {
  const r = rigOf(s)
  const st = s.stage
  const D = (p: readonly number[], world = false): V3 => drawnAt(r, p, st, world, s.nodiv)
  const house = HOUSE.map((p) => D(p))
  const fr = frustumView(r).map((p) => D(camToWorld(r, p), true))
  const eye = D(eyeOf(r), true)
  const camAlpha = Math.max(0, Math.min(1, (st - 0.55) / 0.4))
  const eyeAlpha = camAlpha * Math.max(0, Math.min(1, (2.35 - st) / 0.3))
  const gridAlpha = Math.max(0, Math.min(1, (st - 0.55) / 0.4)) * Math.max(0, Math.min(1, (2.3 - st) / 0.3))

  // Encuadre automático: la casa, la cámara y (a medida que se vuelve el cubo) el frustum entero.
  const wFar = Math.max(0, Math.min(1, st - 2))
  const pts: number[][] = [...house]
  if (camAlpha > 0) {
    const nearC = fr.slice(0, 4)
    pts.push(...nearC.map((p) => p.map((v, k) => house[0][k] + (v - house[0][k]) * camAlpha)))
    pts.push(...fr.slice(4).map((p, i) => p.map((v, k) => nearC[i][k] + (v - nearC[i][k]) * wFar)))
    if (eyeAlpha > 0) pts.push(eye.map((v, k) => house[0][k] + (v - house[0][k]) * eyeAlpha))
  }
  const lo = [0, 1, 2].map((k) => Math.min(...pts.map((p) => p[k]))), hi = [0, 1, 2].map((k) => Math.max(...pts.map((p) => p[k])))
  const center = lo.map((v, k) => (v + hi[k]) / 2)
  const radius = Math.max(0.8, Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2)
  const L = radius * 0.45 // largo de los ejes del espacio actual

  const sc = Math.round(Math.min(4, Math.max(0, st)))
  const vi = VI(s)
  const grid: [P3, P3][] = []
  if (gridAlpha > 0.01)
    for (let i = -3; i <= 3; i++) {
      grid.push([D([i, 0, -3], true), D([i, 0, 3], true)])
      grid.push([D([-3, 0, i], true), D([3, 0, i], true)])
    }
  return (
    <Scene3D width={720} height={480} yaw={s.oyaw} pitch={s.opitch} distance={radius * (4.4 - 1.3 * Math.max(0, Math.min(1, st - 2)))} target={center} grid={false} axes={false} fov={38}>
      {grid.map(([a, b], k) => (
        <Line3 key={k} a={a} b={b} color={C.faint} width={1} opacity={gridAlpha} />
      ))}
      {/* Ejes del espacio en el que estamos (siempre en el origen del dibujo). */}
      <Line3 a={[0, 0, 0]} b={[L, 0, 0]} color="#f2a5a7" width={1.5} />
      <Line3 a={[0, 0, 0]} b={[0, L, 0]} color="#a8dcc3" width={1.5} />
      <Line3 a={[0, 0, 0]} b={[0, 0, st >= 2.5 ? -L : L]} color="#b3c3f2" width={1.5} />
      <Label3 at={[L * 1.1, 0, 0]} color="#e5484d" size={12}>x</Label3>
      <Label3 at={[0, L * 1.1, 0]} color="#2f9e6b" size={12}>y</Label3>
      <Label3 at={[0, 0, (st >= 2.5 ? -L : L) * 1.12]} color="#3e63dd" size={12}>{st >= 2.5 ? '+z' : 'z'}</Label3>

      {camAlpha > 0 && (
        <g opacity={camAlpha}>
          {BOX_EDGES.map(([a, b], k) => (
            <Line3 key={k} a={fr[a]} b={fr[b]} color={SPACE_COLOR[3]} width={k < 4 ? 1.75 : 1.25} dashed={k >= 4 && k < 8} opacity={k >= 4 && k < 8 ? 0.55 : 0.9} />
          ))}
          {eyeAlpha > 0 && [0, 1, 2, 3].map((k) => <Line3 key={k} a={eye} b={fr[k]} color={C.ink} width={1.25} opacity={eyeAlpha * 0.7} />)}
          {eyeAlpha > 0 && <Dot3 at={eye} r={4} color={C.ink} />}
          {eyeAlpha > 0.3 && (
            <Label3 at={eye.map((v, k) => v + (k === 1 ? 0.35 * radius * 0.25 : 0))} size={11.5}>
              cámara
            </Label3>
          )}
        </g>
      )}

      {HOUSE_FACES.map((f, k) => (
        <Poly3 key={k} points={f.map((i) => house[i])} fill={SPACE_COLOR[sc]} stroke="none" opacity={0.1} />
      ))}
      <Poly3 points={DOOR.map((p) => D(p))} fill="#a16207" stroke="#a16207" opacity={0.55} width={1} />
      {HOUSE_EDGES.map(([a, b], k) => (
        <Line3 key={k} a={house[a]} b={house[b]} color={SPACE_COLOR[sc]} width={2} />
      ))}
      {target && st >= 3.5 && <TargetMark at={[((target[0] / W) * 2 - 1) * aspectOf(r), (target[1] / H) * 2 - 1, 0]} />}
      <Dot3 at={house[vi]} r={6.5} color={C.ink} />
      <Dot3 at={house[vi]} r={3.5} color="#facc15" />
    </Scene3D>
  )
}

function TargetMark({ at }: { at: P3 }) {
  const d = 0.06
  return (
    <>
      <Line3 a={[at[0] - d, at[1], 0]} b={[at[0] + d, at[1], 0]} color={C.d} width={2.5} />
      <Line3 a={[at[0], at[1] - d, 0]} b={[at[0], at[1] + d, 0]} color={C.d} width={2.5} />
    </>
  )
}

/** Lo que ve la cámara, en píxeles (origen abajo a la izquierda, como gl_FragCoord). */
function ScreenInset({ s, target }: { s: S; target?: [number, number] | null }) {
  const r = rigOf(s)
  const px = HOUSE.map((p) => chain(r, p).screen)
  const door = DOOR.map((p) => chain(r, p).screen)
  const vi = VI(s)
  const Y = (y: number) => H - y
  return (
    <svg viewBox={`-26 -14 ${W + 40} ${H + 34}`} className="w-full" role="img" aria-label="Lo que ve la cámara">
      <rect x={0} y={0} width={W} height={H} fill="#fff" stroke="#d4d4d8" />
      {[80, 160, 240].map((x) => (
        <line key={x} x1={x} x2={x} y1={0} y2={H} stroke="#f0f0f2" />
      ))}
      {[50, 100, 150].map((y) => (
        <line key={y} y1={Y(y)} y2={Y(y)} x1={0} x2={W} stroke="#f0f0f2" />
      ))}
      <g>
        {HOUSE_FACES.map((f, k) => (
          <polygon key={k} points={f.map((i) => `${px[i][0]},${Y(px[i][1])}`).join(' ')} fill={SPACE_COLOR[4]} opacity={0.08} />
        ))}
        <polygon points={door.map((p) => `${p[0]},${Y(p[1])}`).join(' ')} fill="#a16207" opacity={0.55} />
        {HOUSE_EDGES.map(([a, b], k) => (
          <line key={k} x1={px[a][0]} y1={Y(px[a][1])} x2={px[b][0]} y2={Y(px[b][1])} stroke={SPACE_COLOR[4]} strokeWidth={1.5} strokeLinecap="round" />
        ))}
      </g>
      {target && (
        <g stroke={C.d} strokeWidth={2}>
          <circle cx={target[0]} cy={Y(target[1])} r={7} fill="none" />
          <line x1={target[0] - 11} x2={target[0] + 11} y1={Y(target[1])} y2={Y(target[1])} />
          <line x1={target[0]} x2={target[0]} y1={Y(target[1]) - 11} y2={Y(target[1]) + 11} />
        </g>
      )}
      <circle cx={px[vi][0]} cy={Y(px[vi][1])} r={5} fill="#facc15" stroke={C.ink} strokeWidth={2} />
      <text x={px[vi][0] + 8} y={Y(px[vi][1]) - 8} fontSize={11} className="font-mono" fill={C.ink} style={{ paintOrder: 'stroke', stroke: 'white', strokeWidth: 3 }}>
        ({fmt(px[vi][0], 0)}, {fmt(px[vi][1], 0)})
      </text>
      <text x={-4} y={H + 12} fontSize={10} textAnchor="end" className="font-mono" fill="#71717a">0</text>
      <text x={W} y={H + 12} fontSize={10} textAnchor="middle" className="font-mono" fill="#71717a">{W}</text>
      <text x={-4} y={4} fontSize={10} textAnchor="end" className="font-mono" fill="#71717a">{H}</text>
    </svg>
  )
}

function StageChips({ stage, onPick }: { stage: number; onPick?: (v: number) => void }) {
  const items: { label: string; at: number; color: string; note?: string }[] = [
    { label: 'Local', at: 0, color: SPACE_COLOR[0] },
    { label: 'Mundo', at: 1, color: SPACE_COLOR[1] },
    { label: 'Vista', at: 2, color: SPACE_COLOR[2] },
    { label: 'Clip', at: 2.5, color: '#71717a', note: '4D' },
    { label: 'NDC', at: 3, color: SPACE_COLOR[3] },
    { label: 'Pantalla', at: 4, color: SPACE_COLOR[4] },
  ]
  const active = (at: number) => (at === 2.5 ? stage > 2.15 && stage < 2.85 : Math.abs(stage - at) < (at === 2 || at === 3 ? 0.15 : 0.5))
  return (
    <div className="flex flex-wrap items-center gap-1 text-[11.5px]">
      {items.map((it, k) => (
        <span key={it.label} className="flex items-center gap-1">
          {k > 0 && <span className="text-zinc-300">→</span>}
          <button
            type="button"
            disabled={!onPick || it.at === 2.5}
            onClick={() => onPick?.(it.at)}
            className={cn('rounded-md px-1.5 py-0.5 font-medium ring-1 ring-inset transition', active(it.at) ? 'text-white ring-transparent' : 'bg-white/90 text-zinc-500 ring-zinc-200 enabled:hover:text-zinc-800')}
            style={active(it.at) ? { background: it.color } : undefined}
          >
            {it.label}
            {it.note && <span className="ml-1 opacity-70">{it.note}</span>}
          </button>
        </span>
      ))}
    </div>
  )
}

function Demo({ state: s, set, challenge }: DemoProps<S>) {
  const target = challenge?.id === 'pixel' ? PIXEL_TARGET : null
  return (
    <div className="relative">
      <Scene s={s} target={target} />
      <div className="absolute left-3 top-3">
        <StageChips stage={s.stage} onPick={(stage) => set({ stage })} />
      </div>
      <div className="pointer-events-none absolute bottom-3 right-3 w-[34%] rounded-xl bg-white/95 p-2 ring-1 ring-zinc-200">
        <div className="mb-0.5 flex justify-between px-1 text-[11px] font-medium text-zinc-500">
          <span>Lo que ve la cámara</span>
          <span className="font-mono">
            {W}×{H} px
          </span>
        </div>
        <ScreenInset s={s} target={target} />
      </div>
      <div className="pointer-events-none absolute bottom-3 left-3 text-[11px] text-zinc-400">Arrastrá para girar la vista</div>
    </div>
  )
}

/* ---------------- Panel: el vértice, espacio por espacio ---------------- */

function Row({ name, color, active, children, onClick }: { name: string; color: string; active: boolean; children: ReactNode; onClick?: () => void }) {
  return (
    <button type="button" onClick={onClick} disabled={!onClick} className={cn('flex w-full items-center justify-between gap-2 rounded-md px-2 py-1 text-left ring-1 ring-inset transition', active ? 'bg-zinc-50 ring-zinc-300' : 'ring-transparent enabled:hover:bg-zinc-50')}>
      <span className="text-[12.5px] font-semibold" style={{ color }}>
        {name}
      </span>
      {children}
    </button>
  )
}
const Op = ({ children }: { children: ReactNode }) => <div className="pl-3 font-mono text-[11px] text-zinc-400">↓ {children}</div>

function Panel({ state: s, set }: DemoProps<S>) {
  const r = rigOf(s)
  const c = chain(r, HOUSE[VI(s)])
  const st = s.stage
  const near = (a: number, b: number) => st >= a && st < b
  const mtx = st < 1 ? { l: 'M', m: modelMatrix(r), note: 'modelo: escala, rota y traslada (T·R·S)', tone: (_r: number, col: number) => (col === 3 ? C.d : undefined) } : st < 2 ? { l: 'V', m: viewMatrix(r), note: 'vista: la inversa de la cámara', tone: (_r: number, col: number) => (col === 3 ? C.d : undefined) } : { l: 'P', m: projMatrix(r), note: 'proyección: la última fila copia −z en w (w = distancia a lo largo de la mirada)', tone: (row: number) => (row === 3 ? C.a : undefined) }
  return (
    <div className="space-y-4">
      <PanelSection title="El vértice amarillo, espacio por espacio">
        <div className="space-y-0.5">
          <Row name="Local" color={SPACE_COLOR[0]} active={near(0, 0.5)} onClick={() => set({ stage: 0 })}>
            <VecRow v={c.local} />
          </Row>
          <Op>× M</Op>
          <Row name="Mundo" color={SPACE_COLOR[1]} active={near(0.5, 1.5)} onClick={() => set({ stage: 1 })}>
            <VecRow v={c.world} />
          </Row>
          <Op>× V</Op>
          <Row name="Vista" color={SPACE_COLOR[2]} active={near(1.5, 2.15)} onClick={() => set({ stage: 2 })}>
            <VecRow v={c.view} hl={st >= 1.5 && st < 3 ? [2] : []} />
          </Row>
          <Op>× P</Op>
          <Row name="Clip" color="#71717a" active={near(2.15, 2.85)}>
            <VecRow v={c.clip} hl={st >= 1.5 && st < 3 ? [3] : []} />
          </Row>
          <Op>÷ w (lo hace la GPU)</Op>
          <Row name="NDC" color={SPACE_COLOR[3]} active={near(2.85, 3.5)} onClick={() => set({ stage: 3 })}>
            <VecRow v={c.ndc} />
          </Row>
          <Op>viewport</Op>
          <Row name="Pantalla" color={SPACE_COLOR[4]} active={st >= 3.5} onClick={() => set({ stage: 4 })}>
            <span className="font-mono text-[12px] tabular-nums">
              ({fmt(c.screen[0], 1)}, {fmt(c.screen[1], 1)}) · z {fmt(c.screen[2], 3)}
            </span>
          </Row>
        </div>
        {st < 3 ? (
          <div className="mt-2 space-y-1">
            <Mat4View m={mtx.m} label={mtx.l} tone={mtx.tone} />
            <p className="text-[11.5px] text-zinc-500">{mtx.note}</p>
          </div>
        ) : (
          <p className="mt-2 font-mono text-[11.5px] leading-relaxed text-zinc-600">
            px = (x + 1) / 2 · {W}
            <br />
            py = (y + 1) / 2 · {H}
            <br />
            depth = (z + 1) / 2
          </p>
        )}
      </PanelSection>
      <PanelSection title="Recorrer la cadena">
        <Slider label="Etapa" value={s.stage} min={0} max={4} step={0.01} format={(v) => STAGES[Math.round(v)]} onChange={(stage) => set({ stage })} />
        <Slider label="Vértice" value={s.vi} min={0} max={HOUSE.length - 1} step={1} format={(v) => `#${Math.round(v)}`} onChange={(vi) => set({ vi })} />
        <Toggle label="Sin ÷ w (rompelo)" value={s.nodiv} onChange={(nodiv) => set({ nodiv })} />
      </PanelSection>
      <PanelSection title="Modelo (M)">
        <Slider label="Rotación Y" value={s.rotY} min={-3.14} max={3.14} step={0.01} onChange={(rotY) => set({ rotY })} />
        <Slider label="Traslación x" value={s.tx} min={-2} max={2} step={0.05} onChange={(tx) => set({ tx })} />
        <Slider label="Traslación y" value={s.ty} min={-1.5} max={1.5} step={0.05} onChange={(ty) => set({ ty })} />
        <Slider label="Escala" value={s.scale} min={0.4} max={2} step={0.05} onChange={(scale) => set({ scale })} />
      </PanelSection>
      <PanelSection title="Cámara (V y P)">
        <Slider label="Distancia" value={s.camDist} min={3} max={8} step={0.05} onChange={(camDist) => set({ camDist })} />
        <Slider label="Giro" value={s.camYaw} min={-1.5} max={1.5} step={0.01} onChange={(camYaw) => set({ camYaw })} />
        <Slider label="Altura" value={s.camPitch} min={-0.6} max={1.2} step={0.01} onChange={(camPitch) => set({ camPitch })} />
        <Slider label="fov vertical" value={s.fov} min={15} max={90} step={0.5} format={(v) => `${fmt(v, 1)}°`} onChange={(fov) => set({ fov })} />
      </PanelSection>
    </div>
  )
}

/* ---------------- Desafíos ---------------- */

const PIXEL_SOL = { tx: 1.1, ty: -0.5 }
const PIXEL_TARGET = ((): [number, number] => {
  const p = chain(rigOf({ ...initial, ...PIXEL_SOL }), HOUSE[9]).screen
  return [p[0], p[1]]
})()
const pixelDist = (s: S) => {
  const p = chain(rigOf(s), HOUSE[VI(s)]).screen
  return Math.hypot(p[0] - PIXEL_TARGET[0], p[1] - PIXEL_TARGET[1])
}
const PIXEL_D0 = pixelDist({ ...initial, stage: 4 })

const EDGE_SETUP: Partial<S> = { stage: 3, vi: 5, tx: 0.9, ty: 0, rotY: 0.5, fov: 60 }
/** fov que lleva el vértice a x_ndc = 1: tan(fov/2) = x_vista / (aspecto · −z_vista). */
export const EDGE_FOV = (() => {
  const v = chain(rigOf({ ...initial, ...EDGE_SETUP }), HOUSE[5]).view
  return (2 * Math.atan(v[0] / ((W / H) * -v[2])) * 180) / Math.PI
})()
const ndcX = (s: S) => chain(rigOf(s), HOUSE[VI(s)]).ndc[0]

const W_GOAL = 5
const W_SETUP: Partial<S> = { stage: 2.5, vi: 9, camDist: 7.5 }
/** w = −z de vista = distancia a lo largo de la mirada: lineal en la distancia de la cámara. */
export const W_DIST = (() => {
  const w = (d: number) => chain(rigOf({ ...initial, ...W_SETUP, camDist: d }), HOUSE[9]).clip[3]
  return W_SETUP.camDist! + (W_GOAL - w(W_SETUP.camDist!))
})()
const wOf = (s: S) => chain(rigOf(s), HOUSE[VI(s)]).clip[3]

/* ---------------- ¿Dónde se usa? ---------------- */

const HW = 560, HH = 280, HFOV = 40
const PLANETS = [
  { name: 'Marte', c: [-1.7, 0.45, 0.6], r: 0.45, color: C.a },
  { name: 'Tierra', c: [0.3, 0.7, -0.9], r: 0.7, color: C.b },
  { name: 'Luna', c: [1.6, 0.3, 1.1], r: 0.3, color: C.muted },
  { name: 'Venus', c: [-0.2, 0.4, 1.9], r: 0.4, color: C.d },
] as const
const xf = (m: ArrayLike<number>, p: readonly number[], w = 1): [number, number, number, number] => [0, 1, 2, 3].map((r) => m[r] * p[0] + m[4 + r] * p[1] + m[8 + r] * p[2] + m[12 + r] * w) as [number, number, number, number]
const r1 = (v: number) => Math.round(v * 10) / 10
/** La cámara que orbita: el mismo P · V de la lección. */
function hoverCam(yaw: number) {
  const d = 6.5, pitch = 0.42, t = [0, 0.3, 0.3]
  const eye = [t[0] + d * Math.cos(pitch) * Math.sin(yaw), t[1] + d * Math.sin(pitch), t[2] + d * Math.cos(pitch) * Math.cos(yaw)]
  const pv = mat4.multiply(mat4.create(), mat4.perspective(mat4.create(), (HFOV * Math.PI) / 180, HW / HH, 0.1, 50), mat4.lookAt(mat4.create(), eye, t, [0, 1, 0]))
  return { pv, inv: mat4.invert(mat4.create(), pv)! }
}
/** Mundo → NDC (lo que hace vector.project(camera)), con la w para el tamaño. */
const projectP = (pv: ArrayLike<number>, p: readonly number[]) => {
  const c = xf(pv, p)
  return { x: c[0] / c[3], y: c[1] / c[3], w: c[3] }
}
/** NDC del mouse → rayo en el mundo (lo que hace raycaster.setFromCamera), y la primera esfera que toca. */
function pick(inv: ArrayLike<number>, nx: number, ny: number) {
  const a = xf(inv, [nx, ny, -1]), b = xf(inv, [nx, ny, 1])
  const o = [a[0] / a[3], a[1] / a[3], a[2] / a[3]]
  const f = [b[0] / b[3], b[1] / b[3], b[2] / b[3]]
  const len = Math.hypot(f[0] - o[0], f[1] - o[1], f[2] - o[2])
  const d = [(f[0] - o[0]) / len, (f[1] - o[1]) / len, (f[2] - o[2]) / len]
  let hit = -1, best = Infinity
  PLANETS.forEach((s, i) => {
    const oc = [o[0] - s.c[0], o[1] - s.c[1], o[2] - s.c[2]]
    const bb = oc[0] * d[0] + oc[1] * d[1] + oc[2] * d[2]
    const disc = bb * bb - (oc[0] ** 2 + oc[1] ** 2 + oc[2] ** 2 - s.r * s.r)
    if (disc < 0) return
    const t = -bb - Math.sqrt(disc)
    if (t > 0 && t < best) [best, hit] = [t, i]
  })
  return { hit, t: best }
}
const YAW0 = 0.35
/** El mouse arranca sobre la Tierra, un poco corrido del centro. */
const PTR0 = (() => {
  const p = projectP(hoverCam(YAW0).pv, PLANETS[1].c)
  return [Math.round((p.x + 0.04) * 100) / 100, Math.round((p.y + 0.06) * 100) / 100] as [number, number]
})()

function HoverRay() {
  const [yaw, setYaw] = useState(YAW0)
  const [ptr, setPtr] = useState<[number, number]>(PTR0)
  const drag = useRef(false)
  const { pv, inv } = hoverCam(yaw)
  const { hit, t } = pick(inv, ptr[0], ptr[1])
  const toPx = (x: number, y: number) => [r1(((x + 1) / 2) * HW), r1(((1 - y) / 2) * HH)]
  const balls = PLANETS.map((s, i) => ({ s, i, p: projectP(pv, s.c) })).sort((a, b) => b.p.w - a.p.w)
  const k = HH / 2 / Math.tan((HFOV * Math.PI) / 360)
  const grid: [number[], number[]][] = []
  for (let i = -3; i <= 3; i++) grid.push([[i, 0, -3], [i, 0, 3]], [[-3, 0, i], [3, 0, i]])
  const label = hit >= 0 ? projectP(pv, [PLANETS[hit].c[0], PLANETS[hit].c[1] + PLANETS[hit].r, PLANETS[hit].c[2]]) : null
  const [mx, my] = toPx(ptr[0], ptr[1])
  return (
    <div>
      <div className="relative">
        <svg
          viewBox={`0 0 ${HW} ${HH}`}
          className="block w-full touch-none select-none"
          role="img"
          aria-label="Hover sobre esferas en 3D con un rayo desde el mouse"
          style={{ cursor: hit >= 0 ? 'pointer' : 'crosshair' }}
          onPointerDown={(e) => {
            drag.current = true
            e.currentTarget.setPointerCapture(e.pointerId)
          }}
          onPointerUp={() => (drag.current = false)}
          onPointerMove={(e) => {
            const r = e.currentTarget.getBoundingClientRect()
            setPtr([((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1])
            if (drag.current) setYaw((y) => y - e.movementX * 0.01)
          }}
        >
          <rect width={HW} height={HH} fill="#fff" />
          {grid.map(([a, b], i) => {
            const pa = projectP(pv, a), pb = projectP(pv, b)
            const [x1, y1] = toPx(pa.x, pa.y), [x2, y2] = toPx(pb.x, pb.y)
            return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke={C.faint} strokeWidth={1} />
          })}
          {balls.map(({ s, i, p }) => {
            const [x, y] = toPx(p.x, p.y)
            const rp = r1((s.r * k) / p.w)
            return (
              <g key={s.name}>
                <circle cx={x} cy={y} r={rp} fill={s.color} opacity={hit === i ? 1 : 0.75} stroke={hit === i ? C.ink : 'none'} strokeWidth={2.5} />
                <circle cx={r1(x - rp * 0.35)} cy={r1(y - rp * 0.35)} r={r1(rp * 0.28)} fill="#fff" opacity={0.35} />
              </g>
            )
          })}
          <g stroke={C.ink} strokeWidth={1.5} pointerEvents="none">
            <line x1={mx - 9} x2={mx + 9} y1={my} y2={my} />
            <line x1={mx} x2={mx} y1={my - 9} y2={my + 9} />
          </g>
        </svg>
        {label && (
          <div
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-md bg-zinc-900 px-2 py-1 text-[11.5px] font-medium text-white shadow-sm"
            style={{ left: `${r1(((label.x + 1) / 2) * 100)}%`, top: `calc(${r1(((1 - label.y) / 2) * 100)}% - 6px)` }}
          >
            {PLANETS[hit].name} <span className="font-mono text-zinc-400">· t = {fmt(t, 2)}</span>
          </div>
        )}
      </div>
      <DemoNote>
        mové el mouse (arrastrá para girar) · pointer en NDC ({fmt(ptr[0], 2)}, {fmt(ptr[1], 2)}) → rayo → {hit >= 0 ? `toca ${PLANETS[hit].name}` : 'no toca nada'}
      </DemoNote>
    </div>
  )
}

export default defineLesson<S>({
  id: 'm04.01',
  module: 'm04',
  slug: 'cadena-de-espacios',
  number: '04.01',
  title: 'La cadena de espacios',
  intro: (
    <>
      Un vértice viaja por <b>seis espacios</b> antes de ser un píxel: local → mundo → vista → clip → NDC → pantalla. Cada paso es una matriz (o una división por <i>w</i>). Seguí al vértice amarillo por toda la cadena.
    </>
  ),
  initial,
  Demo,
  Panel,
  steps: [
    { caption: <><b>Local</b>: la casa en sus propias coordenadas. El origen es el centro de la base y el vértice amarillo está en (0.5, 1.5, 0).</>, state: { ...initial }, duration: 5 },
    { caption: <><b>× M</b> (modelo): escalar, rotar y trasladar la ubica en el <b>mundo</b>. Aparecen la cámara y su frustum: lo que la cámara puede ver, entre el plano <b>near</b> (el corte más cercano) y el <b>far</b> (el más lejano).</>, state: { stage: 1, tx: 0.4, scale: 1.2 }, duration: 5.5, tween: 3 },
    { caption: <><b>× V</b> (vista): movemos <b>todo el mundo</b> para que la cámara quede en el origen mirando hacia −z. La cámara no se mueve: se mueve el mundo.</>, state: { stage: 2 }, duration: 6, tween: 3.5 },
    { caption: <><b>× P</b> lleva a <b>clip</b> (4D: x, y, z, w). Su última fila copia −z en w: <b>w es la distancia</b> del vértice a lo largo de la mirada. La GPU <b>divide por w</b> y el frustum se convierte en el cubo NDC de −1 a 1: lo lejano se achica.</>, state: { stage: 3 }, duration: 6.5, tween: 4 },
    { caption: <>Visto de costado: la casa quedó cerca del fondo del cubo. La <b>z de NDC no es lineal</b> (va como 1/distancia): casi todo el rango se gasta cerca del plano near.</>, state: { oyaw: 1.57, opitch: 0.05 }, duration: 6, tween: 2 },
    { caption: <><b>Viewport</b>: x e y de NDC pasan a píxeles (0…{W}, 0…{H}); z queda como profundidad para el depth buffer.</>, state: { stage: 4, oyaw: 0.25, opitch: 0.3 }, duration: 5.5, tween: 3 },
    { caption: <>Si cambia la cámara, cambian <b>V</b> y todo lo que viene después. El vértice se mueve en pantalla sin que la casa se mueva en el mundo.</>, state: { camYaw: -0.4, fov: 35 }, duration: 5.5, tween: 3 },
    { caption: <>La cadena entera, de punta a punta. En un vertex shader es una línea: <code>gl_Position = P · V · M · posición</code>.</>, state: { stage: 0, oyaw: 1.35, opitch: 0.45, camYaw: 0.55, fov: 45 }, duration: 3, tween: 2 },
    { caption: <>…y la GPU hace el resto (÷ w y viewport) sola.</>, state: { stage: 4 }, duration: 7, tween: 6.5 },
  ],
  comparisons: [
    { id: 'stage', label: 'Espacio', options: STAGES.map((label, i) => ({ label, state: { stage: i } })) },
    { id: 'div', label: 'Rompelo', options: [{ label: 'Con ÷ w', state: { nodiv: false, stage: 3 } }, { label: 'Sin ÷ w', state: { nodiv: true, stage: 3 }, note: 'Sin dividir no hay perspectiva y nada queda en el cubo.' }] },
  ],
  challenges: [
    {
      id: 'pixel',
      goal: <>Mové la casa (<b>traslación x e y</b>) para que el vértice amarillo caiga en el <b>píxel marcado</b> en naranja.</>,
      setup: { ...initial, stage: 4, oyaw: 0.25, opitch: 0.3 },
      score: (s) => Math.max(0, 1 - pixelDist(s) / PIXEL_D0),
      solved: (s) => VI(s) === 9 && pixelDist(s) < 3,
      readout: (s) => {
        const p = chain(rigOf(s), HOUSE[VI(s)]).screen
        return <>vértice en ({fmt(p[0], 0)}, {fmt(p[1], 0)}) · objetivo ({fmt(PIXEL_TARGET[0], 0)}, {fmt(PIXEL_TARGET[1], 0)}) · a {fmt(pixelDist(s), 1)} px</>
      },
      hints: ['La traslación vive en M: mueve la casa en el mundo, y la cadena la lleva a pantalla.', 'Mover en x del mundo no mueve exactamente en x de pantalla: la cámara está girada.', 'Está a la derecha y abajo: x ≈ 1, y ≈ −0.5.'],
      solution: PIXEL_SOL,
    },
    {
      id: 'edge',
      goal: <>Con el <b>fov</b>, llevá el vértice justo al <b>borde derecho</b> de la imagen: x de NDC = 1.</>,
      setup: EDGE_SETUP,
      score: (s) => Math.max(0, 1 - Math.abs(ndcX(s) - 1) / Math.abs(ndcX({ ...initial, ...EDGE_SETUP }) - 1)),
      solved: (s) => VI(s) === 5 && Math.abs(ndcX(s) - 1) < 0.02,
      readout: (s) => <>x de NDC = {fmt(ndcX(s), 3)} · fov {fmt(s.fov, 1)}°</>,
      hints: ['Un fov más chico es un zoom: todo se aleja del centro.', <>x<sub>ndc</sub> = x<sub>clip</sub> / w; achicar el fov agranda x<sub>clip</sub> (la primera fila de P).</>, `Está cerca de ${Math.round(EDGE_FOV)}°.`],
      solution: { fov: EDGE_FOV },
    },
    {
      id: 'w',
      goal: <>Mové la cámara (<b>distancia</b>) hasta que el vértice tenga <b>w = {W_GOAL}</b> en clip space.</>,
      setup: W_SETUP,
      score: (s) => Math.max(0, 1 - Math.abs(wOf(s) - W_GOAL) / Math.abs(wOf({ ...initial, ...W_SETUP }) - W_GOAL)),
      solved: (s) => VI(s) === 9 && Math.abs(wOf(s) - W_GOAL) < 0.05,
      readout: (s) => <>w = {fmt(wOf(s), 2)} · z de vista = {fmt(chain(rigOf(s), HOUSE[VI(s)]).view[2], 2)}</>,
      hints: ['Mirá la tabla: w es igual a −z en espacio de vista.', 'w es cuán lejos está el vértice, medido a lo largo de la mirada de la cámara.', 'Acercá la cámara: cada unidad que la acercás, w baja una unidad.'],
      solution: { camDist: W_DIST },
    },
  ],
  questions: [
    {
      id: 'view',
      prompt: '¿En qué espacio la cámara está en el origen mirando hacia −z?',
      step: 2,
      options: [
        { id: 'view', label: 'Vista', correct: true, why: 'La matriz de vista mueve el mundo entero para que la cámara quede en el origen.' },
        { id: 'world', label: 'Mundo', why: 'En el mundo la cámara está donde la pusiste, mirando hacia donde la apuntaste.' },
        { id: 'ndc', label: 'NDC', why: 'En NDC ya no hay cámara: es un cubo de −1 a 1 donde la profundidad crece hacia adentro.' },
      ],
    },
    {
      id: 'w',
      prompt: 'Con proyección perspectiva, ¿qué es la w de clip space?',
      step: 3,
      options: [
        { id: 'depth', label: 'La distancia del vértice a la cámara a lo largo de la mirada (−z de vista)', correct: true, why: 'La última fila de P copia −z en w. Dividir por w achica lo lejano: eso es la perspectiva.' },
        { id: 'one', label: 'Siempre 1', why: 'Eso pasa con una proyección ortográfica (sin perspectiva: lo lejano no se achica). En perspectiva, w cambia con la profundidad.' },
        { id: 'weight', label: 'Un peso que el artista elige por vértice', why: 'w lo calcula la matriz de proyección; no es un dato de la malla.' },
      ],
    },
    {
      id: 'divide',
      prompt: '¿Quién hace la división por w?',
      step: 8,
      options: [
        { id: 'gpu', label: 'La GPU, sola, después del vertex shader', correct: true, why: 'El vertex shader escribe gl_Position en clip space; la división y el viewport son fijos del pipeline.' },
        { id: 'vs', label: 'El vertex shader, antes de escribir gl_Position', why: 'Si dividís vos, la GPU no puede recortar bien ni interpolar con perspectiva: gl_Position va sin dividir.' },
        { id: 'fs', label: 'El fragment shader', why: 'Para cuando corre el fragment shader, la posición ya está en pantalla.' },
      ],
    },
    {
      id: 'depth',
      prompt: 'La casa está a mitad de camino entre near y far, pero en NDC queda casi en el fondo. ¿Por qué?',
      step: 4,
      options: [
        { id: 'nonlinear', label: 'Porque la z de NDC va como 1/distancia: casi todo el rango se usa cerca del near', correct: true, why: 'La z en NDC vale a + b / z. La precisión del depth buffer se concentra adelante.' },
        { id: 'bug', label: 'Porque el near está mal configurado', why: 'Pasa con cualquier near > 0; achicar el near lo empeora.' },
        { id: 'ortho', label: 'Porque la cámara es ortográfica', why: 'En una proyección ortográfica (sin perspectiva: lo lejano no se achica), z sí es lineal. Es la perspectiva la que la deforma.' },
      ],
    },
  ],
  uses: [
    {
      tag: 'Web',
      title: 'Hover en 3D: del mouse a un rayo',
      body: <>Para saber qué objeto está bajo el cursor se recorre la cadena <b>al revés</b>: píxel → NDC (de −1 a 1, con y para arriba) → con la inversa de P · V, un rayo en el mundo. El primer objeto que toca el rayo es el del hover.</>,
      code: "pointer.x = (e.clientX / innerWidth) * 2 - 1\npointer.y = -(e.clientY / innerHeight) * 2 + 1\nraycaster.setFromCamera(pointer, camera)\nconst hit = raycaster.intersectObjects(scene.children)[0]",
      Demo: HoverRay,
    },
    {
      tag: 'Creative dev',
      title: 'Un label HTML pegado a un punto 3D',
      body: <>Hotspots de un configurador, nombres sobre un globo: el texto es HTML y el punto vive en 3D. <code>project(camera)</code> hace mundo → vista → clip → ÷ w y devuelve NDC; el viewport lo hacés vos, con la y dada vuelta porque en CSS crece hacia abajo.</>,
      code: "mesh.getWorldPosition(p).project(camera) // NDC\nel.style.left = `${(p.x + 1) / 2 * innerWidth}px`\nel.style.top = `${(1 - p.y) / 2 * innerHeight}px`",
    },
    {
      tag: 'Juegos',
      title: 'La mira de un shooter está en (0, 0)',
      body: <>En un FPS el disparo sale del centro de la pantalla, que en NDC es justo <b>(0, 0)</b> sin importar la resolución. El rayo de la mira es el mismo cálculo que el del mouse, con el puntero fijo en el centro.</>,
      code: 'raycaster.setFromCamera(new THREE.Vector2(0, 0), camera)',
    },
  ],
  video: { title: 'Coordinate Systems', source: 'LearnOpenGL (artículo en inglés)', url: 'https://learnopengl.com/Getting-started/Coordinate-Systems' },
  links: [{ label: 'WebGL2 Fundamentals — perspectiva 3D', url: 'https://webgl2fundamentals.org/webgl/lessons/webgl-3d-perspective.html' }],
})
