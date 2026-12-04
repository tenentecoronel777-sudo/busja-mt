import { useCallback, useState } from 'react'

export type GeoStatus = 'idle' | 'loading' | 'ready' | 'error'

export interface GeoState {
  status: GeoStatus
  lat: number | null
  lng: number | null
  error: string | null
}

const INITIAL: GeoState = { status: 'idle', lat: null, lng: null, error: null }

export function useGeolocation() {
  const [state, setState] = useState<GeoState>(INITIAL)

  const request = useCallback(() => {
    if (!('geolocation' in navigator)) {
      setState({ status: 'error', lat: null, lng: null, error: 'Seu navegador não oferece localização.' })
      return
    }

    setState((current) => ({ ...current, status: 'loading', error: null }))
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setState({
          status: 'ready',
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          error: null
        })
      },
      (error) => {
        const message =
          error.code === error.PERMISSION_DENIED
            ? 'Permissão de localização negada.'
            : 'Não foi possível obter sua localização.'
        setState({ status: 'error', lat: null, lng: null, error: message })
      },
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 30_000 }
    )
  }, [])

  return { ...state, request }
}
