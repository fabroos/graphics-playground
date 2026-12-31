import type { LessonState, WalkthroughScript } from '@/lib/walkthrough'
import type lesson from './06-trigonometria'

type S = LessonState<typeof lesson>

/** El punto sobre el círculo, como lo dibuja la demo (centro en x = −2.6, radio 1.5·r). */
const point = (s: S) => {
  const th = (s.deg * Math.PI) / 180
  return [-2.6 + Math.cos(th) * 1.5 * s.r, Math.sin(th) * 1.5 * s.r]
}

export default {
  lesson: 'm01.06',
  steps: [
    {
      say: 'Un punto que gira sobre un círculo de radio uno, a un ángulo theta desde el eje x.',
      do: [{ spot: point, at: 'Un punto' }],
    },
    {
      say: 'Su coordenada x es el coseno de theta, y su coordenada y es el seno. Eso es todo: seno y coseno son las coordenadas de un punto que gira.',
      do: [
        { set: { proj: true }, at: 'coseno', over: 0 },
        { focus: 'Coordenadas del punto', at: 'coseno' },
      ],
    },
    {
      say: 'Si lo hacemos girar y anotamos su altura a lo largo del tiempo, se dibuja la onda seno.',
      do: [
        { set: { wave: true, deg: 0 }, at: 'girar', over: 0.8 },
        { set: { deg: 360 }, at: 'anotamos', over: 5 },
      ],
    },
    {
      say: 'Una vuelta completa es un ciclo de la onda. El coseno es la misma onda, adelantada un cuarto de vuelta.',
      do: [{ set: { cosWave: true, deg: 90 }, at: 'El coseno', over: 1.5 }],
    },
    {
      say: 'Los radianes miden el ángulo como largo de arco, en un círculo de radio uno. Media vuelta es pi: más o menos tres coma catorce.',
      do: [
        { set: { cosWave: false, arcLen: true, radians: true, deg: 180 }, at: 'radianes', over: 2 },
        { focus: 'Ángulo', at: 'Media vuelta' },
      ],
    },
    {
      say: 'El seno y el coseno de JavaScript, y los de los shaders, piden radianes. Pasarles grados es el error más común.',
      do: [{ set: { deg: 57.3 }, over: 1.5 }],
    },
    {
      say: 'La tangente es seno sobre coseno: la pendiente de la flecha. Cerca de noventa grados, el coseno se acerca a cero y la tangente explota.',
      do: [{ set: { arcLen: false, tan: true, deg: 84 }, at: 'tangente', over: 2 }],
    },
    {
      say: 'Con un radio r, el punto es r por coseno y r por seno. Así se ubica cualquier cosa en órbita.',
      do: [
        { set: { tan: false, r: 1.5, deg: 135 }, at: 'Con un radio', over: 1.5 },
        { spot: point, at: 'órbita' },
      ],
    },
  ],
} satisfies WalkthroughScript<S>
