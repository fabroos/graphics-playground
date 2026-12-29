import type { LessonState, WalkthroughScript } from '@/lib/walkthrough'
import type lesson from './03-producto-punto'

type S = LessonState<typeof lesson>

export default {
  lesson: 'm01.03',
  steps: [
    {
      say: 'El producto punto toma dos vectores, a y b, y devuelve un solo número: cuánto apunta uno en la dirección del otro.',
      do: [
        { spot: 'a', label: 'a', at: 'a y b', until: 'devuelve' },
        { spot: 'b', label: 'b', at: 'a y b', until: 'devuelve' },
      ],
    },
    {
      say: 'La receta es simple: multiplicás componente a componente, y sumás. Mirá el panel.',
      do: [{ focus: 'Componente a componente', at: 'receta' }],
    },
    {
      say: 'Lo que significa es geométrico: es la sombra de a sobre la recta de b, multiplicada por el largo de b.',
      do: [
        { set: { proj: true }, at: 'sombra', over: 0 },
        { focus: 'Geométrico', at: 'sombra' },
      ],
    },
    {
      say: 'Si a gira hacia b, la sombra crece. Cuando están alineados, el número es máximo.',
      do: [{ set: { a: [1.3, 3.1] }, at: 'gira', over: 2 }],
    },
    {
      say: 'A noventa grados la sombra desaparece, y el producto punto da cero. Así se detecta que dos vectores son perpendiculares.',
      do: [
        { set: { a: [2.6, -1.04] }, over: 2 },
        { focus: 'Producto punto', at: 'da cero' },
      ],
    },
    {
      say: 'Pasados los noventa grados, la sombra apunta al revés, y el número se vuelve negativo.',
      do: [{ set: { a: [-1.6, -2.2] }, over: 2 }],
    },
    {
      say: 'Con vectores de largo uno, el producto punto es directamente el coseno del ángulo: un número entre menos uno y uno, que dice qué tan parecidos son.',
      do: [{ set: { unit: true, a: [2.5, 1.5], b: [1, 2.5] }, at: 'largo uno', over: 1.2 }],
    },
    {
      say: 'Y el signo parte el plano en dos: todo lo que queda del lado de b da positivo. Así un shader sabe si una cara mira a la luz.',
      do: [{ set: { half: true, proj: false }, at: 'parte el plano', over: 0 }],
    },
  ],
} satisfies WalkthroughScript<S>
