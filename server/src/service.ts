import { createSnapshotCache } from './cache.js'
import { config } from './config.js'
import { getDonationInfo, type DonationInfo } from './donation.js'
import { arrivalsAtStop } from './eta.js'
import {
  emptyNetwork,
  fetchJson,
  fold,
  normalizeNetwork,
  normalizeVehicles,
  parseFeedTime
} from './feed.js'
import { decodePolyline } from './polyline.js'
import type {
  Arrival,
  Line,
  LiveFeed,
  Network,
  RouteDirection,
  Status,
  Stop,
  Vehicle
} from './types.js'

export interface ServiceOptions {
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

export function createService(options: ServiceOptions = {}) {
  const cfg = options.cfg ?? config
  const fetcher = options.fetchJson ?? fetchJson
  const now = options.now ?? Date.now

  const networkCache = createSnapshotCache<Network>({
    ttlMs: cfg.networkTtlMs,
    retryMs: cfg.staleRetryMs,
    now,
    empty: emptyNetwork(),
    load: async () => {
      const raw = await fetcher(cfg.redeUrl, cfg.requestTimeoutMs)
      const network = normalizeNetwork(raw)
      if (!network.lines.length || !network.stops.length) throw new Error('Rede vazia')
      return network
    }
  })

  const liveCache = createSnapshotCache<LiveFeed>({
    ttlMs: cfg.liveTtlMs,
    retryMs: cfg.staleRetryMs,
    now,
    empty: { vehicles: [], generatedAt: 0 },
    load: async () => {
      const raw = (await fetcher(cfg.veiculosUrl, cfg.requestTimeoutMs)) as { data?: unknown; geradoEm?: unknown }
      if (!Array.isArray(raw?.data)) throw new Error('Feed de veículos inválido')
      return {
        vehicles: normalizeVehicles(raw),
        generatedAt: parseFeedTime(raw.geradoEm) ?? now()
      }
    }
  })

  function withCounts(lines: Line[], vehicles: Vehicle[]): Line[] {
    const counts = new Map<string, number>()
    for (const vehicle of vehicles) {
      if (!vehicle.linhaId) continue
      counts.set(vehicle.linhaId, (counts.get(vehicle.linhaId) ?? 0) + 1)
    }
    return lines.map((line) => ({ ...line, veiculosAtivos: counts.get(line.id) ?? 0 }))
  }

  async function getLines(query = ''): Promise<Line[]> {
    const [network, live] = await Promise.all([networkCache.get(), liveCache.get()])
    const q = fold(query)
    return withCounts(network.data.lines, live.data.vehicles)
      .filter((line) => !q || line.searchKey.includes(q))
      .sort(
        (a, b) =>
          (b.veiculosAtivos ?? 0) - (a.veiculosAtivos ?? 0) ||
          a.numero.localeCompare(b.numero, 'pt-BR', { numeric: true })
      )
  }

  async function findLine(reference: string): Promise<Line | null> {
    const network = await networkCache.get()
    const target = fold(reference)
    return (
      network.data.lineById.get(reference) ??
      network.data.lines.find((line) => fold(line.numero) === target) ??
      network.data.lines.find((line) => line.searchKey === target) ??
      null
    )
  }

  async function getRoute(reference: string): Promise<RouteResult | null> {
    const line = await findLine(reference)
    if (!line) return null
    const network = await networkCache.get()

    const directions: RouteDirection[] = network.data.trajetos
      .filter((trajeto) => trajeto.lineId === line.id)
      .map((trajeto) => ({
        id: trajeto.id,
        sentido: trajeto.sentido,
        headsign: trajeto.headsign,
        agency: trajeto.agency,
        cidade: trajeto.cidade,
        km: trajeto.km,
        min: trajeto.min,
        path: decodePolyline(trajeto.poly ?? ''),
        stops: trajeto.stopIds
          .map((id) => network.data.stopById.get(id))
          .filter((stop): stop is Stop => Boolean(stop))
          .filter((stop): stop is Stop & { lat: number; lng: number } =>
            Number.isFinite(stop.lat) && Number.isFinite(stop.lng)
          )
          .map((stop) => ({ id: stop.id, nome: stop.nome, lat: stop.lat, lng: stop.lng }))
      }))
      .filter((direction) => direction.path.length > 1)

    return { line, directions }
  }

  async function getVehicles({ line = '', q = '' }: VehiclesQuery = {}): Promise<Vehicle[]> {
    const live = await liveCache.get()
    const lineFilter = fold(line)
    const query = fold(q)

    return live.data.vehicles
      .filter((vehicle) => {
        if (lineFilter) {
          const matchesLine =
            fold(vehicle.linhaId ?? '') === lineFilter ||
            fold(vehicle.linhaNumero) === lineFilter ||
            fold(vehicle.linhaNome ?? '') === lineFilter
          if (!matchesLine) return false
        }
        if (query) {
          const haystack = fold(
            `${vehicle.linhaNumero} ${vehicle.linhaNome ?? ''} ${vehicle.prefixo} ${vehicle.empresa ?? ''} ${vehicle.destino ?? ''}`
          )
          if (!haystack.includes(query)) return false
        }
        return true
      })
      .slice(0, cfg.maxVehicles)
  }

  async function getStops({ q = '', lat = null, lng = null, radius = 800 }: StopsQuery = {}): Promise<Stop[]> {
    const network = await networkCache.get()
    const query = fold(q)
    let stops = network.data.stops.filter((stop) => !query || stop.searchKey.includes(query) || stop.id === q)

    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      const centerLat = Number(lat)
      const centerLng = Number(lng)
      const maxDistance = Math.max(100, Math.min(5_000, Number(radius) || 800))
      stops = stops
        .filter((stop) => Number.isFinite(stop.lat) && Number.isFinite(stop.lng))
        .map((stop) => ({
          ...stop,
          distancia: Math.round(distanceMeters(centerLat, centerLng, stop.lat as number, stop.lng as number))
        }))
        .filter((stop) => (stop.distancia ?? Infinity) <= maxDistance)
        .sort((a, b) => (a.distancia ?? 0) - (b.distancia ?? 0))
    }

    return stops.slice(0, cfg.maxStops)
  }

