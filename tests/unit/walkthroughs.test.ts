/**
 * Explicaciones narradas: el formato de los guiones (validación), que cada lección de M01 tenga el
 * suyo y que sea válido contra su lección, la matemática del reproductor (cues, transiciones,
 * resaltados, subtítulos) y el manifest de la voz generada.
 */
import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { LESSONS } from '@/lessons/registry'
import { WALKTHROUGHS } from '@/lessons/walkthroughs'
import type { Lesson } from '@/lessons/types'
import type { Plain } from '@/lib/tween'
import {
  applyStep, baseState, cueTime, estimateDuration, estimateWords, highlightsAt, resolveStep, stepTimings,
  subtitleChunks, validateWalkthrough, voiceHash, voiceKey, voiceStepFor, wordAt, wordsFromAlignment,
  type StepTiming, type VoiceManifest, type WalkthroughScript,
} from '@/lib/walkthrough'
import { pickSpanishVoice } from '@/components/lesson/useWalkthrough'
import manifestJson from '@/voice/manifest.json'

const manifest = manifestJson as unknown as VoiceManifest
const publicDir = fileURLToPath(new URL('../../apps/playground/public', import.meta.url))

/** Títulos de las secciones del panel (en el estado inicial y al empezar cada paso). */
function sections(l: Lesson<Plain>, states: Plain[]): string[] {
  const out = new Set<string>()
  for (const state of [l.initial, ...states]) {
    const props = { state, set: () => {}, mode: 'guide', challenge: null, step: null }
    if (!l.Panel) continue
    const html = renderToStaticMarkup(createElement(l.Panel as never, props as never))
    for (const m of html.matchAll(/data-section="([^"]*)"/g)) out.add(m[1].replace(/&amp;/g, '&').replace(/&quot;/g, '"'))
  }
  return [...out]
}

const timing = (narration: number, say: string): StepTiming => ({ narration, words: estimateWords(say, narration), audio: null })

describe('cada lección de M01 tiene su explicación narrada', () => {
  const m01 = LESSONS.filter((l) => l.module === 'm01')
  it('hay 14 lecciones en M01 y un guion para cada una', () => {
    expect(m01).toHaveLength(14)
    expect(m01.filter((l) => !WALKTHROUGHS[l.id]).map((l) => l.id)).toEqual([])
  })
  it('no hay guiones de lecciones que no existen', () => {
    const ids = new Set(LESSONS.map((l) => l.id))
    expect(Object.keys(WALKTHROUGHS).filter((id) => !ids.has(id))).toEqual([])
  })

  for (const l of LESSONS as unknown as Lesson<Plain>[]) {
    const w = WALKTHROUGHS[l.id]
    if (!w) continue
    describe(`${l.number} ${l.title}`, () => {
      const timings = stepTimings(w, manifest)
      const resolved = w.steps.map((s, i) => resolveStep(s, timings[i]))
      const bases = resolved.map((_, i) => baseState(l.initial, resolved, i))
      const ends = resolved.map((r, i) => applyStep(bases[i], r, Infinity))

      it('el guion es válido contra el estado y el panel de la lección', () => {
        expect(validateWalkthrough(w, l.initial, sections(l, [...bases, ...ends]))).toEqual([])
      })
      it('dura entre 30 y 90 segundos (a 1×)', () => {
        const total = resolved.reduce((a, r) => a + r.duration, 0)
        expect(total).toBeGreaterThanOrEqual(30)
        expect(total).toBeLessThanOrEqual(90)
      })
      it('los cues caen dentro de la narración y las transiciones terminan dentro del paso', () => {
        resolved.forEach((r, i) => {
          for (const a of r.actions) {
            expect(a.at, `paso ${i + 1}`).toBeLessThan(r.duration)
            if (a.kind === 'set') expect(a.end, `paso ${i + 1}`).toBeLessThanOrEqual(r.duration)
          }
        })
      })
      it('los puntos marcados son puntos finitos del dibujo', () => {
        resolved.forEach((r, i) => {
          for (const a of r.actions.filter((x) => x.kind === 'spot')) {
            const state = applyStep(bases[i], r, a.at + 1e-3)
            const hl = highlightsAt(r, state, a.at + 1e-3)
            expect(hl.spots.length, `paso ${i + 1}`).toBeGreaterThan(0)
          }
        })
      })
      it('la demo y el panel renderizan en cada paso de la explicación', () => {
        for (const state of [...bases, ...ends]) {
          const props = { state, set: () => {}, mode: 'guide', challenge: null, step: null }
          for (const C of [l.Demo, l.Panel]) if (C) expect(() => renderToStaticMarkup(createElement(C as never, props as never))).not.toThrow()
        }
      })
    })
  }
})

