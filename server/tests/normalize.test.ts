import { describe, expect, it } from 'vitest'
import {
  normalizeArrivals,
  normalizeRoute,
  normalizeRouteDetail,
  normalizeStatus,
  normalizeStop,
  normalizeVehicle,
  normalizeVehiclesFeed
} from '../src/upstream/normalize.js'

describe('normalização da fonte', () => {
  it('aceita ids numéricos e campos ausentes em rotas', () => {
    expect(normalizeRoute({ id: 7, short: '024', long: 'Tijucal' })).toEqual({
      id: '7',
      short: '024',
      long: 'Tijucal',
      color: null,
      textColor: null,
      type: null
    })
    expect(normalizeRoute({ short: 'sem id' })).toBeNull()
  })

  it('descarta ponto sem coordenada e converte coordenadas em texto', () => {
    const stop = normalizeStop({
      id: '10',
      name: 'Ponto A',
      code: 'ESTAÇÃO',
      lat: '-15.6',
      lon: '-56.1',
      routes: [{ id: '1', short: '024', long: 'Tijucal' }]
    })
    expect(stop).toMatchObject({ id: '10', lat: -15.6, lon: -56.1, code: 'ESTAÇÃO' })
    expect(stop?.routes?.[0]?.short).toBe('024')
    expect(normalizeStop({ id: '11', name: 'Sem GPS' })).toBeNull()
  })

  it('normaliza detalhe da linha com direções, paradas e shape válido', () => {
    const detail = normalizeRouteDetail({
      id: '1',
      short: '024',
      long: 'Tijucal',
      empresa: { id: 'cmt', nome: 'CMT' },
      directions: [
        {
          dir: 0,
          patterns: [
            {
              id: 56,
              headsign: 'Centro',
              trips: 10,
              stops: [{ id: '10', name: 'Ponto A', lat: -15.6, lon: -56.1 }],
              shape: [
                [-15.6, -56.1],
                ['inválido', -56.11],
                [-15.61, -56.11]
              ]
            }
          ]
        }
      ]
    })
    expect(detail?.empresa?.nome).toBe('CMT')
    expect(detail?.directions[0]?.patterns[0]?.shape).toEqual([
      [-15.6, -56.1],
      [-15.61, -56.11]
    ])
    expect(detail?.directions[0]?.patterns[0]?.dir).toBe(0)
  })

  it('filtra veículos inválidos e preserva os campos opcionais', () => {
    const vehicle = normalizeVehicle({
      id: 'v1',
      label: '1234',
      lat: -15.6,
      lon: -56.1,
      speed: '25',
      routeId: '1',
      empresa: { id: 'cmt', nome: 'CMT' }
    })
    expect(vehicle).toMatchObject({
      id: 'v1',
      speed: 25,
      routeId: '1',
      empresa: { nome: 'CMT' }
    })
    expect(normalizeVehicle({ id: 'v2', lat: -15.6 })).toBeNull()
  })

  it('valida o feed de veículos e o feed de chegadas', () => {
    const feed = normalizeVehiclesFeed({
      updatedAt: '2026-12-03T15:00:00Z',
      vehicles: [
        { id: 'v1', lat: -15.6, lon: -56.1 },
        { id: 'quebrado' }
      ]
    })
    expect(feed?.updatedAt).toBe('2026-12-03T15:00:00Z')
    expect(feed?.vehicles).toHaveLength(1)
    expect(normalizeVehiclesFeed({ nope: true })).toBeNull()

    const arrivals = normalizeArrivals({
      stop: { id: '10', name: 'Ponto A', lat: -15.6, lon: -56.1 },
      now: '12:00',
      realtimeOk: true,
      arrivals: [
        {
          route: { id: '1', short: '024', long: 'Tijucal' },
          headsign: 'Centro',
          patternId: 56,
          next: [
            { secs: 300, minutes: 5, realtime: true, vehicle: '1234', tripId: 't1' },
            { minutes: 9 }
          ]
        },
        { headsign: 'sem rota' }
      ]
    })
    expect(arrivals?.arrivals).toHaveLength(1)
    expect(arrivals?.arrivals[0]?.next).toHaveLength(1)
    expect(arrivals?.arrivals[0]?.next[0]?.minutes).toBe(5)
    expect(normalizeArrivals({ arrivals: [] })).toBeNull()
  })

  it('normaliza o status e trata GTFS ausente', () => {
    const status = normalizeStatus({
      gtfs: { loadedAt: '2026-12-01T00:00:00Z', routes: '2', stops: 10, trips: 20 },
      realtime: { vehicles: '3', updatedAt: '2026-12-03T15:00:00Z' }
    })
    expect(status.gtfs).toMatchObject({ routes: 2, stops: 10, trips: 20 })
    expect(status.realtime.vehicles).toBe(3)
    expect(normalizeStatus({ gtfsError: 'sem GTFS' }).gtfs).toBeNull()
  })
})
