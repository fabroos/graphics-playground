/**
 * Juegos: cada nivel se puede ganar con su solución, cada trampa se reconoce con su ejemplo (y ese
 * ejemplo no gana), y las estrellas siguen la regla común.
 */
import { describe, expect, it } from 'vitest'
import { GAMES } from '@/games/meta'
import { LESSONS } from '@/lessons/registry'
import { detectTrap, starsFor } from '@/games/kit/types'

describe('estrellas', () => {
  const base = { solved: true, attempts: 1, seconds: 30, hints: 0, predictionOk: true }
  it('sin resolver: 0', () => expect(starsFor({ ...base, solved: false }, {})).toBe(0))
  it('dentro del par, predicción bien, sin pistas: 3', () => expect(starsFor(base, { attempts: 1, seconds: 60 })).toBe(3))
  it('una pista quita la tercera', () => expect(starsFor({ ...base, hints: 1 }, { attempts: 1 })).toBe(2))
  it('una predicción errada quita la tercera', () => expect(starsFor({ ...base, predictionOk: false }, { attempts: 1 })).toBe(2))
  it('fuera del par (intentos o tiempo): 1', () => {
    expect(starsFor({ ...base, attempts: 3 }, { attempts: 2 })).toBe(1)
    expect(starsFor({ ...base, seconds: 61 }, { seconds: 60 })).toBe(1)
  })
  it('un par sin campos no se mide', () => expect(starsFor({ ...base, attempts: 99, seconds: 999 }, {})).toBe(3))
})

describe('registro de juegos', () => {
  it('cada juego es de una lección que existe, uno por lección, con 3 niveles', () => {
    const ids = GAMES.map((g) => g.lessonId)
    expect(new Set(ids).size).toBe(ids.length)
    for (const g of GAMES) {
      expect(LESSONS.some((l) => l.id === g.lessonId), g.lessonId).toBe(true)
      expect(g.levels).toHaveLength(3)
      expect(new Set(g.levels.map((l) => l.id)).size).toBe(3)
    }
  })
})

for (const g of GAMES) {
  describe(`${g.lessonId} ${g.title}`, () => {
    g.levels.forEach((level, i) => {
      describe(`nivel ${i + 1}: ${level.title}`, () => {
        it('se puede ganar (la solución pasa el chequeo y no cae en ninguna trampa)', () => {
          expect(level.check(level.solution)).toBe(true)
          expect(detectTrap(level.traps, level.solution)).toBeNull()
        })
        it('tiene al menos una trampa, una pista y un par', () => {
          expect(level.traps.length).toBeGreaterThanOrEqual(1)
          expect(level.hints.length).toBeGreaterThanOrEqual(1)
          expect(level.par.attempts !== undefined || level.par.seconds !== undefined).toBe(true)
        })
        for (const trap of level.traps) {
          it(`trampa "${trap.id}": su ejemplo la dispara y no gana`, () => {
            expect(detectTrap(level.traps, trap.example)?.id).toBe(trap.id)
            expect(level.check(trap.example)).toBe(false)
          })
        }
      })
    })
  })
}
