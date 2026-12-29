import type { LessonState, WalkthroughScript } from '@/lib/walkthrough'
import type lesson from './08-remap'

type S = LessonState<typeof lesson>

export default {
  lesson: 'm01.08',
  steps: [
    {
      say: 'Arriba hay un valor de entrada, v. Pensalo como el scroll de la página. Marcamos un rango de entrada, de un mínimo a un máximo.',
      do: [{ set: { showT: false, showOut: false }, over: 0 }],
    },
    {
      say: 'Inverse lerp responde una pregunta: ¿qué fracción del rango recorrió v? Eso es t: cero en el mínimo, uno en el máximo.',
      do: [
        { set: { showT: true }, at: 'qué fracción', over: 0 },
        { focus: '1 · inverseLerp: ¿dónde cae v en la entrada?', at: 'qué fracción' },
      ],
    },
    {
      say: 'Si v avanza, t sube de cero a uno mientras v cruza el rango.',
      do: [{ set: { v: 7 }, at: 'avanza', over: 2.5 }],
    },
    {
      say: 'Ahora usamos ese t en otro rango, con lerp. Eso es remap. La salida hace girar el cuadradito.',
      do: [{ set: { v: 4, showOut: true }, at: 'otro rango', over: 1 }],
    },
    {
      say: 'Si invertís el rango de salida, la salida baja mientras v sube.',
      do: [{ set: { outMin: 9, outMax: 2 }, at: 'invertís', over: 2 }],
    },
    {
      say: '¿Y si v se sale del rango? t pasa de uno, y la salida se escapa de su rango.',
      do: [{ set: { outMin: 2, outMax: 9, v: 9.5 }, over: 2 }],
    },
    {
      say: 'Clamp recorta t entre cero y uno. Ahora la salida se queda quieta en sus bordes: justo lo que querés con un scroll.',
      do: [
        { set: { clamp: true }, at: 'recorta', over: 0 },
        { focus: '2 · clamp', at: 'recorta' },
      ],
    },
  ],
} satisfies WalkthroughScript<S>
