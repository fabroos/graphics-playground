import { describe, expect, it } from 'vitest'
import { CARDS, DECK, MAX_ERRORS, META, PALETTE, PROBES, STRIP_T, TARGET_CORNERS, flatOk, lastVertex, probesMatch, routingErrors, type Pipe, type Routing } from '@/games/m03-08-tres-tuberias/logic'
import { detectTrap } from '@/games/kit/types'

const [L1, L2, L3] = META.levels

describe('Tres tuberías · N1 clasificar', () => {
  it('el mazo tiene todas las cartas una vez y de los tres tipos', () => {
    expect(new Set(DECK.map((c) => c.id))).toEqual(new Set(CARDS.map((c) => c.id)))
    for (const p of ['attribute', 'uniform', 'varying'] as Pipe[]) expect(CARDS.some((c) => c.pipe === p)).toBe(true)
  })
  it('el nombre del shader coincide con el tipo (a…, u…, v…)', () => {
    for (const c of CARDS) expect(c.name[0]).toBe({ attribute: 'a', uniform: 'u', varying: 'v' }[c.pipe])
  })
  it(`se gana con hasta ${MAX_ERRORS} errores; con uno más, no`, () => {
    const wrong = (n: number): Routing => DECK.map((c, i) => [c.id, i < n ? (c.pipe === 'uniform' ? 'attribute' : 'uniform') : c.pipe])
    expect(routingErrors(wrong(MAX_ERRORS))).toBe(MAX_ERRORS)
    expect(L1.check(wrong(MAX_ERRORS))).toBe(true)
    expect(L1.check(wrong(MAX_ERRORS + 1))).toBe(false)
  })
  it('una carta que se cae cuenta como error y no es una trampa', () => {
    const r: Routing = [[DECK[0].id, null]]
    expect(routingErrors(r)).toBe(1)
    expect(detectTrap(L1.traps, r)).toBeNull()
  })
  it('cada error de tipo cae en una trampa con explicación', () => {
    for (const c of CARDS)
      for (const p of ['attribute', 'uniform', 'varying'] as Pipe[]) {
        const t = detectTrap(L1.traps, [[c.id, p]])
        expect(t === null, `${c.id}→${p}`).toBe(c.pipe === p)
      }
  })
})

describe('Tres tuberías · N2 tres gotas', () => {
  it('las tres sondas determinan las esquinas: una sola combinación de la paleta las cumple', () => {
    const sols: number[][] = []
    for (let a = 0; a < PALETTE.length; a++) for (let b = 0; b < PALETTE.length; b++) for (let c = 0; c < PALETTE.length; c++) if (probesMatch([a, b, c]).every(Boolean)) sols.push([a, b, c])
    expect(sols).toEqual([TARGET_CORNERS])
  })
  it('en la mitad de AB, C pesa 0; en el centro, todos un tercio', () => {
    expect(PROBES.find((p) => p.id === 'ab')!.w[2]).toBe(0)
    for (const w of PROBES.find((p) => p.id === 'g')!.w) expect(w).toBeCloseTo(1 / 3)
  })
  it('la predicción correcta (0) no es trampa; las otras dos sí', () => {
    expect(detectTrap(L2.traps, { corners: [3, 3, 3], predict: 'w0' })).toBeNull()
    expect(detectTrap(L2.traps, { corners: [3, 3, 3], predict: 'w13' })?.id).toBe('avg-three')
    expect(detectTrap(L2.traps, { corners: [3, 3, 3], predict: 'w12' })?.id).toBe('half-c')
  })
})

describe('Tres tuberías · N3 sin mezclar', () => {
  it('el último vértice de cada triángulo es distinto (se puede pintar cada uno por separado)', () => {
    expect(new Set(STRIP_T.map((_, t) => lastVertex(t))).size).toBe(STRIP_T.length)
  })
  it('sin flat nunca gana, aunque los últimos vértices estén bien', () => {
    expect(flatOk({ ...(L3.solution as { flat: boolean; colors: number[] }), flat: false })).toBe(false)
  })
  it('pintar el primer vértice de cada triángulo (en vez del último) cae en la trampa', () => {
    expect(detectTrap(L3.traps, { flat: true, colors: [0, 3, 1, 3, 2, 3] })?.id).toBe('first-vertex')
  })
})
