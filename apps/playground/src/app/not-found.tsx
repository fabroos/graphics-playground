import Link from 'next/link'

export default function NotFound() {
  return (
    <div className="mx-auto max-w-xl px-6 py-24">
      <p className="font-mono text-[13px] text-zinc-400">404</p>
      <h1 className="mt-2 text-[28px] font-semibold tracking-tight">Esta lección todavía no existe.</h1>
      <Link href="/" className="mt-6 inline-block text-[14px] underline underline-offset-4">
        Volver al inicio
      </Link>
    </div>
  )
}
