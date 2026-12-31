'use client'
/**
 * Lo que la explicación narrada resalta en este momento: puntos del dibujo (anillos que laten) y
 * zonas ('demo', 'panel' o el título de una sección del panel). Lo proveen las lecciones alrededor
 * de la demo y el panel; fuera de ese árbol (por ejemplo, las demos de "¿Dónde se usa?") está vacío.
 */
import { createContext, useContext } from 'react'

export interface GuideHighlight {
  spots: Array<{ at: number[]; label?: string }>
  focus: string[]
  /** prefers-reduced-motion: anillos quietos, sin animación. */
  reduced: boolean
}

export const NO_GUIDE: GuideHighlight = { spots: [], focus: [], reduced: false }
export const GuideContext = createContext<GuideHighlight>(NO_GUIDE)
export const useGuide = () => useContext(GuideContext)

/** ¿Esta zona está resaltada? */
export const useGuideFocus = (name: unknown) => {
  const g = useContext(GuideContext)
  return typeof name === 'string' && g.focus.includes(name)
}
