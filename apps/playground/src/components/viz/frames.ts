'use client'
/** Relojes para las demos animadas chiquitas ("¿Dónde se usa?"). */
import { useEffect, useRef, useState, type RefObject } from 'react'

/**
 * Llama a `tick(segundos desde que empezó)` en cada frame, solo mientras `ref` está en pantalla
 * (así una página con varias demos no anima lo que no se ve).
 */
export function useVisibleFrames(ref: RefObject<Element | null>, tick: (t: number) => void) {
  const cb = useRef(tick)
  cb.current = tick
  useEffect(() => {
    const el = ref.current
    if (!el) return
    let raf = 0
    let on = false
    const t0 = performance.now()
    const loop = (now: number) => {
      cb.current((now - t0) / 1000)
      raf = requestAnimationFrame(loop)
    }
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting && !on) {
        on = true
        raf = requestAnimationFrame(loop)
      } else if (!e.isIntersecting && on) {
        on = false
        cancelAnimationFrame(raf)
      }
    })
    io.observe(el)
    return () => {
      io.disconnect()
      cancelAnimationFrame(raf)
    }
  }, [ref])
}

/** Segundos desde el montaje, actualizados cada frame (arranca en 0: el render del servidor coincide). */
export function useTime() {
  const [t, setT] = useState(0)
  useEffect(() => {
    let raf = 0
    const t0 = performance.now()
    const tick = (now: number) => {
      setT((now - t0) / 1000)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [])
  return t
}
