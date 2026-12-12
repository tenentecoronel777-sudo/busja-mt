import { useCallback, useEffect, useState } from 'react'
import {
  readFavorites,
  saveFavorites,
  toggleLine,
  toggleStop,
  type FavoriteLine,
  type FavoriteStop,
  type Favorites
} from '../lib/favorites'

export function useFavorites() {
  const [favorites, setFavorites] = useState<Favorites>(() => readFavorites())

  useEffect(() => {
    const sync = () => setFavorites(readFavorites())
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])

  const update = useCallback((next: Favorites) => {
    setFavorites(next)
    saveFavorites(next)
  }, [])

  const favoriteLine = useCallback(
    (line: FavoriteLine) => update(toggleLine(readFavorites(), line)),
    [update]
  )

  const favoriteStop = useCallback(
    (stop: FavoriteStop) => update(toggleStop(readFavorites(), stop)),
    [update]
  )

  return {
    lines: favorites.lines,
    stops: favorites.stops,
    isFavoriteLine: (id: string) => favorites.lines.some((line) => line.id === id),
    isFavoriteStop: (id: string) => favorites.stops.some((stop) => stop.id === id),
    favoriteLine,
    favoriteStop
  }
}
