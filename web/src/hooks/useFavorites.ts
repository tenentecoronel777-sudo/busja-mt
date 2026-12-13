import { useCallback, useEffect, useState } from 'react'
import {
  loadFavorites,
  persistFavorites,
  toggleLine as toggleLineIn,
  toggleStop as toggleStopIn,
  type Favorites,
  type SavedLine,
  type SavedStop
} from '../domain/favorites'

export function useFavorites() {
  const [favorites, setFavorites] = useState<Favorites>(() => loadFavorites())

  useEffect(() => {
    const sync = () => setFavorites(loadFavorites())
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])

  const toggleLine = useCallback((line: SavedLine) => {
    setFavorites((current) => {
      const next = toggleLineIn(current, line)
      persistFavorites(next)
      return next
    })
  }, [])

  const toggleStop = useCallback((stop: SavedStop) => {
    setFavorites((current) => {
      const next = toggleStopIn(current, stop)
      persistFavorites(next)
      return next
    })
  }, [])

  const isLineSaved = useCallback(
    (lineId: string) => favorites.lines.some((item) => item.id === lineId),
    [favorites.lines]
  )

  const isStopSaved = useCallback(
    (stopId: string) => favorites.stops.some((item) => item.id === stopId),
    [favorites.stops]
  )

  return {
    lines: favorites.lines,
    stops: favorites.stops,
    toggleLine,
    toggleStop,
    isLineSaved,
    isStopSaved
  }
}
