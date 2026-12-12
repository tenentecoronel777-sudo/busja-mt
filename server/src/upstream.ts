import { createSnapshotCache } from './cache.js'
import { config } from './config.js'

const DEFAULT_TIMEOUT = 12_000

/** Busca JSON com timeout e User-Agent identificável. */
export async function fetchJson(url: string, timeoutMs = DEFAULT_TIMEOUT): Promise<unknown> {
  const response = await fetch(url, {
    headers: {
      Accept: 'application/json',
      'User-Agent': 'BusJa/1.3 (+https://busja-mt.onrender.com)'
    },
    signal: AbortSignal.timeout(timeoutMs)
  })
  if (!response.ok) throw new Error(`HTTP ${response.status} em ${url}`)
  return response.json()
}

export interface UpstreamRoute {
  id: string
  short: string
  long: string
  color: string | null
  textColor: string | null
  type: number | null
}

export interface UpstreamStop {
  id: string
  name: string
  code: string | null
  lat: number
  lon: number
  routes?: UpstreamRoute[]
}

export interface UpstreamPattern {
  id: number
  dir: number
  headsign: string
  trips: number
  stops: UpstreamStop[]
  shape: Array<[number, number]>
}

export interface UpstreamDirection {
  dir: number
  patterns: UpstreamPattern[]
}

export interface UpstreamRouteDetail extends UpstreamRoute {
  empresa: { id: string; nome: string; cor: string | null; logo: string | null } | null
  directions: UpstreamDirection[]
}

export interface UpstreamVehicle {
  id: string
  label: string
  lat: number
  lon: number
  bearing: number | null
  speed: number | null
  tripId: string | null
  routeId: string | null
  dir: number | null
  ts: number | null
  headsign: string | null
  patternId: number | null
  nextStop: string | null
  delay: number | null
  age: number | null
  empresa: { id: string; nome: string; cor: string | null; logo: string | null } | null
  route: UpstreamRoute | null
}

export interface UpstreamVehiclesFeed {
  updatedAt: string | null
  error: string | null
  vehicles: UpstreamVehicle[]
}

export interface UpstreamArrivalItem {
  secs: number
  sched: number
  realtime: boolean
  vehicle: string | null
  tripId: string
  time: string
  minutes: number
}

export interface UpstreamArrivalGroup {
  route: UpstreamRoute
  headsign: string
  patternId: number
  next: UpstreamArrivalItem[]
}

export interface UpstreamArrivals {
  stop: { id: string; name: string; code: string | null; lat: number; lon: number }
  now: string
  realtimeOk: boolean
  arrivals: UpstreamArrivalGroup[]
}

export interface UpstreamStatus {
  gtfs: { loadedAt: string | null; routes: number; stops: number; trips: number } | null
  gtfsError: string | null
  realtime: { vehicles: number; updatedAt: string | null; error: string | null }
}

const asRecord = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' ? (value as Record<string, unknown>) : {}

const asString = (value: unknown, fallback = ''): string =>
  value === null || value === undefined ? fallback : String(value)

