import { describe, expect, it } from 'vitest'
import { detectTrap } from '@/games/kit/types'
import {
  DEG_STEP,
  FOV_COS,
  F0,
  L1_ROUNDS,
  L2_ROUNDS,
  LEN_STEP,
  META,
  RAIL_DEG,
  RANGE,
  SPEED,
  START,
  VAULT,
  angleAB,
  facing,
  firstSeen,
  hits,
  progressOf,
  reading,
  reached,
  shadow,
  sight,
  type Round,
  type Shot,
  type StealthInput,
} from '@/games/m01-03-sombra-y-sigilo/logic'

const [L1, L2, L3] = META.levels

/** Todos los tiros que se pueden armar con los controles (pasos del dial y del largo). */
function grid(round: Round, maxLen: number): Shot[] {
  const out: Shot[] = []
  const degs = round.lockDeg != null ? [round.lockDeg] : Array.from({ length: 360 / DEG_STEP }, (_, i) => -180 + i * DEG_STEP)
  for (const deg of degs) for (let len = 0.5; len <= maxLen + 1e-9; len += LEN_STEP) out.push({ deg, len })
  return out
}

describe('Sombra · la cuenta', () => {
  it('la sombra es |a| cos θ: positiva, cero y negativa según el ángulo', () => {
    expect(shadow({ deg: RAIL_DEG, len: 2 })).toBeCloseTo(2)
    expect(shadow({ deg: RAIL_DEG + 90, len: 3 })).toBeCloseTo(0)
    expect(shadow({ deg: RAIL_DEG + 180, len: 1.5 })).toBeCloseTo(-1.5)
    expect(shadow({ deg: RAIL_DEG + 60, len: 2 })).toBeCloseTo(1)
  })
  it('alargar a nunca cambia el signo', () => {
    for (let deg = -180; deg < 180; deg += 5) {
      const s1 = Math.sign(Math.round(shadow({ deg, len: 0.5 }) * 1e9))
      const s2 = Math.sign(Math.round(shadow({ deg, len: 3.5 }) * 1e9))
      expect(s1).toBe(s2)
    }
  })
  it('el sensor lee sombra × |b|', () => {
    const s = { deg: RAIL_DEG + 30, len: 2 }
    expect(reading(s, { target: 0, bLen: 2 })).toBeCloseTo(2 * shadow(s))
  })
  it('angleAB va de 0 a 180', () => {
    expect(angleAB({ deg: RAIL_DEG, len: 1 })).toBeCloseTo(0)
    expect(angleAB({ deg: RAIL_DEG - 120, len: 1 })).toBeCloseTo(120)
    expect(angleAB({ deg: RAIL_DEG + 180, len: 1 })).toBeCloseTo(180)
  })
  it('un tiro errado no avanza a la marca siguiente', () => {
    const ok = L1.solution.shots as Shot[]
    expect(progressOf(L1_ROUNDS, [ok[0], { deg: 0, len: 3 }, ok[1]])).toBe(2)
    expect(progressOf(L1_ROUNDS, [ok[1]])).toBe(0)
  })
})

describe('Sombra · cada marca se puede alcanzar con los controles', () => {
  ;[
    ['N1', L1_ROUNDS, 3.5],
    ['N2', L2_ROUNDS, 4],
  ].forEach(([name, rounds, maxLen]) => {
    ;(rounds as Round[]).forEach((r, i) => {
      it(`${name} marca ${i + 1} (${r.target})`, () => {
        expect(grid(r, maxLen as number).some((s) => hits(s, r))).toBe(true)
      })
    })
  })
})

describe('Sombra · N1 trampas', () => {
  const first = (L1.solution.shots as Shot[])[0]
  it('para la marca negativa, cualquier a de menos de 90° cae en «achicar a»', () => {
    for (const len of [0.5, 1, 2, 3]) for (const deg of [RAIL_DEG - 60, RAIL_DEG, RAIL_DEG + 60]) expect(detectTrap(L1.traps, { shots: [first, { deg, len }] })?.id).toBe('neg-acute')
  })
  it('para la marca 0, una a cortita sin girar cae en «cero es cortita»', () => {
    const two = (L1.solution.shots as Shot[]).slice(0, 2)
    expect(detectTrap(L1.traps, { shots: [...two, { deg: RAIL_DEG + 30, len: 0.5 }] })?.id).toBe('zero-short')
  })
  it('a perpendicular, de cualquier largo, da 0', () => {
    const two = (L1.solution.shots as Shot[]).slice(0, 2)
    for (const len of [0.5, 2, 3.5]) expect(L1.check({ shots: [...two, { deg: RAIL_DEG + 90, len }] })).toBe(true)
  })
})

