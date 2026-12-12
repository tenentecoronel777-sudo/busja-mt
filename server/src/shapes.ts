import { config } from './config.js'
import type { Upstream } from './upstream.js'

/**
 * Índice geométrico dos itinerários.
 *
 * O feed de GPS só identifica a linha de metade dos veículos. Aqui cada shape é
 * quebrada em segmentos e guardada numa grade espacial. Assim o veículo sem
 * linha é casado com o trajeto mais próximo, e ganha linha, sentido, próxima
 * parada e progresso no itinerário.
 */

const CELL = 0.004 // ~440 m
const MATCH_RADIUS_M = 160
const HINT_RADIUS_M = 320
const EARTH_RADIUS_M = 6_371_000
const METERS_PER_DEG_LAT = 111_320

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
  /** Distância percorrida no trajeto, em metros. */
  progress: number
  /** Distância entre o veículo e o trajeto, em metros. */
  distance: number
}

interface Segment {
  pattern: number
  index: number
  lat1: number
  lng1: number
  lat2: number
  lng2: number
  distStart: number
  bearing: number
}

interface PatternRecord extends ShapePattern {
  points: Array<{ lat: number; lng: number; dist: number }>
}

export interface ShapeHints {
  routeId?: string | null
  patternId?: number | null
  dir?: number | null
}

export interface ShapeIndex {
  match: (lat: number, lng: number, bearing: number | null, hints?: ShapeHints) => ShapeMatch | null
  nextStop: (pattern: ShapePattern, progress: number) => ShapeStop | null
  ready: () => boolean
}

function cellKey(lat: number, lng: number): string {
  return `${Math.floor(lat / CELL)}:${Math.floor(lng / CELL)}`
}

function segmentBearing(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const rad = Math.PI / 180
  const dLng = (lng2 - lng1) * rad
  const y = Math.sin(dLng) * Math.cos(lat2 * rad)
  const x =
    Math.cos(lat1 * rad) * Math.sin(lat2 * rad) -
    Math.sin(lat1 * rad) * Math.cos(lat2 * rad) * Math.cos(dLng)
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360
}

function angleDiff(a: number, b: number): number {
  return Math.abs(((a - b + 540) % 360) - 180)
}

/** Projeção equirretangular local, suficiente para distâncias urbanas. */
function distanceToSegment(
  lat: number,
  lng: number,
  segment: Segment
): { distance: number; t: number } {
  const cosLat = Math.cos((lat * Math.PI) / 180)
  const toX = (value: number) => (value - lng) * METERS_PER_DEG_LAT * cosLat
  const toY = (value: number) => (value - lat) * METERS_PER_DEG_LAT

  const ax = toX(segment.lng1)
  const ay = toY(segment.lat1)
  const bx = toX(segment.lng2)
  const by = toY(segment.lat2)

  const dx = bx - ax
  const dy = by - ay
  const lengthSq = dx * dx + dy * dy
  const t = lengthSq === 0 ? 0 : Math.max(0, Math.min(1, (-ax * dx - ay * dy) / lengthSq))
  const x = ax + t * dx
  const y = ay + t * dy
  return { distance: Math.hypot(x, y), t }
}

export function metersBetween(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const rad = Math.PI / 180
  const dLat = (lat2 - lat1) * rad
  const dLng = (lng2 - lng1) * rad
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLng / 2) ** 2
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(a))
}

