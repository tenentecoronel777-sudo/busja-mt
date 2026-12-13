import type { ReactNode } from 'react'
import { Loader2 } from 'lucide-react'

export function Chip({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-bold leading-tight ${className}`}
    >
      {children}
    </span>
  )
}

export function Spinner({ size = 16 }: { size?: number }) {
  return <Loader2 size={size} className="animate-spin" aria-hidden="true" />
}

export function SectionLabel({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex items-center justify-between px-2 pb-1 pt-3">
      <h3 className="text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--muted)]">{children}</h3>
      {right}
    </div>
  )
}

export function EmptyState({
  icon,
  title,
  description,
  action
}: {
  icon: ReactNode
  title: string
  description: string
  action?: ReactNode
}) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
      <div className="grid h-12 w-12 place-items-center rounded-2xl bg-brand-500/10 text-brand-600 dark:text-brand-300">
        {icon}
      </div>
      <p className="text-sm font-bold">{title}</p>
      <p className="max-w-[30ch] text-xs leading-relaxed text-[var(--muted)]">{description}</p>
      {action}
    </div>
  )
}

export function MetricTile({
  label,
  value,
  hint
}: {
  label: string
  value: ReactNode
  hint?: string
}) {
  return (
    <div className="rounded-2xl border border-[var(--line)] bg-[var(--panel-soft)] px-3 py-2.5">
      <p className="text-[9px] font-bold uppercase tracking-[0.12em] text-[var(--muted)]">{label}</p>
      <p className="mt-1 text-sm font-bold leading-tight">{value}</p>
      {hint ? <p className="mt-0.5 text-[10px] leading-snug text-[var(--muted)]">{hint}</p> : null}
    </div>
  )
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label
}: {
  value: T
  options: Array<{ value: T; label: string }>
  onChange: (value: T) => void
  label: string
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="grid gap-1 rounded-2xl bg-[var(--panel-soft)] p-1"
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {options.map((option) => {
        const active = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(option.value)}
            className={`press rounded-xl px-2 py-1.5 text-[11px] font-bold transition-colors ${
              active
                ? 'bg-[var(--panel)] text-brand-600 shadow-soft dark:text-brand-300'
                : 'text-[var(--muted)]'
            }`}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}

export function SkeletonRows({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-2 px-2 py-2" aria-hidden="true">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex items-center gap-3">
          <div className="skeleton h-8 w-12" />
          <div className="flex-1 space-y-1.5">
            <div className="skeleton h-3 w-2/3" />
            <div className="skeleton h-2.5 w-1/3" />
          </div>
        </div>
      ))}
    </div>
  )
}
