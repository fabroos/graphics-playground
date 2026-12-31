/**
 * Ningún término sin presentar: lo que se usa en preguntas, desafíos y captions tiene que haberse
 * enseñado antes (en esa lección o en una anterior) o explicarse ahí mismo entre paréntesis.
 *
 * "Enseñado" = aparece en el material de la lección: intro, captions, comparaciones, y el texto que
 * muestran el panel y la demo en el estado inicial y al final de cada paso del modo play (se
 * renderizan a HTML en node). "Usado" = enunciado, opciones y "por qué" de las preguntas, meta y
 * pistas de los desafíos, captions, y todo el texto del juego de la lección (niveles, pistas, trampas,
 * cartas y opciones: lo que exporta `gameText`).
 *
 * Las explicaciones narradas (`lessons/mXX/*.walkthrough.ts`) siguen la misma regla: la narración de
 * cada paso es "usada", igual que un caption.
 *
 * Dos detectores:
 * 1. Tokens de código (camelCase, `nombre(`, `gl_x`, siglas): automáticos, con una lista corta de
 *    excepciones justificadas.
 * 2. Un glosario curado de jerga de gráficos que no tiene forma de código (column-major, stride,
 *    baricéntricas, shadow map...).
 *
 * Un término cuenta como explicado en el lugar si va pegado a un paréntesis: "buffer (VBO)",
 * "MSAA (varias muestras por píxel)", "baricéntricas (lección 04.08)".
 */
