import { useCallback, useSyncExternalStore } from 'react'

/**
 * Escuta uma media query com useSyncExternalStore.
 * O layout usa isto apenas para escolher a árvore de componentes;
 * as classes CSS também respondem ao mesmo breakpoint.
 */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (notify: () => void) => {
      if (typeof window === 'undefined' || !window.matchMedia) return () => {}
      const media = window.matchMedia(query)
      media.addEventListener('change', notify)
      return () => media.removeEventListener('change', notify)
    },
    [query]
  )

  const getSnapshot = useCallback(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false
    return window.matchMedia(query).matches
  }, [query])

  return useSyncExternalStore(subscribe, getSnapshot, () => false)
}

export function useIsDesktop(): boolean {
  return useMediaQuery('(min-width: 1024px)')
}
