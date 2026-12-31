import type { LessonState, WalkthroughScript } from '@/lib/walkthrough'
import type lesson from './07-lerp'

type S = LessonState<typeof lesson>

const lerpPoint = (s: S) => [s.A[0] + (s.B[0] - s.A[0]) * s.t, s.A[1] + (s.B[1] - s.A[1]) * s.t]

export default {
  lesson: 'm01.07',
  steps: [
    {
      say: 'Lerp mezcla dos cosas. Tenemos dos puntos, A y B, y un número t.',
      do: [
        { set: { t: 0 }, over: 0 },
        { spot: 'A', label: 'A', at: 'dos puntos', until: 'un número' },
        { spot: 'B', label: 'B', at: 'dos puntos', until: 'un número' },
      ],
    },
    {
      say: 'Cuando t va de cero a uno, el punto viaja de A hasta B, en línea recta.',
      do: [
        { set: { t: 1 }, at: 'de cero a uno', over: 3.5 },
        { spot: lerpPoint, at: 'el punto' },
      ],
    },
    {
      say: 'La fórmula es A, más B menos A, por t. Arrancás en A y avanzás una fracción t del camino. Con t igual a un medio, quedás en la mitad.',
      do: [
        { focus: 'lerp(A, B, t) = A + (B − A)·t', at: 'La fórmula' },
        { set: { t: 0.5 }, at: 'un medio', over: 1.5 },
      ],
    },
    {
      say: 'Si t se pasa de uno, el punto sigue de largo: eso es extrapolar. Y con t negativo, se va para atrás.',
      do: [
        { set: { t: 1.45 }, at: 'se pasa', over: 2 },
        { set: { t: -0.4 }, at: 'negativo', over: 2 },
      ],
    },
    {
      say: 'Los colores también son vectores: rojo, verde y azul. Se interpolan igual, canal por canal.',
      do: [
        { set: { t: 0.5, color: true }, over: 1 },
        { focus: 'Lerp de colores (canal por canal)', at: 'Se interpolan' },
      ],
    },
    {
      say: 'En un loop de animación es común mover algo un diez por ciento hacia el objetivo en cada frame. Mirá: el de veinte cuadros por segundo llega mucho más tarde que el de ciento cuarenta y cuatro.',
      do: [
        { set: { color: false, chase: 'naive' }, over: 0 },
        { focus: 'Suavizado en el loop', at: 'Mirá' },
      ],
    },
    {
      say: 'Damp, en cambio, usa el tiempo real que pasó desde el frame anterior, y los dos se mueven igual.',
      do: [{ set: { chase: 'damp' }, over: 0 }],
      hold: 1.5,
    },
  ],
} satisfies WalkthroughScript<S>