describe('validación del guion', () => {
  const initial = { a: [1, 2], k: 1, on: false, mode: 'x' }
  const ok: WalkthroughScript = { lesson: 'm09.01', steps: [{ say: 'Hola, esto es a.', do: [{ set: { k: 2 }, at: 'esto' }, { spot: 'a', until: 1 }, { focus: 'demo' }] }] }
  const errs = (w: unknown, sections?: string[]) => validateWalkthrough(w, initial, sections)

  it('acepta un guion correcto', () => expect(errs(ok, ['Vectores'])).toEqual([]))
  it('rechaza lo que no es un guion', () => {
    expect(errs(null)).not.toEqual([])
    expect(errs({ lesson: 'm09.01', steps: [] })).toContain('steps tiene que ser una lista no vacía')
    expect(errs({ ...ok, lesson: 'vectores' }).join()).toMatch(/lesson inválido/)
  })
  it('narración: obligatoria, texto plano, sin espacios de más, no muy larga', () => {
    expect(errs({ ...ok, steps: [{ say: '' }] }).join()).toMatch(/falta la narración/)
    expect(errs({ ...ok, steps: [{ say: 'Usá <b>esto</b>.' }] }).join()).toMatch(/texto plano/)
    expect(errs({ ...ok, steps: [{ say: 'Dos  espacios.' }] }).join()).toMatch(/espacios de más/)
    expect(errs({ ...ok, steps: [{ say: 'a'.repeat(421) }] }).join()).toMatch(/demasiado larga/)
  })
  it('acciones: exactamente un tipo y sin claves desconocidas', () => {
    expect(errs({ ...ok, steps: [{ say: 'Hola.', do: [{ set: { k: 1 }, focus: 'demo' }] }] }).join()).toMatch(/exactamente una/)
    expect(errs({ ...ok, steps: [{ say: 'Hola.', do: [{ set: { k: 1 }, until: 2 }] }] }).join()).toMatch(/clave desconocida "until"/)
  })
  it('set: claves del estado, con la misma forma', () => {
    expect(errs({ ...ok, steps: [{ say: 'Hola.', do: [{ set: { z: 1 } }] }] }).join()).toMatch(/set.z no existe/)
    expect(errs({ ...ok, steps: [{ say: 'Hola.', do: [{ set: { a: [1, 2, 3] } }] }] }).join()).toMatch(/set.a no tiene la forma/)
    expect(errs({ ...ok, steps: [{ say: 'Hola.', do: [{ set: { on: 1 } }] }] }).join()).toMatch(/set.on no tiene la forma/)
  })
  it('cues: un segundo razonable o una frase que esté en la narración', () => {
    expect(errs({ ...ok, steps: [{ say: 'Hola.', do: [{ focus: 'demo', at: 'chau' }] }] }).join()).toMatch(/"chau" no aparece/)
    expect(errs({ ...ok, steps: [{ say: 'Hola.', do: [{ focus: 'demo', at: -1 }] }] }).join()).toMatch(/fuera de rango/)
    expect(errs({ ...ok, steps: [{ say: 'Hola.', do: [{ focus: 'demo', at: 'HOLA' }] }] })).toEqual([])
  })
  it('spot y focus: puntos del estado y zonas que existen', () => {
    expect(errs({ ...ok, steps: [{ say: 'Hola.', do: [{ spot: 'k' }] }] }).join()).toMatch(/no es un punto/)
    expect(errs({ ...ok, steps: [{ say: 'Hola.', do: [{ spot: [1] }] }] }).join()).toMatch(/\[x, y\]/)
    expect(errs({ ...ok, steps: [{ say: 'Hola.', do: [{ spot: (s: Plain) => s.a as number[] }] }] })).toEqual([])
    expect(errs({ ...ok, steps: [{ say: 'Hola.', do: [{ focus: 'Matriz' }] }] }, ['Vectores']).join()).toMatch(/no es 'demo', 'panel' ni una sección/)
  })
})

