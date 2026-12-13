import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import {
  useArrivalsQuery,
  useDonationQuery,
  useLinesQuery,
  useRouteQuery,
  useStatusQuery,
  useStopsQuery,
  useVehiclesQuery,
  useVersionQuery
} from './api/queries'
import { agoFromSeconds, clockTime } from './domain/format'
import { collectFleetAlerts, vehiclePhase, type VehiclePhase } from './domain/fleet'
import type { Line, Stop, Vehicle } from './domain/types'
import { useCacheFallback } from './hooks/useCacheFallback'
import { useClock } from './hooks/useClock'
import { useDebouncedValue } from './hooks/useDebouncedValue'
import { useFavorites } from './hooks/useFavorites'
import { useGeolocation } from './hooks/useGeolocation'
import { useInstallPrompt } from './hooks/useInstallPrompt'
import { useIsDesktop } from './hooks/useMediaQuery'
import { useOnlineStatus } from './hooks/useOnlineStatus'
import { usePerformanceMode } from './hooks/usePerformanceMode'
import { useTheme } from './hooks/useTheme'
import { AppLayout } from './components/layout/AppLayout'
import { MapChrome } from './components/layout/MapChrome'
import { Sidebar } from './components/layout/Sidebar'
import { StaleNotice } from './components/layout/StaleNotice'
import { StatusFooter } from './components/layout/StatusFooter'
import { MobileDrawer } from './components/layout/MobileDrawer'
import { ExplorerPanel } from './components/navigation/ExplorerPanel'
import type { PanelId } from './components/navigation/PanelTabs'
import { LinesPanel } from './components/panels/LinesPanel'
import { StopsPanel } from './components/panels/StopsPanel'
import { FavoritesPanel } from './components/panels/FavoritesPanel'
import { AlertsPanel } from './components/panels/AlertsPanel'
import { LineSheet } from './components/sheets/LineSheet'
import { StopSheet } from './components/sheets/StopSheet'
import { VehicleSheet } from './components/sheets/VehicleSheet'
import { FiltersSheet } from './components/sheets/FiltersSheet'
import { MenuSheet } from './components/sheets/MenuSheet'

const MapCanvas = lazy(() => import('./components/map/BusMap'))

type SheetId = 'line' | 'stop' | 'vehicle' | 'filters' | 'menu' | null

const errorText = (error: unknown, fallback: string): string =>
  error instanceof Error && error.message ? error.message : fallback

function MapPlaceholder() {
  return (
    <div className="grid h-full w-full place-items-center bg-[var(--panel-soft)]">
      <div className="flex items-center gap-2 text-xs text-[var(--muted)]">
        <span className="h-2 w-2 animate-pulse rounded-full bg-brand-500" />
        Carregando mapa…
      </div>
    </div>
  )
}

