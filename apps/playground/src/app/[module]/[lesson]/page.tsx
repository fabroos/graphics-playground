import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { ROUTES } from '@/lessons/routes'
import { LessonView } from '@/components/lesson/LessonView'

export function generateStaticParams() {
  return ROUTES.map((r) => ({ module: r.module, lesson: r.slug }))
}

export async function generateMetadata({ params }: PageProps<'/[module]/[lesson]'>): Promise<Metadata> {
  const { module, lesson } = await params
  const r = ROUTES.find((x) => x.module === module && x.slug === lesson)
  return { title: r?.title ?? 'Lección' }
}

export default async function LessonPage({ params }: PageProps<'/[module]/[lesson]'>) {
  const { module, lesson } = await params
  const r = ROUTES.find((x) => x.module === module && x.slug === lesson)
  if (!r) notFound()
  return <LessonView lessonId={r.id} />
}
