import type {
  Arrival,
  Board,
  DonationInfo,
  Line,
  RouteResult,
  Status,
  Stop,
  Vehicle,
  VersionInfo
} from './types'

async function get<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(path, {
    headers: { Accept: 'application/json' },
    cache: 'no-store',
    signal
  })
  if (!response.ok) {
    let detail = ''
    try {
      const body = (await response.json()) as { error?: string }
      detail = body.error ?? ''
    } catch {
      detail = ''
    }
    throw new Error(detail || `Falha na requisição (${response.status})`)
  }
  return response.json() as Promise<T>
}

export interface StopsParams {
  q?: string
  lat?: number | null
  lng?: number | null
  radius?: number
}

export const api = {
  lines: (query = '', signal?: AbortSignal) =>
    get<Line[]>(`/api/v1/lines?q=${encodeURIComponent(query)}`, signal),
  route: (lineId: string, signal?: AbortSignal) =>
    get<RouteResult>(`/api/v1/lines/${encodeURIComponent(lineId)}/route`, signal),
  vehicles: (line = '', signal?: AbortSignal) =>
    get<Vehicle[]>(`/api/v1/vehicles${line ? `?line=${encodeURIComponent(line)}` : ''}`, signal),
  lineVehicles: (lineId: string, signal?: AbortSignal) =>
    get<Vehicle[]>(
      `/api/v1/lines/${encodeURIComponent(lineId)}/vehicles`,
      signal
    ),
  stop: (stopId: string, signal?: AbortSignal) =>
    get<Stop | null>(`/api/v1/stops/${encodeURIComponent(stopId)}`, signal),
  stops: (params: StopsParams = {}, signal?: AbortSignal) => {
    const search = new URLSearchParams()
    if (params.q) search.set('q', params.q)
    if (Number.isFinite(params.lat) && Number.isFinite(params.lng)) {
      search.set('lat', String(params.lat))
      search.set('lng', String(params.lng))
    }
    if (params.radius) search.set('radius', String(params.radius))
    const suffix = search.toString()
    return get<Stop[]>(`/api/v1/stops${suffix ? `?${suffix}` : ''}`, signal)
  },
  arrivals: (stopId: string, limit = 8, signal?: AbortSignal) =>
    get<Arrival[]>(
      `/api/v1/stops/${encodeURIComponent(stopId)}/arrivals?limit=${limit}`,
      signal
    ),
  board: (stopId: string, signal?: AbortSignal) =>
    get<Board>(`/api/v1/stops/${encodeURIComponent(stopId)}/board`, signal),
  status: (signal?: AbortSignal) => get<Status>('/api/v1/status', signal),
  donation: (signal?: AbortSignal) => get<DonationInfo>('/api/v1/donation', signal),
  version: (signal?: AbortSignal) => get<VersionInfo>('/api/v1/version', signal)
}
