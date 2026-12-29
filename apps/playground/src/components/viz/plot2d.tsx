'use client'
import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState, type ReactNode, type PointerEvent as RPointerEvent } from 'react'
import { C } from './colors'
import { useGuide } from './guide-context'

export type P2 = readonly [number, number] | number[]

interface PlotCtx {
  sx: (x: number) => number
  sy: (y: number) => number
  /** pixeles por unidad */
  k: number
  toWorld: (clientX: number, clientY: number) => [number, number]
  arrowId: (color: string) => string
  registerColor: (color: string) => void
  view: View
}
const Ctx = createContext<PlotCtx | null>(null)
export const usePlot = () => {
  const c = useContext(Ctx)
  if (!c) throw new Error('usePlot fuera de <Plot2D>')
  return c
}

export interface View {
  x: [number, number]
  y: [number, number]
}

interface Plot2DProps {
  view: View
  width?: number
  height?: number
  grid?: number | false
  axes?: boolean
  ticks?: boolean
  children?: ReactNode
  className?: string
  onBackgroundPointer?: (p: [number, number], e: RPointerEvent<SVGRectElement>) => void
  ariaLabel?: string
  /** Sin fondo: para superponer sobre un canvas. */
  transparent?: boolean
}

/** Lienzo 2D en coordenadas del mundo (y hacia arriba). */
const px = (v: number) => Math.round(v * 100) / 100