describe('Sombra · N2 trampas', () => {
  it('poner la sombra en el número (olvidarse de |b|) cae en «forgot-b»', () => {
    expect(detectTrap(L2.traps, { shots: [{ deg: RAIL_DEG, len: 6 / 1 }] })?.id).toBe('forgot-b')
  })
  it('con el ángulo trabado en 120°, ningún largo da positivo', () => {
    const r = L2_ROUNDS[2]
    for (const s of grid(r, 4)) expect(reading(s, r)).toBeLessThan(0)
  })
  it('del lado de b, por más largo que sea a, el −2 cae en «length-sign»', () => {
    const first = (L2.solution.shots as Shot[])[0]
    for (const len of [1, 2, 4]) expect(detectTrap(L2.traps, { shots: [first, { deg: RAIL_DEG + 10, len }] })?.id).toBe('length-sign')
  })
})

/** Ir en línea recta a velocidad máxima, saliendo en el instante `t0`. */
function dash(from: readonly number[], to: readonly number[], t0 = 0): StealthInput {
  const path: Array<[number, number, number]> = []
  const d = Math.hypot(to[0] - from[0], to[1] - from[1])
  const n = Math.ceil(d / (SPEED / 30))
  for (let i = 0; i <= n; i++) path.push([t0 + (i * d) / n / SPEED, from[0] + ((to[0] - from[0]) * i) / n, from[1] + ((to[1] - from[1]) * i) / n])
  return { path }
}

describe('Sigilo', () => {
  it('el guardia arranca mirando hacia el ladrón (no se puede cruzar de entrada por abajo)', () => {
    expect(facing(0)[0]).toBeLessThan(0)
    expect(F0).toBeCloseTo((200 * Math.PI) / 180)
  })
  it('detrás del guardia f · d es negativo, y te ve solo en el cono y cerca', () => {
    const f = facing(0)
    expect(sight([-f[0] * 1, -f[1] * 1], f).fd).toBeCloseTo(-1)
    expect(sight([-f[0] * 1, -f[1] * 1], f).seen).toBe(false)
    expect(sight([f[0] * 1, f[1] * 1], f).seen).toBe(true)
    expect(sight([f[0] * (RANGE + 0.1), f[1] * (RANGE + 0.1)], f).seen).toBe(false)
    const edge = Math.acos(FOV_COS) - 0.02
    const side: [number, number] = [Math.cos(F0 + edge) * 2, Math.sin(F0 + edge) * 2]
    expect(sight(side, f).seen).toBe(true)
  })
  it('el inicio y la caja fuerte quedan fuera del alcance', () => {
    expect(Math.hypot(START[0], START[1])).toBeGreaterThan(RANGE)
    expect(Math.hypot(VAULT[0], VAULT[1])).toBeGreaterThan(RANGE)
  })
  it('la solución llega sin ser vista', () => {
    const s = L3.solution as StealthInput
    expect(reached(s)).toBe(true)
    expect(firstSeen(s)).toBeNull()
  })
  it('correr derecho apenas empieza te hace ver, y cae en una trampa', () => {
    const s = dash(START, VAULT)
    expect(firstSeen(s)).not.toBeNull()
    expect(detectTrap(L3.traps, s)).not.toBeNull()
    expect(L3.check(s)).toBe(false)
  })
  it('toda vez que te ve, alguna trampa lo explica (de costado o de frente)', () => {
    for (let k = 0; k < 72; k++) {
      const ang = F0 + ((k - 36) / 36) * Math.acos(FOV_COS)
      const p: [number, number, number] = [0, Math.cos(ang) * 1.8, Math.sin(ang) * 1.8]
      if (firstSeen({ path: [p] })) expect(detectTrap(L3.traps, { path: [p] })).not.toBeNull()
    }
  })
  it('de costado (cerca del borde del cono) es «cone-edge»; de frente es «in-front»', () => {
    const edge = F0 + Math.acos(FOV_COS) - 0.05
    expect(detectTrap(L3.traps, { path: [[0, Math.cos(edge) * 2, Math.sin(edge) * 2]] })?.id).toBe('cone-edge')
    expect(detectTrap(L3.traps, { path: [[0, Math.cos(F0) * 2, Math.sin(F0) * 2]] })?.id).toBe('in-front')
  })
  it('llegar a la caja pero siendo visto en el camino no gana', () => {
    expect(L3.check(dash(START, VAULT))).toBe(false)
  })
})
