/**
 * Los shaders de M03 tienen un gemelo en TypeScript (con él se puntúan los desafíos).
 * Acá se verifica en una GPU real que el shader y su gemelo dan la misma imagen, en el estado
 * inicial, en cada paso del modo play y en cada desafío (inicio, solución y objetivo).
 */
import { describe, expect, it } from 'vitest'
import { renderShaderPixels, type ShaderDef } from '@/components/viz/shader'
import { twinPixels } from '@/lib/glsl'
import type { Lesson } from '@/lessons/types'
import type { Plain } from '@/lib/tween'

type Mod = { default: Lesson<Plain>; shader?: ShaderDef<Plain> }
const mods = import.meta.glob<Mod>('../../apps/playground/src/lessons/m03/*.tsx', { eager: true })

function states(lesson: Lesson<Plain>) {
  const out: Array<[string, Plain]> = [['inicial', lesson.initial]]
  let s: Plain = { ...lesson.initial }
  lesson.steps.forEach((st, i) => {
    s = { ...s, ...st.state }
    out.push([`paso ${i}`, s])
  })
  for (const ch of lesson.challenges) {
    const start = { ...lesson.initial, ...ch.setup }
    out.push([`${ch.id}: inicio`, start], [`${ch.id}: solución`, { ...start, ...ch.solution }])
    const t = ch.target?.state as Plain | undefined
    if (t) out.push([`${ch.id}: objetivo`, { ...lesson.initial, ...t }])
  }
  return out
}

for (const [path, mod] of Object.entries(mods)) {
  const def = mod.shader
  if (!def) continue
  describe(`${mod.default.number} ${mod.default.title} (GPU = gemelo)`, () => {
    for (const [name, s] of states(mod.default)) {
      it(name, () => {
        const w = 96, h = Math.round(96 / def.aspect)
        const gpu = renderShaderPixels(def.body(s), def.uniforms(s), w, h)
        const ts = twinPixels(def.twin(s), w, h)
        let bad = 0
        for (let i = 0; i < gpu.length; i += 4) if ([0, 1, 2].some((k) => Math.abs(gpu[i + k] - ts[i + k]) > 3)) bad++
        // Tolerancia: algún píxel justo sobre un borde puede caer del otro lado por precisión.
        expect(bad / (w * h), `${path}: ${bad} píxeles distintos`).toBeLessThan(0.01)
      })
    }
  })
}
