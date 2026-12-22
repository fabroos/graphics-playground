/**
 * Smoke test en un navegador real: cada lección renderiza su demo y su panel sin errores,
 * en el estado inicial, en cada paso del modo play y en cada desafío (incluida su solución).
 */
import { afterEach, describe, expect, it } from 'vitest'
import { createRoot, type Root } from 'react-dom/client'
import { act } from 'react'
import { LESSONS } from '@/lessons/registry'
import type { Lesson } from '@/lessons/types'
import type { Plain } from '@/lib/tween'

// React necesita esta bandera para act() fuera de un entorno de test "oficial".
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let root: Root | null = null
let host: HTMLDivElement | null = null
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = null
})

function render(lesson: Lesson<Plain>, state: Plain, extra: { step?: number | null; challenge?: Lesson<Plain>['challenges'][number] | null } = {}) {
  host ??= document.body.appendChild(document.createElement('div'))
  root ??= createRoot(host)
  const props = { state, set: () => {}, mode: 'free' as const, challenge: extra.challenge ?? null, step: extra.step ?? null }
  const { Demo, Panel } = lesson
  act(() =>
    root!.render(
      <div style={{ width: 1000 }}>
        <Demo {...props} />
        {Panel && <Panel {...props} />}
      </div>,
    ),
  )
  return host
}

for (const lesson of LESSONS as unknown as Lesson<Plain>[]) {
  describe(`${lesson.number} ${lesson.title}`, () => {
    it('renderiza en el estado inicial', () => {
      const el = render(lesson, lesson.initial)
      expect(el.querySelector('svg, canvas')).not.toBeNull()
      expect(el.textContent?.length).toBeGreaterThan(0)
      // las demos con WebGL no deben mostrar errores de shader/contexto
      expect(el.querySelector('[data-gl-error]')?.textContent ?? null).toBeNull()
    })

    it('renderiza cada paso del modo play', () => {
      let state: Plain = { ...lesson.initial }
      lesson.steps.forEach((step, i) => {
        state = { ...state, ...step.state }
        const el = render(lesson, state, { step: i })
        expect(el.querySelector('svg, canvas'), `paso ${i}`).not.toBeNull()
      })
    })

    it('renderiza las demos de "¿Dónde se usa?"', () => {
      for (const u of lesson.uses ?? []) {
        if (!u.Demo) continue
        const D = u.Demo
        host ??= document.body.appendChild(document.createElement('div'))
        root ??= createRoot(host)
        act(() => root!.render(<div style={{ width: 560 }}><D /></div>))
        expect(host.querySelector('svg, canvas'), u.title).not.toBeNull()
        expect(host.querySelector('[data-gl-error]')?.textContent ?? null, u.title).toBeNull()
      }
    })

    it('renderiza cada desafío y su solución', () => {
      for (const ch of lesson.challenges) {
        const start = { ...lesson.initial, ...ch.setup }
        render(lesson, start, { challenge: ch })
        const el = render(lesson, { ...start, ...ch.solution }, { challenge: ch })
        expect(el.querySelector('svg, canvas'), ch.id).not.toBeNull()
      }
    })
  })
}
