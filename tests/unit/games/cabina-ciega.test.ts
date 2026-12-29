import { describe, expect, it } from 'vitest'
import { detectTrap } from '@/games/kit/types'
import {
  ADV_STEP,
  GOAL_LOCAL,
  HELM_MAX,
  HELM_STEP,
  L1_ROUNDS,
  L2_ROUNDS,
  LIGHTHOUSE,
  META,
  START,
  TAP_OK,
  TAP_TRAP,
  TURN_STEP,
  arrived,
  axes,
  bearing,
  buoyOf,
  dist,
  dot,
  helmEnd,
  helmHits,
  helmProgress,
  helmWrong,
  inMap,
  shipAfter,
  tapProgress,
  tapWrong,
  toLocal,
  toWorld,
  type CabinInput,
  type HelmInput,
  type Move,
  type TapInput,
  type V2,
} from '@/games/m01-12-cabina-ciega/logic'

const [L1, L2, L3] = META.levels

describe('Cabina · el frame', () => {
  it('u y v son unitarios y perpendiculares, y v es u girado 90° (la izquierda)', () => {
    for (const h of [0, 30, 90, 150, -60]) {
      const { u, v } = axes({ o: [0, 0], h })
      expect(Math.hypot(...u)).toBeCloseTo(1)
      expect(dot(u, v)).toBeCloseTo(0)
      expect(u[0] * v[1] - u[1] * v[0]).toBeCloseTo(1)
    }
  })
  it('toLocal es la inversa de toWorld', () => {
    const s = { o: [1.2, -0.7] as V2, h: 37 }
    for (const l of [[2, 1], [-1, 0.5], [0, -3]] as V2[]) {
      const back = toLocal(s, toWorld(s, l))
      expect(back[0]).toBeCloseTo(l[0])
      expect(back[1]).toBeCloseTo(l[1])
    }
  })
  it('sin rotación, local = P − o (la idea ingenua solo vale ahí)', () => {
    const s = { o: [1, 2] as V2, h: 0 }
    expect(toLocal(s, [3, 5])).toEqual([2, 3])
  })
})

describe('Cabina · N1 local → mundo', () => {
  it('todas las boyas y todas las respuestas equivocadas caen en el mapa', () => {
    for (const r of L1_ROUNDS) {
      expect(inMap(buoyOf(r), 0.2)).toBe(true)
      for (const p of Object.values(tapWrong(r))) expect(inMap(p, 0.2)).toBe(true)
    }
  })
  it('cada respuesta equivocada está lejos de la boya (no se confunde con acertar)', () => {
    for (const r of L1_ROUNDS) for (const p of Object.values(tapWrong(r))) expect(dist(p, buoyOf(r))).toBeGreaterThan(TAP_OK + TAP_TRAP)
  })
  it('las respuestas equivocadas de cada ronda no se pisan entre ellas', () => {
    for (const r of L1_ROUNDS) {
      const w = Object.values(tapWrong(r))
      for (let i = 0; i < w.length; i++) for (let j = i + 1; j < w.length; j++) expect(dist(w[i], w[j])).toBeGreaterThan(2 * TAP_TRAP)
    }
  })
  it('en cada ronda, cada idea equivocada cae en su trampa', () => {
    L1_ROUNDS.forEach((r, k) => {
      const before = L1_ROUNDS.slice(0, k).map(buoyOf)
      const w = tapWrong(r)
      const ids = { notRotated: 'not-rotated', fromOrigin: 'from-origin', leftRight: 'left-right' } as const
      for (const key of Object.keys(ids) as Array<keyof typeof ids>) {
        const s: TapInput = { taps: [...before, w[key]] }
        expect(detectTrap(L1.traps, s)?.id, `ronda ${k + 1} ${key}`).toBe(ids[key])
      }
    })
  })
  it('un toque errado no avanza a la boya siguiente', () => {
    expect(tapProgress([buoyOf(L1_ROUNDS[0]), [4.5, 3], buoyOf(L1_ROUNDS[1])])).toBe(2)
  })
})

