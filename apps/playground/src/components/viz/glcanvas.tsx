'use client'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { getContext } from '@pg/gl'

/**
 * Canvas con WebGL2 crudo. `init` corre una vez (programas, buffers); `draw` corre en cada
 * render con el estado actual. El overlay (SVG) va encima con el mismo tamaño.
 */
export function GLCanvas<T>({ width, height, init, draw, children, onPointer, overlayInteractive = true }: {
  width: number
  height: number
  init: (gl: WebGL2RenderingContext) => T
  draw: (gl: WebGL2RenderingContext, ctx: T) => void
  children?: ReactNode
  onPointer?: (dx: number, dy: number) => void
  overlayInteractive?: boolean
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const state = useRef<{ gl: WebGL2RenderingContext; ctx: T } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const drawRef = useRef(draw)
  drawRef.current = draw

  useEffect(() => {
    if (!canvas.current) return
    try {
      const gl = getContext(canvas.current)
      state.current = { gl, ctx: init(gl) }
      drawRef.current(gl, state.current.ctx)
    } catch (e) {
      setError((e as Error).message)
    }
    // Sin loseContext() al desmontar: en StrictMode React monta dos veces y el segundo
    // getContext devolvería el mismo contexto ya perdido. El navegador lo libera con el canvas.
    return () => {
      state.current = null
    }
    // init solo al montar
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (state.current) draw(state.current.gl, state.current.ctx)
  })

  const drag = useRef<{ x: number; y: number } | null>(null)
  return (
    <div
      className="relative"
      style={{ touchAction: onPointer ? 'none' : undefined, cursor: onPointer ? 'grab' : undefined }}
      onPointerDown={onPointer ? (e) => { drag.current = { x: e.clientX, y: e.clientY }; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId) } : undefined}
      onPointerMove={onPointer ? (e) => { if (!drag.current) return; onPointer(e.clientX - drag.current.x, e.clientY - drag.current.y); drag.current = { x: e.clientX, y: e.clientY } } : undefined}
      onPointerUp={onPointer ? () => { drag.current = null } : undefined}
    >
      <canvas ref={canvas} width={width} height={height} style={{ width: '100%', height: 'auto', display: 'block' }} />
      {children && <div className={overlayInteractive ? 'pointer-events-none absolute inset-0 [&_svg]:pointer-events-auto' : 'pointer-events-none absolute inset-0 [&_svg]:pointer-events-none'}>{children}</div>}
      {error && (
        <div data-gl-error className="absolute inset-0 grid place-items-center bg-white/90 p-6">
          <pre className="max-w-full overflow-auto whitespace-pre-wrap font-mono text-[12px] text-rose-700">{error}</pre>
        </div>
      )}
    </div>
  )
}
