import { readJson, writeJson } from './storage'

export interface FavoriteLine {
  id: string
  numero: string
  nome: string
}

export interface FavoriteStop {
  id: string
  nome: string
}

export interface Favorites {
  lines: FavoriteLine[]
  stops: FavoriteStop[]
}

const KEY = 'busja:favoritos:v1'
const EMPTY: Favorites = { lines: [], stops: [] }
const MAX = 12

export function readFavorites(): Favorites {
  const stored = readJson<Partial<Favorites>>(KEY, EMPTY)
  return {
    lines: Array.isArray(stored.lines) ? stored.lines.slice(0, MAX) : [],
    stops: Array.isArray(stored.stops) ? stored.stops.slice(0, MAX) : []
  }
}

export function saveFavorites(value: Favorites): void {
  writeJson(KEY, value)
}

export function toggleLine(value: Favorites, line: FavoriteLine): Favorites {
  const exists = value.lines.some((item) => item.id === line.id)
  return {
    ...value,
    lines: exists
      ? value.lines.filter((item) => item.id !== line.id)
      : [line, ...value.lines].slice(0, MAX)
  }
}

export function toggleStop(value: Favorites, stop: FavoriteStop): Favorites {
  const exists = value.stops.some((item) => item.id === stop.id)
  return {
    ...value,
    stops: exists
      ? value.stops.filter((item) => item.id !== stop.id)
      : [stop, ...value.stops].slice(0, MAX)
  }
}
