import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { X } from 'lucide-react'
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { BottomSheet, sheetFraction, type SheetSnap } from './components/BottomSheet'
import { Panel, type PanelProps, type PanelTab } from './components/Panel'
import { VehicleDialog } from './components/VehicleDialog'
import { useDebounced } from './hooks/useDebounced'
import { useFavorites } from './hooks/useFavorites'
import { useGeolocation } from './hooks/useGeolocation'
import { useLowEnd } from './hooks/useLowEnd'
import { useMediaQuery } from './hooks/useMediaQuery'
import { useNow } from './hooks/useNow'
import { useTheme } from './hooks/useTheme'
import { api } from './lib/api'
import type { Line, Stop, Vehicle } from './lib/types'

const MapView = lazy(() =>
  import('./components/MapView').then((module) => ({ default: module.MapView }))
)
const AboutDialog = lazy(() =>
  import('./components/AboutDialog').then((module) => ({ default: module.AboutDialog }))
)
const DonationDialog = lazy(() =>
  import('./components/DonationDialog').then((module) => ({ default: module.DonationDialog }))
)
const NewsDialog = lazy(() =>
  import('./components/NewsDialog').then((module) => ({ default: module.NewsDialog }))
)

const DEFAULT_TITLE = 'BusJá — ônibus de Cuiabá em tempo real'

function LocateIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v3M12 19v3M2 12h3M19 12h3" strokeLinecap="round" />
    </svg>
  )
}

function SpinnerIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden>
      <path d="M12 3a9 9 0 1 0 9 9" strokeLinecap="round" />
    </svg>
  )
}

