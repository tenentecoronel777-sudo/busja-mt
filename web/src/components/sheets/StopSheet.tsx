import { MapPin, RefreshCw, Star } from 'lucide-react'
import { stopName } from '../../domain/format'
import type { Arrival, ArrivalOrigin, Stop } from '../../domain/types'
import { Chip, EmptyState, Spinner } from '../ui/Bits'
import { LineBadge } from '../ui/LineBadge'
import { SheetDialog } from '../ui/SheetDialog'

const originInfo: Record<ArrivalOrigin, { label: string; chip: string }> = {
  telemetria: { label: 'tempo real', chip: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400' },
  estimativa: { label: 'estimativa', chip: 'bg-amber-500/10 text-amber-700 dark:text-amber-400' },
  'estimativa antiga': { label: 'estimativa antiga', chip: 'bg-slate-500/10 text-slate-600 dark:text-slate-400' }
}

export function StopSheet({
  stop,
  open,
  arrivals,
  loading,
  error,
  saved,
  onClose,
  onToggleSave,
  onRetry
}: {
  stop: Stop | null
  open: boolean
  arrivals: Arrival[]
  loading: boolean
  error: string | null
  saved: boolean
  onClose: () => void
  onToggleSave: () => void
  onRetry: () => void
}) {
  return (
    <SheetDialog
      open={open && Boolean(stop)}
      onClose={onClose}
      title={stop ? stopName(stop.nome) : 'Parada'}
      subtitle={stop?.endereco ?? stop?.cidade ?? 'Previsão de chegada'}
    >
      {stop ? (
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <span className="grid h-9 w-9 place-items-center rounded-full bg-brand-500/10 text-brand-600 dark:text-brand-300">
              <MapPin size={16} />
            </span>
            <p className="min-w-0 flex-1 truncate text-xs text-[var(--muted)]">
              {stop.cidade ?? 'Cuiabá / Várzea Grande'}
            </p>
            <button
              type="button"
              onClick={onToggleSave}
              aria-label={saved ? 'Remover dos favoritos' : 'Favoritar parada'}
              aria-pressed={saved}
              className="press grid h-9 w-9 place-items-center rounded-full border border-[var(--line)] text-[var(--muted)]"
            >
              <Star size={15} className={saved ? 'fill-brand-500 text-brand-500' : ''} />
            </button>
            <button
              type="button"
              onClick={onRetry}
              aria-label="Atualizar previsões"
              className="press grid h-9 w-9 place-items-center rounded-full border border-[var(--line)] text-[var(--muted)]"
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            </button>
          </div>

          {loading && arrivals.length === 0 ? (
            <div className="flex items-center justify-center gap-2 py-8 text-xs text-[var(--muted)]">
              <Spinner /> Buscando previsões…
            </div>
          ) : error ? (
            <p className="rounded-2xl bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-400">{error}</p>
          ) : arrivals.length === 0 ? (
            <EmptyState
              icon={<MapPin size={18} />}
              title="Sem previsão agora"
              description="Nenhum ônibus com dados para esta parada neste momento. Tente de novo em instantes."
            />
          ) : (
            <ul className="space-y-1">
              {arrivals.map((arrival) => {
                const origin = originInfo[arrival.origem]
                return (
                  <li
                    key={`${arrival.id}-${arrival.trajetoId ?? ''}-${arrival.etaMs}`}
                    className="flex items-center gap-2.5 rounded-2xl border border-[var(--line)] px-2.5 py-2"
                  >
                    <LineBadge numero={arrival.linhaNumero} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold">
                        {arrival.linhaNome ?? 'Linha'} → {arrival.destino ?? 'destino não informado'}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1.5 text-[10px] text-[var(--muted)]">
                        <Chip className={origin.chip}>{origin.label}</Chip>
                        <span>ônibus {arrival.prefixo}</span>
                        {arrival.empresa ? <span>· {arrival.empresa}</span> : null}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-sm font-black leading-none text-brand-600 dark:text-brand-300">
                        {arrival.etaTexto}
                      </p>
                      <p className="mt-0.5 text-[10px] text-[var(--muted)]">
                        {arrival.confiavel ? 'confiável' : 'estimado'}
                      </p>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}

          <p className="text-[10px] leading-snug text-[var(--muted)]">
            “Tempo real” usa o GPS do ônibus. “Estimativa” usa a tabela do GTFS e pode variar com o trânsito.
          </p>
        </div>
      ) : null}
    </SheetDialog>
  )
}