describe('timeline del reproductor', () => {
  const say = 'Uno dos tres. Cuatro cinco seis.'
  const step = { say, do: [{ set: { k: 10 }, at: 'Cuatro', over: 2 }, { spot: [1, 1], at: 1, until: 'cinco' }, { focus: 'panel', at: 0.5 }] }
  const tm = timing(4, say)
  const r = resolveStep(step, tm)

  it('los cues por palabra caen cuando la voz dice esa palabra', () => {
    const k = say.indexOf('Cuatro')
    const w = tm.words.find(([a]) => a === k)!
    expect(cueTime('cuatro', say, tm.words)).toBe(w[2])
    expect(cueTime(1.5, say, tm.words)).toBe(1.5)
    expect(cueTime(undefined, say, tm.words)).toBe(0)
  })
  it('el paso dura lo que dure más (narración o transición) más la pausa', () => {
    expect(r.duration).toBeCloseTo(Math.max(4, r.actions[0].at + 2) + 0.5)
    expect(resolveStep({ say, do: [{ set: { k: 1 }, at: 3.8, over: 3 }], hold: 0 }, tm).duration).toBeCloseTo(6.8)
  })
  it('set interpola números (con easing), y antes del cue no cambia nada', () => {
    const at = r.actions[0].at
    expect(applyStep({ k: 0 }, r, at - 0.01).k).toBe(0)
    expect(applyStep({ k: 0 }, r, at + 1).k).toBeCloseTo(5)
    expect(applyStep({ k: 0 }, r, at + 2).k).toBe(10)
    expect(applyStep({ k: 0 }, r, at + 0.1, true).k).toBe(10) // reduced motion: de golpe
  })
  it('el estado base de cada paso acumula los anteriores', () => {
    const steps = [resolveStep({ say: 'A.', do: [{ set: { k: 1 } }] }, tm), resolveStep({ say: 'B.', do: [{ set: { on: true } }] }, tm), resolveStep({ say: 'C.' }, tm)]
    expect(baseState({ k: 0, on: false }, steps, 0)).toEqual({ k: 0, on: false })
    expect(baseState({ k: 0, on: false }, steps, 2)).toEqual({ k: 1, on: true })
  })
  it('spots y focus se ven entre su cue y su "until"', () => {
    const until = cueTime('cinco', say, tm.words)
    expect(highlightsAt(r, {}, 0.2)).toEqual({ spots: [], focus: [] })
    expect(highlightsAt(r, {}, 1.2)).toEqual({ spots: [{ at: [1, 1], label: undefined }], focus: ['panel'] })
    expect(highlightsAt(r, {}, until + 0.01).spots).toEqual([])
    expect(highlightsAt(r, {}, until + 0.01).focus).toEqual(['panel'])
  })
  it('spot por clave o función lee el estado del momento', () => {
    const s = resolveStep({ say, do: [{ spot: 'p' }, { spot: (st: Plain) => [(st.p as number[])[0] * 2, 0] }] }, tm)
    expect(highlightsAt(s, { p: [3, 4] }, 0).spots.map((x) => x.at)).toEqual([[3, 4], [6, 0]])
    expect(highlightsAt(s, { p: [NaN, 1] }, 0).spots).toEqual([])
  })
})

describe('tiempos de la narración y subtítulos', () => {
  const say = 'La magnitud es el largo de la flecha. Acá tenemos v, igual a tres, dos. ¿Cuánto mide?'
  it('la estimación crece con el texto y cuenta las pausas', () => {
    expect(estimateDuration(say)).toBeGreaterThan(estimateDuration('La magnitud es el largo.'))
    expect(estimateDuration('uno, dos, tres.')).toBeGreaterThan(estimateDuration('uno dos tres'))
  })
  it('las palabras estimadas van en orden y llenan la duración', () => {
    const w = estimateWords(say, 6)
    expect(w).toHaveLength(say.split(' ').length)
    for (let i = 1; i < w.length; i++) expect(w[i][2]).toBeGreaterThanOrEqual(w[i - 1][3])
    expect(w.at(-1)![3]).toBeLessThanOrEqual(6)
    expect(w.at(-1)![3]).toBeGreaterThan(5)
    expect(wordAt(w, 0)).toBe(0)
    expect(wordAt(w, 100)).toBe(w.length - 1)
  })
  it('la alineación por carácter (ElevenLabs) se convierte en palabras', () => {
    const text = 'Hola mundo.'
    const chars = [...text]
    const starts = chars.map((_, i) => i * 0.1)
    const ends = chars.map((_, i) => i * 0.1 + 0.08)
    expect(wordsFromAlignment(text, chars, starts, ends)).toEqual([[0, 4, 0, 0.38], [5, 11, 0.5, 1.08]])
    expect(wordsFromAlignment('Otro texto', chars, starts, ends)).toBeNull()
  })
  it('los subtítulos cubren todo el texto, en renglones cortos', () => {
    const long = 'Con los tres vértices de un triángulo, el producto cruz de dos de sus lados da la normal del triángulo, y así decide la GPU qué caras mira y cuáles descarta.'
    for (const text of [say, long]) {
      const chunks = subtitleChunks(text)
      expect(chunks.map(([a, b]) => text.slice(a, b)).join('')).toBe(text)
      for (const [a, b] of chunks) expect(b - a).toBeLessThanOrEqual(100)
    }
    expect(subtitleChunks(long).length).toBeGreaterThan(1)
  })
})