  async function getArrivals(stopId: string, limit = 6): Promise<Arrival[]> {
    const [network, live] = await Promise.all([networkCache.get(), liveCache.get()])
    if (!network.data.stopById.has(stopId)) return []
    return arrivalsAtStop(
      {
        vehicles: live.data.vehicles,
        trajetos: network.data.trajetos,
        stopsById: network.data.stopById,
        geradoEm: live.data.generatedAt,
        stale: live.stale
      },
      stopId,
      now(),
      limit
    )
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
    const network = await networkCache.get()

    for (const stopId of stops.slice(0, 20)) {
      const arrivals = await getArrivals(stopId, 8)
      for (const arrival of arrivals) {
        if (arrival.etaMs > limitMs) continue
        if (lineFilter.length && !lineFilter.includes(fold(arrival.linhaNumero))) continue
        alerts.push({
          tipo: 'chegando',
          ponto: stopId,
          stopNome: network.data.stopById.get(stopId)?.nome ?? '',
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
    const [network, live] = await Promise.all([networkCache.get(), liveCache.get()])
    return {
      online: live.data.vehicles.length > 0 && !live.stale,
      stale: live.stale,
      geradoEm: live.data.generatedAt ? new Date(live.data.generatedAt).toISOString() : null,
      veiculos: live.data.vehicles.length,
      linhas: network.data.lines.length,
      pontos: network.data.stops.length,
      trajetos: network.data.trajetos.length,
      fonte: cfg.source,
      cidade: cfg.city,
      versao: cfg.version,
      ultimoErro: live.error ?? network.error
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
    getArrivals,
    getAlerts,
    getStatus,
    getDonation,
    getVersion
  }
}

export type BusService = ReturnType<typeof createService>
