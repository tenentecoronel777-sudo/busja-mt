/**
 * Índice geométrico dos itinerários.
 *
 * O GPS nem sempre informa a linha. Cada shape vira uma trilha com distância
 * acumulada e os segmentos entram numa grade espacial. Assim o veículo sem
 * `routeId` é casado com o trajeto mais próximo (distância + alinhamento) e
 * ganha linha, sentido, progresso e próxima parada.
 */
import { config as defaultConfig, type AppConfig } from '../config.js'
import { haversineMeters } from '../domain/geo.js'
import type { UpstreamClient } from '../upstream/client.js'
import type { UpstreamPattern, UpstreamRoute } from '../upstream/normalize.js'

const CELL_DEG = 0.004 // ~440 m
const MATCH_RADIUS_M = 160
const HINT_RADIUS_M = 320
const STOP_SNAP_M = 120
const RETRY_AFTER_MS = 60_000

export interface ShapeStop {
  id: string
  nome: string
  dist: number
}

export interface ShapePattern {
  routeId: string
  short: string
  long: string
  patternId: number
  dir: number
  headsign: string
  length: number
  stops: ShapeStop[]
}

export interface ShapeMatch {
  pattern: ShapePattern
  /** Distância percorrida na trilha, em metros. */
  progress: number
  /** Distância entre o veículo e a trilha, em metros. */
  distance: number
}

export interface ShapeHints {
  routeId?: string | null
  patternId?: number | null
  dir?: number | null
}

export interface ShapeIndex {
  match: (
    lat: number,
    lng: number,
    bearing: number | null,
    hints?: ShapeHints
  ) => ShapeMatch | null
  nextStop: (pattern: ShapePattern, progress: number) => ShapeStop | null
  ready: () => boolean
}

interface TrackPoint {
  lat: number
  lng: number
  dist: number
}

interface Track extends ShapePattern {
  points: TrackPoint[]
}

interface Segment {
  track: number
  index: number
  aLat: number
  aLng: number
  bLat: number
  bLng: number
  startDist: number
  bearing: number
}

interface Projection {
  distance: number
  t: number
}

/** Projeção equirretangular local: suficiente para escalas urbanas. */
function projectOnSegment(
  lat: number,
  lng: number,
  aLat: number,
  aLng: number,
  bLat: number,
  bLng: number
): Projection {
  const metersPerDegLat = 111_320
  const cosLat = Math.cos((lat * Math.PI) / 180)
  const ax = (aLng - lng) * metersPerDegLat * cosLat
  const ay = (aLat - lat) * metersPerDegLat
  const bx = (bLng - lng) * metersPerDegLat * cosLat
  const by = (bLat - lat) * metersPerDegLat
  const dx = bx - ax
  const dy = by - ay
  const lengthSq = dx * dx + dy * dy
  const t = lengthSq === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / lengthSq))
  const x = ax + t * dx
  const y = ay + t * dy
  return { distance: Math.hypot(x, y), t }
}

function bearingDegrees(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const rad = Math.PI / 180
  const dLng = (lng2 - lng1) * rad
  const y = Math.sin(dLng) * Math.cos(lat2 * rad)
  const x =
    Math.cos(lat1 * rad) * Math.sin(lat2 * rad) -
    Math.sin(lat1 * rad) * Math.cos(lat2 * rad) * Math.cos(dLng)
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360
}

function bearingGap(a: number, b: number): number {
  return Math.abs(((a - b + 540) % 360) - 180)
}

