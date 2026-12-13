import { readStored, writeStored } from './storage'

export interface SavedLine {
  id: string
  numero: string
  nome: string
}

export interface SavedStop {
  id: string
  nome: string
}

export interface Favorites {
  lines: SavedLine[]
  stops: SavedStop[]
}

const STORAGE_KEY = 'busja.favorites.v1'
const MAX_ITEMS = 12

export const EMPTY_FAVORITES: Favorites = { lines: [], stops: [] }

export function loadFavorites(): Favorites {
  const stored = readStored<Partial<Favorites>>(STORAGE_KEY, EMPTY_FAVORITES)
  return {
    lines: Array.isArray(stored.lines) ? stored.lines.slice(0, MAX_ITEMS) : [],
    stops: Array.isArray(stored.stops) ? stored.stops.slice(0, MAX_ITEMS) : []
  }
}

export function persistFavorites(value: Favorites): void {
  writeStored(STORAGE_KEY, value)
}

export function toggleLine(value: Favorites, line: SavedLine): Favorites {
  const exists = value.lines.some((item) => item.id === line.id)
  return {
    ...value,
    lines: exists
      ? value.lines.filter((item) => item.id !== line.id)
      : [line, ...value.lines].slice(0, MAX_ITEMS)
  }
}

export function toggleStop(value: Favorites, stop: SavedStop): Favorites {
  const exists = value.stops.some((item) => item.id === stop.id)
  return {
    ...value,
    stops: exists
      ? value.stops.filter((item) => item.id !== stop.id)
      : [stop, ...value.stops].slice(0, MAX_ITEMS)
  }
}
