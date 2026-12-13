/**
 * Normalização do JSON bruto da fonte MTU/Cittati.
 *
 * A fonte muda de forma sem aviso: campos podem faltar, vir como string ou
 * null. Cada normalizador devolve `null` para registros inutilizáveis e nunca
 * inventa coordenadas ou identificadores.
 */

export interface UpstreamAgency {
  id: string
  nome: string
  cor: string | null
  logo: string | null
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
  empresa: UpstreamAgency | null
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
  empresa: UpstreamAgency | null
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

const record = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === 'object' ? (value as Record<string, unknown>) : {}

const text = (value: unknown): string => (value === null || value === undefined ? '' : String(value))

const optionalText = (value: unknown): string | null => {
  if (value === null || value === undefined || value === '') return null
  return String(value)
}

const number = (value: unknown): number | null => {
  if (value === null || value === undefined || value === '') return null
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

function normalizeAgency(value: unknown): UpstreamAgency | null {
  const item = record(value)
  const id = text(item.id)
  if (!id) return null
  return {
    id,
    nome: text(item.nome),
    cor: optionalText(item.cor),
    logo: optionalText(item.logo)
  }
}

export function normalizeRoute(value: unknown): UpstreamRoute | null {
  const item = record(value)
  const id = text(item.id)
  if (!id) return null
  return {
    id,
    short: text(item.short),
    long: text(item.long),
    color: optionalText(item.color),
    textColor: optionalText(item.textColor),
    type: number(item.type)
  }
}

export function normalizeStop(value: unknown): UpstreamStop | null {
  const item = record(value)
  const id = text(item.id)
  const lat = number(item.lat)
  const lon = number(item.lon)
  if (!id || lat === null || lon === null) return null
  const routes = Array.isArray(item.routes)
    ? item.routes
        .map(normalizeRoute)
        .filter((route): route is UpstreamRoute => route !== null)
    : undefined
  return {
    id,
    name: text(item.name),
    code: optionalText(item.code),
    lat,
    lon,
    ...(routes ? { routes } : {})
  }
}

function normalizeShape(value: unknown): Array<[number, number]> {
  if (!Array.isArray(value)) return []
  const points: Array<[number, number]> = []
  for (const entry of value) {
    if (!Array.isArray(entry) || entry.length < 2) continue
    const lat = number(entry[0])
    const lon = number(entry[1])
    if (lat === null || lon === null) continue
    points.push([lat, lon])
  }
  return points
}

export function normalizeRouteDetail(value: unknown): UpstreamRouteDetail | null {
  const base = normalizeRoute(value)
  if (!base) return null
  const item = record(value)
  const directions: UpstreamDirection[] = []
  if (Array.isArray(item.directions)) {
    for (const rawDirection of item.directions) {
      const direction = record(rawDirection)
      const patterns: UpstreamPattern[] = []
      if (Array.isArray(direction.patterns)) {
        for (const rawPattern of direction.patterns) {
          const pattern = record(rawPattern)
          const id = number(pattern.id)
          if (id === null) continue
          const stops = Array.isArray(pattern.stops)
            ? pattern.stops
                .map(normalizeStop)
                .filter((stop): stop is UpstreamStop => stop !== null)
            : []
          patterns.push({
            id,
            dir: number(direction.dir) ?? 0,
            headsign: text(pattern.headsign),
            trips: number(pattern.trips) ?? 0,
            stops,
            shape: normalizeShape(pattern.shape)
          })
        }
      }
      directions.push({ dir: number(direction.dir) ?? 0, patterns })
    }
  }
  return { ...base, empresa: normalizeAgency(item.empresa), directions }
}

export function normalizeVehicle(value: unknown): UpstreamVehicle | null {
  const item = record(value)
  const id = text(item.id)
  const lat = number(item.lat)
  const lon = number(item.lon)
  if (!id || lat === null || lon === null) return null
  return {
    id,
    label: text(item.label),
    lat,
    lon,
    bearing: number(item.bearing),
    speed: number(item.speed),
    tripId: optionalText(item.tripId),
    routeId: optionalText(item.routeId),
    dir: number(item.dir),
    ts: number(item.ts),
    headsign: optionalText(item.headsign),
    patternId: number(item.patternId),
    nextStop: optionalText(item.nextStop),
    delay: number(item.delay),
    age: number(item.age),
    empresa: normalizeAgency(item.empresa),
    route: normalizeRoute(item.route)
  }
}

export function normalizeVehiclesFeed(value: unknown): UpstreamVehiclesFeed | null {
  const item = record(value)
  if (!Array.isArray(item.vehicles)) return null
  return {
    updatedAt: optionalText(item.updatedAt),
    error: optionalText(item.error),
    vehicles: item.vehicles
      .map(normalizeVehicle)
      .filter((vehicle): vehicle is UpstreamVehicle => vehicle !== null)
  }
}

export function normalizeArrivals(value: unknown): UpstreamArrivals | null {
  const item = record(value)
  const stop = record(item.stop)
  const stopId = text(stop.id)
  if (!stopId) return null
  const groups: UpstreamArrivalGroup[] = []
  if (Array.isArray(item.arrivals)) {
    for (const rawGroup of item.arrivals) {
      const group = record(rawGroup)
      const route = normalizeRoute(group.route)
      if (!route) continue
      const next: UpstreamArrivalItem[] = []
      if (Array.isArray(group.next)) {
        for (const rawItem of group.next) {
          const arrival = record(rawItem)
          const secs = number(arrival.secs)
          if (secs === null) continue
          next.push({
            secs,
            sched: number(arrival.sched) ?? secs,
            realtime: arrival.realtime === true,
            vehicle: optionalText(arrival.vehicle),
            tripId: text(arrival.tripId),
            time: text(arrival.time),
            minutes: number(arrival.minutes) ?? 0
          })
        }
      }
      groups.push({
        route,
        headsign: text(group.headsign),
        patternId: number(group.patternId) ?? 0,
        next
      })
    }
  }
  return {
    stop: {
      id: stopId,
      name: text(stop.name),
      code: optionalText(stop.code),
      lat: number(stop.lat) ?? 0,
      lon: number(stop.lon) ?? 0
    },
    now: text(item.now),
    realtimeOk: item.realtimeOk === true,
    arrivals: groups
  }
}

export function normalizeStatus(value: unknown): UpstreamStatus {
  const item = record(value)
  const gtfs = record(item.gtfs)
  const realtime = record(item.realtime)
  const routeCount = number(gtfs.routes)
  return {
    gtfs:
      routeCount === null
        ? null
        : {
            loadedAt: optionalText(gtfs.loadedAt),
            routes: routeCount,
            stops: number(gtfs.stops) ?? 0,
            trips: number(gtfs.trips) ?? 0
          },
    gtfsError: optionalText(item.gtfsError),
    realtime: {
      vehicles: number(realtime.vehicles) ?? 0,
      updatedAt: optionalText(realtime.updatedAt),
      error: optionalText(realtime.error)
    }
  }
}
