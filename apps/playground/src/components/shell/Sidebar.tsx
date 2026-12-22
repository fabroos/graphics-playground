'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState } from 'react'
import { modulesWithLessons } from '@/lessons/registry'
import { confirmedCount, useProgress } from '@/lib/progress'
import { cn } from '@/lib/cn'

export function Sidebar() {
  const pathname = usePathname()
  const all = useProgress()
  const [open, setOpen] = useState(false)
  const modules = modulesWithLessons().filter((m) => m.lessons.length)
  return (
    <>
      <div className="sticky top-0 z-20 flex items-center justify-between border-b border-zinc-200/70 bg-[#f6f6f4]/90 px-4 py-3 backdrop-blur lg:hidden">
        <Logo />
        <button type="button" onClick={() => setOpen((o) => !o)} className="rounded-full px-3 py-1 text-[13px] font-medium ring-1 ring-zinc-300">
          {open ? 'Cerrar' : 'Lecciones'}
        </button>
      </div>
      <aside className={cn('border-r border-zinc-200/70 bg-[#f6f6f4] lg:sticky lg:top-0 lg:block lg:h-[100dvh] lg:overflow-y-auto', open ? 'block' : 'hidden')}>
        <div className="hidden px-5 pb-2 pt-6 lg:block">
          <Logo />
        </div>
        <nav className="px-3 pb-10 pt-3">
          {modules.map((m) => (
            <div key={m.id} className="mb-5">
              <Link href={`/#${m.id}`} className="block px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.09em] text-zinc-400 hover:text-zinc-700">
                {m.number} · {m.title}
              </Link>
              <ul>
                {m.lessons.map((l) => {
                  const href = `/${l.module}/${l.slug}`
                  const active = pathname === href
                  const total = l.questions.length + l.challenges.length
                  const done = confirmedCount(all[l.id])
                  return (
                    <li key={l.id}>
                      <Link href={href} onClick={() => setOpen(false)} className={cn('group flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-[13.5px] transition-colors', active ? 'bg-white text-zinc-950 shadow-[0_1px_2px_rgba(24,24,27,0.06)] ring-1 ring-zinc-200/80' : 'text-zinc-600 hover:bg-white/60 hover:text-zinc-900')}>
                        <ProgressRing value={total ? done / total : 0} />
                        <span className="flex-1 truncate">{l.title}</span>
                        <span className="font-mono text-[10.5px] tabular-nums text-zinc-400">{done > 0 ? `${done}/${total}` : l.number.slice(3)}</span>
                      </Link>
                    </li>
                  )
                })}
              </ul>
            </div>
          ))}
          <Link href="/" className="block px-2 text-[12.5px] text-zinc-500 hover:text-zinc-900">
            Ver todos los módulos →
          </Link>
        </nav>
      </aside>
    </>
  )
}

function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2.5">
      <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden>
        <path d="M4 19 12 4l8 15z" fill="none" stroke="#18181b" strokeWidth="1.75" strokeLinejoin="round" />
        <circle cx="12" cy="14" r="2.2" fill="#e5484d" />
      </svg>
      <span className="text-[14.5px] font-semibold tracking-tight">Graphics Playground</span>
    </Link>
  )
}

export function ProgressRing({ value, size = 16 }: { value: number; size?: number }) {
  const r = size / 2 - 2
  const c = 2 * Math.PI * r
  const full = value >= 1
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="shrink-0" aria-hidden>
      <circle cx={size / 2} cy={size / 2} r={r} fill={full ? '#10b981' : 'none'} stroke={full ? '#10b981' : '#d4d4d8'} strokeWidth={1.75} />
      {!full && value > 0 && <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#10b981" strokeWidth={1.75} strokeDasharray={`${c * value} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} strokeLinecap="round" />}
      {full && <path d={`M${size * 0.3} ${size * 0.52} l${size * 0.14} ${size * 0.14} l${size * 0.27} -${size * 0.3}`} fill="none" stroke="white" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" />}
    </svg>
  )
}
