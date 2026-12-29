/** Los juegos que hay, por lección (solo la lógica: sin React, lo usan los tests). */
import type { GameMeta } from './kit/types'

export const GAMES: GameMeta[] = []
export const gameFor = (lessonId: string) => GAMES.find((g) => g.lessonId === lessonId) ?? null
