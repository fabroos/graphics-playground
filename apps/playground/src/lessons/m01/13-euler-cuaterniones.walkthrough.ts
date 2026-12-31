import type { LessonState, WalkthroughScript } from '@/lib/walkthrough'
import type lesson from './13-euler-cuaterniones'

type S = LessonState<typeof lesson>

export default {
  lesson: 'm01.13',
  steps: [
    {
      say: 'Tres ángulos son la forma intuitiva de orientar algo. Cada anillo es un ángulo de Euler, y están anidados: x mueve a todos, y mueve a los de adentro, y z solo al avión.',
      do: [{ focus: 'Euler (orden XYZ)', at: 'Cada anillo' }],
    },
    {
      say: 'Girar x mueve el anillo rojo, y todo lo de adentro. Girar y mueve el verde. Y girar z solo mueve el avión.',
      do: [
        { set: { x: 40 }, at: 'Girar x', over: 2 },
        { set: { y: 35 }, at: 'Girar y', over: 2 },
        { set: { z: 50 }, at: 'girar z', over: 2 },
      ],
    },
    {
      say: 'Ahora llevemos y a noventa grados. El anillo rojo y el azul quedaron alineados.',
      do: [{ set: { x: 0, z: 0, y: 90 }, over: 2.5 }],
    },
    {
      say: 'Girar x, o girar z, hace exactamente lo mismo. Perdimos un grado de libertad: eso es el gimbal lock.',
      do: [
        { set: { x: 50 }, at: 'Girar x', over: 1.5 },
        { set: { x: 0, z: 50 }, at: 'girar z', over: 1.5 },
      ],
    },
    {
      say: 'Cualquier orientación también es un solo giro alrededor de un eje. Un cuaternión guarda ese eje y ese ángulo en cuatro números, y siempre mide uno.',
      do: [
        { set: { y: 30, x: 30, z: 40, axis: true }, over: 2 },
        { focus: 'El mismo giro como cuaternión', at: 'cuaternión' },
      ],
    },
    {
      say: 'Para ir de una orientación a otra, interpolar los ángulos de Euler da un camino largo y raro: el avión da vueltas de más.',
      do: [
        { set: { axis: false, interp: 'euler', s: 0 }, over: 0.5 },
        { focus: 'Interpolar de A a B', at: 'interpolar' },
        { set: { s: 1 }, at: 'camino largo', over: 4 },
      ],
    },
    {
      say: 'Slerp, en cambio, recorre el arco más corto, a velocidad constante. Por eso three interpola rotaciones con cuaterniones.',
      do: [
        { set: { interp: 'slerp', s: 0 }, over: 0.5 },
        { set: { s: 1 }, at: 'recorre', over: 4 },
      ],
    },
  ],
} satisfies WalkthroughScript<S>
