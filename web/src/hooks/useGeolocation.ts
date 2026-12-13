import { useCallback, useState } from 'react'

export type GeolocationStatus = 'idle' | 'loading' | 'ready' | 'error'

export interface GeolocationState {
  status: GeolocationStatus
  lat: number | null
  lng: number | null
  error: string | null
}

const INITIAL: GeolocationState = { status: 'idle', lat: null, lng: null, error: null }

export function useGeolocation() {
  const [state, setState] = useState<GeolocationState>(INITIAL)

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
        setState({
          status: 'error',
          lat: null,
          lng: null,
          error:
            error.code === error.PERMISSION_DENIED
              ? 'Permissão de localização negada.'
              : 'Não foi possível obter sua localização.'
        })
      },
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 30_000 }
    )
  }, [])

  return { ...state, request }
}
