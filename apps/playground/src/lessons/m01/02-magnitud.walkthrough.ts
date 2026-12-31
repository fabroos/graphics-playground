import type { LessonState, WalkthroughScript } from '@/lib/walkthrough'
import type lesson from './02-magnitud'

type S = LessonState<typeof lesson>

export default {
  lesson: 'm01.02',
  steps: [
    {
      say: 'La magnitud es el largo de la flecha. Acá tenemos v, igual a tres, dos. ¿Cuánto mide?',
      do: [{ spot: 'v', label: 'v', at: 'Acá tenemos' }],
    },
    {
      say: 'Sus componentes arman un triángulo rectángulo, y la flecha es la hipotenusa.',
      do: [{ set: { tri: true }, at: 'triángulo', over: 0 }],
    },
    {
      say: 'Por Pitágoras, el largo es la raíz de x al cuadrado más y al cuadrado. Raíz de trece: más o menos tres coma seis.',
      do: [{ focus: 'Magnitud', at: 'Pitágoras' }],
    },
    {
      say: 'Sin la raíz queda el largo al cuadrado: trece. No es el largo, pero es más barato de calcular.',
      do: [{ focus: 'Largo al cuadrado' }],
    },
    {
      say: 'Y sirve para comparar. ¿Qué enemigo está más cerca del jugador? Comparar los largos al cuadrado da el mismo orden que comparar los largos.',
      do: [
        { set: { tri: false, rank: 'sq' }, at: 'enemigo', over: 0 },
        { spot: 'w', at: 'más cerca' },
      ],
    },
    {
      say: 'Normalizar es dividir cada componente por el largo. El resultado mide uno y cae sobre el círculo de radio uno.',
      do: [
        { set: { rank: '', unit: true, circle: true }, at: 'Normalizar', over: 0 },
        { focus: 'Normalizado', at: 'El resultado' },
      ],
    },
    {
      say: 'Si movés v, la versión normalizada se queda en el círculo. Solo cambia su dirección.',
      do: [{ set: { v: [-2.2, 2.5] }, at: 'Si movés', over: 2.5 }],
    },
    {
      say: 'Por eso un shader normaliza las normales: para iluminar, solo importa hacia dónde apuntan.',
      do: [{ set: { v: [0.6, -2.8] }, over: 2.5 }],
    },
    {
      say: 'Un caso borde: el vector cero no tiene dirección. Dividir por cero daría un resultado inválido, así que la librería devuelve cero, cero.',
      do: [{ set: { v: [0, 0] }, at: 'el vector cero', over: 1.5 }],
    },
  ],
} satisfies WalkthroughScript<S>
