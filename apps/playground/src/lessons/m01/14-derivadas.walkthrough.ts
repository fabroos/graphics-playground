import type { LessonState, WalkthroughScript } from '@/lib/walkthrough'
import type lesson from './14-derivadas'

type S = LessonState<typeof lesson>

/** Donde f′(x) = 0 (la cima de la curva de la lección). */
const X_FLAT = Math.acos(-0.2 / 1.5)

export default {
  lesson: 'm01.14',
  steps: [
    {
      say: 'La derivada es la pendiente de una curva en un punto: cuánto cambia f si movés x un poquito.',
      do: [{ set: { tangent: false, h: 1.6 }, over: 0 }],
    },
    {
      say: 'Tomemos otro punto, a una distancia h, y unámoslos: esa es la secante. Su pendiente es cuánto cambió f, dividido h.',
      do: [{ focus: 'Pendiente estimada', at: 'secante' }],
    },
    {
      say: 'Si achicamos h, la secante se pega a la tangente. Esa pendiente límite es la derivada.',
      do: [
        { set: { h: 0.05 }, at: 'achicamos', over: 3.5 },
        { set: { tangent: true }, at: 'pendiente límite', over: 0 },
      ],
    },
    {
      say: 'Si movemos el punto, la pendiente cambia: la derivada también es una función. En la cima, la tangente es horizontal, y la derivada vale cero.',
      do: [
        { set: { deriv: true, x: 1, h: 0.4 }, at: 'Si movemos', over: 2.5 },
        { set: { x: X_FLAT }, at: 'En la cima', over: 2 },
      ],
    },
    {
      say: 'En código no hay límite: usamos un h chico. Mirar solo hacia adelante se equivoca bastante. La diferencia central mira a los dos lados, con el mismo costo, y casi coincide con la tangente.',
      do: [
        { set: { deriv: false, x: 0.4, h: 0.9, central: false }, over: 1.5 },
        { set: { central: true }, at: 'diferencia central', over: 0 },
      ],
    },
    {
      say: 'En dos dimensiones, f es un mapa de alturas: una colina naranja y un pozo azul. El gradiente junta las dos derivadas, una por eje, en una flecha que apunta cuesta arriba.',
      do: [
        { set: { mode: '2d', p: [-0.4, 1.6], field: false, path: false, level: false }, over: 0 },
        { set: { p: [0.1, 1.4] }, at: 'El gradiente', over: 2 },
        { focus: 'Gradiente en el punto', at: 'El gradiente' },
        { spot: 'p', at: 'cuesta arriba' },
      ],
    },
    {
      say: 'Con una flecha en cada punto, se ve el campo de gradientes. Perpendicular al gradiente, f no cambia: esa es la curva de nivel.',
      do: [
        { set: { field: true }, at: 'campo', over: 0 },
        { set: { level: true, field: false }, at: 'Perpendicular', over: 0 },
      ],
    },
    {
      say: 'Seguir el gradiente te lleva a la cima: así funciona el descenso por gradiente. Y en un SDF, la normal es el gradiente normalizado.',
      do: [{ set: { level: false, path: true, p: [-1.2, 2.2] }, over: 2 }],
      hold: 1,
    },
  ],
} satisfies WalkthroughScript<S>
