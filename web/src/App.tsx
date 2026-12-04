import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { LocateFixed, Loader2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { AboutDialog } from './components/AboutDialog'
import { BottomSheet, sheetFraction, type SheetSnap } from './components/BottomSheet'
import { DonationDialog } from './components/DonationDialog'
import { MapView } from './components/MapView'
import { Panel, type PanelProps, type PanelTab } from './components/Panel'
import { useDebounced } from './hooks/useDebounced'
import { useGeolocation } from './hooks/useGeolocation'
import { useMediaQuery } from './hooks/useMediaQuery'
import { useNow } from './hooks/useNow'
import { useTheme } from './hooks/useTheme'
import { api } from './lib/api'
import type { Line, Stop, Vehicle } from './lib/types'

const DEFAULT_TITLE = 'BusJá — ônibus de Cuiabá em tempo real'

export default function App() {
  const [query, setQuery] = useState('')
  const [tab, setTab] = useState<PanelTab>('lines')
  const [selectedLine, setSelectedLine] = useState<Line | null>(null)
  const [selectedStop, setSelectedStop] = useState<Stop | null>(null)
  const [focusDirectionIndex, setFocusDirectionIndex] = useState<number | null>(null)
  const [sheetSnap, setSheetSnap] = useState<SheetSnap>(0)
  const [aboutOpen, setAboutOpen] = useState(false)
  const [donationOpen, setDonationOpen] = useState(false)

  const debouncedQuery = useDebounced(query, 260)
  const isDesktop = useMediaQuery('(min-width: 1024px)')
  const theme = useTheme()
  const geo = useGeolocation()
  const now = useNow(30_000)

  const linesQuery = useQuery({
    queryKey: ['lines', debouncedQuery],
    queryFn: ({ signal }) => api.lines(debouncedQuery, signal),
    placeholderData: keepPreviousData,
    refetchInterval: 30_000
  })

  const vehiclesQuery = useQuery({
    queryKey: ['vehicles'],
    queryFn: ({ signal }) => api.vehicles('', signal),
    refetchInterval: 10_000
  })

  const lineId = selectedLine?.id ?? ''
  const routeQuery = useQuery({
    queryKey: ['route', lineId],
    queryFn: ({ signal }) => api.route(lineId, signal),
    enabled: lineId.length > 0,
    staleTime: 5 * 60_000
  })

  const stopId = selectedStop?.id ?? ''
  const arrivalsQuery = useQuery({
    queryKey: ['arrivals', stopId],
    queryFn: ({ signal }) => api.arrivals(stopId, 8, signal),
    enabled: stopId.length > 0,
    refetchInterval: 15_000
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
    refetchInterval: 20_000
  })

  const vehicles = useMemo(() => vehiclesQuery.data ?? [], [vehiclesQuery.data])
  const stops = useMemo(() => stopsQuery.data ?? [], [stopsQuery.data])
  const lines = useMemo(() => linesQuery.data ?? [], [linesQuery.data])

  const expandSheet = useCallback(() => {
    if (!isDesktop) setSheetSnap((current) => (current === 0 ? 1 : current))
  }, [isDesktop])

  const selectLine = useCallback(
    (line: Line) => {
      setSelectedLine(line)
      setSelectedStop(null)
      setTab('lines')
      setFocusDirectionIndex(null)
      if (!isDesktop) setSheetSnap(1)
    },
    [isDesktop]
  )

  const selectVehicle = useCallback(
    (vehicle: Vehicle) => {
      selectLine({
        id: vehicle.linhaId ?? vehicle.linhaNumero,
        numero: vehicle.linhaNumero,
        nome: vehicle.linhaNome ?? `Linha ${vehicle.linhaNumero}`,
        veiculosAtivos: 1
      })
    },
    [selectLine]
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
      expandSheet()
    },
    [expandSheet]
  )

  const clearLine = useCallback(() => {
    setSelectedLine(null)
    setFocusDirectionIndex(null)
  }, [])

  const clearStop = useCallback(() => setSelectedStop(null), [])

  const changeQuery = useCallback(
    (value: string) => {
      setQuery(value)
      setSelectedLine(null)
      setSelectedStop(null)
      setFocusDirectionIndex(null)
      expandSheet()
    },
    [expandSheet]
  )

  const changeTab = useCallback((next: PanelTab) => {
    setTab(next)
    setSelectedStop(null)
    setSelectedLine(null)
    setFocusDirectionIndex(null)
  }, [])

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

  useEffect(() => {
    document.title = selectedLine ? `BusJá · Linha ${selectedLine.numero}` : DEFAULT_TITLE
  }, [selectedLine])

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
    status: statusQuery.data,
    offline,
    now,
    version: statusQuery.data?.versao ?? '1.2.0',
    dark: theme.dark,
    onToggleTheme: theme.toggle,
    onOpenAbout: () => setAboutOpen(true),
    onOpenDonation: () => setDonationOpen(true)
  }

  const userPosition =
    geo.status === 'ready' && geo.lat !== null && geo.lng !== null
      ? { lat: geo.lat, lng: geo.lng }
      : null

  return (
    <div className="flex h-[100dvh] w-full overflow-hidden bg-slate-100 dark:bg-slate-950">
      {isDesktop && (
        <aside className="hidden w-[400px] shrink-0 border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 lg:block">
          <Panel {...panelProps} variant="desktop" />
        </aside>
      )}

      <main className="relative min-w-0 flex-1 overflow-hidden">
        <MapView
          vehicles={vehicles}
          route={routeQuery.data ?? null}
          selectedLineId={selectedLine?.id ?? null}
          selectedLineNumero={selectedLine?.numero ?? null}
          stops={stops}
          selectedStop={selectedStop}
          focusDirectionIndex={focusDirectionIndex}
          userPosition={userPosition}
          dark={theme.dark}
          isDesktop={isDesktop}
          bottomInset={isDesktop ? 0 : sheetFraction(sheetSnap)}
          onSelectVehicle={selectVehicle}
          onSelectStop={selectStop}
        />

        <button
          type="button"
          onClick={locate}
          aria-label="Mostrar minha localização e paradas próximas"
          title="Perto de mim"
          className="absolute right-3 top-24 z-[900] grid h-10 w-10 place-items-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-soft transition hover:border-brand-300 hover:text-brand-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-brand-500 dark:hover:text-brand-300 lg:bottom-6 lg:right-4 lg:top-auto"
        >
          {geo.status === 'loading' ? (
            <Loader2 size={18} className="animate-spin" />
          ) : (
            <LocateFixed size={18} />
          )}
        </button>

        {!isDesktop && (
          <BottomSheet snap={sheetSnap} onSnapChange={setSheetSnap}>
            <Panel {...panelProps} variant="sheet" />
          </BottomSheet>
        )}
      </main>

      <AboutDialog
        open={aboutOpen}
        onClose={() => setAboutOpen(false)}
        version={panelProps.version}
        onOpenDonation={() => setDonationOpen(true)}
      />
      <DonationDialog open={donationOpen} onClose={() => setDonationOpen(false)} />
    </div>
  )
}
