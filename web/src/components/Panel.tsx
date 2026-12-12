import { BusFront, Heart, Info, MapPin, SearchX, Star, TriangleAlert } from 'lucide-react'
import type { FavoriteLine, FavoriteStop } from '../lib/favorites'
import { formatAge, stopLabel } from '../lib/format'
import type { Arrival, Line, RouteResult, Status, Stop, Vehicle } from '../lib/types'
import { EmptyState } from './EmptyState'
import { LineDetails } from './LineDetails'
import { LineRow } from './LineRow'
import { Logo } from './Logo'
import { NewsBanner } from './NewsBanner'
import { SearchBar } from './SearchBar'
import { StatusChip } from './StatusChip'
import { StopDetails } from './StopDetails'
import { StopsPanel } from './StopsPanel'
import { ThemeToggle } from './ThemeToggle'

export type PanelTab = 'lines' | 'stops'

export interface PanelProps {
  variant: 'desktop' | 'sheet'
  query: string
  onQuery: (value: string) => void
  tab: PanelTab
  onTab: (tab: PanelTab) => void
  lines: Line[]
  linesLoading: boolean
  linesError: string | null
  onRetry: () => void
  selectedLine: Line | null
  route: RouteResult | undefined
  routeLoading: boolean
  vehicles: Vehicle[]
  onSelectLine: (line: Line) => void
  onClearLine: () => void
  onFocusDirection: (index: number) => void
  stops: Stop[]
  stopsLoading: boolean
  locating: boolean
  stopsError: string | null
  activeStopId: string | null
  onSelectStop: (stop: Stop) => void
  onLocate: () => void
  selectedStop: Stop | null
  arrivals: Arrival[]
  arrivalsLoading: boolean
  arrivalsError: string | null
  onClearStop: () => void
  onSelectLineNumber: (numero: string) => void
  onRefreshArrivals: () => void
  favoriteLines: FavoriteLine[]
  favoriteStops: FavoriteStop[]
  isFavoriteLine: (id: string) => boolean
  isFavoriteStop: (id: string) => boolean
  onFavoriteLine: (line: Line) => void
  onFavoriteStop: (stop: Stop) => void
  onShareLine: (line: Line) => void
  onShareStop: (stop: Stop) => void
  status: Status | undefined
  offline: boolean
  now: number
  version: string
  dark: boolean
  onToggleTheme: () => void
  onOpenAbout: () => void
  onOpenDonation: () => void
  onOpenNews: () => void
}

function LineListSkeleton() {
  return (
    <div className="space-y-1.5" aria-hidden>
      {[0, 1, 2, 3, 4, 5].map((item) => (
        <div key={item} className="flex items-center gap-3 rounded-2xl px-2.5 py-2.5">
          <div className="h-7 w-14 animate-pulse rounded-lg bg-slate-200 dark:bg-slate-700" />
          <div className="flex-1 space-y-1.5">
            <div className="h-3 w-2/3 animate-pulse rounded bg-slate-200 dark:bg-slate-700" />
            <div className="h-2.5 w-1/3 animate-pulse rounded bg-slate-100 dark:bg-slate-800" />
          </div>
        </div>
      ))}
    </div>
  )
}