export function Plot2D({ view, width = 640, height = 480, grid = 1, axes = true, ticks = true, children, className, onBackgroundPointer, ariaLabel, transparent }: Plot2DProps) {
  const svgRef = useRef<SVGSVGElement>(null)
  const uid = useId().replace(/:/g, '')
  const [colors, setColors] = useState<string[]>(() => Object.values(C))
  const k = width / (view.x[1] - view.x[0])
  // Redondeo a 1/100 px: Node y el navegador difieren en los últimos dígitos de sin/cos y eso rompe la hidratación.
  const sx = useCallback((x: number) => px(((x - view.x[0]) / (view.x[1] - view.x[0])) * width), [view.x, width])
  const sy = useCallback((y: number) => px(height - ((y - view.y[0]) / (view.y[1] - view.y[0])) * height), [view.y, height])
  const toWorld = useCallback(
    (cx: number, cy: number): [number, number] => {
      const svg = svgRef.current
      if (!svg) return [0, 0]
      const pt = svg.createSVGPoint()
      pt.x = cx
      pt.y = cy
      const m = svg.getScreenCTM()
      const p = m ? pt.matrixTransform(m.inverse()) : pt
      return [view.x[0] + (p.x / width) * (view.x[1] - view.x[0]), view.y[0] + ((height - p.y) / height) * (view.y[1] - view.y[0])]
    },
    [view.x, view.y, width, height],
  )
  const registerColor = useCallback((color: string) => {
    setColors((cs) => (cs.includes(color) ? cs : [...cs, color]))
  }, [])
  const arrowId = useCallback((color: string) => `ah-${uid}-${color.replace('#', '')}`, [uid])
  const ctx = useMemo(() => ({ sx, sy, k, toWorld, arrowId, registerColor, view }), [sx, sy, k, toWorld, arrowId, registerColor, view])

  const gridLines: ReactNode[] = []
  if (grid) {
    for (let x = Math.ceil(view.x[0] / grid) * grid; x <= view.x[1] + 1e-9; x += grid)
      gridLines.push(<line key={`gx${x}`} x1={sx(x)} x2={sx(x)} y1={0} y2={height} stroke={C.grid} strokeWidth={1} />)
    for (let y = Math.ceil(view.y[0] / grid) * grid; y <= view.y[1] + 1e-9; y += grid)
      gridLines.push(<line key={`gy${y}`} y1={sy(y)} y2={sy(y)} x1={0} x2={width} stroke={C.grid} strokeWidth={1} />)
  }
  const tickLabels: ReactNode[] = []
  if (axes && ticks && grid) {
    const stepT = grid * Math.max(1, Math.round(60 / (k * grid)))
    for (let x = Math.ceil(view.x[0] / stepT) * stepT; x <= view.x[1]; x += stepT)
      if (Math.abs(x) > 1e-9) tickLabels.push(<text key={`tx${x}`} x={sx(x)} y={Math.min(height - 4, Math.max(12, sy(0) + 14))} fontSize={10} fill={C.muted} textAnchor="middle" className="font-mono">{+x.toFixed(2)}</text>)
    for (let y = Math.ceil(view.y[0] / stepT) * stepT; y <= view.y[1]; y += stepT)
      if (Math.abs(y) > 1e-9) tickLabels.push(<text key={`ty${y}`} x={Math.min(width - 4, Math.max(4, sx(0) - 6))} y={sy(y) + 3} fontSize={10} fill={C.muted} textAnchor="end" className="font-mono">{+y.toFixed(2)}</text>)
  }

  return (
    <svg ref={svgRef} viewBox={`0 0 ${width} ${height}`} className={className} style={{ width: '100%', height: 'auto', display: 'block', touchAction: 'none', userSelect: 'none' }} role="img" aria-label={ariaLabel}>
      <defs>
        {colors.map((c) => (
          <marker key={c} id={arrowId(c)} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="13" markerHeight="13" orient="auto-start-reverse" markerUnits="userSpaceOnUse">
            <path d="M0,0.5 L10,5 L0,9.5 L2.6,5 z" fill={c} />
          </marker>
        ))}
      </defs>
      <rect x={0} y={0} width={width} height={height} fill={transparent ? 'transparent' : C.bg} pointerEvents={transparent && !onBackgroundPointer ? 'none' : undefined} onPointerDown={onBackgroundPointer ? (e) => onBackgroundPointer(toWorld(e.clientX, e.clientY), e) : undefined} />
      <g pointerEvents="none">
        {gridLines}
        {axes && (
          <>
            <line x1={0} x2={width} y1={sy(0)} y2={sy(0)} stroke="#d4d4d8" strokeWidth={1.25} />
            <line y1={0} y2={height} x1={sx(0)} x2={sx(0)} stroke="#d4d4d8" strokeWidth={1.25} />
          </>
        )}
        {tickLabels}
      </g>
      <Ctx.Provider value={ctx}>
        {children}
        <GuideSpots2D />
      </Ctx.Provider>
    </svg>
  )
}

interface StrokeProps {
  color?: string
  width?: number
  dashed?: boolean
  opacity?: number
}

export function Arrow({ from = [0, 0], to, color = C.ink, width = 2.75, dashed, opacity = 1, label, labelOffset = [10, -10] }: StrokeProps & { from?: P2; to: P2; label?: ReactNode; labelOffset?: [number, number] }) {
  const { sx, sy, arrowId, registerColor } = usePlot()
  useEffect(() => registerColor(color), [color, registerColor])
  const len = Math.hypot(sx(to[0]) - sx(from[0]), sy(to[1]) - sy(from[1]))
  return (
    <g opacity={opacity} pointerEvents="none">
      {len > 1 && (
        <line x1={sx(from[0])} y1={sy(from[1])} x2={sx(to[0])} y2={sy(to[1])} stroke={color} strokeWidth={width} strokeLinecap="round" strokeDasharray={dashed ? '6 6' : undefined} markerEnd={len > 10 ? `url(#${arrowId(color)})` : undefined} />
      )}
      {label && (
        <text x={sx(to[0]) + labelOffset[0]} y={sy(to[1]) + labelOffset[1]} fill={color} fontSize={15} fontWeight={600} className="font-mono">
          {label}
        </text>
      )}
    </g>
  )
}

