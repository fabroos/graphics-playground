import type { LessonState, WalkthroughScript } from '@/lib/walkthrough'
import type lesson from './12-cambio-de-base'

type S = LessonState<typeof lesson>

export default {
  lesson: 'm01.12',
  steps: [
    {
      say: 'Un mismo punto tiene distintas coordenadas, según quién lo mire. Acá está P, en el mundo.',
      do: [
        { set: { frame: false, local: false }, over: 0 },
        { spot: 'P', label: 'P', at: 'Acá está P' },
      ],
    },
    {
      say: 'Ahora, otro sistema de coordenadas: un frame, con su origen o y sus ejes u y v, rotado treinta grados.',
      do: [
        { set: { frame: true }, at: 'otro sistema', over: 0 },
        { spot: 'o', label: 'o', at: 'su origen', until: 'rotado' },
        { focus: 'El frame', at: 'rotado' },
      ],
    },
    {
      say: 'Medido desde el frame, P es tantos pasos de u y tantos pasos de v. Mismo punto, otros números.',
      do: [
        { set: { local: true }, over: 0 },
        { focus: 'P en coordenadas del frame', at: 'otros números' },
      ],
    },
    {
      say: 'De local a mundo: P es o, más x veces u, más y veces v. Eso es una model matrix.',
      do: [{ focus: 'Local → mundo' }],
    },
    {
      say: 'De mundo a local es la inversa. Si u y v miden uno y son perpendiculares, alcanza con productos punto contra cada eje.',
      do: [
        { set: { dots: true }, at: 'productos punto', over: 0 },
        { focus: 'Mundo → local' },
      ],
    },
    {
      say: 'Ahora miremos el mundo desde el frame: el frame queda derecho y el mundo gira. Eso es una cámara: la view matrix es la inversa del frame de la cámara.',
      do: [{ set: { morph: 1, dots: false }, at: 'Ahora miremos', over: 3 }],
    },
    {
      say: 'Y si estirás un eje, las coordenadas locales cambian, aunque P no se mueva.',
      do: [
        { set: { morph: 0, su: 1.6 }, at: 'estirás', over: 2.5 },
        { spot: 'P', label: 'P', at: 'aunque P' },
      ],
    },
  ],
} satisfies WalkthroughScript<S>
