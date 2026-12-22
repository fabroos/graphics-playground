import type { Metadata } from 'next'
import { GeistSans } from 'geist/font/sans'
import { GeistMono } from 'geist/font/mono'
import { Sidebar } from '@/components/shell/Sidebar'
import './globals.css'

export const metadata: Metadata = {
  title: { default: 'Graphics Playground', template: '%s · Graphics Playground' },
  description: 'Lecciones interactivas de gráficos por computadora: matemática, pipeline de GPU, shaders y más.',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body className="min-h-[100dvh] font-sans">
        <div className="lg:grid lg:grid-cols-[272px_1fr]">
          <Sidebar />
          <main className="min-w-0">{children}</main>
        </div>
      </body>
    </html>
  )
}
