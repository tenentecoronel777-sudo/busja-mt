import { ChevronRight } from 'lucide-react'
import type { Line } from '../lib/types'
import { plural } from '../lib/format'
import { LineBadge } from './LineBadge'

export function LineRow({
  line,
  active,
  onSelect
}: {
  line: Line
  active: boolean
  onSelect: (line: Line) => void
}) {
  const count = line.veiculosAtivos ?? 0

  return (
    <button
      type="button"
      onClick={() => onSelect(line)}
      className={`press group flex w-full items-center gap-3 rounded-2xl px-2.5 py-2.5 text-left transition ${
        active
          ? 'bg-brand-50 ring-1 ring-brand-200 dark:bg-brand-500/10 dark:ring-brand-500/30'
          : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
      }`}
    >
      <LineBadge numero={line.numero} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-slate-800 dark:text-slate-100">
          {line.nome || 'Linha sem nome'}
        </span>
        <span className="mt-0.5 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
          {count > 0
            ? `${count} ${plural(count, 'ônibus na rua', 'ônibus na rua')}`
            : 'sem veículos agora'}
        </span>
      </span>
      <ChevronRight
        size={16}
        className="shrink-0 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-slate-500 dark:text-slate-600"
        aria-hidden
      />
    </button>
  )
}
