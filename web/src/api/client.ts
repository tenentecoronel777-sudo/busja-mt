import type {
  Arrival,
  Board,
  DonationInfo,
  Line,
  RouteResult,
  Status,
  Stop,
  StopsQuery,
  Vehicle,
  VersionInfo
} from '../domain/types'

const API_BASE = '/api/v1'
const CACHE_PREFIX = 'busja.api.'

export class ApiError extends Error {
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

interface CacheEntry<T> {
  at: number
  value: T
}

export interface CacheFallback {
  path: string
  savedAt: number
}

const fallbackListeners = new Set<(event: CacheFallback) => void>()

/** Avisa quando uma resposta veio do cache local por falta de rede. */
export function onCacheFallback(listener: (event: CacheFallback) => void): () => void {
  fallbackListeners.add(listener)
  return () => fallbackListeners.delete(listener)
}

function notifyFallback(event: CacheFallback): void {
  for (const listener of fallbackListeners) listener(event)
}

function remember<T>(path: string, value: T): void {
  try {
    window.localStorage.setItem(CACHE_PREFIX + path, JSON.stringify({ at: Date.now(), value }))
    const keys = Object.keys(window.localStorage).filter((key) => key.startsWith(CACHE_PREFIX))
    for (const key of keys.slice(0, Math.max(0, keys.length - 40))) {
      window.localStorage.removeItem(key)
    }
  } catch {
    // Sem espaço ou modo privado: o cache é opcional.
  }
}

function recall<T>(path: string): CacheEntry<T> | null {
  try {
    const raw = window.localStorage.getItem(CACHE_PREFIX + path)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<CacheEntry<T>>
    if (typeof parsed.at !== 'number' || parsed.value === undefined) return null
    return { at: parsed.at, value: parsed.value }
  } catch {
    return null
  }
}

function isAbort(error: unknown, signal?: AbortSignal): boolean {
  return Boolean(signal?.aborted) || (error instanceof DOMException && error.name === 'AbortError')
}

async function getJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  try {
    const response = await fetch(`${API_BASE}${path}`, {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal
    })
    if (!response.ok) {
      let message = `Falha na requisição (${response.status})`
      try {
        const body = (await response.json()) as { error?: string }
        if (body.error) message = body.error
      } catch {
        // Mantém a mensagem padrão.
      }
      throw new ApiError(message, response.status)
    }
    const value = (await response.json()) as T
    remember(path, value)
    return value
  } catch (error) {
    if (isAbort(error, signal)) throw error
    if (error instanceof ApiError) throw error
    const cached = recall<T>(path)
    if (!cached) throw error
    notifyFallback({ path, savedAt: cached.at })
    return cached.value
  }
}

const id = (value: string): string => encodeURIComponent(value)

export const busApi = {
  version: (signal?: AbortSignal) => getJson<VersionInfo>('/version', signal),

  status: (signal?: AbortSignal) => getJson<Status>('/status', signal),

  lines: (query = '', signal?: AbortSignal) =>
    getJson<Line[]>(`/lines?q=${encodeURIComponent(query)}`, signal),

  line: (lineId: string, signal?: AbortSignal) => getJson<Line>(`/lines/${id(lineId)}`, signal),

  route: (lineId: string, signal?: AbortSignal) =>
    getJson<RouteResult>(`/lines/${id(lineId)}/route`, signal),

  vehicles: (line = '', signal?: AbortSignal) =>
    getJson<Vehicle[]>(`/vehicles${line ? `?line=${encodeURIComponent(line)}` : ''}`, signal),

  lineVehicles: (lineId: string, signal?: AbortSignal) =>
    getJson<Vehicle[]>(`/lines/${id(lineId)}/vehicles`, signal),

  stops: (params: StopsQuery = {}, signal?: AbortSignal) => {
    const search = new URLSearchParams()
    if (params.q) search.set('q', params.q)
    if (Number.isFinite(params.lat) && Number.isFinite(params.lng)) {
      search.set('lat', String(params.lat))
      search.set('lng', String(params.lng))
    }
    if (params.radius) search.set('radius', String(params.radius))
    const suffix = search.toString()
    return getJson<Stop[]>(`/stops${suffix ? `?${suffix}` : ''}`, signal)
  },

  stop: (stopId: string, signal?: AbortSignal) => getJson<Stop | null>(`/stops/${id(stopId)}`, signal),

  arrivals: (stopId: string, limit = 10, signal?: AbortSignal) =>
    getJson<Arrival[]>(`/stops/${id(stopId)}/arrivals?limit=${limit}`, signal),

  board: (stopId: string, signal?: AbortSignal) => getJson<Board>(`/stops/${id(stopId)}/board`, signal),

  donation: (signal?: AbortSignal) => getJson<DonationInfo>('/donation', signal)
}
