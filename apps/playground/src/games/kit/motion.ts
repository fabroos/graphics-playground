'use client'
import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react'

const QUERY = '(prefers-reduced-motion: reduce)'
function subscribe(cb: () => void) {
  if (typeof window === 'undefined' || !window.matchMedia) return () => {}
  const mq = window.matchMedia(QUERY)
  mq.addEventListener('change', cb)
  return () => mq.removeEventListener('change', cb)
}
const get = () => typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia(QUERY).matches

/** ¿El sistema pide menos movimiento? (false en el servidor) */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, get, () => false)
}

/**
 * Corre animaciones cortas con requestAnimationFrame y las cancela al desmontar.
 * `run(seg, f)` llama a `f(p)` con p de 0 a 1 y resuelve `true` al terminar (o `false` si se
 * canceló). Con movimiento reducido, cada animación dura `reducedScale` de lo normal (por defecto,
 * casi nada: salta al final), así la lógica del juego no cambia.
 */
export function useAnimator(reduced: boolean, reducedScale = 0.05) {
  const live = useRef(new Set<number>())
  const gen = useRef(0)
  useEffect(() => {
    const set = live.current
    return () => {
      gen.current++
      set.forEach((id) => cancelAnimationFrame(id))
      set.clear()
    }
  }, [])
  const run = useCallback(
    (seconds: number, f: (p: number) => void) =>
      new Promise<boolean>((resolve) => {
        const my = gen.current
        const dur = Math.max(0, seconds * (reduced ? reducedScale : 1)) * 1000
        if (dur < 17) {
          f(1)
          resolve(true)
          return
        }
        const t0 = performance.now()
        const step = (now: number) => {
          live.current.delete(id)
          if (gen.current !== my) return resolve(false)
          const p = Math.min(1, (now - t0) / dur)
          f(p)
          if (p >= 1) return resolve(true)
          id = requestAnimationFrame(step)
          live.current.add(id)
        }
        let id = requestAnimationFrame(step)
        live.current.add(id)
      }),
    [reduced, reducedScale],
  )
  /** Cancela todo lo que esté corriendo (las promesas resuelven false). */
  const cancel = useCallback(() => {
    gen.current++
    live.current.forEach((id) => cancelAnimationFrame(id))
    live.current.clear()
  }, [])
  const wait = useCallback((seconds: number) => run(seconds, () => {}), [run])
  return { run, wait, cancel }
}