export function Segment({ a, b, color = C.ink, width = 2, dashed, opacity = 1 }: StrokeProps & { a: P2; b: P2 }) {
  const { sx, sy } = usePlot()
  return <line x1={sx(a[0])} y1={sy(a[1])} x2={sx(b[0])} y2={sy(b[1])} stroke={color} strokeWidth={width} strokeDasharray={dashed ? '5 5' : undefined} opacity={opacity} strokeLinecap="round" pointerEvents="none" />
}

/** Recta infinita que pasa por p con dirección d (recortada al view). */
export function InfiniteLine({ p, d, color = C.muted, width = 1.25, dashed = true }: StrokeProps & { p: P2; d: P2 }) {
  const { view } = usePlot()
  const L = (view.x[1] - view.x[0] + view.y[1] - view.y[0]) * 2
  const n = Math.hypot(d[0], d[1]) || 1
  return <Segment a={[p[0] - (d[0] / n) * L, p[1] - (d[1] / n) * L]} b={[p[0] + (d[0] / n) * L, p[1] + (d[1] / n) * L]} color={color} width={width} dashed={dashed} />
}

export function Dot({ at, color = C.ink, r = 4.5, label, labelOffset = [8, -8], hollow }: { at: P2; color?: string; r?: number; label?: ReactNode; labelOffset?: [number, number]; hollow?: boolean }) {
  const { sx, sy } = usePlot()
  return (
    <g pointerEvents="none">
      <circle cx={sx(at[0])} cy={sy(at[1])} r={r} fill={hollow ? C.bg : color} stroke={color} strokeWidth={hollow ? 2 : 0} />
      {label && (
        <text x={sx(at[0]) + labelOffset[0]} y={sy(at[1]) + labelOffset[1]} fill={color} fontSize={13} fontWeight={600} className="font-mono">
          {label}
        </text>
      )}
    </g>
  )
}

/** Punto arrastrable. `snap` redondea a esa grilla. */
export function Handle({ at, onChange, color = C.ink, r = 7, snap = 0, label, disabled, constrain }: { at: P2; onChange: (p: [number, number]) => void; color?: string; r?: number; snap?: number; label?: ReactNode; disabled?: boolean; constrain?: (p: [number, number]) => [number, number] }) {
  const { sx, sy, toWorld } = usePlot()
  const [active, setActive] = useState(false)
  const [hover, setHover] = useState(false)
  const move = (e: RPointerEvent<SVGCircleElement>) => {
    let p = toWorld(e.clientX, e.clientY)
    if (snap) p = [Math.round(p[0] / snap) * snap, Math.round(p[1] / snap) * snap]
    if (constrain) p = constrain(p)
    onChange(p)
  }
  return (
    <g>
      <circle cx={sx(at[0])} cy={sy(at[1])} r={active || hover ? r + 7 : r + 3} fill={color} opacity={active ? 0.18 : hover ? 0.12 : 0.08} pointerEvents="none" style={{ transition: 'r 160ms cubic-bezier(.16,1,.3,1), opacity 160ms' }} />
      <circle cx={sx(at[0])} cy={sy(at[1])} r={r + 2} fill="none" stroke={color} strokeWidth={2} pointerEvents="none" />
      {label && (
        <text x={sx(at[0]) + 12} y={sy(at[1]) - 12} fill={color} fontSize={15} fontWeight={600} className="font-mono" pointerEvents="none">
          {label}
        </text>
      )}
      {!disabled && (
        <circle
          data-handle
          cx={sx(at[0])}
          cy={sy(at[1])}
          r={r + 12}
          fill="transparent"
          style={{ cursor: active ? 'grabbing' : 'grab' }}
          onPointerEnter={() => setHover(true)}
          onPointerLeave={() => setHover(false)}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId)
            setActive(true)
            e.stopPropagation()
          }}
          onPointerMove={(e) => active && move(e)}
          onPointerUp={(e) => {
            e.currentTarget.releasePointerCapture(e.pointerId)
            setActive(false)
          }}
        />
      )}
    </g>
  )
}

