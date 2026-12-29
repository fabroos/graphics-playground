import { describe, expect, it } from 'vitest'
import { FW, FH, L1_PANES, L1_TARGET_ORDER, META, diff, l1Target, l2Target, renderDepth, renderOrder, sparkFlicker, sparkOff } from '@/games/m02-07-vitrales/logic'

const perms = (a: string[]): string[][] => (a.length <= 1 ? [a] : a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map((p) => [x, ...p])))

describe('Vitrales · N1 el orden pinta', () => {
  it('la foto es de atrás hacia adelante (z de mayor a menor)', () => {
    expect(L1_TARGET_ORDER).toEqual(L1_PANES.slice().sort((a, b) => b.z - a.z).map((p) => p.id))
  })
  it('de los 6 órdenes, solo uno coincide con la foto, y los otros difieren a la vista (> 3 % de los píxeles)', () => {
    const ok = perms(L1_PANES.map((p) => p.id)).filter((o) => diff(renderOrder(o).fb, l1Target()) < 0.005)
    expect(ok).toEqual([L1_TARGET_ORDER])
    for (const o of perms(L1_PANES.map((p) => p.id))) if (o.join() !== L1_TARGET_ORDER.join()) expect(diff(renderOrder(o).fb, l1Target())).toBeGreaterThan(0.03)
  })
  it('en el centro queda encima el último que se dibuja (la traza termina en su color)', () => {
    const { trace } = renderOrder(['rojo', 'oro', 'azul'])
    expect(trace.map((t) => t.name)).toEqual(['piedra', 'rojo', 'oro', 'azul'])
    // el azul domina el último color: canal azul > rojo
    expect(trace[3].rgb[2]).toBeGreaterThan(trace[3].rgb[0])
  })
})

describe('Vitrales · N2 el vidrio fantasma', () => {
  it('con depth write, al vidrio de atrás le faltan píxeles; sin depth test, tapa el pilar', () => {
    expect(diff(renderDepth({ depthTest: true, depthWrite: true }), l2Target())).toBeGreaterThan(0.03)
    expect(diff(renderDepth({ depthTest: false, depthWrite: false }), l2Target())).toBeGreaterThan(0.01)
    expect(diff(renderDepth({ depthTest: false, depthWrite: true }), l2Target())).toBeGreaterThan(0.01)
  })
  it('el framebuffer tiene el tamaño esperado', () => expect(l2Target().color.length).toBe(FW * FH * 4))
})

describe('Vitrales · N3 fuegos artificiales', () => {
  it('alpha y sin blend titilan entre frames; aditivo con depthMask también; aditivo sin depthMask, no', () => {
    expect(sparkFlicker({ mode: 'alpha', depthWrite: false })).toBeGreaterThan(0.03)
    expect(sparkFlicker({ mode: 'replace', depthWrite: false })).toBeGreaterThan(0.03)
    expect(sparkFlicker({ mode: 'additive', depthWrite: true })).toBeGreaterThan(0.03)
    expect(sparkFlicker({ mode: 'additive', depthWrite: false })).toBeLessThan(0.005)
    expect(sparkOff({ mode: 'additive', depthWrite: false })).toBeLessThan(0.005)
  })
  it('sin blend y con depthMask no titila (gana la de adelante) pero no se parece a la foto', () => {
    expect(sparkFlicker({ mode: 'replace', depthWrite: true })).toBeLessThan(0.005)
    expect(sparkOff({ mode: 'replace', depthWrite: true })).toBeGreaterThan(0.03)
  })
  it('el juego tiene 3 niveles con su trampa', () => expect(META.levels.map((l) => l.traps.length)).toEqual([2, 2, 3]))
})
