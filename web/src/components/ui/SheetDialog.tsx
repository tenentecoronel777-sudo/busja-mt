import { useEffect, type ReactNode } from 'react'
import { X } from 'lucide-react'

/**
 * Diálogo: folha inferior no celular, cartão central no desktop.
 */
export function SheetDialog({
  open,
  title,
  subtitle,
  onClose,
  children,
  footer
}: {
  open: boolean
  title: string
  subtitle?: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
}) {
  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center lg:items-center lg:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <button
        type="button"
        aria-label="Fechar"
        onClick={onClose}
        className="absolute inset-0 bg-black/45 backdrop-blur-[2px] anim-fade"
      />
      <div className="relative flex max-h-[88dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-[1.75rem] border border-[var(--line)] bg-[var(--panel)] shadow-sheet anim-rise lg:rounded-[1.75rem]">
        <div className="flex shrink-0 items-start gap-3 border-b border-[var(--line)] px-5 py-4">
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-base font-bold tracking-tight">{title}</h2>
            {subtitle ? <p className="truncate text-xs text-[var(--muted)]">{subtitle}</p> : null}
          </div>
          <button
            type="button"
            aria-label="Fechar"
            onClick={onClose}
            className="press grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[var(--panel-soft)] text-[var(--muted)]"
          >
            <X size={16} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 thin-scroll">{children}</div>
        {footer ? (
          <div className="shrink-0 border-t border-[var(--line)] px-5 py-3 safe-bottom">{footer}</div>
        ) : null}
      </div>
    </div>
  )
}