function buildTrack(route: UpstreamRoute, pattern: UpstreamPattern): Track | null {
  const points: TrackPoint[] = []
  let total = 0
  for (const [lat, lng] of pattern.shape) {
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue
    const previous = points[points.length - 1]
    if (previous) total += haversineMeters(previous.lat, previous.lng, lat, lng)
    points.push({ lat, lng, dist: total })
  }
  if (points.length < 2 || total < 50) return null

  const stops: ShapeStop[] = []
  for (const stop of pattern.stops) {
    if (!Number.isFinite(stop.lat) || !Number.isFinite(stop.lon)) continue
    let bestDistance = Infinity
    let bestDist = 0
    for (let index = 1; index < points.length; index += 1) {
      const a = points[index - 1]
      const b = points[index]
      const projection = projectOnSegment(stop.lat, stop.lon, a.lat, a.lng, b.lat, b.lng)
      if (projection.distance < bestDistance) {
        bestDistance = projection.distance
        bestDist = a.dist + (b.dist - a.dist) * projection.t
      }
    }
    if (bestDistance <= STOP_SNAP_M) stops.push({ id: stop.id, nome: stop.name, dist: bestDist })
  }
  stops.sort((a, b) => a.dist - b.dist)

  return {
    routeId: route.id,
    short: route.short,
    long: route.long,
    patternId: pattern.id,
    dir: pattern.dir,
    headsign: pattern.headsign,
    length: total,
    stops,
    points
  }
}

interface Matcher {
  match: ShapeIndex['match']
  nextStop: ShapeIndex['nextStop']
}

function buildMatcher(tracks: Track[]): Matcher {
  const segments: Segment[] = []
  const grid = new Map<string, number[]>()

  const cellKey = (lat: number, lng: number) =>
    `${Math.floor(lat / CELL_DEG)}:${Math.floor(lng / CELL_DEG)}`

  const put = (lat: number, lng: number, segment: number) => {
    const key = cellKey(lat, lng)
    const bucket = grid.get(key)
    if (!bucket) {
      grid.set(key, [segment])
    } else if (!bucket.includes(segment)) {
      bucket.push(segment)
    }
  }

  tracks.forEach((track, trackIndex) => {
    for (let index = 1; index < track.points.length; index += 1) {
      const a = track.points[index - 1]
      const b = track.points[index]
      if (haversineMeters(a.lat, a.lng, b.lat, b.lng) < 0.5) continue
      const segmentIndex = segments.length
      segments.push({
        track: trackIndex,
        index,
        aLat: a.lat,
        aLng: a.lng,
        bLat: b.lat,
        bLng: b.lng,
        startDist: a.dist,
        bearing: bearingDegrees(a.lat, a.lng, b.lat, b.lng)
      })
      // Pontas e meio bastam: os pontos do shape são densos e a tolerância é
      // menor que uma célula.
      put(a.lat, a.lng, segmentIndex)
      put(b.lat, b.lng, segmentIndex)
      put((a.lat + b.lat) / 2, (a.lng + b.lng) / 2, segmentIndex)
    }
  })

  const byRoute = new Map<string, number[]>()
  tracks.forEach((track, index) => {
    const list = byRoute.get(track.routeId)
    if (list) list.push(index)
    else byRoute.set(track.routeId, [index])
  })

  const nearby = (lat: number, lng: number, radiusCells: number): number[] => {
    const latCell = Math.floor(lat / CELL_DEG)
    const lngCell = Math.floor(lng / CELL_DEG)
    const found: number[] = []
    for (let dy = -radiusCells; dy <= radiusCells; dy += 1) {
      for (let dx = -radiusCells; dx <= radiusCells; dx += 1) {
        const bucket = grid.get(`${latCell + dy}:${lngCell + dx}`)
        if (bucket) found.push(...bucket)
      }
    }
    return found
  }

  const match: ShapeIndex['match'] = (lat, lng, bearing, hints = {}) => {
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null

    let pool: number[] | undefined
    let radius = MATCH_RADIUS_M

    if (hints.routeId) {
      const routeTracks = byRoute.get(hints.routeId)
      if (routeTracks?.length) {
        const allowed = new Set(
          routeTracks.filter((index) => {
            const track = tracks[index]
            if (hints.patternId !== null && hints.patternId !== undefined) {
              return track.patternId === hints.patternId
            }
            if (hints.dir !== null && hints.dir !== undefined) return track.dir === hints.dir
            return true
          })
        )
        if (allowed.size) {
          const hinted = nearby(lat, lng, 1).filter((segment) =>
            allowed.has(segments[segment].track)
          )
          if (hinted.length) {
            pool = hinted
            radius = HINT_RADIUS_M
          }
        }
      }
    }

    if (!pool?.length) pool = nearby(lat, lng, 1)
    if (!pool.length) return null

    let best: { segment: Segment; distance: number; t: number; score: number } | null = null
    for (const segmentIndex of pool) {
      const segment = segments[segmentIndex]
      const projection = projectOnSegment(
        lat,
        lng,
        segment.aLat,
        segment.aLng,
        segment.bLat,
        segment.bLng
      )
      if (projection.distance > radius) continue
      // Distância pesa mais, mas um trajeto paralelo errado perde para o certo.
      const penalty =
        bearing === null ? 0 : Math.min(bearingGap(bearing, segment.bearing), 90) * 0.35
      const score = projection.distance + penalty
      if (!best || score < best.score) {
        best = { segment, distance: projection.distance, t: projection.t, score }
      }
    }
    if (!best) return null

    const track = tracks[best.segment.track]
    const from = track.points[best.segment.index - 1]
    const to = track.points[best.segment.index]
    const progress = Math.max(
      0,
      Math.min(track.length, best.segment.startDist + (to.dist - from.dist) * best.t)
    )
    return { pattern: track, progress, distance: best.distance }
  }

  const nextStop: ShapeIndex['nextStop'] = (pattern, progress) => {
    for (const stop of pattern.stops) {
      if (stop.dist > progress + 15) return stop
    }
    return pattern.stops.length ? pattern.stops[pattern.stops.length - 1] : null
  }

  return { match, nextStop }
}

