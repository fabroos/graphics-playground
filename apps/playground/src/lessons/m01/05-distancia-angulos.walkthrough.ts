import type { LessonState, WalkthroughScript } from '@/lib/walkthrough'
import type lesson from './05-distancia-angulos'

type S = LessonState<typeof lesson>

export default {
  lesson: 'm01.05',
  steps: [
    {
      say: 'Una torreta en p, y un objetivo en t. Queremos saber qué tan lejos está, hacia dónde queda y cuánto girar.',
      do: [
        { spot: 'p', label: 'p', at: 'torreta', until: 'Queremos' },
        { spot: 't', label: 't', at: 'objetivo', until: 'Queremos' },
      ],
    },
    {
      say: 'Todo sale de una resta: t menos p. Es la flecha que va de p a t: destino menos origen.',
      do: [{ set: { diff: true }, at: 't menos p', over: 0 }],
    },
    {
      say: 'La distancia es el largo de esa flecha.',
      do: [
        { set: { dist: true }, over: 0 },
        { focus: 'Distancia' },
      ],
    },
    {
      say: 'La dirección es esa misma flecha, normalizada: hacia dónde, sin importar qué tan lejos.',
      do: [
        { set: { dir: true }, over: 0 },
        { focus: 'Dirección y ángulo' },
      ],
    },
    {
      say: 'El ángulo sale de atan2 de y, x, medido desde el eje x.',
      do: [{ set: { angle: true }, over: 0 }],
    },
    {
      say: '¿Por qué atan2, y no atan de y sobre x? Mirá qué pasa cuando el objetivo cruza a la izquierda.',
      do: [{ set: { naive: true, t: [-3.8, 1.2], p: [0, -1] }, at: 'Mirá', over: 3 }],
    },
    {
      say: 'atan de y sobre x no distingue los signos, y apunta ciento ochenta grados mal. atan2 mira el signo de los dos componentes.',
      do: [{ set: { t: [-3.5, -2.5] }, over: 2 }],
    },
    {
      say: 'Si la torreta ya mira hacia algún lado, el ángulo con signo dice cuánto girar y para qué lado: positivo es a la izquierda, negativo a la derecha.',
      do: [
        { set: { naive: false, angle: false, dir: false, turn: true, facing: 30, t: [2.5, 2], p: [-1.5, -1] }, over: 1.2 },
        { focus: 'Girar hacia el objetivo', at: 'ángulo con signo' },
      ],
    },
  ],
} satisfies WalkthroughScript<S>