export default function App() {
  const desktop = useIsDesktop()
  const theme = useTheme()
  const performance = usePerformanceMode()
  const geo = useGeolocation()
  const favorites = useFavorites()
  const install = useInstallPrompt()
  const online = useOnlineStatus()
  const cacheFallback = useCacheFallback()
  const now = useClock(15_000)

  const [panel, setPanel] = useState<PanelId>('lines')
  const [query, setQuery] = useState('')
  const debouncedQuery = useDebouncedValue(query.trim(), 300)
  const [snap, setSnap] = useState(1)
  const [sheet, setSheet] = useState<SheetId>(null)
  const [selectedLine, setSelectedLine] = useState<Line | null>(null)
  const [selectedStop, setSelectedStop] = useState<Stop | null>(null)
  const [selectedVehicleId, setSelectedVehicleId] = useState<string | null>(null)
  const [followVehicleId, setFollowVehicleId] = useState<string | null>(null)
  const [focusDirection, setFocusDirection] = useState<number | null>(null)
  const [statuses, setStatuses] = useState<Record<VehiclePhase, boolean>>({
    moving: true,
    stopped: true,
    stale: true
  })
  const [showStops, setShowStops] = useState(true)

  const statusQuery = useStatusQuery()
  const vehiclesQuery = useVehiclesQuery(performance.lite ? 20_000 : 10_000)
  const linesQuery = useLinesQuery(debouncedQuery, panel === 'lines' || Boolean(selectedLine))
  const stopsEnabled = panel === 'stops' && (debouncedQuery.length >= 2 || geo.status === 'ready')
  const stopsQuery = useStopsQuery(
    {
      q: debouncedQuery || undefined,
      lat: debouncedQuery ? undefined : geo.lat ?? undefined,
      lng: debouncedQuery ? undefined : geo.lng ?? undefined,
      radius: 2500
    },
    stopsEnabled
  )
  const routeQuery = useRouteQuery(selectedLine?.id ?? null)
  const arrivalsQuery = useArrivalsQuery(selectedStop?.id ?? null, sheet === 'stop')
  const donationQuery = useDonationQuery(sheet === 'menu')
  const versionQuery = useVersionQuery(sheet === 'menu')

  const vehicles = vehiclesQuery.data ?? []
  const status = statusQuery.data ?? null
  const selectedVehicle = selectedVehicleId
    ? vehicles.find((vehicle) => vehicle.id === selectedVehicleId) ?? null
    : null
  const followVehicle = followVehicleId
    ? vehicles.find((vehicle) => vehicle.id === followVehicleId) ?? null
    : null

  const feedAge = useMemo(() => {
    if (!status?.geradoEm) return null
    const timestamp = Date.parse(status.geradoEm)
    return Number.isFinite(timestamp) ? Math.max(0, Math.round((now - timestamp) / 1_000)) : null
  }, [status?.geradoEm, now])

  const stale = Boolean(
    !online ||
      status?.stale ||
      (feedAge !== null && feedAge > 120) ||
      vehiclesQuery.isError ||
      cacheFallback
  )

  const staleMessage = !online
    ? 'Sem conexão. Mostrando a última atualização salva neste aparelho.'
    : cacheFallback
      ? `API sem resposta. Mostrando dados salvos às ${clockTime(cacheFallback.savedAt)}.`
      : vehiclesQuery.isError
        ? 'Falha ao atualizar os ônibus. Mostrando os últimos dados recebidos.'
        : status?.stale || (feedAge !== null && feedAge > 120)
          ? `A fonte está atrasada (última posição ${agoFromSeconds(feedAge)}). Mantendo a última posição conhecida de cada ônibus.`
          : null

  const visibleVehicles = useMemo(
    () => vehicles.filter((vehicle) => statuses[vehiclePhase(vehicle)]),
    [vehicles, statuses]
  )

  const fleet = useMemo(() => collectFleetAlerts(vehicles), [vehicles])
  const alertCount = fleet.counts.stale + fleet.counts.late + fleet.counts.speed

  const lineVehicleCount = selectedLine
    ? vehicles.filter(
        (vehicle) =>
          vehicle.linhaId === selectedLine.id || vehicle.linhaNumero === selectedLine.numero
      ).length
    : 0

  const userPosition =
    geo.status === 'ready' && geo.lat !== null && geo.lng !== null
      ? { lat: geo.lat, lng: geo.lng }
      : null

  const mapStops = showStops ? stopsQuery.data ?? [] : []
  const bottomInset = desktop ? 0 : [0.16, 0.46, 0.88][snap] ?? 0.46

  useEffect(() => {
    if (sheet !== 'vehicle' || !selectedVehicleId) return
    if (!selectedVehicle && !vehiclesQuery.isLoading) {
      setSheet(null)
      setSelectedVehicleId(null)
    }
  }, [sheet, selectedVehicleId, selectedVehicle, vehiclesQuery.isLoading])

  const changePanel = (next: PanelId) => {
    setPanel(next)
    if (next === 'favorites' || next === 'alerts') setQuery('')
  }

  const openLine = (line: Line) => {
    setSelectedLine(line)
    setSelectedStop(null)
    setSelectedVehicleId(null)
    setFollowVehicleId(null)
    setFocusDirection(null)
    setSheet('line')
  }

  const openStop = (stop: Stop) => {
    setSelectedStop(stop)
    setSelectedVehicleId(null)
    setFollowVehicleId(null)
    setSheet('stop')
  }

  const openVehicle = (vehicle: Vehicle) => {
    setSelectedVehicleId(vehicle.id)
    setSelectedStop(null)
    setSheet('vehicle')
  }

  const locate = () => {
    setQuery('')
    geo.request()
  }

  const openDiagnostics = () => {
    const info = [
      `Online: ${online}`,
      `Ônibus: ${vehicles.length}`,
      `Idade dos dados: ${feedAge === null ? 'sem dados' : feedAge + 's'}`,
      `Desatualizado: ${stale ? 'sim' : 'não'}`,
      `Versão: ${versionQuery.data?.version ?? '-'}`,
      `Cidade: ${versionQuery.data?.city ?? '-'}`,
      `Fonte: ${versionQuery.data?.source ?? '-'}`
    ].join('\n')
    alert(info)
  }

  const panelContent = (() => {
    if (panel === 'lines') {
      return (
        <LinesPanel
          lines={linesQuery.data ?? []}
          loading={linesQuery.isLoading}
          error={linesQuery.isError ? errorText(linesQuery.error, 'Falha ao carregar as linhas.') : null}
          selectedLineId={selectedLine?.id ?? null}
          isSaved={favorites.isLineSaved}
          onSelect={openLine}
          onToggleSave={(line) =>
            favorites.toggleLine({ id: line.id, numero: line.numero, nome: line.nome })
          }
        />
      )
    }
    if (panel === 'stops') {
      return (
        <StopsPanel
          stops={stopsQuery.data ?? []}
          loading={stopsQuery.isLoading}
          error={stopsQuery.isError ? errorText(stopsQuery.error, 'Falha ao carregar as paradas.') : null}
          query={debouncedQuery}
          locating={geo.status === 'loading'}
          geoError={geo.error}
          isSaved={favorites.isStopSaved}
          onSelect={openStop}
          onToggleSave={(stop) => favorites.toggleStop({ id: stop.id, nome: stop.nome })}
          onLocate={locate}
        />
      )
    }
    if (panel === 'favorites') {
      return (
        <FavoritesPanel
          lines={favorites.lines}
          stops={favorites.stops}
          onSelectLine={(line) => openLine({ id: line.id, numero: line.numero, nome: line.nome })}
          onSelectStop={(stop) =>
            openStop({
              id: stop.id,
              nome: stop.nome,
              endereco: null,
              lat: null,
              lng: null,
              cidade: null
            })
          }
          onRemoveLine={favorites.toggleLine}
          onRemoveStop={favorites.toggleStop}
        />
      )
    }
    return (
      <AlertsPanel
        alerts={fleet.alerts}
        counts={fleet.counts}
        onSelectVehicle={openVehicle}
      />
    )
  })()

  const explorer = (
    <ExplorerPanel
      panel={panel}
      onPanelChange={changePanel}
      query={query}
      onQueryChange={setQuery}
      onLocate={locate}
      locating={geo.status === 'loading'}
      alertCount={alertCount}
    >
      {panelContent}
    </ExplorerPanel>
  )

  return (
    <>
      <AppLayout
        desktop={desktop}
        sidebar={
          <Sidebar
            footer={
              <StatusFooter
                status={status}
                loading={statusQuery.isLoading}
                error={statusQuery.isError}
              />
            }
          >
            {explorer}
          </Sidebar>
        }
        map={
          <>
            <div className="map-shell">
              <Suspense fallback={<MapPlaceholder />}>
                <MapCanvas
                  vehicles={visibleVehicles}
                  route={routeQuery.data ?? null}
                  stops={mapStops}
                  selectedLineId={selectedLine?.id ?? null}
                  selectedLineNumero={selectedLine?.numero ?? null}
                  selectedVehicleId={selectedVehicleId}
                  selectedStop={selectedStop}
                  followVehicleId={followVehicle?.id ?? null}
                  focusDirectionIndex={focusDirection}
                  userPosition={userPosition}
                  dark={theme.dark}
                  lite={performance.lite}
                  bottomInset={bottomInset}
                  onSelectVehicle={openVehicle}
                  onSelectStop={openStop}
                />
              </Suspense>
            </div>
            <MapChrome
              desktop={desktop}
              dark={theme.dark}
              online={online}
              count={vehicles.length}
              ageSeconds={feedAge}
              stale={stale}
              onToggleTheme={theme.toggle}
              onOpenFilters={() => setSheet('filters')}
              onOpenMenu={() => setSheet('menu')}
              onDiagnostics={openDiagnostics}
            />
            <StaleNotice message={staleMessage} offline={!online} />
          </>
        }
        drawer={
          <MobileDrawer snap={snap} onSnapChange={setSnap}>
            {explorer}
          </MobileDrawer>
        }
      />

      <LineSheet
        line={selectedLine}
        open={sheet === 'line'}
        route={routeQuery.data ?? null}
        loading={routeQuery.isLoading}
        error={routeQuery.isError ? errorText(routeQuery.error, 'Falha ao carregar o itinerário.') : null}
        saved={selectedLine ? favorites.isLineSaved(selectedLine.id) : false}
        activeVehicles={lineVehicleCount}
        onClose={() => setSheet(null)}
        onToggleSave={(line) => favorites.toggleLine(line)}
        onFocusDirection={(index) => {
          setFocusDirection(index)
          setSheet(null)
          if (!desktop) setSnap(0)
        }}
      />

      <StopSheet
        stop={selectedStop}
        open={sheet === 'stop'}
        arrivals={arrivalsQuery.data ?? []}
        loading={arrivalsQuery.isFetching}
        error={arrivalsQuery.isError ? errorText(arrivalsQuery.error, 'Falha ao carregar previsões.') : null}
        saved={selectedStop ? favorites.isStopSaved(selectedStop.id) : false}
        onClose={() => {
          setSheet(null)
          setSelectedStop(null)
        }}
        onToggleSave={() => {
          if (selectedStop) favorites.toggleStop({ id: selectedStop.id, nome: selectedStop.nome })
        }}
        onRetry={() => void arrivalsQuery.refetch()}
      />

      <VehicleSheet
        vehicle={selectedVehicle}
        open={sheet === 'vehicle'}
        following={Boolean(selectedVehicle && followVehicleId === selectedVehicle.id)}
        lineSaved={
          selectedVehicle
            ? favorites.isLineSaved(selectedVehicle.linhaId ?? selectedVehicle.linhaNumero)
            : false
        }
        onClose={() => {
          setSheet(null)
          setSelectedVehicleId(null)
          setFollowVehicleId(null)
        }}
        onToggleFollow={() => {
          if (!selectedVehicle) return
          setFollowVehicleId((current) =>
            current === selectedVehicle.id ? null : selectedVehicle.id
          )
        }}
        onToggleSaveLine={favorites.toggleLine}
      />

      <FiltersSheet
        open={sheet === 'filters'}
        statuses={statuses}
        showStops={showStops}
        mode={performance.mode}
        detectedLite={performance.detected}
        lineLabel={selectedLine ? `${selectedLine.numero} · ${selectedLine.nome}` : null}
        onToggleStatus={(phase) =>
          setStatuses((current) => ({ ...current, [phase]: !current[phase] }))
        }
        onToggleStops={() => setShowStops((current) => !current)}
        onMode={performance.setMode}
        onClearLine={() => {
          setSelectedLine(null)
          setFocusDirection(null)
        }}
        onClose={() => setSheet(null)}
      />

      <MenuSheet
        open={sheet === 'menu'}
        onClose={() => setSheet(null)}
        donation={donationQuery.data ?? null}
        donationLoading={donationQuery.isLoading}
        donationError={
          donationQuery.isError ? errorText(donationQuery.error, 'Falha ao carregar o Pix.') : null
        }
        version={versionQuery.data ?? null}
        status={status}
        canInstall={install.canInstall}
        installed={install.installed}
        onInstall={() => void install.install()}
      />
    </>
  )
}