export interface ShapeIndexOptions {
  upstream: UpstreamClient
  cfg?: AppConfig
  now?: () => number
  onError?: (message: string) => void
}

function errorMessage(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause)
}

export function createShapeIndex(options: ShapeIndexOptions): ShapeIndex {
  const cfg = options.cfg ?? defaultConfig
  const now = options.now ?? Date.now
  let matcher: Matcher | null = null
  let builtAt = 0
  let retryAt = 0
  let building: Promise<void> | null = null

  const rebuild = (): Promise<void> => {
    if (building) return building
    building = (async () => {
      try {
        const routes = await options.upstream.routes()
        const tracks: Track[] = []
        const queue = [...routes.value]
        const worker = async () => {
          while (queue.length) {
            const route = queue.shift()
            if (!route) break
            try {
              const detail = await options.upstream.route(route.id)
              for (const direction of detail.value.directions) {
                for (const pattern of direction.patterns) {
                  const track = buildTrack(route, pattern)
                  if (track) tracks.push(track)
                }
              }
            } catch (cause) {
              options.onError?.(`${route.short}: ${errorMessage(cause)}`)
            }
          }
        }
        await Promise.all([worker(), worker(), worker()])
        if (tracks.length) {
          matcher = buildMatcher(tracks)
          builtAt = now()
          retryAt = 0
        } else {
          retryAt = now() + RETRY_AFTER_MS
        }
      } catch (cause) {
        retryAt = now() + RETRY_AFTER_MS
        options.onError?.(errorMessage(cause))
      } finally {
        building = null
      }
    })()
    return building
  }

  const ensureFresh = () => {
    if (building) return
    if (retryAt > now()) return
    if (!matcher || now() - builtAt >= cfg.ttl.shapesMs) void rebuild()
  }

  // Aquece em segundo plano: nenhuma requisição espera o índice inteiro.
  ensureFresh()

  return {
    match: (lat, lng, bearing, hints) => {
      ensureFresh()
      return matcher ? matcher.match(lat, lng, bearing, hints) : null
    },
    nextStop: (pattern, progress) => (matcher ? matcher.nextStop(pattern, progress) : null),
    ready: () => matcher !== null
  }
}
