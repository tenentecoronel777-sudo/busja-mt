import { config as defaultConfig, type AppConfig } from '../config.js'
import { estimateEtaMs, formatEta } from '../domain/eta.js'
import { getDonationInfo } from '../domain/donation.js'
import { haversineMeters, polylineMeters } from '../domain/geo.js'
import { detectCity, fold } from '../domain/text.js'
import type {
  Arrival,
  ArrivalOrigin,
  Board,
  BoardGroup,
  DonationInfo,
  Line,
  RouteDirection,
  RouteResult,
  Status,
  Stop,
  Vehicle,
  VersionInfo
} from '../domain/types.js'
import { createShapeIndex, type ShapeIndex, type ShapeMatch } from '../shapes/shape-index.js'
import { createUpstream, type UpstreamClient } from '../upstream/client.js'
import type {
  UpstreamArrivalGroup,
  UpstreamArrivalItem,
  UpstreamRoute,
  UpstreamStop,
  UpstreamVehicle
} from '../upstream/normalize.js'
import type { FetchJson } from '../upstream/http.js'

const MAX_SPEED_KMH = 70
const MIN_SPEED_KMH = 8
const DEFAULT_SPEED_KMH = 18
const ARRIVAL_HORIZON_M = 25_000
const MAX_ARRIVAL_AGE_MS = 120_000
const STALE_SIGNAL_S = 240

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

export interface ArrivalAlert {
  tipo: 'chegando'
  ponto: string
  stopNome: string
  linha: string
  destino: string | null
  prefixo: string
  etaMs: number
  etaTexto: string
  confiavel: boolean
}

export interface BusServiceOptions {
  upstream?: UpstreamClient
  shapes?: ShapeIndex | null
  fetchJson?: FetchJson
  cfg?: AppConfig
  now?: () => number
}

function toLine(route: UpstreamRoute, active: number): Line {
  return {
    id: route.id,
    numero: route.short,
    nome: route.long,
    veiculosAtivos: active
  }
}

function hasPoint(lat: number | null, lng: number | null): boolean {
  return (
    lat !== null &&
    lng !== null &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    !(lat === 0 && lng === 0)
  )
}

function toStop(
  stop: { id: string; name: string; code: string | null; lat: number | null; lon: number | null },
  distancia?: number
): Stop {
  return {
    id: stop.id,
    nome: stop.name,
    endereco: stop.code || null,
    cidade: detectCity(stop.name),
    lat: hasPoint(stop.lat, stop.lon) ? stop.lat : null,
    lng: hasPoint(stop.lat, stop.lon) ? stop.lon : null,
    ...(distancia === undefined ? {} : { distancia: Math.round(distancia) })
  }
}

function plausibleSpeed(speed: number | null): number {
  const value = Number(speed)
  if (!Number.isFinite(value) || value <= 0) return DEFAULT_SPEED_KMH
  return Math.min(MAX_SPEED_KMH, Math.max(MIN_SPEED_KMH, value))
}

function isFresh(ageSeconds: number | null): boolean {
  return (ageSeconds ?? 999) < STALE_SIGNAL_S
}

