import { inkOn, lineColor } from '../../domain/palette'

const sizes = {
  sm: 'min-w-[2.6rem] px-1.5 py-0.5 text-[11px] rounded-lg',
  md: 'min-w-[3.1rem] px-2 py-1 text-xs rounded-xl',
  lg: 'min-w-[4rem] px-2.5 py-1.5 text-sm rounded-2xl'
} as const

export function LineBadge({
  numero,
  size = 'md'
}: {
  numero: string | null | undefined
  size?: keyof typeof sizes
}) {
  const label = (numero ?? '').trim() || '—'
  const color = lineColor(label)
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center font-extrabold leading-none tracking-tight ${sizes[size]}`}
      style={{ backgroundColor: color, color: inkOn(color) }}
    >
      {label}
    </span>
  )
}