export default function App() {
  const [query, setQuery] = useState('')
  const [tab, setTab] = useState<PanelTab>('lines')
  const [selectedLine, setSelectedLine] = useState<Line | null>(null)
  const [selectedStop, setSelectedStop] = useState<Stop | null>(null)
  const [selectedVehicle, setSelectedVehicle] = useState<Vehicle | null>(null)
  const [vehicleOpen, setVehicleOpen] = useState(false)
  const [focusDirectionIndex, setFocusDirectionIndex] = useState<number | null>(null)
  const [sheetSnap, setSheetSnap] = useState<SheetSnap>(0)
  const [aboutOpen, setAboutOpen] = useState(false)
  const [donationOpen, setDonationOpen] = useState(false)
  const [newsOpen, setNewsOpen] = useState(false)
  const [toast, setToast] = useState<string | null>(null)

  const lite = useLowEnd()
  const debouncedQuery = useDebounced(query, lite ? 420 : 260)
  const isDesktop = useMediaQuery('(min-width: 1024px)')
  const theme = useTheme()
  const geo = useGeolocation()
  const now = useNow(30_000)
  const favorites = useFavorites()

  const linesQuery = useQuery({
    queryKey: ['lines', debouncedQuery],
    queryFn: ({ signal }) => api.lines(debouncedQuery, signal),
    placeholderData: keepPreviousData,
    refetchInterval: lite ? 60_000 : 30_000
  })

  const vehiclesQuery = useQuery({
    queryKey: ['vehicles'],
    queryFn: ({ signal }) => api.vehicles('', signal),
    refetchInterval: lite ? 20_000 : 10_000
  })

  const lineId = selectedLine?.id ?? ''
  const routeQuery = useQuery({
    queryKey: ['route', lineId],
    queryFn: ({ signal }) => api.route(lineId, signal),
    enabled: lineId.length > 0,
    staleTime: 5 * 60_000
  })

  const lineVehiclesQuery = useQuery({
    queryKey: ['lineVehicles', lineId],
    queryFn: ({ signal }) => api.lineVehicles(lineId, signal),
    enabled: lineId.length > 0,
    refetchInterval: lite ? 20_000 : 10_000
  })

  const stopId = selectedStop?.id ?? ''
  const arrivalsQuery = useQuery({
    queryKey: ['arrivals', stopId],
    queryFn: ({ signal }) => api.arrivals(stopId, 8, signal),
    enabled: stopId.length > 0,
    refetchInterval: lite ? 30_000 : 15_000
  })

  const wantsStops = tab === 'stops' && (debouncedQuery.trim().length >= 2 || geo.status === 'ready')
  const stopsQuery = useQuery({
    queryKey: ['stops', debouncedQuery.trim(), geo.lat, geo.lng],
    queryFn: ({ signal }) =>
      api.stops(
        {
          q: debouncedQuery.trim(),
          lat: geo.lat,
          lng: geo.lng,
          radius: 1_800
        },
        signal
      ),
    enabled: wantsStops,
    placeholderData: keepPreviousData,
    staleTime: 30_000
  })

  const statusQuery = useQuery({
    queryKey: ['status'],
    queryFn: ({ signal }) => api.status(signal),
    refetchInterval: lite ? 60_000 : 20_000
  })

  const vehicles = useMemo(() => {
    const base = vehiclesQuery.data ?? []
    const extra = lineVehiclesQuery.data ?? []
    if (!extra.length) return base
    const seen = new Set(base.map((vehicle) => vehicle.id))
    const merged = extra.filter((vehicle) => !seen.has(vehicle.id))
    return merged.length ? [...base, ...merged] : base
  }, [vehiclesQuery.data, lineVehiclesQuery.data])
  const stops = useMemo(() => stopsQuery.data ?? [], [stopsQuery.data])
  const lines = useMemo(() => linesQuery.data ?? [], [linesQuery.data])

  const expandSheet = useCallback(() => {
    if (!isDesktop) setSheetSnap((current) => (current === 0 ? 1 : current))
  }, [isDesktop])

  const clearVehicle = useCallback(() => {
    setSelectedVehicle(null)
    setVehicleOpen(false)
  }, [])

  const selectLine = useCallback(
    (line: Line) => {
      setSelectedLine(line)
      setSelectedStop(null)
      setTab('lines')
      setFocusDirectionIndex(null)
      clearVehicle()
      if (!isDesktop) setSheetSnap(1)
    },
    [isDesktop, clearVehicle]
  )

  const selectVehicle = useCallback((vehicle: Vehicle) => {
    setSelectedVehicle(vehicle)
    setVehicleOpen(true)
  }, [])

  const openLineFromVehicle = useCallback(
    (vehicle: Vehicle) => {
      clearVehicle()
      selectLine({
        id: vehicle.linhaId ?? vehicle.linhaNumero,
        numero: vehicle.linhaNumero,
        nome: vehicle.linhaNome ?? `Linha ${vehicle.linhaNumero}`,
        veiculosAtivos: 1
      })
    },
    [clearVehicle, selectLine]
  )

  const selectLineNumber = useCallback(
    (numero: string) => {
      const found = lines.find((line) => line.numero === numero)
      selectLine(found ?? { id: numero, numero, nome: `Linha ${numero}` })
    },
    [lines, selectLine]
  )

  const selectStop = useCallback(
    (stop: Stop) => {
      setSelectedStop(stop)
      clearVehicle()
      expandSheet()
    },
    [clearVehicle, expandSheet]
  )

  const clearLine = useCallback(() => {
    setSelectedLine(null)
    setFocusDirectionIndex(null)
  }, [])

  const clearStop = useCallback(() => {
    setSelectedStop(null)
    clearVehicle()
  }, [clearVehicle])

  const changeQuery = useCallback(
    (value: string) => {
      setQuery(value)
      setSelectedLine(null)
      setSelectedStop(null)
      setFocusDirectionIndex(null)
      clearVehicle()
      expandSheet()
    },
    [clearVehicle, expandSheet]
  )

  const changeTab = useCallback((next: PanelTab) => {
    setTab(next)
    setSelectedStop(null)
    setSelectedLine(null)
    setFocusDirectionIndex(null)
    clearVehicle()
  }, [clearVehicle])

  const requestLocation = geo.request
  const locate = useCallback(() => {
    setTab('stops')
    requestLocation()
    expandSheet()
  }, [expandSheet, requestLocation])

  const focusDirection = useCallback(
    (index: number) => {
      setFocusDirectionIndex(index)
      if (!isDesktop) setSheetSnap(0)
    },
    [isDesktop]
  )

  const notify = useCallback((message: string) => {
    setToast(message)
    window.setTimeout(() => setToast(null), 2_600)
  }, [])

  const share = useCallback(
    async (params: { line?: string; stop?: string }, text: string) => {
      const url = new URL(window.location.origin + window.location.pathname)
      if (params.line) url.searchParams.set('linha', params.line)
      if (params.stop) url.searchParams.set('ponto', params.stop)
      try {
        if (navigator.share) {
          await navigator.share({ title: 'BusJá', text, url: url.toString() })
          return
        }
        await navigator.clipboard.writeText(`${text} ${url.toString()}`)
        notify('Link copiado')
      } catch {
        // Compartilhamento cancelado pelo usuário.
      }
    },
    [notify]
  )

  const shareVehicle = useCallback(
    (vehicle: Vehicle) => {
      void share(
        { line: vehicle.linhaNumero },
        `Ônibus ${vehicle.prefixo} da linha ${vehicle.linhaNumero}`
      )
    },
    [share]
  )

  const shareLine = useCallback(
    (line: Line) => {
      void share({ line: line.numero }, `Linha ${line.numero} — ${line.nome}`)
    },
    [share]
  )

  const shareStop = useCallback(
    (stop: Stop) => {
      void share({ stop: stop.id }, `Parada ${stop.nome}`)
    },
    [share]
  )

  // Link compartilhado: /?linha=301 ou /?ponto=532282968
  const initialParams = useRef<URLSearchParams | null>(null)
  if (initialParams.current === null) {
    initialParams.current = new URLSearchParams(window.location.search)
  }
  const linkHandled = useRef(
    !initialParams.current.get('linha') && !initialParams.current.get('ponto')
  )

  useEffect(() => {
    if (linkHandled.current || !lines.length) return
    const params = initialParams.current
    const lineRef = params?.get('linha') ?? null
    const stopRef = params?.get('ponto') ?? null
    let handled = true
    if (lineRef) {
      const found = lines.find((line) => line.numero === lineRef || line.id === lineRef)
      if (found) setSelectedLine(found)
      else handled = false
    }
    if (stopRef) {
      void api
        .stop(stopRef)
        .then((stop) => {
          if (stop) setSelectedStop(stop)
        })
        .catch(() => undefined)
    }
    if (handled) linkHandled.current = true
  }, [lines])

  useEffect(() => {
    if (!linkHandled.current) return
    const url = new URL(window.location.href)
    url.searchParams.delete('linha')
    url.searchParams.delete('ponto')
    if (selectedLine) url.searchParams.set('linha', selectedLine.numero)
    else if (selectedStop) url.searchParams.set('ponto', selectedStop.id)
    window.history.replaceState(null, '', url.toString())
  }, [selectedLine, selectedStop])

  const activeVehicle = useMemo(
    () =>
      selectedVehicle
        ? vehicles.find((vehicle) => vehicle.id === selectedVehicle.id) ?? selectedVehicle
        : null,
    [selectedVehicle, vehicles]
  )

  useEffect(() => {
    document.title = selectedLine ? `BusJá · Linha ${selectedLine.numero}` : DEFAULT_TITLE
  }, [selectedLine])

  // Veículo saiu do feed: não faz sentido continuar isolando ele no mapa.
  useEffect(() => {
    if (!selectedVehicle || !vehiclesQuery.data) return
    if (!vehiclesQuery.data.some((vehicle) => vehicle.id === selectedVehicle.id)) clearVehicle()
  }, [vehiclesQuery.data, selectedVehicle, clearVehicle])

  const offline = statusQuery.isError || vehiclesQuery.isError

  const panelProps: PanelProps = {
    variant: isDesktop ? 'desktop' : 'sheet',
    query,
    onQuery: changeQuery,
    tab,
    onTab: changeTab,
    lines,
    linesLoading: linesQuery.isLoading,
    linesError: linesQuery.error instanceof Error ? linesQuery.error.message : null,
    onRetry: () => {
      void linesQuery.refetch()
    },
    selectedLine,
    route: routeQuery.data,
    routeLoading: routeQuery.isLoading,
    vehicles,
    onSelectLine: selectLine,
    onClearLine: clearLine,
    onFocusDirection: focusDirection,
    stops,
    stopsLoading: stopsQuery.isFetching,
    locating: geo.status === 'loading',
    stopsError: stopsQuery.error instanceof Error ? stopsQuery.error.message : geo.error,
    activeStopId: selectedStop?.id ?? null,
    onSelectStop: selectStop,
    onLocate: locate,
    selectedStop,
    arrivals: arrivalsQuery.data ?? [],
    arrivalsLoading: arrivalsQuery.isFetching,
    arrivalsError: arrivalsQuery.error instanceof Error ? arrivalsQuery.error.message : null,
    onClearStop: clearStop,
    onSelectLineNumber: selectLineNumber,
    onRefreshArrivals: () => {
      void arrivalsQuery.refetch()
    },
    favoriteLines: favorites.lines,
    favoriteStops: favorites.stops,
    isFavoriteLine: favorites.isFavoriteLine,
    isFavoriteStop: favorites.isFavoriteStop,
    onFavoriteLine: (line: Line) =>
      favorites.favoriteLine({ id: line.id, numero: line.numero, nome: line.nome }),
    onFavoriteStop: (stop: Stop) =>
      favorites.favoriteStop({ id: stop.id, nome: stop.nome }),
    onShareLine: shareLine,
    onShareStop: shareStop,
    status: statusQuery.data,
    offline,
    now,
    version: statusQuery.data?.versao ?? '1.3.1',
    dark: theme.dark,
    onToggleTheme: theme.toggle,
    onOpenAbout: () => setAboutOpen(true),
    onOpenDonation: () => setDonationOpen(true),
    onOpenNews: () => setNewsOpen(true)
  }

  const userPosition =
    geo.status === 'ready' && geo.lat !== null && geo.lng !== null
      ? { lat: geo.lat, lng: geo.lng }
      : null

  return (
    <div className="flex h-[100dvh] w-full overflow-hidden bg-gradient-to-br from-slate-100 via-white to-sky-50 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950">
      {isDesktop && (
        <aside className="hidden w-[400px] shrink-0 border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 lg:block">
          <Panel {...panelProps} variant="desktop" />
        </aside>
      )}

      <main className="relative min-w-0 flex-1 overflow-hidden">
        <Suspense fallback={<div className="h-full w-full bg-slate-100 dark:bg-slate-950" />}>
          <MapView
            vehicles={vehicles}
            route={routeQuery.data ?? null}
            selectedLineId={selectedLine?.id ?? null}
            selectedLineNumero={selectedLine?.numero ?? null}
            selectedVehicleId={activeVehicle?.id ?? null}
            stops={stops}
            selectedStop={selectedStop}
            focusDirectionIndex={focusDirectionIndex}
            userPosition={userPosition}
            dark={theme.dark}
            isDesktop={isDesktop}
            lite={lite}
            bottomInset={isDesktop ? 0 : sheetFraction(sheetSnap)}
            onSelectVehicle={selectVehicle}
            onSelectStop={selectStop}
          />
        </Suspense>

        <div className="anim-enter pointer-events-none absolute left-3 top-3 z-[900] inline-flex items-center gap-1.5 rounded-full border border-white/70 bg-white/90 px-2.5 py-1 text-[10px] font-extrabold text-slate-700 shadow-soft dark:border-slate-700/70 dark:bg-slate-900/90 dark:text-slate-200">
          <span className="relative flex h-1.5 w-1.5">
            <span
              className={`absolute inline-flex h-full w-full rounded-full opacity-60 ${
                offline || statusQuery.data?.stale ? 'bg-amber-500' : 'animate-ping bg-emerald-500'
              }`}
            />
            <span
              className={`relative inline-flex h-1.5 w-1.5 rounded-full ${
                offline || statusQuery.data?.stale ? 'bg-amber-500' : 'bg-emerald-500'
              }`}
            />
          </span>
          {offline || statusQuery.data?.stale
            ? 'reconectando'
            : activeVehicle
              ? '1 ônibus em foco'
              : `${vehicles.length} ônibus ao vivo`}
        </div>

        {activeVehicle && !vehicleOpen && (
          <div className="anim-enter absolute left-3 top-[48px] z-[900] flex items-center gap-1.5 rounded-full border border-white/70 bg-white/95 py-1 pl-1 pr-1.5 shadow-soft dark:border-slate-700/70 dark:bg-slate-900/95">
            <span className="rounded-full bg-brand-600 px-2 py-0.5 text-[10px] font-extrabold text-white">
              {activeVehicle.linhaNumero || '—'}
            </span>
            <button
              type="button"
              onClick={() => setVehicleOpen(true)}
              className="text-[10px] font-bold text-slate-700 dark:text-slate-200"
            >
              Ônibus {activeVehicle.prefixo || activeVehicle.id} · ver detalhes
            </button>
            <button
              type="button"
              onClick={clearVehicle}
              aria-label="Mostrar todos os ônibus"
              className="grid h-5 w-5 place-items-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
            >
              <X size={11} />
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={locate}
          aria-label="Mostrar minha localização e paradas próximas"
          title="Perto de mim"
          className="absolute right-3 top-24 z-[900] grid h-10 w-10 place-items-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-soft transition hover:border-brand-300 hover:text-brand-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-brand-500 dark:hover:text-brand-300 lg:bottom-6 lg:right-4 lg:top-auto"
        >
          {geo.status === 'loading' ? (
            <span className="animate-spin">
              <SpinnerIcon />
            </span>
          ) : (
            <LocateIcon />
          )}
        </button>

        {!isDesktop && (
          <BottomSheet snap={sheetSnap} onSnapChange={setSheetSnap}>
            <Panel {...panelProps} variant="sheet" />
          </BottomSheet>
        )}
      </main>

      <Suspense fallback={null}>
        <AboutDialog
          open={aboutOpen}
          onClose={() => setAboutOpen(false)}
          version={panelProps.version}
          onOpenDonation={() => setDonationOpen(true)}
        />
        <DonationDialog open={donationOpen} onClose={() => setDonationOpen(false)} />
        <NewsDialog open={newsOpen} onClose={() => setNewsOpen(false)} />
      </Suspense>

      <VehicleDialog
        vehicle={vehicleOpen ? activeVehicle : null}
        onClose={() => setVehicleOpen(false)}
        onOpenLine={openLineFromVehicle}
        onShare={shareVehicle}
      />

      {toast && (
        <div
          role="status"
          className="anim-enter pointer-events-none fixed bottom-24 left-1/2 z-[2100] -translate-x-1/2 rounded-full bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-float dark:bg-white dark:text-slate-900"
        >
          {toast}
        </div>
      )}
    </div>
  )
}
