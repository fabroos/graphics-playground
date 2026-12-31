'use client'
/**
 * Escena 3D mínima dibujada en SVG con @pg/math (lookAt + perspective).
 * Arrastrá el fondo para orbitar. Ideal para vectores y ejes; no es un renderer de mallas.
 */
import { createContext, useContext, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { mat4, vec4 } from '@pg/math'
import { C } from './colors'
import { useGuide } from './guide-context'
import { GuideRing } from './plot2d'

export type P3 = readonly [number, number, number] | number[]

interface SceneCtx {
  project: (p: P3) => [number, number, number]
  arrowId: (color: string) => string
}
const Ctx = createContext<SceneCtx | null>(null)
export const useScene = () => {
  const c = useContext(Ctx)
  if (!c) throw new Error('useScene fuera de <Scene3D>')
  return c
}

interface Props {
  width?: number
  height?: number
  yaw?: number
  pitch?: number
  distance?: number
  target?: P3
  fov?: number
  onOrbit?: (yaw: number, pitch: number) => void
  children?: ReactNode
  grid?: boolean
  axes?: boolean
  className?: string
}

export function Scene3D({ width = 640, height = 480, yaw: yawProp, pitch: pitchProp, distance = 6, target = [0, 0, 0], fov = 40, onOrbit, children, grid = true, axes = true, className }: Props) {
  const uid = useId().replace(/:/g, '')
  const [inner, setInner] = useState({ yaw: 0.65, pitch: 0.42 })
  const yaw = yawProp ?? inner.yaw
  const pitch = pitchProp ?? inner.pitch
  const drag = useRef<{ x: number; y: number; yaw: number; pitch: number } | null>(null)

  const vp = useMemo(() => {
    const eye = [
      target[0] + distance * Math.cos(pitch) * Math.sin(yaw),
      target[1] + distance * Math.sin(pitch),
      target[2] + distance * Math.cos(pitch) * Math.cos(yaw),
    ]
    const view = mat4.lookAt(mat4.create(), eye, target, [0, 1, 0])
    const proj = mat4.perspective(mat4.create(), (fov * Math.PI) / 180, width / height, 0.1, 100)
    return mat4.multiply(mat4.create(), proj, view)
  }, [yaw, pitch, distance, target, fov, width, height])

  const ctx = useMemo<SceneCtx>(() => {
    const tmp = vec4.create()
    return {
      project: (p) => {
        vec4.transformMat4(tmp, [p[0], p[1], p[2], 1], vp)
        const w = tmp[3]
        // redondeado: evita diferencias de hidratación entre Node y el navegador
        return [Math.round(((tmp[0] / w) * 0.5 + 0.5) * width * 100) / 100, Math.round((1 - ((tmp[1] / w) * 0.5 + 0.5)) * height * 100) / 100, w]
      },
      arrowId: (color) => `a3-${uid}-${color.replace('#', '')}`,
    }
  }, [vp, width, height, uid])

  const setOrbit = (y: number, p: number) => {
    const clamped = Math.max(-1.45, Math.min(1.45, p))
    if (onOrbit) onOrbit(y, clamped)
    else setInner({ yaw: y, pitch: clamped })
  }

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className={className} style={{ width: '100%', height: 'auto', display: 'block', touchAction: 'none', userSelect: 'none' }}>
      <defs>
        {Object.values(C).map((c) => (
          <marker key={c} id={ctx.arrowId(c)} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="13" markerHeight="13" orient="auto" markerUnits="userSpaceOnUse">
            <path d="M0,0.5 L10,5 L0,9.5 L2.6,5 z" fill={c} />
          </marker>
        ))}
      </defs>
      <rect
        width={width}
        height={height}
        fill={C.bg}
        style={{ cursor: drag.current ? 'grabbing' : 'grab' }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          drag.current = { x: e.clientX, y: e.clientY, yaw, pitch }
        }}
        onPointerMove={(e) => {
          const d = drag.current
          if (!d) return
          setOrbit(d.yaw - (e.clientX - d.x) * 0.01, d.pitch + (e.clientY - d.y) * 0.01)
        }}
        onPointerUp={() => (drag.current = null)}
      />
      <Ctx.Provider value={ctx}>
        <g pointerEvents="none">
          {grid && <Grid3 />}
          {axes && <Axes3 />}
        </g>
        {children}
        <GuideSpots3D />
      </Ctx.Provider>
    </svg>
  )
}

function Grid3({ size = 3 }: { size?: number }) {
  const lines: ReactNode[] = []
  for (let i = -size; i <= size; i++) {
    lines.push(<Line3 key={`x${i}`} a={[i, 0, -size]} b={[i, 0, size]} color={C.faint} width={1} />)
    lines.push(<Line3 key={`z${i}`} a={[-size, 0, i]} b={[size, 0, i]} color={C.faint} width={1} />)
  }
  return <>{lines}</>
}