describe('Cabina · N2 mundo → local', () => {
  it('la orden correcta está en el paso del timón y dentro del rango', () => {
    for (const r of L2_ROUNDS) {
      const l = toLocal(r.ship, r.buoy)
      for (const c of l) {
        expect(Math.abs(c / HELM_STEP - Math.round(c / HELM_STEP))).toBeLessThan(1e-9)
        expect(Math.abs(c)).toBeLessThanOrEqual(HELM_MAX)
      }
    }
  })
  it('las naves, las boyas y adónde llevan las órdenes equivocadas caen en el mapa', () => {
    for (const r of L2_ROUNDS) {
      expect(inMap(r.ship.o)).toBe(true)
      expect(inMap(r.buoy)).toBe(true)
      for (const c of Object.values(helmWrong(r))) expect(inMap(helmEnd(r, c))).toBe(true)
    }
  })
  it('P − o como orden lleva a otro lado (la nave está girada), pero la nave sin girar llegaría', () => {
    for (const r of L2_ROUNDS) {
      const c = helmWrong(r).notRotated
      expect(helmHits(r, c)).toBe(false)
      expect(dist([r.ship.o[0] + c[0], r.ship.o[1] + c[1]], r.buoy)).toBeCloseTo(0)
    }
  })
  it('cada idea equivocada (redondeada al paso del timón) cae en su trampa', () => {
    const snap = (p: V2): V2 => [Math.round(p[0] / HELM_STEP) * HELM_STEP, Math.round(p[1] / HELM_STEP) * HELM_STEP]
    L2_ROUNDS.forEach((r, k) => {
      const before = L2_ROUNDS.slice(0, k).map((q) => toLocal(q.ship, q.buoy))
      const w = helmWrong(r)
      const ids = { notRotated: 'not-rotated', world: 'world', leftRight: 'left-right' } as const
      for (const key of Object.keys(ids) as Array<keyof typeof ids>) {
        const s: HelmInput = { helms: [...before, snap(w[key])] }
        expect(detectTrap(L2.traps, s)?.id, `ronda ${k + 1} ${key}`).toBe(ids[key])
        expect(L2.check(s)).toBe(false)
      }
    })
  })
  it('de todas las órdenes posibles con el timón, solo la correcta llega a cada boya', () => {
    for (const r of L2_ROUNDS) {
      const hits: V2[] = []
      for (let x = -HELM_MAX; x <= HELM_MAX; x += HELM_STEP) for (let y = -HELM_MAX; y <= HELM_MAX; y += HELM_STEP) if (helmHits(r, [x, y])) hits.push([x, y])
      expect(hits).toHaveLength(1)
    }
  })
  it('acertar la primera y fallar la segunda deja el progreso en 1', () => {
    const ok = L2_ROUNDS.map((r) => toLocal(r.ship, r.buoy))
    expect(helmProgress([ok[0], [0, 0]])).toBe(1)
  })
})

describe('Cabina · N3 solo la cabina', () => {
  it('el faro arranca a 60° a la izquierda de la proa y a 3.5', () => {
    expect(bearing(START)).toBeCloseTo(60)
    const l = toLocal(START, LIGHTHOUSE)
    expect(Math.hypot(l[0], l[1])).toBeCloseTo(3.5)
  })
  it('girar 60° a la izquierda y avanzar 1.5 lo deja justo adelante a 2', () => {
    const end = shipAfter([{ turn: 60, adv: 1.5 }])
    const l = toLocal(end, LIGHTHOUSE)
    expect(l[0]).toBeCloseTo(GOAL_LOCAL[0])
    expect(l[1]).toBeCloseTo(0)
  })
  it('con los pasos de los controles, una sola maniobra que llega: girar 60 y avanzar 1.5', () => {
    const wins: Move[] = []
    for (let turn = -180; turn <= 180; turn += TURN_STEP) for (let adv = 0; adv <= 5; adv += ADV_STEP) if (arrived(shipAfter([{ turn, adv }]))) wins.push({ turn, adv })
    expect(wins).toEqual([{ turn: 60, adv: 1.5 }])
  })
  it('girar para el otro lado siempre es «wrong-way»', () => {
    for (const turn of [-15, -60, -90]) for (const adv of [0, 1.5]) expect(detectTrap(L3.traps, { moves: [{ turn, adv }] })?.id).toBe('wrong-way')
  })
  it('avanzar sin girar con el faro de costado es «sideways»', () => {
    for (const adv of [0.5, 1.5, 3]) expect(detectTrap(L3.traps, { moves: [{ turn: 0, adv }] })?.id).toBe('sideways')
  })
  it('se puede llegar en dos maniobras (girar y después avanzar), y eso no es trampa', () => {
    const s: CabinInput = { moves: [{ turn: 60, adv: 0 }, { turn: 0, adv: 1.5 }] }
    expect(L3.check(s)).toBe(true)
    expect(detectTrap(L3.traps, s)).toBeNull()
    expect(detectTrap(L3.traps, { moves: [{ turn: 60, adv: 0 }] })).toBeNull()
  })
  it('girando hacia el faro, avanzar después de quedar alineado no es «sideways»', () => {
    expect(detectTrap(L3.traps, { moves: [{ turn: 60, adv: 0 }, { turn: 0, adv: 3 }] })).toBeNull()
  })
})
