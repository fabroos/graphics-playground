import type { LessonState, WalkthroughScript } from '@/lib/walkthrough'
import type lesson from './09-funciones'

type S = LessonState<typeof lesson>

export default {
  lesson: 'm01.09',
  steps: [
    {
      say: 'Una función toma un progreso entre cero y uno, y lo deforma. Lineal: el punto sube a velocidad constante. Correcto, pero se siente robótico.',
      do: [
        { set: { fn: 'linear' }, over: 0 },
        { focus: 'Función', at: 'Lineal' },
      ],
    },
    {
      say: 'Ease in arranca lento y acelera. Comparalo con la referencia lineal, punteada.',
      do: [{ set: { fn: 'easeIn', linear: true }, over: 0 }],
    },
    {
      say: 'Ease out arranca rápido y frena al llegar. En una interfaz, es lo que se siente natural.',
      do: [{ set: { fn: 'easeOut' }, over: 0 }],
    },
    {
      say: 'Smoothstep tiene pendiente cero en las dos puntas: sin arranques ni frenadas bruscas.',
      do: [{ set: { fn: 'smoothstep' }, over: 0 }],
    },
    {
      say: 'Con un parámetro, una sola función cubre muchas formas. Una potencia con k igual a tres arranca muy lento, y con k igual a cero coma tres, muy rápido.',
      do: [
        { set: { fn: 'power', k: 3 }, at: 'potencia', over: 0 },
        { focus: 'Parámetro', at: 'potencia' },
        { set: { k: 0.3 }, at: 'cero coma tres', over: 2 },
      ],
    },
    {
      say: 'No todas van de cero a uno. Un impulso sube de golpe y se apaga: ideal para un flash.',
      do: [{ set: { fn: 'impulse', k: 8, linear: false }, at: 'impulso', over: 0 }],
    },
    {
      say: 'En un shader, x suele ser una distancia o una coordenada, no el tiempo. La misma curva le da forma a un brillo, a un borde o a una onda.',
      do: [{ set: { fn: 'pulse', k: 0.2 }, at: 'La misma curva', over: 0 }],
      hold: 1,
    },
  ],
} satisfies WalkthroughScript<S>
