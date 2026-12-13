import { LocateFixed, MapPin, Star } from 'lucide-react'
import type { Stop } from '../../domain/types'
import { distanceText, stopName } from '../../domain/format'
import { EmptyState, SkeletonRows } from '../ui/Bits'

export function StopsPanel({
  stops,
  loading,
  error,
  query,
  locating,
  geoError,
  isSaved,
  onSelect,
  onToggleSave,
  onLocate
}: {
  stops: Stop[]
  loading: boolean
  error: string | null
  query: string
  locating: boolean
  geoError: string | null
  isSaved: (stopId: string) => boolean
  onSelect: (stop: Stop) => void
  onToggleSave: (stop: Stop) => void
  onLocate: () => void
}) {
  const searching = query.trim().length >= 2

  if (!searching && stops.length === 0) {
    if (locating) {
      return (
        <EmptyState
          icon={<LocateFixed size={20} />}
          title="Localizando você…"
          description="Assim que a permissão chegar, mostramos as paradas mais próximas."
        />
      )
    }
    return (
      <EmptyState
        icon={<MapPin size={20} />}
        title="Busque uma parada"
        description={geoError ?? 'Digite o nome da parada ou use sua localização para ver as mais próximas.'}
        action={
          <button
            type="button"
            onClick={onLocate}
            className="press mt-2 inline-flex items-center gap-1.5 rounded-full bg-brand-600 px-3 py-1.5 text-xs font-bold text-white"
          >
            <LocateFixed size={13} />
            Usar minha localização
          </button>
        }
      />
    )
  }

  if (loading && stops.length === 0) return <SkeletonRows rows={6} />

  if (error) {
    return (
      <EmptyState
        icon={<MapPin size={20} />}
        title="Não foi possível carregar as paradas"
        description={error}
        action={
          <button
            type="button"
            onClick={onLocate}
            className="press mt-2 rounded-full border border-[var(--line)] px-3 py-1.5 text-xs font-bold"
          >
            Tentar de novo
          </button>
        }
      />
    )
  }

  if (stops.length === 0) {
    return (
      <EmptyState
        icon={<MapPin size={20} />}
        title="Nenhuma parada encontrada"
        description={geoError ?? 'Tente outro nome ou aproxime o mapa da região.'}
      />
    )
  }

  return (
    <ul className="space-y-1 pb-6">
      {stops.map((stop) => {
        const saved = isSaved(stop.id)
        return (
          <li key={stop.id}>
            <div className="flex items-center gap-2 rounded-2xl px-2 py-2 hover:bg-[var(--panel-soft)]">
              <button
                type="button"
                onClick={() => onSelect(stop)}
                className="press flex min-w-0 flex-1 items-center gap-3 py-0.5 text-left"
              >
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand-500/10 text-brand-600 dark:text-brand-300">
                  <MapPin size={14} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold leading-tight">{stopName(stop.nome)}</span>
                  <span className="mt-0.5 block truncate text-[11px] text-[var(--muted)]">
                    {stop.endereco || stop.cidade || 'Parada de ônibus'}
                    {Number.isFinite(stop.distancia) ? ` · ${distanceText(stop.distancia)}` : ''}
                  </span>
                </span>
              </button>
              <button
                type="button"
                aria-label={saved ? 'Remover dos favoritos' : 'Favoritar parada'}
                aria-pressed={saved}
                onClick={() => onToggleSave(stop)}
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
