import type { LessonState, WalkthroughScript } from '@/lib/walkthrough'
import type lesson from './11-componer'

type S = LessonState<typeof lesson>

export default {
  lesson: 'm01.11',
  steps: [
    {
      say: 'Queremos escalar una casa, rotarla y llevarla a otro lado. Eso se combina multiplicando matrices: M, igual a T por R por S.',
      do: [{ set: { order: 'TRS', stage: 0, showW: false }, over: 0 }],
    },
    {
      say: 'La fórmula se aplica de derecha a izquierda. Primero S, que escala desde el origen.',
      do: [
        { set: { stage: 1 }, at: 'Primero S', over: 2 },
        { focus: 'Aplicar paso a paso', at: 'derecha a izquierda' },
      ],
    },
    {
      say: 'Después R, que rota alrededor del origen, donde todavía está la casa. Y al final T, que la lleva a su lugar.',
      do: [
        { set: { stage: 2 }, at: 'Después R', over: 2 },
        { set: { stage: 3 }, at: 'al final T', over: 2 },
      ],
    },
    {
      say: 'Ahora al revés: S por R por T. Primero trasladamos, y la casa se va a su destino sin girar.',
      do: [
        { set: { order: 'SRT', stage: 0 }, at: 'al revés', over: 0.6 },
        { focus: 'Orden', at: 'al revés' },
        { set: { stage: 1 }, at: 'Primero trasladamos', over: 2 },
      ],
    },
    {
      say: 'Al rotar, la casa orbita alrededor del origen, en vez de girar sobre sí misma. Y la escala también la aleja del origen.',
      do: [
        { set: { stage: 2 }, at: 'Al rotar', over: 2.5 },
        { set: { stage: 3 }, at: 'la escala', over: 2 },
      ],
    },
    {
      say: 'Terminó en otro lado. El orden importa: A por B no es lo mismo que B por A.',
      do: [{ focus: 'demo' }],
    },
    {
      say: '¿Cómo entra una traslación en una matriz? Con coordenadas homogéneas: el punto lleva un uno extra, y la tercera columna se le suma. Una dirección lleva un cero, así que solo rota y escala.',
      do: [
        { set: { order: 'TRS', showW: true }, at: 'coordenadas homogéneas', over: 0.6 },
        { focus: 'Matriz 3×3 (homogénea)', at: 'coordenadas homogéneas' },
      ],
    },
  ],
} satisfies WalkthroughScript<S>
