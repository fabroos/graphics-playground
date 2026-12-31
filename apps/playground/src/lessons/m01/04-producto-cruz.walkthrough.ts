import type { LessonState, WalkthroughScript } from '@/lib/walkthrough'
import type lesson from './04-producto-cruz'

type S = LessonState<typeof lesson>

// las mismas cuentas que la demo: a y b en el piso (plano xz), b inclinado `lift` grados
const rad = (d: number) => (d * Math.PI) / 180
const A = (s: S) => [Math.cos(rad(s.aAng)) * s.aLen, 0, -Math.sin(rad(s.aAng)) * s.aLen]
const B = (s: S) => [Math.cos(rad(s.bAng)) * Math.cos(rad(s.lift)) * s.bLen, Math.sin(rad(s.lift)) * s.bLen, -Math.sin(rad(s.bAng)) * Math.cos(rad(s.lift)) * s.bLen]
const cross = (s: S) => {
  const [a, b] = s.swap ? [B(s), A(s)] : [A(s), B(s)]
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}

export default {
  lesson: 'm01.04',
  steps: [
    {
      say: 'El producto cruz toma dos vectores en tres dimensiones, y devuelve otro vector. Acá, a y b están apoyados en el piso.',
      do: [
        { spot: A, label: 'a', at: 'Acá' },
        { spot: B, label: 'b', at: 'Acá' },
      ],
    },
    {
      say: 'a cruz b es perpendicular a los dos: sale del piso, hacia arriba.',
      do: [
        { set: { cross: true }, at: 'perpendicular', over: 0 },
        { spot: cross, at: 'sale del piso' },
      ],
    },
    {
      say: 'Su largo es el área del paralelogramo que forman a y b.',
      do: [{ set: { para: true }, at: 'área', over: 0 }],
    },
    {
      say: 'Si b se acerca a a, el paralelogramo se aplasta, y el producto cruz se achica.',
      do: [{ set: { bAng: 12 }, at: 'se acerca', over: 2.5 }],
    },
    {
      say: 'Y si son paralelos, el área es cero, y el resultado es el vector cero.',
      do: [{ set: { bAng: 0 }, at: 'paralelos', over: 1.5 }],
    },
    {
      say: 'A noventa grados, en cambio, el área es máxima.',
      do: [{ set: { bAng: 90 }, over: 2 }],
    },
    {
      say: 'El orden importa: b cruz a apunta exactamente al revés. Regla de la mano derecha: los dedos van de a hacia b, y el pulgar marca el sentido.',
      do: [
        { set: { swap: true }, at: 'b cruz a', over: 0 },
        { spot: cross, at: 'al revés', until: 'Regla' },
      ],
    },
    {
      say: 'Con los tres vértices de un triángulo, el producto cruz de dos de sus lados da la normal del triángulo. Así decide la GPU qué caras mira y cuáles descarta.',
      do: [
        { set: { swap: false, tri: true, bAng: 60, yaw: 0.3, pitch: 0.9 }, over: 1.5 },
        { focus: 'demo', at: 'la normal' },
      ],
    },
  ],
} satisfies WalkthroughScript<S>
