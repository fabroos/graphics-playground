'use client'
/**
 * El juego de una lección (si tiene). Se monta desde LessonView con una sola línea; cada juego se
 * carga aparte (no pesa en las lecciones que no lo usan) y solo en el cliente.
 */
import dynamic from 'next/dynamic'
import type { ComponentType } from 'react'
import { SectionTitle } from '@/components/lesson/Sections'
import { gameFor } from './meta'
import { GameShell, type GameProps } from './kit/GameShell'
import { SoundProvider } from './kit/sound'

const loading = () => <div className="grid min-h-[320px] place-items-center text-[13px] text-zinc-400">Cargando el juego…</div>

const COMPONENTS: Record<string, ComponentType<GameProps>> = {
  'm01.03': dynamic(() => import('./m01-03-sombra-y-sigilo/Game'), { ssr: false, loading }),
  'm01.11': dynamic(() => import('./m01-11-la-grua/Game'), { ssr: false, loading }),
  'm01.12': dynamic(() => import('./m01-12-cabina-ciega/Game'), { ssr: false, loading }),
  'm02.07': dynamic(() => import('./m02-07-vitrales/Game'), { ssr: false, loading }),
  'm03.08': dynamic(() => import('./m03-08-tres-tuberias/Game'), { ssr: false, loading }),
  'm04.02': dynamic(() => import('./m04-02-la-w-decide/Game'), { ssr: false, loading }),
}

export function LessonGame({ lessonId }: { lessonId: string }) {
  const meta = gameFor(lessonId)
  const Game = COMPONENTS[lessonId]
  if (!meta || !Game) return null
  return (
    <section id="juego" className="scroll-mt-24">
      <SectionTitle kicker="Jugá con la idea" title={meta.title} aside={<span className="hidden max-w-[44ch] text-right text-[13px] text-zinc-500 sm:block">{meta.tagline}</span>} />
      <SoundProvider>
        <GameShell meta={meta} Game={Game} />
      </SoundProvider>
    </section>
  )
}