describe('voz generada', () => {
  const voice = { provider: 'elevenlabs', voice: 'abc', model: 'eleven_multilingual_v2', format: 'mp3_44100_64' } as const
  it('el hash depende del texto y de la voz', () => {
    const k = voiceKey(voice)
    expect(voiceHash('Hola.', k)).toBe(voiceHash('Hola.', k))
    expect(voiceHash('Hola.', k)).not.toBe(voiceHash('Hola!', k))
    expect(voiceHash('Hola.', k)).not.toBe(voiceHash('Hola.', voiceKey({ ...voice, voice: 'xyz' })))
  })
  it('un audio desactualizado no se usa (y el paso vuelve a la voz del navegador)', () => {
    const m: VoiceManifest = { version: 1, voice, lessons: { 'm01.01': [{ hash: voiceHash('Viejo.', voiceKey(voice)), file: '/voice/x.mp3', duration: 1, words: [], timing: 'aligned' }] } }
    expect(voiceStepFor(m, 'm01.01', 0, 'Viejo.')).not.toBeNull()
    expect(voiceStepFor(m, 'm01.01', 0, 'Nuevo.')).toBeNull()
    expect(voiceStepFor({ ...m, voice: null }, 'm01.01', 0, 'Viejo.')).toBeNull()
  })
  it('el manifest está al día: cada audio existe y corresponde a la narración actual', () => {
    expect(manifest.version).toBe(1)
    const problems: string[] = []
    for (const [id, steps] of Object.entries(manifest.lessons)) {
      const w = WALKTHROUGHS[id]
      if (!w) problems.push(`${id}: no hay guion`)
      steps.forEach((s, i) => {
        if (!existsSync(`${publicDir}${s.file}`)) problems.push(`${id} paso ${i + 1}: falta ${s.file}`)
        if (w && !voiceStepFor(manifest, id, i, w.steps[i]?.say ?? '')) problems.push(`${id} paso ${i + 1}: la narración cambió (correr pnpm gen:voice)`)
        if (!(s.duration > 0) || !s.words.length) problems.push(`${id} paso ${i + 1}: sin duración o sin tiempos`)
      })
    }
    expect(problems).toEqual([])
  })
  it('el audio generado se commitea (no está ignorado) y las claves no', () => {
    const gitignore = readFileSync(fileURLToPath(new URL('../../.gitignore', import.meta.url)), 'utf8')
    expect(gitignore).toMatch(/^\.env\*?$/m)
    expect(gitignore).not.toMatch(/^[^#\n]*voice/m)
  })
})

describe('voz del navegador', () => {
  const v = (lang: string, name = lang, localService = true) => ({ lang, name, localService, default: false, voiceURI: name }) as SpeechSynthesisVoice
  it('prefiere español rioplatense o latinoamericano, después cualquier español', () => {
    expect(pickSpanishVoice([v('en-US'), v('es-ES'), v('es-MX'), v('es-AR')])?.lang).toBe('es-AR')
    expect(pickSpanishVoice([v('en-US'), v('es-ES'), v('es-419')])?.lang).toBe('es-419')
    expect(pickSpanishVoice([v('en-US'), v('es-ES')])?.lang).toBe('es-ES')
    expect(pickSpanishVoice([v('es_US')])?.lang).toBe('es_US')
    expect(pickSpanishVoice([v('en-US'), v('fr-FR')])).toBeNull()
  })
})