export function Panel(props: PanelProps) {
  const {
    variant,
    query,
    onQuery,
    tab,
    onTab,
    lines,
    linesLoading,
    linesError,
    onRetry,
    selectedLine,
    route,
    routeLoading,
    vehicles,
    onSelectLine,
    onClearLine,
    onFocusDirection,
    stops,
    stopsLoading,
    locating,
    stopsError,
    activeStopId,
    onSelectStop,
    onLocate,
    selectedStop,
    arrivals,
    arrivalsLoading,
    arrivalsError,
    onClearStop,
    onSelectLineNumber,
    onRefreshArrivals,
    favoriteLines,
    favoriteStops,
    isFavoriteLine,
    isFavoriteStop,
    onFavoriteLine,
    onFavoriteStop,
    onShareLine,
    onShareStop,
    status,
    offline,
    now,
    version,
    dark,
    onToggleTheme,
    onOpenAbout,
    onOpenDonation,
    onOpenNews
  } = props

  const activeLineId = selectedLine?.id ?? null
  const isDesktop = variant === 'desktop'

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className={`shrink-0 bg-gradient-to-b from-brand-50/70 via-white to-transparent px-4 dark:from-brand-500/10 dark:via-slate-900 dark:to-transparent ${isDesktop ? 'pt-5' : 'pt-1'}`}>
        <div className="flex items-center justify-between gap-2">
          <Logo compact={!isDesktop} />
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onOpenDonation}
              aria-label="Apoiar o BusJá"
              title="Apoiar o BusJá"
              className="grid h-9 w-9 place-items-center rounded-xl border border-slate-200 bg-white text-rose-500 transition hover:border-rose-200 hover:bg-rose-50 dark:border-slate-700 dark:bg-slate-800 dark:hover:border-rose-500/40 dark:hover:bg-rose-500/10"
            >
              <Heart size={16} />
            </button>
            <button
              type="button"
              onClick={onOpenAbout}
              aria-label="Sobre o BusJá"
              title="Sobre"
              className="grid h-9 w-9 place-items-center rounded-xl border border-slate-200 bg-white text-slate-500 transition hover:border-brand-300 hover:text-brand-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-brand-500 dark:hover:text-brand-300"
            >
              <Info size={16} />
            </button>
            <ThemeToggle dark={dark} onToggle={onToggleTheme} />
          </div>
        </div>

        <div className="mt-3">
          <SearchBar
            value={query}
            onChange={onQuery}
            placeholder={tab === 'lines' ? 'Buscar linha (ex.: 024)' : 'Buscar parada ou rua'}
          />
        </div>

        <div className="mt-3 flex items-center justify-between gap-2 pb-3">
          <div
            role="tablist"
            aria-label="Seções"
            className="flex rounded-xl bg-slate-100 p-0.5 dark:bg-slate-800"
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'lines'}
              onClick={() => onTab('lines')}
              className={`inline-flex items-center gap-1.5 rounded-[10px] px-3 py-1.5 text-[11px] font-bold transition ${
                tab === 'lines'
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
                  : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <BusFront size={13} />
              Linhas
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'stops'}
              onClick={() => onTab('stops')}
              className={`inline-flex items-center gap-1.5 rounded-[10px] px-3 py-1.5 text-[11px] font-bold transition ${
                tab === 'stops'
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
                  : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <MapPin size={13} />
              Paradas
            </button>
          </div>
          <StatusChip status={status} now={now} compact offline={offline} />
        </div>
      </header>

      <div className="hide-scrollbar min-h-0 flex-1 overflow-y-auto px-3 pb-6">
        {!selectedStop && !selectedLine && tab === 'lines' && (
          <NewsBanner onOpen={onOpenNews} />
        )}

        {!selectedStop && !selectedLine && (favoriteLines.length > 0 || favoriteStops.length > 0) && (
          <div className="mb-2 mt-1 animate-fade-in">
            <p className="flex items-center gap-1 px-1 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              <Star size={10} className="fill-amber-400 text-amber-400" />
              Favoritos
            </p>
            <div className="no-scrollbar -mx-0.5 flex gap-1.5 overflow-x-auto px-0.5 pb-1">
              {favoriteLines.map((line) => (
                <button
                  key={`fav-line-${line.id}`}
                  type="button"
                  onClick={() => onSelectLine(line)}
                  className="press inline-flex shrink-0 items-center gap-2 rounded-full border border-slate-200 bg-white py-1 pl-1 pr-2.5 dark:border-slate-700 dark:bg-slate-800/70"
                >
                  <span className="rounded-full bg-brand-600 px-2 py-0.5 text-[10px] font-extrabold text-white">
                    {line.numero}
                  </span>
                  <span className="max-w-[8rem] truncate text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                    {line.nome}
                  </span>
                </button>
              ))}
              {favoriteStops.map((stop) => (
                <button
                  key={`fav-stop-${stop.id}`}
                  type="button"
                  onClick={() =>
                    onSelectStop({
                      id: stop.id,
                      nome: stop.nome,
                      endereco: null,
                      lat: null,
                      lng: null,
                      cidade: null
                    })
                  }
                  className="press inline-flex shrink-0 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800/70"
                >
                  <MapPin size={11} className="text-brand-500" />
                  <span className="max-w-[9rem] truncate text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                    {stopLabel(stop.nome)}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {(offline || status?.stale) && (
          <div className="mb-2 mt-1 flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-[11px] font-medium leading-snug text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">
            <TriangleAlert size={14} className="mt-0.5 shrink-0" />
            <span>
              {status
                ? `Dados de ${formatAge(status.geradoEm, now)}. As posições podem estar desatualizadas.`
                : 'Sem conexão com o servidor. Tentando reconectar…'}
            </span>
          </div>
        )}

        {selectedStop ? (
          <StopDetails
            stop={selectedStop}
            arrivals={arrivals}
            loading={arrivalsLoading}
            error={arrivalsError}
            onBack={onClearStop}
            onSelectLine={onSelectLineNumber}
            onRefresh={onRefreshArrivals}
            favorite={isFavoriteStop(selectedStop.id)}
            onFavorite={() => onFavoriteStop(selectedStop)}
            onShare={() => onShareStop(selectedStop)}
          />
        ) : selectedLine ? (
          <LineDetails
            line={selectedLine}
            route={route}
            routeLoading={routeLoading}
            vehicles={vehicles}
            onBack={onClearLine}
            onFocusDirection={onFocusDirection}
            favorite={isFavoriteLine(selectedLine.id)}
            onFavorite={() => onFavoriteLine(selectedLine)}
            onShare={() => onShareLine(selectedLine)}
          />
        ) : tab === 'lines' ? (
          <div className="animate-slide-up">
            <div className="flex items-center justify-between px-1 pb-1.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                {query ? 'Resultados' : 'Linhas em circulação'}
              </p>
              {!linesLoading && (
                <span className="text-[10px] font-semibold text-slate-400">
                  {lines.length} {lines.length === 1 ? 'linha' : 'linhas'}
                </span>
              )}
            </div>

            {linesLoading && <LineListSkeleton />}

            {!linesLoading && linesError && (
              <EmptyState
                icon={<TriangleAlert size={20} />}
                title="Não foi possível carregar"
                description={linesError}
                action={
                  <button
                    type="button"
                    onClick={onRetry}
                    className="rounded-full bg-brand-600 px-4 py-1.5 text-xs font-bold text-white"
                  >
                    Tentar de novo
                  </button>
                }
              />
            )}

            {!linesLoading && !linesError && lines.length === 0 && (
              <EmptyState
                icon={<SearchX size={20} />}
                title="Nenhuma linha encontrada"
                description={`Não encontramos resultados para “${query}”. Tente apenas o número, como 024.`}
                action={
                  <button
                    type="button"
                    onClick={() => onQuery('')}
                    className="rounded-full bg-slate-900 px-4 py-1.5 text-xs font-bold text-white dark:bg-white dark:text-slate-900"
                  >
                    Limpar busca
                  </button>
                }
              />
            )}

            {!linesLoading && !linesError && lines.length > 0 && (
              <div className="stagger-in space-y-0.5">
                {lines.map((line) => (
                  <LineRow
                    key={line.id}
                    line={line}
                    active={activeLineId === line.id}
                    onSelect={onSelectLine}
                  />
                ))}
              </div>
            )}
          </div>
        ) : (
          <StopsPanel
            stops={stops}
            loading={stopsLoading}
            locating={locating}
            error={stopsError}
            activeStopId={activeStopId}
            onSelect={onSelectStop}
            onLocate={onLocate}
          />
        )}
      </div>

      {isDesktop && (
        <footer className="safe-bottom shrink-0 border-t border-slate-100 px-5 py-3 dark:border-slate-800">
          <div className="flex items-center justify-between text-[10px] font-medium text-slate-400">
            <span>v{version} · dados: MTU/Cittati</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onOpenNews}
                className="hover:text-slate-600 dark:hover:text-slate-200"
              >
                Novidades
              </button>
              <span aria-hidden>·</span>
              <button
                type="button"
                onClick={onOpenAbout}
                className="hover:text-slate-600 dark:hover:text-slate-200"
              >
                Sobre
              </button>
              <span aria-hidden>·</span>
              <button
                type="button"
                onClick={onOpenDonation}
                className="font-semibold text-rose-500 hover:text-rose-600"
              >
                Apoiar
              </button>
            </div>
          </div>
        </footer>
      )}
    </div>
  )
}
