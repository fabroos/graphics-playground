import { describe, expect, it } from 'vitest'
import { detectTrap } from '@/games/kit/types'
import { CRANES, HOOK, ID, META, apply, cardAff, compose, hookBeforeR, mul, predictOptions, sameAff, type CraneInput } from '@/games/m01-11-la-grua/logic'

const arrangements = (ids: string[], n: number): string[][] =>
  n === 0 ? [[]] : ids.flatMap((id) => arrangements(ids.filter((x) => x !== id), n - 1).map((rest) => [id, ...rest]))

describe('La grúa · matrices', () => {
  it('mul aplica primero la de la derecha', () => {
    const T = cardAff({ id: 't', kind: 'T', x: 3, y: 0 })
    const R = cardAff({ id: 'r', kind: 'R', deg: 90 })
    expect(apply(mul(T, R), [1, 0])).toEqual([3, 1].map((v) => expect.closeTo(v, 9)) as never)
    expect(apply(mul(R, T), [1, 0])[1]).toBeCloseTo(4)
  })
  it('compose con stage 0 es la identidad y con stage = n es la matriz completa', () => {
    const lv = CRANES[1]
    const s = ['t', 'r', 's']
    expect(sameAff(compose(lv.cards, s, 0), ID)).toBe(true)
    expect(sameAff(compose(lv.cards, s, 3), compose(lv.cards, s))).toBe(true)
  })
  it('compose aplica primero el último casillero (stage 1 = solo la carta de la derecha)', () => {
    const lv = CRANES[0]
    expect(sameAff(compose(lv.cards, ['t', 'r'], 1), cardAff(lv.cards[1]))).toBe(true)
  })
})

META.levels.forEach((level, li) => {
  const lv = CRANES[li]
  const all = arrangements(lv.cards.map((c) => c.id), lv.slots)
  describe(`La grúa · N${li + 1} ${level.title}`, () => {
    it('de todos los órdenes posibles, gana uno solo', () => {
      expect(all.filter((slots) => level.check({ slots }))).toEqual([(level.solution as CraneInput).slots])
    })
    it('cada orden equivocado cae en una trampa (salvo las dos rotaciones que se cancelan, en N3)', () => {
      const untrapped = all.filter((slots) => !level.check({ slots }) && !detectTrap(level.traps, { slots })).map((s) => s.join())
      expect(untrapped).toEqual(li === 2 ? ['r,rm,tm', 'rm,r,tm'] : [])
    })
    it('con casilleros vacíos no gana ni cae en trampas', () => {
      const slots = Array(lv.slots).fill(null)
      expect(level.check({ slots })).toBe(false)
      expect(detectTrap(level.traps, { slots })).toBeNull()
    })
    it('la predicción ofrece tu resultado y el correcto, sin repetir', () => {
      const sol = level.solution as CraneInput
      for (const slots of all) {
        const opts = predictOptions(lv, { slots }, sol)
        expect(opts.some((o) => sameAff(o, compose(lv.cards, slots)))).toBe(true)
        expect(opts.some((o) => sameAff(o, lv.target))).toBe(true)
        for (let i = 0; i < opts.length; i++) for (let j = i + 1; j < opts.length; j++) expect(sameAff(opts[i], opts[j])).toBe(false)
      }
    })
  })
})

describe('La grúa · lo que muestra cada trampa', () => {
  it('N1: con el orden al revés el contenedor termina en la torre (arco de radio 3)', () => {
    const lv = CRANES[0]
    const c = apply(compose(lv.cards, ['r', 't']), [0, 0])
    expect(Math.hypot(c[0], c[1])).toBeCloseTo(3)
    const [x0, y0, x1, y1] = lv.obstacles[0].r
    expect(c[0] > x0 && c[0] < x1 && c[1] > y0 && c[1] < y1).toBe(true)
  })
  it('N2: escalar después de girar deforma (los lados dejan de ser perpendiculares)', () => {
    const lv = CRANES[1]
    const perpendicular = (slots: string[]) => {
      const M = compose(lv.cards, slots)
      return Math.abs(M[0] * M[2] + M[1] * M[3]) < 1e-9
    }
    expect(perpendicular(['t', 'r', 's'])).toBe(true)
    expect(perpendicular(['t', 's', 'r'])).toBe(false)
  })
  it('N3: en la solución el gancho está en el origen cuando gira, y queda en su lugar', () => {
    const lv = CRANES[2]
    const sol = (META.levels[2].solution as CraneInput)
    expect(hookBeforeR(sol)).toEqual([0, 0].map((v) => expect.closeTo(v, 9)) as never)
    const h = apply(compose(lv.cards, sol.slots), HOOK)
    expect(h[0]).toBeCloseTo(HOOK[0])
    expect(h[1]).toBeCloseTo(HOOK[1])
  })
  it('N3: el orden espejado aleja el gancho a 2p antes de girar', () => {
    const h = hookBeforeR({ slots: ['tm', 'r', 'tp'] })!
    expect(h[0]).toBeCloseTo(2 * HOOK[0])
    expect(h[1]).toBeCloseTo(2 * HOOK[1])
  })
})
