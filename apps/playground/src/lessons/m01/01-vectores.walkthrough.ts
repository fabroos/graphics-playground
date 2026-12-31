import type { LessonState, WalkthroughScript } from '@/lib/walkthrough'
import type lesson from './01-vectores'

type S = LessonState<typeof lesson>

export default {
  lesson: 'm01.01',
  steps: [
    {
      say: 'Un vector son dos números que juntos dicen cuánto y hacia dónde. Este es a: dos, uno. Lo dibujamos como una flecha que sale del origen.',
      do: [{ spot: 'a', label: 'a', at: 'Este es a' }],
    },
    {
      say: 'Cada número es un componente. El primero dice cuánto va hacia la derecha, y el segundo, cuánto hacia arriba.',
      do: [
        { set: { comp: true }, at: 'componente', over: 0 },
        { focus: 'Vectores', at: 'componente' },
      ],
    },
    {
      say: 'Ojo: un vector no tiene posición. Es un desplazamiento, así que la misma flecha puede estar en cualquier lugar.',
      do: [{ set: { comp: false, showCopy: true, copy: [-3.5, -2.2] }, at: 'la misma flecha', over: 0 }],
    },
    {
      say: 'Sumar es encadenar. Ponés la cola de b en la punta de a, y a más b va desde el origen hasta el final del recorrido.',
      do: [
        { set: { showCopy: false }, over: 0 },
        { spot: 'b', label: 'b', until: 'Ponés' },
        { set: { sum: true }, at: 'Ponés', over: 0 },
        { spot: (s) => [s.a[0] + s.b[0], s.a[1] + s.b[1]], label: 'a + b', at: 'a más b' },
      ],
    },
    {
      say: 'Si movés a o b, la suma se actualiza sola, porque siempre se suma componente a componente.',
      do: [
        { set: { a: [2.5, -1], b: [-0.5, 2.5] }, at: 'Si movés', over: 2 },
        { focus: 'Vectores', at: 'se actualiza' },
      ],
    },
    {
      say: 'Multiplicar por un escalar, que es un solo número, estira la flecha. Con k igual a dos, mide el doble.',
      do: [
        { set: { sum: false, scale: true }, over: 0 },
        { focus: 'Escalar', at: 'escalar' },
        { set: { k: 2 }, at: 'Con k', over: 1.5 },
      ],
    },
    {
      say: 'Y con k negativo, la flecha se da vuelta: misma recta, sentido contrario.',
      do: [{ set: { k: -1 }, at: 'negativo', over: 1.5 }],
    },
    {
      say: 'Por último, una matriz de dos por dos son dos vectores puestos como columnas. WebGL las guarda en memoria columna por columna.',
      do: [
        { set: { scale: false, k: 1, matrix: true }, at: 'matriz', over: 0.6 },
        { focus: 'Matriz = vectores en columnas', at: 'matriz' },
      ],
    },
  ],
} satisfies WalkthroughScript<S>
