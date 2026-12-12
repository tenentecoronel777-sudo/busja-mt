import { Crosshair, Loader2, MapPin } from 'lucide-react'
import { formatDistance, stopLabel } from '../lib/format'
import type { Stop } from '../lib/types'
import { EmptyState } from './EmptyState'

export function StopsPanel({
  stops,
  loading,
  locating,
  error,
  activeStopId,
  onSelect,
  onLocate
}: {
  stops: Stop[]
  loading: boolean
  locating: boolean
  error: string | null
  activeStopId: string | null
  onSelect: (stop: Stop) => void
  onLocate: () => void
}) {
  return (
    <div className="animate-slide-up">
      <div className="mb-2 flex items-center justify-between px-1">
        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
          Paradas
        </p>
        <button
          type="button"
          onClick={onLocate}
          disabled={locating}
          className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-2.5 py-1 text-[11px] font-bold text-brand-700 transition hover:bg-brand-100 disabled:opacity-60 dark:bg-brand-500/10 dark:text-brand-300 dark:hover:bg-brand-500/20"
        >
          {locating ? <Loader2 size={12} className="animate-spin" /> : <Crosshair size={12} />}
          Perto de mim
        </button>
      </div>

      {error && (
        <p className="mb-2 rounded-xl bg-amber-50 px-3 py-2 text-[11px] font-medium text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">
          {error}
        </p>
      )}

      {loading && (
        <div className="space-y-2">
          {[0, 1, 2, 3].map((item) => (
            <div
              key={item}
              className="h-14 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800"
            />
          ))}
        </div>
      )}

      {!loading && stops.length === 0 && (
        <EmptyState
          icon={<MapPin size={20} />}
          title="Nenhuma parada encontrada"
          description="Busque pelo nome da rua ou toque em “Perto de mim” para ver os pontos ao seu redor."
        />
      )}

      {!loading && stops.length > 0 && (
        <div className="stagger-in space-y-1">
          {stops.map((stop) => {
            const active = stop.id === activeStopId
            return (
              <button
                key={stop.id}
                type="button"
                onClick={() => onSelect(stop)}
                className={`press flex w-full items-center gap-3 rounded-2xl px-2.5 py-2.5 text-left transition ${
                  active
                    ? 'bg-brand-50 ring-1 ring-brand-200 dark:bg-brand-500/10 dark:ring-brand-500/30'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                }`}
              >
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                  <MapPin size={16} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-slate-800 dark:text-slate-100">
                    {stopLabel(stop.nome)}
                  </span>
                  <span className="mt-0.5 block truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {stop.endereco || stop.cidade || 'Endereço não informado'}
                  </span>
                </span>
                {Number.isFinite(stop.distancia) && (
                  <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                    {formatDistance(stop.distancia)}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
