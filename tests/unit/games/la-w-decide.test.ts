import { describe, expect, it } from 'vitest'
import { detectTrap } from '@/games/kit/types'
import {
  COPY_W,
  DOCK,
  ITEMS,
  META,
  P,
  SUN_Y,
  T,
  VEL,
  arrowAfter,
  dockAfter,
  landing,
  placeAfter,
  project,
  rocksAfter,
  sailEnd,
  translate,
  vanish,
  type WInput,
} from '@/games/m04-02-la-w-decide/logic'

const [L1, L2, L3] = META.levels
const correct = L1.solution as WInput
const close = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-9

describe('La w decide · N1 ¿lugar o dirección?', () => {
  it('hay 3 lugares y 3 direcciones, y cada dirección tiene un ancla', () => {
    expect(ITEMS.filter((i) => i.w === 1)).toHaveLength(3)
    expect(ITEMS.filter((i) => i.w === 0).every((i) => i.anchor)).toBe(true)
  })
  it('la traslación mueve con w = 1 y no toca con w = 0', () => {
    expect(translate(T, [1, 2], 1)).toEqual([1 + T[0], 2 + T[1]])
    expect(translate(T, [1, 2], 0)).toEqual([1, 2])
  })
  it('bien marcado, el barco llega al muelle; con la velocidad en w = 1, a las rocas', () => {
    expect(close(sailEnd(correct), dockAfter())).toBe(true)
    expect(close(sailEnd({ ...correct, vel: 1 }), rocksAfter())).toBe(true)
    expect(close(DOCK, [VEL[0] - 3.2, VEL[1] - 0.8])).toBe(true)
  })
  it('una dirección con w = 1 cambia de largo y de sentido (la flecha se estira)', () => {
    for (const it of ITEMS.filter((i) => i.w === 0)) {
      const bad = arrowAfter({ [it.id]: 1 }, it.id)
      expect(close(bad, it.v)).toBe(false)
      expect(close(arrowAfter({ [it.id]: 0 }, it.id), it.v)).toBe(true)
    }
  })
  it('un lugar con w = 0 se queda atrás', () => {
    for (const it of ITEMS.filter((i) => i.w === 1)) {
      expect(close(placeAfter({ [it.id]: 0 }, it.id), it.v)).toBe(true)
      expect(close(placeAfter({ [it.id]: 1 }, it.id), translate(T, it.v, 1))).toBe(true)
    }
  })
  it('cualquier error en una sola cosa cae en la trampa que le corresponde', () => {
    for (const it of ITEMS) {
      const s: WInput = { ...correct, [it.id]: it.w === 1 ? 0 : 1 }
      expect(L1.check(s)).toBe(false)
      expect(detectTrap(L1.traps, s)?.id).toBe(it.w === 1 ? 'place-as-dir' : 'dir-as-place')
    }
  })
  it('si falta marcar algo no gana ni es una trampa (se acabó el tiempo)', () => {
    const s: WInput = { ...correct, faro: null }
    expect(L1.check(s)).toBe(false)
    expect(detectTrap(L1.traps, s)).toBeNull()
  })
  it('de las 64 combinaciones, gana una sola', () => {
    let wins = 0
    for (let m = 0; m < 64; m++) {
      const s: WInput = Object.fromEntries(ITEMS.map((it, k) => [it.id, ((m >> k) & 1) as 0 | 1]))
      if (L1.check(s)) wins++
      else expect(detectTrap(L1.traps, s)).not.toBeNull()
    }
    expect(wins).toBe(1)
  })
})

describe('La w decide · N2 el mismo punto', () => {
  it('las copias bien puestas caen en el punto original al dividir por w', () => {
    const sol = L2.solution as { copies: [number, number][] }
    sol.copies.forEach((c, i) => expect(close(landing(c, COPY_W[i]), P)).toBe(true))
  })
  it('las soluciones caen en la grilla de los steppers (0.25)', () => {
    for (const w of COPY_W) for (const v of [P[0] * w, P[1] * w]) expect(Math.abs(v / 0.25 - Math.round(v / 0.25))).toBeLessThan(1e-9)
  })
  it('sin escalar o sumando, la copia cae en otro punto', () => {
    expect(close(landing([P[0], P[1]], 2), P)).toBe(false)
    expect(close(landing([P[0] + 1, P[1] + 1], 2), P)).toBe(false)
  })
  it('sumar y multiplicar no coinciden para ninguna w (si no, la trampa de sumar sería ambigua)', () => {
    for (const w of COPY_W) expect(close([P[0] + w - 1, P[1] + w - 1], [P[0] * w, P[1] * w])).toBe(false)
  })
  it('para cada w, solo una (x, y) de la grilla gana', () => {
    COPY_W.forEach((w, i) => {
      let wins = 0
      for (let x = -16; x <= 16; x++)
        for (let y = -16; y <= 16; y++) {
          const copies = (L2.solution as { copies: [number, number][] }).copies.map((c, j) => (j === i ? ([x / 4, y / 4] as const) : c))
          if (L2.check({ copies })) wins++
        }
      expect(wins).toBe(1)
    })
  })
})

describe('La w decide · N3 punto de fuga', () => {
  it('la fuga es (0, 1/p) y no depende de la traslación', () => {
    expect(vanish({ p: 0.5, ty: 0 })).toEqual([0, 2])
    expect(vanish({ p: 0.5, ty: 1 })).toEqual([0, 2])
    expect(vanish({ p: 0, ty: 0 })).toBeNull()
  })
  it('las vías lejanas se acercan a la fuga', () => {
    const far = project({ p: 1 / SUN_Y, ty: 0 }, 0.6, 1e6)
    expect(Math.abs(far[0])).toBeLessThan(1e-4)
    expect(Math.abs(far[1] - SUN_Y)).toBeLessThan(1e-4)
  })
  it('con ty el arranque se despega de y = 0', () => {
    expect(project({ p: 0.5, ty: 1 }, 0.6, 0)[1]).toBe(1)
    expect(project({ p: 0.5, ty: 0 }, 0.6, 0)[1]).toBe(0)
  })
  it('p = 1/y está en la grilla del stepper (0.05) y gana solo con ty = 0', () => {
    const p = 1 / SUN_Y
    expect(Math.abs(p / 0.05 - Math.round(p / 0.05))).toBeLessThan(1e-9)
    expect(L3.check({ p: Math.round(p / 0.05) * 0.05, ty: 0 })).toBe(true)
    for (let k = 0; k <= 50; k++) for (const ty of [-1, -0.5, 0.25, 1]) expect(L3.check({ p: k * 0.05, ty })).toBe(false)
  })
  it('p = altura del sol cae en la trampa, y la fuga queda en 1/altura', () => {
    expect(detectTrap(L3.traps, { p: SUN_Y, ty: 0 })?.id).toBe('p-is-y')
    expect(vanish({ p: SUN_Y, ty: 0 })![1]).toBeCloseTo(1 / SUN_Y)
  })
})
