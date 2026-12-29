/** Los juegos que hay, por lección (solo la lógica: sin React, lo usan los tests). */
import type { GameMeta } from './kit/types'
import { META as m03_08 } from './m03-08-tres-tuberias/logic'

export const GAMES: GameMeta[] = [m03_08]
export const gameFor = (lessonId: string) => GAMES.find((g) => g.lessonId === lessonId) ?? null
