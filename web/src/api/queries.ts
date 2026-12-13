import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { busApi } from './client'
import type { StopsQuery } from '../domain/types'

export function useStatusQuery() {
  return useQuery({
    queryKey: ['status'],
    queryFn: ({ signal }) => busApi.status(signal),
    refetchInterval: 60_000,
    staleTime: 30_000
  })
}

export function useVehiclesQuery(pollMs: number) {
  return useQuery({
    queryKey: ['vehicles'],
    queryFn: ({ signal }) => busApi.vehicles('', signal),
    refetchInterval: pollMs,
    staleTime: Math.min(5_000, pollMs / 2)
  })
}

export function useLinesQuery(search: string, enabled: boolean) {
  return useQuery({
    queryKey: ['lines', search],
    queryFn: ({ signal }) => busApi.lines(search, signal),
    enabled,
    staleTime: 60_000,
    placeholderData: keepPreviousData
  })
}

export function useStopsQuery(params: StopsQuery, enabled: boolean) {
  return useQuery({
    queryKey: ['stops', params.q ?? '', params.lat ?? null, params.lng ?? null, params.radius ?? null],
    queryFn: ({ signal }) => busApi.stops(params, signal),
    enabled,
    staleTime: 60_000,
    placeholderData: keepPreviousData
  })
}

export function useRouteQuery(lineId: string | null) {
  return useQuery({
    queryKey: ['route', lineId],
    queryFn: ({ signal }) => busApi.route(lineId ?? '', signal),
    enabled: Boolean(lineId),
    staleTime: 120_000
  })
}

export function useArrivalsQuery(stopId: string | null, enabled: boolean) {
  return useQuery({
    queryKey: ['arrivals', stopId],
    queryFn: ({ signal }) => busApi.arrivals(stopId ?? '', 10, signal),
    enabled: enabled && Boolean(stopId),
    refetchInterval: 15_000
  })
}

export function useDonationQuery(enabled: boolean) {
  return useQuery({
    queryKey: ['donation'],
    queryFn: ({ signal }) => busApi.donation(signal),
    enabled,
    staleTime: 300_000
  })
}

export function useVersionQuery(enabled: boolean) {
  return useQuery({
    queryKey: ['version'],
    queryFn: ({ signal }) => busApi.version(signal),
    enabled,
    staleTime: 600_000
  })
}
