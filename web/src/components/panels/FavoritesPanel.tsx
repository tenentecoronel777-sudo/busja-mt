import { Bus, MapPin, Star } from 'lucide-react'
import type { SavedLine, SavedStop } from '../../domain/favorites'
import { EmptyState, SectionLabel } from '../ui/Bits'
import { LineBadge } from '../ui/LineBadge'

export function FavoritesPanel({
  lines,
  stops,
  onSelectLine,
  onSelectStop,
  onRemoveLine,
  onRemoveStop
}: {
  lines: SavedLine[]
  stops: SavedStop[]
  onSelectLine: (line: SavedLine) => void
  onSelectStop: (stop: SavedStop) => void
  onRemoveLine: (line: SavedLine) => void
  onRemoveStop: (stop: SavedStop) => void
}) {
  if (lines.length === 0 && stops.length === 0) {
    return (
      <EmptyState
        icon={<Star size={20} />}
        title="Nada nos favoritos"
        description="Toque na estrela de uma linha ou parada para acessar rápido depois."
      />
    )
  }

  return (
    <div className="pb-6">
      {lines.length > 0 ? (
        <>
          <SectionLabel>Linhas</SectionLabel>
          <ul className="space-y-1">
            {lines.map((line) => (
              <li key={line.id} className="flex items-center gap-2 rounded-2xl px-2 py-1.5 hover:bg-[var(--panel-soft)]">
                <button
                  type="button"
                  onClick={() => onSelectLine(line)}
                  className="press flex min-w-0 flex-1 items-center gap-3 py-1 text-left"
                >
                  <LineBadge numero={line.numero} />
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold">{line.nome}</span>
                  <Bus size={13} className="shrink-0 text-[var(--muted)]" />
                </button>
                <button
                  type="button"
                  aria-label="Remover dos favoritos"
                  onClick={() => onRemoveLine(line)}
                  className="press grid h-8 w-8 shrink-0 place-items-center rounded-full text-brand-500"
                >
                  <Star size={15} className="fill-brand-500" />
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : null}

      {stops.length > 0 ? (
        <>
          <SectionLabel>Paradas</SectionLabel>
          <ul className="space-y-1">
            {stops.map((stop) => (
              <li key={stop.id} className="flex items-center gap-2 rounded-2xl px-2 py-1.5 hover:bg-[var(--panel-soft)]">
                <button
                  type="button"
                  onClick={() => onSelectStop(stop)}
                  className="press flex min-w-0 flex-1 items-center gap-3 py-1 text-left"
                >
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand-500/10 text-brand-600 dark:text-brand-300">
                    <MapPin size={14} />
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold">{stop.nome}</span>
                </button>
                <button
                  type="button"
                  aria-label="Remover dos favoritos"
                  onClick={() => onRemoveStop(stop)}
                  className="press grid h-8 w-8 shrink-0 place-items-center rounded-full text-brand-500"
                >
                  <Star size={15} className="fill-brand-500" />
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </div>
  )
}
