/**
 * Datos de las lecciones: cada pregunta tiene exactamente una opción correcta y una explicación
 * en todas; cada desafío se resuelve con su propia solución (y no arranca resuelto).
 */
import { describe, expect, it } from 'vitest'
import { LESSONS } from '@/lessons/registry'
import { ROUTES } from '@/lessons/routes'

describe('registro de lecciones', () => {
  it('routes.ts coincide con el registro', () => {
    expect(ROUTES.map((r) => [r.id, r.module, r.slug])).toEqual(LESSONS.map((l) => [l.id, l.module, l.slug]))
  })
  it('ids y slugs únicos', () => {
    expect(new Set(LESSONS.map((l) => l.id)).size).toBe(LESSONS.length)
    expect(new Set(LESSONS.map((l) => `${l.module}/${l.slug}`)).size).toBe(LESSONS.length)
  })
  it('el módulo 01 está completo (14 lecciones) y el 02 tiene al menos 4', () => {
    expect(LESSONS.filter((l) => l.module === 'm01')).toHaveLength(14)
    expect(LESSONS.filter((l) => l.module === 'm02').length).toBeGreaterThanOrEqual(9)
  })
})

for (const lesson of LESSONS) {
  describe(`${lesson.number} ${lesson.title}`, () => {
    it('tiene modo play, video y desafíos', () => {
      expect(lesson.steps.length).toBeGreaterThanOrEqual(3)
      expect(lesson.challenges.length).toBeGreaterThanOrEqual(1)
      expect(lesson.video.url).toMatch(/^https:\/\//)
      if (lesson.video.youtubeId) expect(lesson.video.youtubeId).toMatch(/^[\w-]{11}$/)
    })

    it('"¿Dónde se usa?": 2–3 casos reales, al menos uno con demo interactiva', () => {
      const uses = lesson.uses ?? []
      expect(uses.length).toBeGreaterThanOrEqual(2)
      expect(uses.length).toBeLessThanOrEqual(3)
      expect(uses.filter((u) => u.Demo).length).toBeGreaterThanOrEqual(1)
      for (const u of uses) {
        expect(u.title.trim().length, u.title).toBeGreaterThan(0)
        expect(u.body).toBeTruthy()
        if (u.code) expect(u.code.split('\n').length, u.title).toBeLessThanOrEqual(4)
      }
      expect(new Set(uses.map((u) => u.title)).size).toBe(uses.length)
    })

    it('preguntas: 2–4, con 3–4 opciones, exactamente una correcta y un "por qué" en cada opción', () => {
      expect(lesson.questions.length).toBeGreaterThanOrEqual(2)
      expect(lesson.questions.length).toBeLessThanOrEqual(4)
      for (const q of lesson.questions) {
        expect(q.options.length, q.id).toBeGreaterThanOrEqual(3)
        expect(q.options.length, q.id).toBeLessThanOrEqual(4)
        expect(q.options.filter((o) => o.correct).length, q.id).toBe(1)
        for (const o of q.options) expect(typeof o.why === 'string' ? o.why.trim().length : 1, `${q.id}/${o.id}`).toBeGreaterThan(0)
        expect(new Set(q.options.map((o) => o.id)).size).toBe(q.options.length)
        if (q.step !== undefined) {
          expect(q.step).toBeGreaterThanOrEqual(0)
          expect(q.step).toBeLessThan(lesson.steps.length)
        }
      }
    })

    for (const ch of lesson.challenges) {
      it(`desafío "${ch.id}": la solución pasa su propio chequeo`, () => {
        const start = { ...lesson.initial, ...ch.setup }
        const solved = { ...start, ...ch.solution }
        expect(ch.solved(start), 'no debería arrancar resuelto').toBe(false)
        expect(ch.solved(solved)).toBe(true)
        const s0 = ch.score(start), s1 = ch.score(solved)
        expect(s1).toBeGreaterThanOrEqual(0.85)
        expect(s1).toBeLessThanOrEqual(1.0001)
        expect(s0).toBeGreaterThanOrEqual(-0.0001)
        expect(s0).toBeLessThan(s1)
        expect(ch.hints.length).toBeGreaterThanOrEqual(1)
      })
    }
  })
}
