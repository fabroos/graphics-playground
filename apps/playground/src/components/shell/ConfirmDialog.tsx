'use client'
import { useEffect, useRef, type ReactNode } from 'react'

/**
 * Confirmación dentro de la app (no el `confirm()` del navegador). Usa `<dialog>` modal: atrapa el
 * foco, Escape cancela, y un click afuera también.
 */
export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  onConfirm,
  onCancel,
}: {
  open: boolean
  title: string
  children: ReactNode
  confirmLabel: string
  onConfirm: () => void
  onCancel: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])
  return (
    <dialog
      ref={ref}
      aria-labelledby="pg-confirm-title"
      onCancel={(e) => {
        e.preventDefault()
        onCancel()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel()
      }}
      className="pg-dialog m-auto w-[min(92vw,400px)] rounded-2xl bg-white p-0 text-zinc-900 shadow-[0_32px_64px_-24px_rgba(24,24,27,0.45)] ring-1 ring-zinc-200 backdrop:bg-zinc-950/30 backdrop:backdrop-blur-[2px]"
    >
      <div className="p-5">
        <h2 id="pg-confirm-title" className="text-[16px] font-semibold tracking-tight">
          {title}
        </h2>
        <div className="mt-2 text-[14px] leading-relaxed text-zinc-600">{children}</div>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" autoFocus onClick={onCancel} className="rounded-full px-3.5 py-1.5 text-[13px] font-medium text-zinc-700 ring-1 ring-zinc-200 hover:ring-zinc-300 active:scale-[0.97]">
            Cancelar
          </button>
          <button type="button" onClick={onConfirm} className="rounded-full bg-rose-600 px-3.5 py-1.5 text-[13px] font-medium text-white hover:bg-rose-700 active:scale-[0.97]">
            {confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  )
}

/** Aviso chico cuando el progreso no se puede guardar. */
export function StorageNotice({ status }: { status: 'ok' | 'unavailable' | 'full' }) {
  if (status === 'ok') return null
  return (
    <p role="status" className="rounded-xl bg-amber-50 px-3 py-2 text-[12.5px] leading-snug text-amber-800 ring-1 ring-amber-200/80">
      {status === 'unavailable'
        ? 'Este navegador no deja guardar datos: tu progreso dura hasta que cierres la pestaña.'
        : 'No queda espacio para guardar: tu progreso nuevo dura hasta que cierres la pestaña.'}
    </p>
  )
}
