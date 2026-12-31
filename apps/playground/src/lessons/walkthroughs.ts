/**
 * Explicaciones narradas por lección (por ahora, módulo 01). Cada guion vive junto a su lección:
 * `mXX/NN-slug.walkthrough.ts`. Formato y reproductor: `lib/walkthrough.ts`.
 */
import type { WalkthroughScript } from '@/lib/walkthrough'
import w01 from './m01/01-vectores.walkthrough'
import w02 from './m01/02-magnitud.walkthrough'
import w03 from './m01/03-producto-punto.walkthrough'
import w04 from './m01/04-producto-cruz.walkthrough'
import w05 from './m01/05-distancia-angulos.walkthrough'
import w06 from './m01/06-trigonometria.walkthrough'
import w07 from './m01/07-lerp.walkthrough'
import w08 from './m01/08-remap.walkthrough'
import w09 from './m01/09-funciones.walkthrough'
import w10 from './m01/10-matrices.walkthrough'
import w11 from './m01/11-componer.walkthrough'
import w12 from './m01/12-cambio-de-base.walkthrough'
import w13 from './m01/13-euler-cuaterniones.walkthrough'
import w14 from './m01/14-derivadas.walkthrough'

// cada guion está tipado contra el estado de su lección; acá se guardan sin ese tipo
const all = [w01, w02, w03, w04, w05, w06, w07, w08, w09, w10, w11, w12, w13, w14] as unknown as WalkthroughScript[]

export const WALKTHROUGHS: Record<string, WalkthroughScript> = Object.fromEntries(all.map((w) => [w.lesson, w]))
