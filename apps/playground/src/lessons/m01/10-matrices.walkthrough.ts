import type { LessonState, WalkthroughScript } from '@/lib/walkthrough'
import type lesson from './10-matrices'

type S = LessonState<typeof lesson>

/** v transformado: v.x veces î más v.y veces ĵ. */
const vOut = (s: S) => [s.i[0] * s.v[0] + s.j[0] * s.v[1], s.i[1] * s.v[0] + s.j[1] * s.v[1]]
const R = Math.SQRT1_2

export default {
  lesson: 'm01.10',
  steps: [
    {
      say: 'Una matriz no es una tabla de números: es una receta para deformar el espacio. Empezamos con la grilla y dos vectores base: i y j.',
      do: [
        { spot: 'i', label: 'î', at: 'dos vectores base' },
        { spot: 'j', label: 'ĵ', at: 'dos vectores base' },
      ],
    },
    {
      say: 'Cualquier punto es tantas veces i, más tantas veces j. Este v es uno coma cinco veces i, más una vez j.',
      do: [
        { set: { showV: true }, at: 'Este v', over: 0 },
        { spot: vOut, label: 'v', at: 'Este v' },
      ],
    },
    {
      say: 'Si movemos i y j, la grilla entera los sigue. Esto es una rotación de cuarenta y cinco grados.',
      do: [{ set: { i: [R, R], j: [-R, R] }, at: 'Si movemos', over: 2 }],
    },
    {
      say: 'Y v sigue siendo uno coma cinco veces i, más una vez j, pero con los nuevos i y j. Las columnas de la matriz son exactamente esos dos vectores.',
      do: [
        { spot: vOut, label: 'v', until: 'Las columnas' },
        { focus: 'La matriz', at: 'Las columnas' },
      ],
    },
    {
      say: 'Escalar: i y j, el doble de largos. Cizalla: j se inclina y la grilla se tuerce, pero las líneas siguen rectas y paralelas.',
      do: [
        { set: { i: [2, 0], j: [0, 2] }, at: 'Escalar', over: 1.5 },
        { set: { i: [1, 0], j: [1, 1] }, at: 'Cizalla', over: 2 },
      ],
    },
    {
      say: 'El determinante dice cuánto cambia el área: el cuadradito de uno por uno ahora mide eso.',
      do: [
        { set: { det: true, showV: false, i: [1.5, 0.3], j: [0.4, 1.2] }, over: 2 },
        { focus: 'Determinante', at: 'cuánto cambia' },
      ],
    },
    {
      say: 'Si i y j se cruzan, el determinante es negativo: el plano quedó espejado.',
      do: [{ set: { i: [-1, 0.4], j: [0.3, 1.2] }, over: 2.5 }],
    },
    {
      say: 'Y si quedan alineados, da cero: todo se aplasta en una línea, y ya no se puede deshacer.',
      do: [{ set: { i: [1.2, 0.6], j: [-0.8, -0.4] }, over: 2.5 }],
    },
  ],
} satisfies WalkthroughScript<S>
