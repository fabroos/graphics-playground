/** Los juegos que hay, por lección (solo la lógica: sin React, lo usan los tests). */
import type { GameMeta } from './kit/types'
import { META as m01_03 } from './m01-03-sombra-y-sigilo/logic'
import { META as m01_12 } from './m01-12-cabina-ciega/logic'
import { META as m01_11 } from './m01-11-la-grua/logic'
import { META as m02_07 } from './m02-07-vitrales/logic'
import { META as m03_08 } from './m03-08-tres-tuberias/logic'
import { META as m04_02 } from './m04-02-la-w-decide/logic'

export const GAMES: GameMeta[] = [m01_03, m01_11, m01_12, m02_07, m03_08, m04_02]
export const gameFor = (lessonId: string) => GAMES.find((g) => g.lessonId === lessonId) ?? null
