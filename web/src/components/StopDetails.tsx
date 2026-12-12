import { ArrowLeft, Clock, MapPin, RefreshCw, Share2, Star, TriangleAlert } from 'lucide-react'
import { formatDistance, stopLabel } from '../lib/format'
import type { Arrival, Stop } from '../lib/types'
import { EmptyState } from './EmptyState'
import { LineBadge } from './LineBadge'

export function StopDetails({
  stop,
  arrivals,
  loading,
  error,
  onBack,
  onSelectLine,
  onRefresh,
  favorite = false,
  onFavorite,
  onShare
}: {
  stop: Stop
  arrivals: Arrival[]
  loading: boolean
  error: string | null
  onBack: () => void
  onSelectLine: (numero: string) => void
  onRefresh: () => void
  favorite?: boolean
  onFavorite?: () => void
  onShare?: () => void
}) {
  // Alguns códigos do GTFS vêm no lugar do nome; mostra algo legível.
  const semNome = !stop.nome || /^\d+$/.test(stop.nome.trim())
  const nome = stopLabel(stop.nome)
  const detalhe = stop.endereco || stop.cidade || (semNome ? `Código ${stop.id}` : 'Endereço não informado')

  return (
    <div className="animate-slide-up">
      <button
        type="button"
        onClick={onBack}
        className="mb-3 inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-xs font-semibold text-slate-500 transition hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
      >
        <ArrowLeft size={14} />
        Voltar
      </button>

      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-300">
          <MapPin size={18} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-extrabold leading-tight text-slate-900 dark:text-slate-100">
            {nome}
          </h2>
          <p className="mt-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
            {detalhe}
            {Number.isFinite(stop.distancia) ? ` · ${formatDistance(stop.distancia)} de você` : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          aria-label="Atualizar previsões"
          className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
        >
          <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
        </button>
        {onFavorite && (
          <button
            type="button"
            onClick={onFavorite}
            aria-label={favorite ? 'Remover das paradas favoritas' : 'Salvar parada'}
            aria-pressed={favorite}
            className={`grid h-8 w-8 shrink-0 place-items-center rounded-full transition ${
              favorite
                ? 'bg-amber-50 text-amber-500 dark:bg-amber-500/10'
                : 'text-slate-400 hover:bg-slate-100 hover:text-amber-500 dark:hover:bg-slate-800'
            }`}
          >
            <Star size={15} className={favorite ? 'fill-amber-400' : ''} />
          </button>
        )}
        {onShare && (
          <button
            type="button"
            onClick={onShare}
            aria-label="Compartilhar parada"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <Share2 size={15} />
          </button>
        )}
      </div>

      <div className="mt-4">
        <div className="flex items-center justify-between px-1">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Próximas chegadas
          </p>
          <span className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-400">
            <Clock size={10} />
            estimativa
          </span>
        </div>

        {error && (
          <div className="mt-2 flex items-start gap-2 rounded-2xl bg-amber-50 px-3 py-2.5 text-[11px] font-medium text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">
            <TriangleAlert size={14} className="mt-0.5 shrink-0" />
            {error}
          </div>
        )}

        {loading && arrivals.length === 0 && (
          <div className="mt-2 space-y-2">
            {[0, 1, 2].map((item) => (
              <div
                key={item}
                className="h-16 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800"
              />
            ))}
          </div>
        )}

        {!loading && arrivals.length === 0 && !error && (
          <EmptyState
            icon={<Clock size={20} />}
            title="Sem previsão agora"
            description="Nenhum veículo desta parada está transmitindo neste momento. Tente atualizar em alguns instantes."
          />
        )}

        <div className="stagger-in mt-2 space-y-2">
          {arrivals.map((arrival) => (
            <button
              key={`${arrival.id}-${arrival.linhaNumero}`}
              type="button"
              onClick={() => onSelectLine(arrival.linhaNumero)}
              className="flex w-full items-center gap-3 rounded-2xl border border-slate-200 bg-white px-3 py-2.5 text-left transition hover:border-slate-300 hover:shadow-soft dark:border-slate-700 dark:bg-slate-800/50 dark:hover:border-slate-600"
            >
              <LineBadge numero={arrival.linhaNumero} size="sm" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-slate-800 dark:text-slate-100">
                  {arrival.destino || arrival.linhaNome || 'Destino não informado'}
                </span>
                <span className="mt-0.5 block truncate text-[10px] font-medium text-slate-400">
                  Prefixo {arrival.prefixo}
                  {arrival.origem !== 'telemetria' ? ' · estimativa' : ''}
                </span>
              </span>
              <span className="shrink-0 text-right">
                <span className="block text-sm font-extrabold text-slate-900 dark:text-white">
                  {arrival.etaTexto}
                </span>
                <span
                  className={`mt-0.5 block text-[9px] font-bold uppercase tracking-wide ${
                    arrival.confiavel ? 'text-emerald-500' : 'text-amber-500'
                  }`}
                >
                  {arrival.confiavel ? 'ao vivo' : 'antiga'}
                </span>
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