export function Circle({ c, r, color = C.muted, fill = 'none', width = 1.5, dashed, opacity = 1 }: StrokeProps & { c: P2; r: number; fill?: string }) {
  const { sx, sy, k } = usePlot()
  return <circle cx={sx(c[0])} cy={sy(c[1])} r={Math.max(0, r * k)} fill={fill} stroke={color} strokeWidth={width} strokeDasharray={dashed ? '5 5' : undefined} opacity={opacity} pointerEvents="none" />
}

/** Arco de ángulo (radianes, antihorario desde +x) en radio r (unidades del mundo). */
export function Arc({ c = [0, 0], r, start, end, color = C.ink, fill, width = 1.75, label, labelR }: { c?: P2; r: number; start: number; end: number; color?: string; fill?: string; width?: number; label?: ReactNode; labelR?: number }) {
  const { sx, sy, k } = usePlot()
  const R = px(r * k)
  // redondeado igual que sx/sy: con ángulos irracionales, Node y el navegador difieren en los últimos dígitos
  const p0 = [px(sx(c[0]) + R * Math.cos(start)), px(sy(c[1]) - R * Math.sin(start))]
  const p1 = [px(sx(c[0]) + R * Math.cos(end)), px(sy(c[1]) - R * Math.sin(end))]
  const sweep = end - start
  const large = Math.abs(sweep) > Math.PI ? 1 : 0
  const dir = sweep > 0 ? 0 : 1
  const d = `M${p0[0]},${p0[1]} A${R},${R} 0 ${large} ${dir} ${p1[0]},${p1[1]}`
  const mid = (start + end) / 2
  const lr = (labelR ?? r * 1.45) * k
  return (
    <g pointerEvents="none">
      {fill && Math.abs(sweep) > 1e-4 && <path d={`M${sx(c[0])},${sy(c[1])} L${p0[0]},${p0[1]} A${R},${R} 0 ${large} ${dir} ${p1[0]},${p1[1]} Z`} fill={fill} />}
      {Math.abs(sweep) > 1e-4 && <path d={d} fill="none" stroke={color} strokeWidth={width} />}
      {label && (
        <text x={px(sx(c[0]) + lr * Math.cos(mid))} y={px(sy(c[1]) - lr * Math.sin(mid) + 4)} fill={color} fontSize={13} textAnchor="middle" className="font-mono" fontWeight={600}>
          {label}
        </text>
      )}
    </g>
  )
}

export function Polygon({ points, fill = 'none', stroke = C.ink, width = 1.75, dashed, opacity = 1 }: { points: P2[]; fill?: string; stroke?: string; width?: number; dashed?: boolean; opacity?: number }) {
  const { sx, sy } = usePlot()
  return <polygon points={points.map((p) => `${sx(p[0])},${sy(p[1])}`).join(' ')} fill={fill} stroke={stroke} strokeWidth={width} strokeDasharray={dashed ? '6 5' : undefined} strokeLinejoin="round" opacity={opacity} pointerEvents="none" />
}

export function Polyline({ points, color = C.ink, width = 2.25, dashed, opacity = 1 }: StrokeProps & { points: P2[] }) {
  const { sx, sy } = usePlot()
  return <polyline points={points.map((p) => `${sx(p[0])},${sy(p[1])}`).join(' ')} fill="none" stroke={color} strokeWidth={width} strokeDasharray={dashed ? '6 5' : undefined} strokeLinejoin="round" strokeLinecap="round" opacity={opacity} pointerEvents="none" />
}

