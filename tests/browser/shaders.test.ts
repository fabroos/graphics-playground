/**
 * Los shaders de M03 (y las mallas de M02 que los usan) tienen un gemelo en TypeScript (con él se puntúan los desafíos).
 * Acá se verifica en una GPU real que el shader y su gemelo dan la misma imagen, en el estado
 * inicial, en cada paso del modo play y en cada desafío (inicio, solución y objetivo).
 */
import { describe, expect, it } from 'vitest'
import { compileErrors, renderShaderPixels, type ShaderDef } from '@/components/viz/shader'
import { meshTwinPixels, renderMeshPixels, type MeshDef } from '@/components/viz/mesh'
import { twinPixels } from '@/lib/glsl'
import type { Lesson } from '@/lessons/types'
import type { Plain } from '@/lib/tween'

/** `compiles` y `variants`: lecciones donde algunos estados no compilan a propósito. */
type Mod = { default: Lesson<Plain>; shader?: ShaderDef<Plain>; mesh?: MeshDef<Plain>; compiles?: (s: Plain) => boolean; variants?: Plain[] }
const mods = import.meta.glob<Mod>('../../apps/playground/src/lessons/m0[234]/*.tsx', { eager: true })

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

function render(mod: Mod, s: Plain): [Uint8Array, Uint8Array, number, number] {
  if (mod.shader) {
    const def = mod.shader, w = 96, h = Math.round(96 / def.aspect)
    return [renderShaderPixels(def.body(s), def.uniforms(s), w, h), twinPixels(def.twin(s), w, h), w, h]
  }
  const def = mod.mesh!, w = 96, h = Math.round(96 / def.aspect)
  return [renderMeshPixels(def, s, w, h), meshTwinPixels(def, s, w, h), w, h]
}

for (const [path, mod] of Object.entries(mods)) {
  if (!mod.shader && !mod.mesh) continue
  describe(`${mod.default.number} ${mod.default.title} (GPU = gemelo)`, () => {
    for (const [name, s] of states(mod.default)) {
      if (mod.compiles && !mod.compiles(s)) continue
      it(name, () => {
        const [gpu, ts, w, h] = render(mod, s)
        let bad = 0
        for (let i = 0; i < gpu.length; i += 4) if ([0, 1, 2].some((k) => Math.abs(gpu[i + k] - ts[i + k]) > 3)) bad++
        // Tolerancia: algún píxel justo sobre un borde puede caer del otro lado por precisión.
        expect(bad / (w * h), `${path}: ${bad} píxeles distintos`).toBeLessThan(0.01)
      })
    }
  })
}

// Las lecciones que marcan qué compila y qué no: las marcas tienen que coincidir con el compilador real.
for (const [path, mod] of Object.entries(mods)) {
  if (!mod.shader || !mod.compiles || !mod.variants) continue
  const { shader, compiles, variants } = mod
  it(`${mod.default.number}: qué compila coincide con el compilador real`, () => {
    const wrong = variants.filter((s) => compileErrors(shader.body(s)).length === 0 !== compiles(s))
    expect(wrong.map((s) => JSON.stringify(s)), path).toEqual([])
  })
}