function Axes3() {
  return (
    <>
      <Line3 a={[0, 0, 0]} b={[3.4, 0, 0]} color="#f2a5a7" width={1.25} />
      <Line3 a={[0, 0, 0]} b={[0, 3.4, 0]} color="#a8dcc3" width={1.25} />
      <Line3 a={[0, 0, 0]} b={[0, 0, 3.4]} color="#b3c3f2" width={1.25} />
      <Label3 at={[3.6, 0, 0]} color="#e5484d">x</Label3>
      <Label3 at={[0, 3.6, 0]} color="#2f9e6b">y</Label3>
      <Label3 at={[0, 0, 3.6]} color="#3e63dd">z</Label3>
    </>
  )
}

export function Line3({ a, b, color = C.ink, width = 2, dashed, opacity = 1 }: { a: P3; b: P3; color?: string; width?: number; dashed?: boolean; opacity?: number }) {
  const { project } = useScene()
  const [x1, y1] = project(a)
  const [x2, y2] = project(b)
  return <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} strokeWidth={width} strokeDasharray={dashed ? '5 5' : undefined} opacity={opacity} strokeLinecap="round" pointerEvents="none" />
}

export function Arrow3({ from = [0, 0, 0], to, color = C.ink, width = 3, label, dashed, opacity = 1 }: { from?: P3; to: P3; color?: string; width?: number; label?: ReactNode; dashed?: boolean; opacity?: number }) {
  const { project, arrowId } = useScene()
  const [x1, y1] = project(from)
  const [x2, y2] = project(to)
  const len = Math.hypot(x2 - x1, y2 - y1)
  return (
    <g opacity={opacity} pointerEvents="none">
      {len > 1 && <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} strokeWidth={width} strokeLinecap="round" strokeDasharray={dashed ? '6 6' : undefined} markerEnd={len > 12 ? `url(#${arrowId(color)})` : undefined} />}
      {label && (
        <text x={x2 + 9} y={y2 - 9} fill={color} fontSize={15} fontWeight={600} className="font-mono" style={{ paintOrder: 'stroke', stroke: 'white', strokeWidth: 4 }}>
          {label}
        </text>
      )}
    </g>
  )
}

export function Label3({ at, children, color = C.ink, size = 13 }: { at: P3; children: ReactNode; color?: string; size?: number }) {
  const { project } = useScene()
  const [x, y] = project(at)
  return (
    <text x={x} y={y} fill={color} fontSize={size} fontWeight={600} textAnchor="middle" className="font-mono" pointerEvents="none" style={{ paintOrder: 'stroke', stroke: 'white', strokeWidth: 4 }}>
      {children}
    </text>
  )
}

export function Poly3({ points, fill = 'none', stroke = C.ink, width = 1.5, opacity = 1, dashed }: { points: P3[]; fill?: string; stroke?: string; width?: number; opacity?: number; dashed?: boolean }) {
  const { project } = useScene()
  return <polygon points={points.map((p) => project(p).slice(0, 2).join(',')).join(' ')} fill={fill} stroke={stroke} strokeWidth={width} opacity={opacity} strokeLinejoin="round" strokeDasharray={dashed ? '5 5' : undefined} pointerEvents="none" />
}

export function Dot3({ at, color = C.ink, r = 4.5 }: { at: P3; color?: string; r?: number }) {
  const { project } = useScene()
  const [x, y] = project(at)
  return <circle cx={x} cy={y} r={r} fill={color} pointerEvents="none" />
}

/** Dibuja un "objeto" (lista de aristas) transformado por una mat4. */
export function Wire3({ vertices, edges, matrix, color = C.ink, width = 2, opacity = 1 }: { vertices: P3[]; edges: [number, number][]; matrix: ArrayLike<number>; color?: string; width?: number; opacity?: number }) {
  const pts = vertices.map((v) => {
    const x = v[0], y = v[1], z = v[2]
    const m = matrix
    return [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]] as P3
  })
  return (
    <g opacity={opacity}>
      {edges.map(([i, j], k) => (
        <Line3 key={k} a={pts[i]} b={pts[j]} color={color} width={width} />
      ))}
    </g>
  )
}

/** Fuerza re-render cuando cambia algo externo (no usado por ahora). */
export function useTick(active: boolean) {
  const [t, setT] = useState(0)
  useEffect(() => {
    if (!active) return
    let raf = 0
    const loop = (now: number) => {
      setT(now / 1000)
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [active])
  return t
}

/** Los puntos 3D que marca la explicación narrada. */
function GuideSpots3D() {
  const { spots, reduced } = useGuide()
  const { project } = useScene()
  if (!spots.length) return null
  return (
    <g pointerEvents="none" data-guide-spots="">
      {spots
        .filter((s) => s.at.length === 3)
        .map((s, i) => {
          const [x, y] = project(s.at)
          return <GuideRing key={i} x={x} y={y} label={s.label} reduced={reduced} />
        })}
    </g>
  )
}
