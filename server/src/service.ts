import { config } from './config.js'
import { getDonationInfo, type DonationInfo } from './donation.js'
import { formatEta } from './eta.js'
import { createUpstream, fetchJson, type Upstream, type UpstreamStop } from './upstream.js'
import type {
  Arrival,
  Line,
  RouteDirection,
  Status,
  Stop,
  Vehicle
} from './types.js'

export interface ServiceOptions {
  upstream?: Upstream
  fetchJson?: typeof fetchJson
  cfg?: typeof config
  now?: () => number
}

export interface VehiclesQuery {
  line?: string
  q?: string
}

export interface StopsQuery {
  q?: string
  lat?: number | null
  lng?: number | null
  radius?: number
}

export interface AlertsQuery {
  stops?: string[]
  lines?: string[]
  minutes?: number
}

export interface RouteResult {
  line: Line
  directions: RouteDirection[]
}

/** Remove acentos e normaliza para busca. */
export function fold(text: unknown): string {
  return String(text ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

export function detectCidade(endereco: unknown): string | null {
  const value = fold(endereco)
  if (value.includes('varzea grande')) return 'Várzea Grande'
  if (value.includes('cuiaba')) return 'Cuiabá'
  return null
}

export function distanceMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  if (![lat1, lng1, lat2, lng2].every((value) => Number.isFinite(Number(value)))) return Infinity
  const rad = Math.PI / 180
  const dLat = (Number(lat2) - Number(lat1)) * rad
  const dLng = (Number(lng2) - Number(lng1)) * rad
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(Number(lat1) * rad) * Math.cos(Number(lat2) * rad) * Math.sin(dLng / 2) ** 2
  return 2 * 6_371_000 * Math.asin(Math.sqrt(a))
}

const toLine = (route: {
  id: string
  short: string
  long: string
  veiculosAtivos?: number
}): Line => ({
  id: route.id,
  numero: route.short,
  nome: route.long,
  searchKey: fold(`${route.short} ${route.long}`),
  veiculosAtivos: route.veiculosAtivos ?? 0
})

const toStop = (stop: UpstreamStop, distancia?: number): Stop => ({
  id: stop.id,
  nome: stop.name,
  endereco: stop.code || null,
  lat: stop.lat,
  lng: stop.lon,
  cidade: detectCidade(stop.name),
  searchKey: fold(`${stop.name} ${stop.code ?? ''} ${stop.routes?.map((route) => route.short).join(' ') ?? ''}`),
  ...(distancia === undefined ? {} : { distancia: Math.round(distancia) })
})

export function createService(options: ServiceOptions = {}) {
  const cfg = options.cfg ?? config
  const now = options.now ?? Date.now
  const upstream =
    options.upstream ??
    createUpstream({ fetchJson: options.fetchJson, cfg, now })

  async function getLines(query = ''): Promise<Line[]> {
    const [routes, live] = await Promise.all([upstream.routes(), upstream.vehicles()])
    const counts = new Map<string, number>()
    for (const vehicle of live.data.vehicles) {
      if (!vehicle.routeId) continue
      counts.set(vehicle.routeId, (counts.get(vehicle.routeId) ?? 0) + 1)
    }
    const q = fold(query)
    return routes.data
      .map((route) => toLine({ ...route, veiculosAtivos: counts.get(route.id) ?? 0 }))
      .filter((line) => !q || line.searchKey.includes(q))
      .sort(
        (a, b) =>
          (b.veiculosAtivos ?? 0) - (a.veiculosAtivos ?? 0) ||
          a.numero.localeCompare(b.numero, 'pt-BR', { numeric: true })
      )
  }

  async function findLine(reference: string): Promise<Line | null> {
    const routes = await upstream.routes()
    const target = fold(reference)
    const found =
      routes.data.find((route) => route.id === reference) ??
      routes.data.find((route) => fold(route.short) === target) ??
      routes.data.find((route) => fold(`${route.short} ${route.long}`) === target) ??
      null
    return found ? toLine(found) : null
  }

  async function getRoute(reference: string): Promise<RouteResult | null> {
    const line = await findLine(reference)
    if (!line) return null
    const detail = await upstream.route(line.id)
    if (!detail.data.directions.length) return null

    const directions: RouteDirection[] = detail.data.directions
      .flatMap((direction) =>
        direction.patterns.map((pattern) => {
          const stops = pattern.stops.filter(
            (stop) => Number.isFinite(stop.lat) && Number.isFinite(stop.lon)
          )
          const path =
            pattern.shape.length > 1
              ? pattern.shape
              : stops.map((stop) => [stop.lat, stop.lon] as [number, number])
          return {
            id: `${detail.data.id}-${pattern.id}`,
            sentido: pattern.dir === 0 ? 'ida' : 'volta',
            headsign: pattern.headsign || null,
            agency: detail.data.empresa?.nome ?? null,
            cidade: detectCidade(stops[0]?.name ?? ''),
            km: null,
            min: null,
            path,
            stops: stops.map((stop) => ({
              id: stop.id,
              nome: stop.name,
              lat: stop.lat,
              lng: stop.lon
            }))
          }
        })
      )
      .filter((direction) => direction.path.length > 1)

    return { line, directions }
  }

  async function getVehicles({ line = '', q = '' }: VehiclesQuery = {}): Promise<Vehicle[]> {
    const live = await upstream.vehicles()
    const lineFilter = fold(line)
    const query = fold(q)
    const generatedAt = live.data.updatedAt ? Date.parse(live.data.updatedAt) : now()

    return live.data.vehicles
      .filter((vehicle) => {
        if (lineFilter) {
          const matchesLine =
            fold(vehicle.routeId ?? '') === lineFilter ||
            fold(vehicle.route?.short ?? '') === lineFilter ||
            fold(vehicle.route?.long ?? '') === lineFilter
          if (!matchesLine) return false
        }
        if (query) {
          const haystack = fold(
            `${vehicle.route?.short ?? ''} ${vehicle.route?.long ?? ''} ${vehicle.label} ${
              vehicle.empresa?.nome ?? ''
            } ${vehicle.headsign ?? ''} ${vehicle.nextStop ?? ''}`
          )
          if (!haystack.includes(query)) return false
        }
        return true
      })
      .slice(0, cfg.maxVehicles)
      .map((vehicle) => ({
        id: vehicle.id,
        prefixo: vehicle.label,
        placa: null,
        empresa: vehicle.empresa?.nome ?? null,
        lat: vehicle.lat,
        lng: vehicle.lon,
        angulo: vehicle.bearing ?? 0,
        velocidade: vehicle.speed ?? 0,
        online: true,
        sinalGPS: 1,
        ignicao: 1,
        estadoViagem: null,
        transmitidoEm: vehicle.ts === null ? null : vehicle.ts * 1000,
        linhaId: vehicle.routeId,
        linhaNumero: vehicle.route?.short ?? '',
        linhaNome: vehicle.route?.long ?? null,
        trajetoId: vehicle.patternId === null ? null : String(vehicle.patternId),
        sentido: vehicle.headsign,
        percentual: null,
        destino: vehicle.headsign,
        origem: null,
        previsaoChegada: null,
        previsoes: {},
        proximoPonto: vehicle.nextStop,
        foraCerca: false,
        geradoEm: Number.isFinite(generatedAt) ? generatedAt : now()
      }))
  }

  async function getStops({
    q = '',
    lat = null,
    lng = null,
    radius = 800
  }: StopsQuery = {}): Promise<Stop[]> {
    const query = q.trim()
    const hasCenter = Number.isFinite(lat) && Number.isFinite(lng)
    const maxDistance = Math.max(100, Math.min(5_000, Number(radius) || 800))

    let stops: UpstreamStop[] = []
    if (query.length >= 2) {
      stops = (await upstream.stopsSearch(query)).data
    } else if (hasCenter) {
      stops = (await upstream.stopsNear(Number(lat), Number(lng), maxDistance)).data
    }
    if (!stops.length) return []

    if (hasCenter) {
      return stops
        .map((stop) =>
          toStop(stop, distanceMeters(Number(lat), Number(lng), stop.lat, stop.lon))
        )
        .filter((stop) => (stop.distancia ?? Infinity) <= maxDistance)
        .sort((a, b) => (a.distancia ?? 0) - (b.distancia ?? 0))
        .slice(0, cfg.maxStops)
    }

    return stops.slice(0, cfg.maxStops).map((stop) => toStop(stop))
  }

  async function getStop(stopId: string): Promise<Stop | null> {
    const [detail, arrivals] = await Promise.all([
      upstream.stop(stopId),
      upstream.arrivals(stopId)
    ])
    if (detail.data.name) return toStop(detail.data)
    if (arrivals.data.stop.name) {
      return toStop({
        ...arrivals.data.stop,
        routes: undefined
      })
    }
    return null
  }

  async function getArrivals(stopId: string, limit = 6): Promise<Arrival[]> {
    const feed = await upstream.arrivals(stopId)
    const arrivals: Arrival[] = []
    for (const group of feed.data.arrivals) {
      for (const item of group.next) {
        const etaMs = Math.max(0, item.minutes) * 60_000
        arrivals.push({
          id: `${group.route.id}-${group.patternId}-${item.tripId}`,
          prefixo: item.vehicle ?? '',
          linhaNumero: group.route.short,
          linhaNome: group.route.long,
          destino: group.headsign || null,
          trajetoId: String(group.patternId),
          sentido: group.headsign || null,
          empresa: null,
          etaMs,
          etaTexto: formatEta(etaMs),
          origem: item.realtime ? 'telemetria' : 'estimativa',
          confiavel: item.realtime
        })
      }
    }
    arrivals.sort((a, b) => a.etaMs - b.etaMs)
    return arrivals.slice(0, Math.max(1, Math.min(20, limit)))
  }

  async function getAlerts({ stops = [], lines = [], minutes = 5 }: AlertsQuery = {}) {
    const lineFilter = lines.map(fold)
    const limitMs = Math.max(1, Math.min(60, Number(minutes) || 5)) * 60_000
    const alerts: Array<{
      tipo: 'chegando'
      ponto: string
      stopNome: string
      linha: string
      destino: string | null
      prefixo: string
      etaMs: number
      etaTexto: string
      confiavel: boolean
    }> = []

    for (const stopId of stops.slice(0, 20)) {
      const [arrivals, stop] = await Promise.all([getArrivals(stopId, 8), getStop(stopId)])
      for (const arrival of arrivals) {
        if (arrival.etaMs > limitMs) continue
        if (lineFilter.length && !lineFilter.includes(fold(arrival.linhaNumero))) continue
        alerts.push({
          tipo: 'chegando',
          ponto: stopId,
          stopNome: stop?.nome ?? '',
          linha: arrival.linhaNumero,
          destino: arrival.destino,
          prefixo: arrival.prefixo,
          etaMs: arrival.etaMs,
          etaTexto: arrival.etaTexto,
          confiavel: arrival.confiavel
        })
      }
    }

    return alerts.sort((a, b) => a.etaMs - b.etaMs)
  }

  async function getStatus(): Promise<Status> {
    const [routes, live, feedStatus] = await Promise.all([
      upstream.routes(),
      upstream.vehicles(),
      upstream.status()
    ])
    return {
      online:
        live.data.vehicles.length > 0 &&
        !live.stale &&
        !feedStatus.data.realtime.error,
      stale: live.stale || routes.stale,
      geradoEm: live.data.updatedAt ?? feedStatus.data.realtime.updatedAt,
      veiculos: live.data.vehicles.length,
      linhas: routes.data.length,
      pontos: feedStatus.data.gtfs?.stops ?? 0,
      trajetos: feedStatus.data.gtfs?.trips ?? 0,
      fonte: cfg.source,
      cidade: cfg.city,
      versao: cfg.version,
      ultimoErro: live.error ?? routes.error ?? feedStatus.error ?? feedStatus.data.realtime.error
    }
  }

  function getDonation(): DonationInfo {
    return getDonationInfo()
  }

  function getVersion() {
    return {
      name: 'BusJá',
      version: cfg.version,
      city: cfg.city,
      source: cfg.source,
      official: false
    }
  }

  return {
    getLines,
    findLine,
    getRoute,
    getVehicles,
    getStops,
    getStop,
    getArrivals,
    getAlerts,
    getStatus,
    getDonation,
    getVersion
  }
}

export type BusService = ReturnType<typeof createService>
