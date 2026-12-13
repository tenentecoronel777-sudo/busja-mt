import { config as defaultConfig, type AppConfig } from '../config.js'
import { fetchJson as defaultFetchJson, type FetchJson } from './http.js'
import {
  normalizeArrivals,
  normalizeRouteDetail,
  normalizeStatus,
  normalizeStop,
  normalizeVehiclesFeed,
  normalizeRoute,
  type UpstreamArrivals,
  type UpstreamRoute,
  type UpstreamRouteDetail,
  type UpstreamStatus,
  type UpstreamStop,
  type UpstreamVehiclesFeed
} from './normalize.js'
import { SnapshotCache, SnapshotRegistry, type Snapshot } from './snapshot.js'

export interface UpstreamOptions {
  cfg?: AppConfig
  fetchJson?: FetchJson
  now?: () => number
}

export interface UpstreamClient {
  routes: () => Promise<Snapshot<UpstreamRoute[]>>
  route: (id: string) => Promise<Snapshot<UpstreamRouteDetail>>
  stopsSearch: (query: string) => Promise<Snapshot<UpstreamStop[]>>
  stopsNear: (lat: number, lng: number, radius: number) => Promise<Snapshot<UpstreamStop[]>>
  stop: (id: string) => Promise<Snapshot<UpstreamStop>>
  arrivals: (stopId: string) => Promise<Snapshot<UpstreamArrivals>>
  vehicles: () => Promise<Snapshot<UpstreamVehiclesFeed>>
  status: () => Promise<Snapshot<UpstreamStatus>>
}

function errorMessage(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause)
}

export function createUpstream(options: UpstreamOptions = {}): UpstreamClient {
  const cfg = options.cfg ?? defaultConfig
  const fetcher = options.fetchJson ?? defaultFetchJson
  const now = options.now ?? Date.now
  const base = cfg.upstreamUrl.replace(/\/+$/, '')

  const common = { retryMs: cfg.retryMs, now } as const

  async function getJson(path: string): Promise<unknown> {
    return fetcher(`${base}/${path}`, cfg.requestTimeoutMs)
  }

  const routes = new SnapshotCache<UpstreamRoute[]>({
    ...common,
    ttlMs: cfg.ttl.networkMs,
    empty: [],
    load: async () => {
      const raw = await getJson('routes')
      if (!Array.isArray(raw)) throw new Error('Lista de linhas inválida')
      const parsed = raw
        .map(normalizeRoute)
        .filter((route): route is UpstreamRoute => route !== null)
      if (!parsed.length) throw new Error('Lista de linhas vazia')
      return parsed
    }
  })

  const routeDetails = new SnapshotRegistry<string, UpstreamRouteDetail>(
    (id) =>
      new SnapshotCache<UpstreamRouteDetail>({
        ...common,
        ttlMs: cfg.ttl.networkMs,
        empty: {
          id,
          short: '',
          long: '',
          color: null,
          textColor: null,
          type: null,
          empresa: null,
          directions: []
        },
        load: async () => {
          const detail = normalizeRouteDetail(await getJson(`routes/${encodeURIComponent(id)}`))
          if (!detail || !detail.directions.length) throw new Error(`Linha ${id} sem itinerário`)
          return detail
        }
      })
  )

  const stopLists = new SnapshotRegistry<string, UpstreamStop[]>((key) => {
    const [kind, ...rest] = key.split(':')
    const suffix = rest.join(':')
    return new SnapshotCache<UpstreamStop[]>({
      ...common,
      ttlMs: cfg.ttl.stopsMs,
      empty: [],
      load: async () => {
        const path =
          kind === 'near'
            ? `stops/near?${suffix}`
            : `stops/search?q=${encodeURIComponent(suffix)}`
        const raw = await getJson(path)
        if (!Array.isArray(raw)) throw new Error('Lista de pontos inválida')
        return raw.map(normalizeStop).filter((stop): stop is UpstreamStop => stop !== null)
      }
    })
  })

  const stopDetails = new SnapshotRegistry<string, UpstreamStop>(
    (id) =>
      new SnapshotCache<UpstreamStop>({
        ...common,
        ttlMs: cfg.ttl.stopsMs,
        empty: { id, name: '', code: null, lat: 0, lon: 0 },
        load: async () => {
          const stop = normalizeStop(await getJson(`stops/${encodeURIComponent(id)}`))
          if (!stop) throw new Error(`Ponto ${id} inválido`)
          return stop
        }
      })
  )

  const arrivals = new SnapshotRegistry<string, UpstreamArrivals>(
    (stopId) =>
      new SnapshotCache<UpstreamArrivals>({
        ...common,
        ttlMs: cfg.ttl.arrivalsMs,
        empty: {
          stop: { id: stopId, name: '', code: null, lat: 0, lon: 0 },
          now: '',
          realtimeOk: false,
          arrivals: []
        },
        load: async () => {
          const feed = normalizeArrivals(
            await getJson(`stops/${encodeURIComponent(stopId)}/arrivals`)
          )
          if (!feed) throw new Error(`Chegadas do ponto ${stopId} inválidas`)
          return feed
        }
      })
  )

  const vehicles = new SnapshotCache<UpstreamVehiclesFeed>({
    ...common,
    ttlMs: cfg.ttl.liveMs,
    empty: { updatedAt: null, error: null, vehicles: [] },
    load: async () => {
      const feed = normalizeVehiclesFeed(await getJson('vehicles'))
      if (!feed) throw new Error('Feed de veículos inválido')
      return feed
    }
  })

  const status = new SnapshotCache<UpstreamStatus>({
    ...common,
    ttlMs: cfg.ttl.liveMs,
    empty: { gtfs: null, gtfsError: null, realtime: { vehicles: 0, updatedAt: null, error: null } },
    load: async () => {
      try {
        return normalizeStatus(await getJson('status'))
      } catch (cause) {
        throw new Error(`Status da fonte indisponível: ${errorMessage(cause)}`)
      }
    }
  })

  return {
    routes: () => routes.get(),
    route: (id) => routeDetails.get(id).get(),
    stopsSearch: (query) => stopLists.get(`search:${query}`).get(),
    stopsNear: (lat, lng, radius) =>
      stopLists
        .get(`near:lat=${lat}&lon=${lng}&radius=${Math.round(radius)}`)
        .get(),
    stop: (id) => stopDetails.get(id).get(),
    arrivals: (stopId) => arrivals.get(stopId).get(),
    vehicles: () => vehicles.get(),
    status: () => status.get()
  }
}