import { describe, expect, it } from 'vitest'
import { createElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { LESSONS } from '@/lessons/registry'
import { WALKTHROUGHS } from '@/lessons/walkthroughs'
import { buildTimeline, stateAt } from '@/components/lesson/useLessonEngine'
import type { Lesson } from '@/lessons/types'
import type { Plain } from '@/lib/tween'
import { gameFor } from '@/games/meta'
import { gameText } from '@/games/kit/types'

const decode = (s: string) =>
  s.replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ')

function text(n: ReactNode): string {
  if (n === null || n === undefined || typeof n === 'boolean') return ''
  if (typeof n === 'string' || typeof n === 'number') return String(n)
  return decode(renderToStaticMarkup(createElement('div', null, n)).replace(/<[^>]+>/g, ' '))
}

/** Todo el texto que enseña una lección. */
function teaching(l: Lesson<Plain>): string {
  const tl = buildTimeline(l)
  const parts = [text(l.intro), ...l.steps.map((s) => text(s.caption))]
  for (const c of l.comparisons ?? []) parts.push(c.label, ...c.options.map((o) => `${o.label} ${o.note ?? ''}`))
  const states = [l.initial, ...l.steps.map((_, i) => stateAt(l, tl, tl.starts[i] + tl.durations[i] - 1e-3).state)]
  for (const state of states) {
    const props = { state, set: () => {}, mode: 'play', challenge: null, step: 0 }
    for (const C of [l.Panel, l.Demo]) if (C) parts.push(text(createElement(C as never, props as never)))
  }
  return parts.join('\n')
}

/** Dónde se usa cada término: [etiqueta, texto]. */
function usages(l: Lesson<Plain>): Array<[string, string]> {
  const out: Array<[string, string]> = []
  // el juego de la lección: solo puede usar lo que la lección (o una anterior) ya enseñó
  const game = gameFor(l.id)
  if (game) gameText(game).forEach((t, i) => out.push([`juego "${game.title}" #${i}`, t]))

  for (const q of l.questions) {
    out.push([`pregunta ${q.id}`, text(q.prompt)])
    for (const o of q.options) out.push([`pregunta ${q.id}/${o.id}`, `${text(o.label)}\n${o.why}`])
  }
  for (const c of l.challenges) out.push([`desafío ${c.id}`, [text(c.goal), ...c.hints.map(text)].join('\n')])
  l.steps.forEach((s, i) => out.push([`paso ${i + 1}`, text(s.caption)]))
  WALKTHROUGHS[l.id]?.steps.forEach((s, i) => out.push([`narración ${i + 1}`, s.say]))
  return out
}

const L = '[\\p{L}\\p{N}_]'
const word = (src: string) => new RegExp(`(?<!${L})(?:${src})(?!${L})`, 'iu')

/**
 * Jerga de gráficos sin forma de código. Cada entrada: nombre → patrón (sin distinguir mayúsculas;
 * el patrón cubre plurales y variantes).
 */
export const GLOSSARY: Record<string, string> = {
  lengthSq: 'lengthSq',
  'length()': 'length',
  normalizar: 'normaliz\\w*',
  'producto punto': 'producto punto',
  'producto cruz': 'producto cruz',
  'column-major': 'column-major',
  'row-major': 'row-major',
  clamp: 'clamp\\w*',
  lerp: 'lerp',
  'inverse lerp': 'inverse ?lerp',
  remap: 'remap\\w*',
  slerp: 'slerp',
  cuaternión: 'cuaterni[oó]n(es)?',
  'gimbal lock': 'gimbal lock',
  'ángulos de Euler': 'euler',
  derivada: 'derivadas?',
  gradiente: 'gradientes?',
  'big O': 'O(?=\\()',
  'punto flotante': 'punto flotante|float32array',
  traslación: 'traslaci[oó]n(es)?',
  homogéneas: 'homog[eé]ne\\w*',
  determinante: 'determinantes?',
  'cambio de base': 'cambio de base',
  rasterizar: 'rasteriz\\w*',
  fragmento: 'fragmentos?',
  'fragment shader': 'fragment shader',
  'vertex shader': 'vertex shader',
  'edge function': 'edge functions?',
  'top-left': 'top-left',
  culling: 'culling',
  winding: 'winding',
  antihorario: 'antihorari[oa]',
  'depth buffer': 'depth buffer',
  'depth test': 'depth test',
  'z-fighting': 'z-fighting',
  clipping: 'clipping|recortar contra',
  'clip space': 'clip space',
  NDC: 'NDC',
  frustum: 'frustum',
  near: 'near',
  'división por w': '÷ ?w|dividir por w|división por w',
  'corrección de perspectiva': 'correcci[oó]n de perspectiva',
  ortográfica: 'ortogr[aá]fic[oa]s?',
  baricéntricas: 'baric[eé]ntric\\w*',
  baricentro: 'baricentro',
  MSAA: 'MSAA',
  aliasing: 'aliasing',
  warp: 'warps?',
  SIMT: 'SIMT',
  wavefront: 'wavefront',
  divergencia: 'divergen\\w*',
  VBO: 'VBO',
  VAO: 'VAO',
  stride: 'strides?',
  offset: 'offsets?',
  intercalado: 'intercalad[oa]s?',
  atributo: 'atributos?',
  uniform: 'uniforms?',
  varying: 'varyings?',
  'draw call': 'draw calls?',
  índices: '[ií]ndices',
  swizzle: 'swizzl\\w*',
  'provoking vertex': 'provoking vertex',
  'flat (calificador)': 'calificador',
  SDF: 'SDFs?',
  smoothstep: 'smoothstep',
  fract: 'fract',
  'domain warping': 'domain warping|dominio',
  hash: 'hash(es)?',
  ruido: 'value noise|ruido de valor|fbm|octavas?',
  'shadow map': 'shadow map',
  'dolly zoom': 'dolly zoom',
  'corrección gamma': 'gamma',
  'espacio tangente': 'espacio tangente',
  TBN: 'TBN',
  'normal map': 'normal maps?',
  'matriz normal': 'matriz normal|normal matrix',
  'smooth / flat shading': 'flat shading|smooth shading',
  paridad: 'paridad',
  mediana: 'mediana',
  histograma: 'histograma',
  especificación: 'especificaci[oó]n',
  IoU: 'IoU',
  BufferGeometry: 'BufferGeometry',
}

/** Tokens con forma de código en un texto. */
function codeTokens(s: string): string[] {
  const out = new Set<string>()
  for (const r of [/\b[a-z]+(?:[A-Z][a-z0-9]*)+\b/g, /\b[A-Za-z]\w*_\w+\b/g, /\b([a-zA-Z_]\w*)\(/g, /\b[A-Z]{2,}[a-z]?\b/g, /\bNaN\b/g])
    for (const m of s.matchAll(r)) out.add(m[1] ?? m[0])
  return [...out]
}

/** Tokens de código que no necesitan presentación (con el motivo). */
const ALLOWED: Record<string, string> = {
  GPU: 'el curso entero es sobre la GPU', GPUs: 'plural', CPU: 'conocimiento general', CSS: 'conocimiento general de la web',
  API: 'conocimiento general', RGB: 'conocimiento general', NVIDIA: 'marca', AMD: 'marca', GL: 'abreviatura de OpenGL/WebGL',
  NO: 'énfasis', UN: 'énfasis', ES: 'énfasis', DOS: 'énfasis', AC: 'lado de un triángulo con vértices A, B, C',
}

/** ¿El término se explica en el mismo texto, pegado a un paréntesis? */
function explainedInPlace(s: string, re: RegExp): boolean {
  const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g')
  for (const m of s.matchAll(g)) {
    // "(VBO)" o "MSAA (…)"; no vale "clamp(t, 0, 1)": eso es una llamada, no una explicación
    const before = s.slice(0, m.index).trimEnd()
    const after = s.slice(m.index + m[0].length)
    if (before.endsWith('(') || /^\s+\(/.test(after)) return true
  }
  return false
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

describe('términos presentados antes de usarse', () => {
  let taught = ''
  const problems: string[] = []
  for (const l of LESSONS) {
    taught += '\n' + teaching(l)
    for (const [where, s] of usages(l)) {
      for (const [name, src] of Object.entries(GLOSSARY)) {
        const re = word(src)
        if (re.test(s) && !re.test(taught) && !explainedInPlace(s, re)) problems.push(`${l.number} ${where}: "${name}" no se presentó antes`)
      }
      for (const t of codeTokens(s)) {
        if (t in ALLOWED) continue
        const re = word(escape(t))
        if (!re.test(taught) && !explainedInPlace(s, re)) problems.push(`${l.number} ${where}: \`${t}\` no se presentó antes`)
      }
    }
  }
  it('la narración de las explicaciones entra en el chequeo', () => {
    expect(LESSONS.filter((l) => WALKTHROUGHS[l.id]).length).toBeGreaterThan(0)
    expect(usages(LESSONS.find((l) => WALKTHROUGHS[l.id])!).some(([where]) => where.startsWith('narración'))).toBe(true)
  })
  it('cada término de preguntas, desafíos, captions y narraciones ya se enseñó o se explica en el lugar', () => {
    expect(problems).toEqual([])
  })
})
