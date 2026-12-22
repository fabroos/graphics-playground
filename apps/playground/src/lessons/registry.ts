'use client'
import type { Lesson } from './types'
import type { Plain } from '@/lib/tween'
import { MODULES, type ModuleInfo } from './catalog'
import m01_01 from './m01/01-vectores'
import m01_02 from './m01/02-magnitud'
import m01_03 from './m01/03-producto-punto'
import m01_04 from './m01/04-producto-cruz'
import m01_05 from './m01/05-distancia-angulos'
import m01_06 from './m01/06-trigonometria'
import m01_07 from './m01/07-lerp'
import m01_08 from './m01/08-remap'
import m01_09 from './m01/09-funciones'
import m01_10 from './m01/10-matrices'
import m01_11 from './m01/11-componer'
import m01_12 from './m01/12-cambio-de-base'
import m01_13 from './m01/13-euler-cuaterniones'
import m01_14 from './m01/14-derivadas'
import m02_01 from './m02/01-pipeline'
import m02_02 from './m02/02-rasterizacion'
import m02_03 from './m02/03-triangulo-webgl'
import m02_04 from './m02/04-cubo-depth'
import m02_05 from './m02/05-clipping-near'
import m02_06 from './m02/06-interpolacion-perspectiva'
import m02_07 from './m02/07-blending'
import m02_08 from './m02/08-buffers-draw-calls'
import m02_09 from './m02/09-paralelismo-cpu-gpu'
import m02_10 from './m02/10-indices'
import m02_11 from './m02/11-reproducir-un-frame'
import m03_01 from './m03/01-coordenadas-uv'
import m03_02 from './m03/02-swizzling'
import m03_03 from './m03/03-step-smoothstep-mix'
import m03_04 from './m03/04-fract-mod'
import m03_05 from './m03/05-shaping-functions'
import m03_06 from './m03/06-sdf-formas'
import m03_07 from './m03/07-vertex-vs-fragment'
import m03_08 from './m03/08-attributes-uniforms-varyings'
import m03_09 from './m03/09-tipos-y-constructores'
import m03_10 from './m03/10-precision'
import m03_11 from './m03/11-sdf-avanzado'
import m03_12 from './m03/12-patrones'
import m03_13 from './m03/13-azar-y-hashing'
import m03_14 from './m03/14-ruido'
import m03_15 from './m03/15-fbm'
import m03_16 from './m03/16-transformar-el-dominio'
import m03_17 from './m03/17-funciones-built-in'
import m04_01 from './m04/01-cadena-de-espacios'
import m04_02 from './m04/02-coordenadas-homogeneas'
import m04_03 from './m04/03-perspectiva-y-ortografica'
import m04_04 from './m04/04-normales'
import m04_05 from './m04/05-tangent-space'
import m04_06 from './m04/06-geometria-indexada'
import m04_07 from './m04/07-buffergeometry'
import m04_08 from './m04/08-baricentricas'
import m04_09 from './m04/09-construir-una-geometria'

/** Todas las lecciones construidas, en orden. */
export const LESSONS: Lesson<Plain>[] = [m01_01, m01_02, m01_03, m01_04, m01_05, m01_06, m01_07, m01_08, m01_09, m01_10, m01_11, m01_12, m01_13, m01_14, m02_01, m02_02, m02_03, m02_04, m02_05, m02_06, m02_07, m02_08, m02_09, m02_10, m02_11, m03_01, m03_02, m03_03, m03_04, m03_05, m03_06, m03_07, m03_08, m03_09, m03_10, m03_11, m03_12, m03_13, m03_14, m03_15, m03_16, m03_17, m04_01, m04_02, m04_03, m04_04, m04_05, m04_06, m04_07, m04_08, m04_09]

export interface ModuleWithLessons extends ModuleInfo {
  lessons: Lesson<Plain>[]
}

export const modulesWithLessons = (): ModuleWithLessons[] => MODULES.map((m) => ({ ...m, lessons: LESSONS.filter((l) => l.module === m.id) }))

export function findLesson(id: string) {
  const lesson = LESSONS.find((l) => l.id === id)
  if (!lesson) return null
  return { lesson, module: MODULES.find((m) => m.id === lesson.module)! }
}

export function neighbors(id: string) {
  const i = LESSONS.findIndex((l) => l.id === id)
  return { prev: LESSONS[i - 1] ?? null, next: LESSONS[i + 1] ?? null }
}