export function createService(options: BusServiceOptions = {}) {
  const cfg = options.cfg ?? defaultConfig
  const now = options.now ?? Date.now
  const upstream =
    options.upstream ??
    createUpstream({ cfg, now, fetchJson: options.fetchJson })
  const shapes: ShapeIndex | null =
    options.shapes === undefined
      ? createShapeIndex({
          upstream,
          cfg,
          now,
          onError: (message) => console.warn('[busja] índice de trajetos:', message)
        })
      : options.shapes

  const matchVehicle = (vehicle: UpstreamVehicle): ShapeMatch | null =>
    shapes?.match(vehicle.lat, vehicle.lon, vehicle.bearing, {
      routeId: vehicle.routeId,
      patternId: vehicle.patternId,
      dir: vehicle.dir
    }) ?? null

  async function getLines(query = ''): Promise<Line[]> {
    const [routes, live] = await Promise.all([upstream.routes(), upstream.vehicles()])
    const active = new Map<string, number>()
    for (const vehicle of live.value.vehicles) {
      if (!vehicle.routeId) continue
      active.set(vehicle.routeId, (active.get(vehicle.routeId) ?? 0) + 1)
    }
    const needle = fold(query)
    return routes.value
      .map((route) => toLine(route, active.get(route.id) ?? 0))
      .filter((line) => !needle || fold(`${line.numero} ${line.nome}`).includes(needle))
      .sort(
        (a, b) =>
          (b.veiculosAtivos ?? 0) - (a.veiculosAtivos ?? 0) ||
          a.numero.localeCompare(b.numero, 'pt-BR', { numeric: true })
      )
  }

  async function findLine(reference: string): Promise<Line | null> {
    const target = fold(reference)
    if (!target) return null
    const routes = await upstream.routes()
    const found =
      routes.value.find((route) => route.id === reference) ??
      routes.value.find((route) => fold(route.short) === target) ??
      routes.value.find((route) => fold(`${route.short} ${route.long}`) === target) ??
      null
    return found ? toLine(found, 0) : null
  }

  async function getRoute(reference: string): Promise<RouteResult | null> {
    const line = await findLine(reference)
    if (!line) return null
    const detail = await upstream.route(line.id)
    if (!detail.value.directions.length) return null

    const directions: RouteDirection[] = []
    for (const direction of detail.value.directions) {
      for (const pattern of direction.patterns) {
        const stops = pattern.stops.filter(
          (stop) => Number.isFinite(stop.lat) && Number.isFinite(stop.lon)
        )
        const path: Array<[number, number]> =
          pattern.shape.length > 1
            ? pattern.shape
            : stops.map((stop) => [stop.lat, stop.lon] as [number, number])
        if (path.length < 2) continue
        const length = polylineMeters(path)
        directions.push({
          id: `${detail.value.id}-${pattern.id}`,
          sentido: pattern.dir === 0 ? 'ida' : 'volta',
          headsign: pattern.headsign || null,
          agency: detail.value.empresa?.nome ?? null,
          cidade: detectCity(stops[0]?.name ?? ''),
          km: length > 0 ? length / 1000 : null,
          // 20 km/h é a média realista de linha urbana em Cuiabá.
          min: length > 0 ? length / (20_000 / 60) : null,
          path,
          stops: stops.map((stop) => ({
            id: stop.id,
            nome: stop.name,
            lat: stop.lat,
            lng: stop.lon
          }))
        })
      }
    }

    return directions.length ? { line, directions } : null
  }

  async function getVehicles({ line = '', q = '' }: VehiclesQuery = {}): Promise<Vehicle[]> {
    const live = await upstream.vehicles()
    const lineFilter = fold(line)
    const query = fold(q)
    const parsedGeneratedAt = live.value.updatedAt ? Date.parse(live.value.updatedAt) : Number.NaN
    const generatedAt = Number.isFinite(parsedGeneratedAt) ? parsedGeneratedAt : now()
    const result: Vehicle[] = []

    for (const vehicle of live.value.vehicles) {
      const match = matchVehicle(vehicle)
      const pattern = match?.pattern ?? null

      if (lineFilter) {
        const candidates = [
          vehicle.routeId,
          vehicle.route?.short,
          vehicle.route?.long,
          pattern?.routeId,
          pattern?.short,
          pattern?.long
        ].map(fold)
        if (!candidates.includes(lineFilter)) continue
      }

      if (query) {
        const haystack = fold(
          [
            vehicle.route?.short,
            vehicle.route?.long,
            vehicle.label,
            vehicle.empresa?.nome,
            vehicle.headsign,
            vehicle.nextStop,
            pattern?.short,
            pattern?.long
          ].join(' ')
        )
        if (!haystack.includes(query)) continue
      }

      const nextStop = pattern && match ? shapes?.nextStop(pattern, match.progress) ?? null : null
      result.push({
        id: vehicle.id,
        prefixo: vehicle.label,
        placa: null,
        empresa: vehicle.empresa?.nome ?? null,
        lat: vehicle.lat,
        lng: vehicle.lon,
        angulo: vehicle.bearing ?? 0,
        velocidade: vehicle.speed ?? 0,
        online: true,
        sentido: vehicle.headsign ?? (pattern ? (pattern.dir === 0 ? 'ida' : 'volta') : null),
        linhaId: vehicle.routeId ?? pattern?.routeId ?? null,
        linhaNumero: vehicle.route?.short ?? pattern?.short ?? '',
        linhaNome: vehicle.route?.long ?? pattern?.long ?? null,
        trajetoId:
          vehicle.patternId !== null
            ? String(vehicle.patternId)
            : pattern
              ? String(pattern.patternId)
              : null,
        destino: vehicle.headsign ?? pattern?.headsign ?? null,
        percentual:
          match && pattern && pattern.length > 0
            ? Math.max(0, Math.min(100, (match.progress / pattern.length) * 100))
            : null,
        geradoEm: generatedAt,
        atrasoMin:
          vehicle.delay !== null && Math.abs(vehicle.delay) <= 1_800
            ? Math.round(vehicle.delay / 60)
            : null,
        idadeSinal: vehicle.age,
        proximaParada: vehicle.nextStop ?? nextStop?.nome ?? null,
        rotaEstimada: !vehicle.routeId && pattern !== null
      })

      if (result.length >= cfg.limits.maxVehicles) break
    }

    return result
  }

  async function getStops({
    q = '',
    lat = null,
    lng = null,
    radius = 800
  }: StopsQuery = {}): Promise<Stop[]> {
    const query = q.trim()
    const centered = lat !== null && lng !== null && Number.isFinite(lat) && Number.isFinite(lng)
    const maxDistance = Math.max(100, Math.min(5_000, Number(radius) || 800))

    let stops: UpstreamStop[] = []
    if (query.length >= 2) {
      stops = (await upstream.stopsSearch(query)).value
    } else if (centered && lat !== null && lng !== null) {
      stops = (await upstream.stopsNear(lat, lng, maxDistance)).value
    }
    if (!stops.length) return []

    if (centered && lat !== null && lng !== null) {
      return stops
        .map((stop) => toStop(stop, haversineMeters(lat, lng, stop.lat, stop.lon)))
        .filter((stop) => (stop.distancia ?? Number.POSITIVE_INFINITY) <= maxDistance)
        .sort((a, b) => (a.distancia ?? 0) - (b.distancia ?? 0))
        .slice(0, cfg.limits.maxStops)
    }

    return stops.slice(0, cfg.limits.maxStops).map((stop) => toStop(stop))
  }

  async function getStop(stopId: string): Promise<Stop | null> {
    if (!stopId) return null
    const [detail, arrivals] = await Promise.all([
      upstream.stop(stopId),
      upstream.arrivals(stopId)
    ])
    if (detail.value.name) return toStop(detail.value)
    const fallback = arrivals.value.stop
    if (fallback.name) return toStop(fallback)
    return null
  }

  function arrivalFromFeed(
    group: UpstreamArrivalGroup,
    item: UpstreamArrivalItem,
    stale: boolean,
    ageMs: number
  ): Arrival {
    const etaMs = Math.max(0, Math.max(0, item.minutes) * 60_000 - ageMs)
    const origem: ArrivalOrigin = stale
      ? 'estimativa antiga'
      : item.realtime
        ? 'telemetria'
        : 'estimativa'
    return {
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
      origem,
      confiavel: !stale && item.realtime
    }
  }

  async function getArrivals(stopId: string, limit = 6): Promise<Arrival[]> {
    if (!stopId) return []
    const [feed, live] = await Promise.all([upstream.arrivals(stopId), upstream.vehicles()])
    const time = now()
    const feedAge = feed.updatedAt > 0 ? Math.max(0, time - feed.updatedAt) : 0
    const stale = feed.stale || feedAge > MAX_ARRIVAL_AGE_MS
    const ageMs = Math.min(feedAge, MAX_ARRIVAL_AGE_MS)

    const arrivals: Arrival[] = []
    for (const group of feed.value.arrivals) {
      for (const item of group.next) {
        arrivals.push(arrivalFromFeed(group, item, stale, ageMs))
      }
    }

    // Completa lacunas com veículos casados pela geometria, quando o feed de
    // chegadas não cobre o ponto ou está sem tempo real.
    const seen = new Set(arrivals.map((arrival) => `${arrival.linhaNumero}|${arrival.prefixo}`))
    for (const vehicle of live.value.vehicles) {
      const match = matchVehicle(vehicle)
      if (!match) continue
      const stop = match.pattern.stops.find((candidate) => candidate.id === stopId)
      if (!stop) continue
      const remaining = stop.dist - match.progress
      if (remaining < 20 || remaining > ARRIVAL_HORIZON_M) continue
      const key = `${match.pattern.short}|${vehicle.label}`
      if (seen.has(key)) continue
      seen.add(key)

      const etaMs = estimateEtaMs(remaining, plausibleSpeed(vehicle.speed))
      const liveStale = live.stale || stale
      const origem: ArrivalOrigin = liveStale ? 'estimativa antiga' : 'estimativa'
      arrivals.push({
        id: `${vehicle.id}-${stopId}`,
        prefixo: vehicle.label,
        linhaNumero: match.pattern.short,
        linhaNome: match.pattern.long,
        destino: vehicle.headsign ?? match.pattern.headsign ?? null,
        trajetoId: String(match.pattern.patternId),
        sentido: match.pattern.dir === 0 ? 'ida' : 'volta',
        empresa: vehicle.empresa?.nome ?? null,
        etaMs,
        etaTexto: formatEta(etaMs),
        origem,
        confiavel: !liveStale && isFresh(vehicle.age) && match.distance < 80
      })
    }

    arrivals.sort((a, b) => a.etaMs - b.etaMs)
    return arrivals.slice(0, Math.max(1, Math.min(20, limit)))
  }

  async function getBoard(stopId: string): Promise<Board> {
    const [stop, arrivals, live] = await Promise.all([
      getStop(stopId),
      getArrivals(stopId, 18),
      upstream.vehicles()
    ])
    const groups = new Map<string, BoardGroup>()
    for (const arrival of arrivals) {
      let group = groups.get(arrival.linhaNumero)
      if (!group) {
        group = {
          linhaNumero: arrival.linhaNumero,
          linhaNome: arrival.linhaNome,
          destino: arrival.destino,
          chegadas: []
        }
        groups.set(arrival.linhaNumero, group)
      }
      if (group.chegadas.length < 3) group.chegadas.push(arrival)
    }
    return {
      stop,
      grupos: [...groups.values()],
      atualizadoEm: live.updatedAt || now(),
      tempoReal: arrivals.some((arrival) => arrival.origem === 'telemetria')
    }
  }

  async function getAlerts({
    stops = [],
    lines = [],
    minutes = 5
  }: AlertsQuery = {}): Promise<ArrivalAlert[]> {
    const lineFilter = lines.map(fold)
    const horizonMs = Math.max(1, Math.min(60, Number(minutes) || 5)) * 60_000
    const alerts: ArrivalAlert[] = []

    for (const stopId of stops.slice(0, 20)) {
      const [arrivals, stop] = await Promise.all([getArrivals(stopId, 8), getStop(stopId)])
      for (const arrival of arrivals) {
        if (arrival.etaMs > horizonMs) continue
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
    const realtimeError = feedStatus.value.realtime.error
    return {
      online: live.value.vehicles.length > 0 && !live.stale && !realtimeError,
      stale: live.stale || routes.stale || feedStatus.stale,
      geradoEm: live.value.updatedAt ?? feedStatus.value.realtime.updatedAt,
      veiculos: live.value.vehicles.length,
      veiculosIdentificados: live.value.vehicles.filter(
        (vehicle) => Boolean(vehicle.routeId) || matchVehicle(vehicle) !== null
      ).length,
      linhas: routes.value.length,
      pontos: feedStatus.value.gtfs?.stops ?? 0,
      trajetos: feedStatus.value.gtfs?.trips ?? 0,
      fonte: cfg.source,
      cidade: cfg.city,
      versao: cfg.version,
      ultimoErro:
        live.error ?? routes.error ?? feedStatus.error ?? realtimeError ?? null
    }
  }

  function getDonation(): DonationInfo {
    return getDonationInfo()
  }

  function getVersion(): VersionInfo {
    return {
      name: 'BusJá',
      version: cfg.version,
      city: cfg.city,
      source: cfg.source,
      official: false
    }
  }

  async function getLineVehicles(reference: string): Promise<Vehicle[]> {
    const line = await findLine(reference)
    if (!line) return []
    return getVehicles({ line: line.id })
  }

  return {
    getLines,
    findLine,
    getRoute,
    getVehicles,
    getLineVehicles,
    getStops,
    getStop,
    getArrivals,
    getBoard,
    getAlerts,
    getStatus,
    getDonation,
    getVersion
  }
}

export type BusService = ReturnType<typeof createService>