function buildPattern(
  routeId: string,
  short: string,
  long: string,
  patternId: number,
  dir: number,
  headsign: string,
  shape: Array<[number, number]>,
  stops: Array<{ id: string; nome: string; lat: number; lng: number }>
): PatternRecord | null {
  if (shape.length < 2) return null
  const points: PatternRecord['points'] = []
  let total = 0
  for (let index = 0; index < shape.length; index += 1) {
    const [lat, lng] = shape[index]
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue
    if (points.length) {
      const previous = points[points.length - 1]
      total += metersBetween(previous.lat, previous.lng, lat, lng)
    }
    points.push({ lat, lng, dist: total })
  }
  if (points.length < 2 || total < 50) return null

  const shapeStops: ShapeStop[] = []
  for (const stop of stops) {
    if (!Number.isFinite(stop.lat) || !Number.isFinite(stop.lng)) continue
    let best = Infinity
    let bestDist = 0
    for (let index = 1; index < points.length; index += 1) {
      const a = points[index - 1]
      const b = points[index]
      const projection = distanceToSegment(stop.lat, stop.lng, {
        pattern: 0,
        index,
        lat1: a.lat,
        lng1: a.lng,
        lat2: b.lat,
        lng2: b.lng,
        distStart: a.dist,
        bearing: 0
      })
      if (projection.distance < best) {
        best = projection.distance
        bestDist = a.dist + (b.dist - a.dist) * projection.t
      }
    }
    if (best < 120) shapeStops.push({ id: stop.id, nome: stop.nome, dist: bestDist })
  }
  shapeStops.sort((a, b) => a.dist - b.dist)

  return {
    routeId,
    short,
    long,
    patternId,
    dir,
    headsign,
    length: total,
    stops: shapeStops,
    points
  }
}

