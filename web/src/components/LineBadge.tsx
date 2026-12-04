import { lineColor, readableText } from '../lib/colors'

export function LineBadge({
  numero,
  color,
  size = 'md'
}: {
  numero: string
  color?: string
  size?: 'sm' | 'md' | 'lg'
}) {
  const background = color ?? lineColor(numero)
  const sizes = {
    sm: 'min-w-[2.6rem] px-1.5 py-1 text-[11px]',
    md: 'min-w-[3.25rem] px-2 py-1.5 text-xs',
    lg: 'min-w-[4rem] px-2.5 py-2 text-sm'
  }

  return (
    <span
      className={`inline-flex items-center justify-center rounded-xl font-extrabold leading-none tracking-wide shadow-sm ${sizes[size]}`}
      style={{ background, color: readableText(background) }}
    >
      {numero || '—'}
    </span>
  )
}
