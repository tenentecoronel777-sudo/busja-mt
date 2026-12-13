import { Bus, Star } from 'lucide-react'
import type { Line } from '../../domain/types'
import { EmptyState, SkeletonRows } from '../ui/Bits'
import { LineBadge } from '../ui/LineBadge'

export function LinesPanel({
  lines,
  loading,
  error,
  selectedLineId,
  isSaved,
  onSelect,
  onToggleSave
}: {
  lines: Line[]
  loading: boolean
  error: string | null
  selectedLineId: string | null
  isSaved: (lineId: string) => boolean
  onSelect: (line: Line) => void
  onToggleSave: (line: Line) => void
}) {
  if (loading && lines.length === 0) return <SkeletonRows rows={6} />

  if (error) {
    return (
      <EmptyState
        icon={<Bus size={20} />}
        title="Não foi possível carregar as linhas"
        description={error}
      />
    )
  }

  if (lines.length === 0) {
    return (
      <EmptyState
        icon={<Bus size={20} />}
        title="Nenhuma linha encontrada"
        description="Tente outro número ou nome de linha."
      />
    )
  }

  return (
    <ul className="space-y-1 pb-6">
      {lines.map((line) => {
        const selected = line.id === selectedLineId
        const saved = isSaved(line.id)
        return (
          <li key={line.id}>
            <div
              className={`flex items-center gap-2 rounded-2xl border px-2 py-2 transition-colors ${
                selected
                  ? 'border-brand-500/40 bg-brand-500/10'
                  : 'border-transparent hover:bg-[var(--panel-soft)]'
              }`}
            >
              <button
                type="button"
                onClick={() => onSelect(line)}
                className="press flex min-w-0 flex-1 items-center gap-3 py-0.5 text-left"
              >
                <LineBadge numero={line.numero} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold leading-tight">{line.nome}</span>
                  <span className="mt-0.5 block text-[11px] text-[var(--muted)]">
                    {(line.veiculosAtivos ?? 0) > 0
                      ? `${line.veiculosAtivos} ônibus ao vivo`
                      : 'sem ônibus ao vivo agora'}
                  </span>
                </span>
              </button>
              <button
                type="button"
                aria-label={saved ? 'Remover dos favoritos' : 'Favoritar linha'}
                aria-pressed={saved}
                onClick={() => onToggleSave(line)}
                className="press grid h-8 w-8 shrink-0 place-items-center rounded-full text-[var(--muted)]"
              >
                <Star size={15} className={saved ? 'fill-brand-500 text-brand-500' : ''} />
              </button>
            </div>
          </li>
        )
      })}
    </ul>
  )
}
