import type { ReactNode } from 'react'

export function IconButton({
  label,
  onClick,
  children,
  className = ''
}: {
  label: string
  onClick: () => void
  children: ReactNode
  className?: string
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={`press grid h-9 w-9 place-items-center rounded-full border border-[var(--line)] bg-[var(--panel)] text-[var(--ink)] shadow-soft backdrop-blur ${className}`}
    >
      {children}
    </button>
  )
}