function buildIndex(patterns: PatternRecord[]) {
  const grid = new Map<string, number[]>()
  const segments: Segment[] = []

  const pushCell = (lat: number, lng: number, segment: number) => {
    const key = cellKey(lat, lng)
    const bucket = grid.get(key)
    if (bucket) {
      if (!bucket.includes(segment)) bucket.push(segment)
    } else {
      grid.set(key, [segment])
    }
  }

  patterns.forEach((pattern, patternIndex) => {
    for (let index = 1; index < pattern.points.length; index += 1) {
      const a = pattern.points[index - 1]
      const b = pattern.points[index]
      if (metersBetween(a.lat, a.lng, b.lat, b.lng) < 1) continue
      const segmentIndex = segments.length
      segments.push({
        pattern: patternIndex,
        index,
        lat1: a.lat,
        lng1: a.lng,
        lat2: b.lat,
        lng2: b.lng,
        distStart: a.dist,
        bearing: segmentBearing(a.lat, a.lng, b.lat, b.lng)
      })
      // Uma shape longa pode atravessar várias células; guarda as duas pontas
      // e os extremos, o bastante para casar com 160 m de tolerância.
      pushCell(a.lat, a.lng, segmentIndex)
      pushCell(b.lat, b.lng, segmentIndex)
      pushCell((a.lat + b.lat) / 2, (a.lng + b.lng) / 2, segmentIndex)
    }
  })

  const byRoute = new Map<string, number[]>()
  patterns.forEach((pattern, index) => {
    const list = byRoute.get(pattern.routeId)
    if (list) list.push(index)
    else byRoute.set(pattern.routeId, [index])
  })

  const candidates = (lat: number, lng: number, radiusCells: number): number[] => {
    const found: number[] = []
    const latCell = Math.floor(lat / CELL)
    const lngCell = Math.floor(lng / CELL)
    for (let dy = -radiusCells; dy <= radiusCells; dy += 1) {
      for (let dx = -radiusCells; dx <= radiusCells; dx += 1) {
        const bucket = grid.get(`${latCell + dy}:${lngCell + dx}`)
        if (bucket) found.push(...bucket)
      }
    }
    return found
  }

  const closest = (
    lat: number,
    lng: number,
    bearing: number | null,
    pool: number[],
    maxDistance: number
  ): { segment: Segment; distance: number; t: number; score: number } | null => {
    let best: { segment: Segment; distance: number; t: number; score: number } | null = null
    for (const candidate of pool) {
      const segment = segments[candidate]
      const projection = distanceToSegment(lat, lng, segment)
      if (projection.distance > maxDistance) continue
      // Distância pesa mais que alinhamento, mas um trajeto paralelo errado
      // perde para o trajeto certo um pouco mais longe.
      const penalty =
        bearing === null ? 0 : Math.min(angleDiff(bearing, segment.bearing), 90) * 0.35
      const score = projection.distance + penalty
      if (!best || score < best.score) {
        best = { segment, distance: projection.distance, t: projection.t, score }
      }
    }
    return best
  }

  const match: ShapeIndex['match'] = (lat, lng, bearing, hints = {}) => {
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null
    let pool: number[] | undefined
    let radius = MATCH_RADIUS_M

    if (hints.routeId) {
      const routePatterns = byRoute.get(hints.routeId)
      if (routePatterns?.length) {
        pool = []
        for (const patternIndex of routePatterns) {
          const pattern = patterns[patternIndex]
          if (hints.patternId !== null && hints.patternId !== undefined) {
            if (pattern.patternId !== hints.patternId) continue
          } else if (hints.dir !== null && hints.dir !== undefined && pattern.dir !== hints.dir) {
            continue
          }
          pool.push(...candidates(lat, lng, 2).filter((index) => segments[index].pattern === patternIndex))
        }
        radius = HINT_RADIUS_M
        if (!pool.length) pool = undefined
      }
    }

    if (!pool?.length) pool = candidates(lat, lng, 1)
    if (!pool.length) return null

    const best = closest(lat, lng, bearing, pool, radius)
    if (!best) return null
    const pattern = patterns[best.segment.pattern]
    const segment = best.segment
    const segmentLength = Math.max(
      0,
      pattern.points[segment.index].dist - pattern.points[segment.index - 1].dist
    )
    const progress = Math.max(
      0,
      Math.min(pattern.length, segment.distStart + segmentLength * best.t)
    )
    return { pattern, progress, distance: best.distance }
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
  upstream: Upstream
  cfg?: typeof config
  now?: () => number
  onError?: (message: string) => void
}

export function createShapeIndex(options: ShapeIndexOptions): ShapeIndex {
  const cfg = options.cfg ?? config
  const now = options.now ?? Date.now
  const ttl = cfg.shapeTtlMs
  let index: ReturnType<typeof buildIndex> | null = null
  let builtAt = 0
  let inflight: Promise<void> | null = null

  async function build() {
    const routes = await options.upstream.routes()
    const patterns: PatternRecord[] = []
    const queue = [...routes.data]
    const worker = async () => {
      while (queue.length) {
        const route = queue.shift()
        if (!route) return
        try {
          const detail = await options.upstream.route(route.id)
          for (const direction of detail.data.directions) {
            for (const pattern of direction.patterns) {
              const record = buildPattern(
                route.id,
                route.short,
                route.long,
                pattern.id,
                pattern.dir,
                pattern.headsign,
                pattern.shape,
                pattern.stops.map((stop) => ({
                  id: stop.id,
                  nome: stop.name,
                  lat: stop.lat,
                  lng: stop.lon
                }))
              )
              if (record) patterns.push(record)
            }
          }
        } catch (cause) {
          options.onError?.(
            `shape ${route.short}: ${cause instanceof Error ? cause.message : String(cause)}`
          )
        }
      }
    }
    await Promise.all([worker(), worker(), worker()])
    if (!patterns.length) return
    index = buildIndex(patterns)
    builtAt = now()
  }

  function ensure() {
    if (inflight) return inflight
    if (index && now() - builtAt < ttl) return Promise.resolve()
    inflight = build()
      .catch((cause) => {
        options.onError?.(cause instanceof Error ? cause.message : String(cause))
      })
      .finally(() => {
        inflight = null
      })
    return inflight
  }

  // Aquece em segundo plano: nenhuma requisição fica esperando o índice.
  void ensure()
  const timer = setInterval(() => void ensure(), Math.max(60_000, Math.min(ttl, 10 * 60_000)))
  timer.unref?.()

  return {
    match: (lat, lng, bearing, hints) => (index ? index.match(lat, lng, bearing, hints) : null),
    nextStop: (pattern, progress) =>
      index ? index.nextStop(pattern, progress) : null,
    ready: () => Boolean(index)
  }
}