const asNumber = (value: unknown): number | null => {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

export function normalizeRoute(value: unknown): UpstreamRoute | null {
  const item = asRecord(value)
  const id = asString(item.id)
  if (!id) return null
  return {
    id,
    short: asString(item.short),
    long: asString(item.long),
    color: item.color ? asString(item.color) : null,
    textColor: item.textColor ? asString(item.textColor) : null,
    type: asNumber(item.type)
  }
}

function normalizeStop(value: unknown): UpstreamStop | null {
  const item = asRecord(value)
  const id = asString(item.id)
  const lat = asNumber(item.lat)
  const lon = asNumber(item.lon)
  if (!id || lat === null || lon === null) return null
  return {
    id,
    name: asString(item.name),
    code: item.code ? asString(item.code) : null,
    lat,
    lon,
    routes: Array.isArray(item.routes)
      ? item.routes.map(normalizeRoute).filter((route): route is UpstreamRoute => Boolean(route))
      : undefined
  }
}

function normalizeRouteDetail(value: unknown): UpstreamRouteDetail | null {
  const base = normalizeRoute(value)
  if (!base) return null
  const item = asRecord(value)
  const empresa = asRecord(item.empresa)
  const directions = Array.isArray(item.directions)
    ? item.directions.flatMap((entry) => {
        const direction = asRecord(entry)
        const patterns = Array.isArray(direction.patterns)
          ? direction.patterns.flatMap((rawPattern) => {
              const pattern = asRecord(rawPattern)
              const id = asNumber(pattern.id)
              if (id === null) return []
              const stops = Array.isArray(pattern.stops)
                ? pattern.stops
                    .map(normalizeStop)
                    .filter((stop): stop is UpstreamStop => Boolean(stop))
                : []
              const shape = Array.isArray(pattern.shape)
                ? pattern.shape.flatMap((point) => {
                    if (!Array.isArray(point) || point.length < 2) return []
                    const lat = asNumber(point[0])
                    const lon = asNumber(point[1])
                    return lat === null || lon === null ? [] : [[lat, lon] as [number, number]]
                  })
                : []
              return [{
                id,
                dir: asNumber(direction.dir) ?? 0,
                headsign: asString(pattern.headsign),
                trips: asNumber(pattern.trips) ?? 0,
                stops,
                shape
              }]
            })
          : []
        return [{ dir: asNumber(direction.dir) ?? 0, patterns }]
      })
    : []
  return {
    ...base,
    empresa: empresa.id
      ? {
          id: asString(empresa.id),
          nome: asString(empresa.nome),
          cor: empresa.cor ? asString(empresa.cor) : null,
          logo: empresa.logo ? asString(empresa.logo) : null
        }
      : null,
    directions
  }
}

function normalizeVehicle(value: unknown): UpstreamVehicle | null {
  const item = asRecord(value)
  const id = asString(item.id)
  const lat = asNumber(item.lat)
  const lon = asNumber(item.lon)
  if (!id || lat === null || lon === null) return null
  const empresa = asRecord(item.empresa)
  return {
    id,
    label: asString(item.label),
    lat,
    lon,
    bearing: asNumber(item.bearing),
    speed: asNumber(item.speed),
    tripId: item.tripId ? asString(item.tripId) : null,
    routeId: item.routeId ? asString(item.routeId) : null,
    dir: asNumber(item.dir),
    ts: asNumber(item.ts),
    headsign: item.headsign ? asString(item.headsign) : null,
    patternId: asNumber(item.patternId),
    nextStop: item.nextStop ? asString(item.nextStop) : null,
    delay: asNumber(item.delay),
    age: asNumber(item.age),
    empresa: empresa.id
      ? {
          id: asString(empresa.id),
          nome: asString(empresa.nome),
          cor: empresa.cor ? asString(empresa.cor) : null,
          logo: empresa.logo ? asString(empresa.logo) : null
        }
      : null,
    route: normalizeRoute(item.route)
  }
}

function normalizeArrivals(value: unknown): UpstreamArrivals | null {
  const item = asRecord(value)
  const stop = asRecord(item.stop)
  const stopId = asString(stop.id)
  if (!stopId) return null
  const arrivals = Array.isArray(item.arrivals)
    ? item.arrivals.flatMap((entry) => {
        const group = asRecord(entry)
        const route = normalizeRoute(group.route)
        if (!route) return []
        const next = Array.isArray(group.next)
          ? group.next.flatMap((raw) => {
              const arrival = asRecord(raw)
              const secs = asNumber(arrival.secs)
              if (secs === null) return []
              return [{
                secs,
                sched: asNumber(arrival.sched) ?? secs,
                realtime: arrival.realtime === true,
                vehicle: arrival.vehicle ? asString(arrival.vehicle) : null,
                tripId: asString(arrival.tripId),
                time: asString(arrival.time),
                minutes: asNumber(arrival.minutes) ?? 0
              }]
            })
          : []
        return [{
          route,
          headsign: asString(group.headsign),
          patternId: asNumber(group.patternId) ?? 0,
          next
        }]
      })
    : []
  return {
    stop: {
      id: stopId,
      name: asString(stop.name),
      code: stop.code ? asString(stop.code) : null,
      lat: asNumber(stop.lat) ?? 0,
      lon: asNumber(stop.lon) ?? 0
    },
    now: asString(item.now),
    realtimeOk: item.realtimeOk === true,
    arrivals
  }
}

function normalizeStatus(value: unknown): UpstreamStatus {
  const item = asRecord(value)
  const gtfs = asRecord(item.gtfs)
  const realtime = asRecord(item.realtime)
  const gtfsCount = asNumber(gtfs.routes)
  return {
    gtfs:
      gtfsCount === null
        ? null
        : {
            loadedAt: gtfs.loadedAt ? asString(gtfs.loadedAt) : null,
            routes: gtfsCount,
            stops: asNumber(gtfs.stops) ?? 0,
            trips: asNumber(gtfs.trips) ?? 0
          },
    gtfsError: item.gtfsError ? asString(item.gtfsError) : null,
    realtime: {
      vehicles: asNumber(realtime.vehicles) ?? 0,
      updatedAt: realtime.updatedAt ? asString(realtime.updatedAt) : null,
      error: realtime.error ? asString(realtime.error) : null
    }
  }
}

export interface UpstreamOptions {
  fetchJson?: typeof fetchJson
  cfg?: typeof config
  now?: () => number
}

export function createUpstream(options: UpstreamOptions = {}) {
  const cfg = options.cfg ?? config
  const fetcher = options.fetchJson ?? fetchJson
  const now = options.now ?? Date.now
  const base = cfg.upstreamUrl.replace(/\/+$/, '')

  const routeList = createSnapshotCache<UpstreamRoute[]>({
    ttlMs: cfg.networkTtlMs,
    retryMs: cfg.staleRetryMs,
    now,
    empty: [],
    load: async () => {
      const raw = await fetcher(`${base}/routes`, cfg.requestTimeoutMs)
      if (!Array.isArray(raw)) throw new Error('Lista de linhas inválida')
      const routes = raw.map(normalizeRoute).filter((route): route is UpstreamRoute => Boolean(route))
      if (!routes.length) throw new Error('Lista de linhas vazia')
      return routes
    }
  })

  const routeDetails = new Map<string, ReturnType<typeof createSnapshotCache<UpstreamRouteDetail>>>()
  const stopDetails = new Map<string, ReturnType<typeof createSnapshotCache<UpstreamStop>>>()
  const stopLists = new Map<string, ReturnType<typeof createSnapshotCache<UpstreamStop[]>>>()
  const arrivalsCaches = new Map<string, ReturnType<typeof createSnapshotCache<UpstreamArrivals>>>()

  const remember = <K, V>(map: Map<K, V>, key: K, value: V, max = 300) => {
    if (map.size >= max) {
      const oldest = map.keys().next().value
      if (oldest !== undefined) map.delete(oldest)
    }
    map.set(key, value)
  }

  const routeDetail = (id: string) => {
    let cache = routeDetails.get(id)
    if (!cache) {
      cache = createSnapshotCache<UpstreamRouteDetail>({
        ttlMs: cfg.networkTtlMs,
        retryMs: cfg.staleRetryMs,
        now,
        empty: { id, short: '', long: '', color: null, textColor: null, type: null, empresa: null, directions: [] },
        load: async () => {
          const raw = await fetcher(`${base}/routes/${encodeURIComponent(id)}`, cfg.requestTimeoutMs)
          const detail = normalizeRouteDetail(raw)
          if (!detail || !detail.directions.length) throw new Error(`Linha ${id} sem itinerário`)
          return detail
        }
      })
      remember(routeDetails, id, cache)
    }
    return cache.get()
  }

  const stopList = (key: string, path: string) => {
    let cache = stopLists.get(key)
    if (!cache) {
      cache = createSnapshotCache<UpstreamStop[]>({
        ttlMs: cfg.stopsTtlMs,
        retryMs: cfg.staleRetryMs,
        now,
        empty: [],
        load: async () => {
          const raw = await fetcher(`${base}/${path}`, cfg.requestTimeoutMs)
          if (!Array.isArray(raw)) throw new Error('Lista de pontos inválida')
          return raw.map(normalizeStop).filter((stop): stop is UpstreamStop => Boolean(stop))
        }
      })
      remember(stopLists, key, cache)
    }
    return cache.get()
  }

  const stopDetail = (id: string) => {
    let cache = stopDetails.get(id)
    if (!cache) {
      cache = createSnapshotCache<UpstreamStop>({
        ttlMs: cfg.stopsTtlMs,
        retryMs: cfg.staleRetryMs,
        now,
        empty: { id, name: '', code: null, lat: 0, lon: 0 },
        load: async () => {
          const raw = await fetcher(`${base}/stops/${encodeURIComponent(id)}`, cfg.requestTimeoutMs)
          const stop = normalizeStop(raw)
          if (!stop) throw new Error(`Ponto ${id} inválido`)
          return stop
        }
      })
      remember(stopDetails, id, cache)
    }
    return cache.get()
  }

  const arrivals = (stopId: string) => {
    let cache = arrivalsCaches.get(stopId)
    if (!cache) {
      cache = createSnapshotCache<UpstreamArrivals>({
        ttlMs: cfg.arrivalsTtlMs,
        retryMs: cfg.staleRetryMs,
        now,
        empty: {
          stop: { id: stopId, name: '', code: null, lat: 0, lon: 0 },
          now: '',
          realtimeOk: false,
          arrivals: []
        },
        load: async () => {
          const raw = await fetcher(
            `${base}/stops/${encodeURIComponent(stopId)}/arrivals`,
            cfg.requestTimeoutMs
          )
          const feed = normalizeArrivals(raw)
          if (!feed) throw new Error(`Chegadas do ponto ${stopId} inválidas`)
          return feed
        }
      })
      remember(arrivalsCaches, stopId, cache)
    }
    return cache.get()
  }

  const vehicles = createSnapshotCache<UpstreamVehiclesFeed>({
    ttlMs: cfg.liveTtlMs,
    retryMs: cfg.staleRetryMs,
    now,
    empty: { updatedAt: null, error: null, vehicles: [] },
    load: async () => {
      const raw = await fetcher(`${base}/vehicles`, cfg.requestTimeoutMs)
      const item = asRecord(raw)
      if (!Array.isArray(item.vehicles)) throw new Error('Feed de veículos inválido')
      return {
        updatedAt: item.updatedAt ? asString(item.updatedAt) : null,
        error: item.error ? asString(item.error) : null,
        vehicles: item.vehicles
          .map(normalizeVehicle)
          .filter((vehicle): vehicle is UpstreamVehicle => Boolean(vehicle))
      }
    }
  })

  const status = createSnapshotCache<UpstreamStatus>({
    ttlMs: cfg.liveTtlMs,
    retryMs: cfg.staleRetryMs,
    now,
    empty: {
      gtfs: null,
      gtfsError: null,
      realtime: { vehicles: 0, updatedAt: null, error: null }
    },
    load: async () => normalizeStatus(await fetcher(`${base}/status`, cfg.requestTimeoutMs))
  })

  return {
    routes: () => routeList.get(),
    route: (id: string) => routeDetail(id),
    stopsSearch: (query: string) => stopList(`q:${query}`, `stops/search?q=${encodeURIComponent(query)}`),
    stopsNear: (lat: number, lng: number, radius: number) =>
      stopList(
        `near:${lat.toFixed(5)}:${lng.toFixed(5)}:${Math.round(radius)}`,
        `stops/near?lat=${lat}&lon=${lng}&radius=${Math.round(radius)}`
      ),
    stop: (id: string) => stopDetail(id),
    arrivals: (id: string) => arrivals(id),
    vehicles: () => vehicles.get(),
    status: () => status.get()
  }
}

export type Upstream = ReturnType<typeof createUpstream>