export function FunctionPlot({ f, x0, x1, n = 200, color = C.ink, width = 2.5, dashed, opacity }: StrokeProps & { f: (x: number) => number; x0?: number; x1?: number; n?: number }) {
  const { view } = usePlot()
  const a = x0 ?? view.x[0], b = x1 ?? view.x[1]
  const pts: [number, number][] = []
  for (let i = 0; i <= n; i++) {
    const x = a + ((b - a) * i) / n
    const y = f(x)
    if (Number.isFinite(y)) pts.push([x, y])
  }
  return <Polyline points={pts} color={color} width={width} dashed={dashed} opacity={opacity} />
}

export function Text({ at, children, color = C.ink, size = 13, anchor = 'start', dx = 0, dy = 0, weight = 500, mono = true, halo = 'white' }: { at: P2; children: ReactNode; color?: string; size?: number; anchor?: 'start' | 'middle' | 'end'; dx?: number; dy?: number; weight?: number; mono?: boolean; halo?: string }) {
  const { sx, sy } = usePlot()
  return (
    <text x={sx(at[0]) + dx} y={sy(at[1]) + dy} fill={color} fontSize={size} textAnchor={anchor} fontWeight={weight} className={mono ? 'font-mono' : undefined} pointerEvents="none" style={{ paintOrder: 'stroke', stroke: halo, strokeWidth: 4, strokeLinejoin: 'round' }}>
      {children}
    </text>
  )
}

/** Marca de ángulo recto en `at` entre las direcciones u y v. */
export function RightAngle({ at, u, v, size = 0.25, color = C.ink }: { at: P2; u: P2; v: P2; size?: number; color?: string }) {
  const nu = Math.hypot(u[0], u[1]) || 1, nv = Math.hypot(v[0], v[1]) || 1
  const a = [at[0] + (u[0] / nu) * size, at[1] + (u[1] / nu) * size]
  const b = [a[0] + (v[0] / nv) * size, a[1] + (v[1] / nv) * size]
  const c = [at[0] + (v[0] / nv) * size, at[1] + (v[1] / nv) * size]
  return <Polyline points={[a, b, c]} color={color} width={1.5} />
}

/** Mancha translúcida para resaltar un objetivo de desafío. */
export function TargetRing({ at, r = 0.25, color = C.d }: { at: P2; r?: number; color?: string }) {
  const { sx, sy, k } = usePlot()
  return (
    <g pointerEvents="none">
      <circle cx={sx(at[0])} cy={sy(at[1])} r={r * k} fill={color} opacity={0.12} />
      <circle cx={sx(at[0])} cy={sy(at[1])} r={r * k} fill="none" stroke={color} strokeWidth={1.5} strokeDasharray="4 4" className="pg-spin" style={{ transformOrigin: `${sx(at[0])}px ${sy(at[1])}px` }} />
    </g>
  )
}

/** Los puntos que marca la explicación narrada (anillos que laten, encima de todo). */
function GuideSpots2D() {
  const { spots, reduced } = useGuide()
  const { sx, sy } = usePlot()
  if (!spots.length) return null
  return (
    <g pointerEvents="none" data-guide-spots="">
      {spots
        .filter((s) => s.at.length === 2)
        .map((s, i) => (
          <GuideRing key={i} x={sx(s.at[0])} y={sy(s.at[1])} label={s.label} reduced={reduced} />
        ))}
    </g>
  )
}

/** Un anillo resaltado en coordenadas de pantalla del SVG (lo usan Plot2D y Scene3D). */
export function GuideRing({ x, y, label, reduced }: { x: number; y: number; label?: string; reduced: boolean }) {
  return (
    <g transform={`translate(${px(x)} ${px(y)})`}>
      <circle r={17} fill="none" stroke={C.d} strokeWidth={3} opacity={0.95} />
      {!reduced && <circle r={17} fill="none" stroke={C.d} strokeWidth={2} className="pg-guide-pulse" />}
      {label && (
        <text x={24} y={-16} fontSize={13} fontWeight={650} fill={C.d} stroke="white" strokeWidth={4} paintOrder="stroke" className="font-mono">
          {label}
        </text>
      )}
    </g>
  )
}
