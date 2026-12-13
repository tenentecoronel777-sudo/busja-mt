import { describe, expect, it } from 'vitest'
import { createShapeIndex, type ShapeIndex } from '../src/shapes/shape-index.js'
import type { UpstreamClient } from '../src/upstream/client.js'
import type { Snapshot } from '../src/upstream/snapshot.js'
import type {
  UpstreamArrivals,
  UpstreamRoute,
  UpstreamRouteDetail,
  UpstreamStatus,
  UpstreamStop,
  UpstreamVehiclesFeed
} from '../src/upstream/normalize.js'

const routeA: UpstreamRoute = {
  id: 'a',
  short: '100',
  long: 'Norte / Sul',
  color: null,
  textColor: null,
  type: 3
}
const routeB: UpstreamRoute = {
  id: 'b',
  short: '200',
  long: 'Leste / Oeste',
  color: null,
  textColor: null,
  type: 3
}

const horizontal: Array<[number, number]> = [
  [-15.6, -56.11],
  [-15.6, -56.1],
  [-15.6, -56.09]
]
const vertical: Array<[number, number]> = [
  [-15.61, -56.1],
  [-15.6, -56.1],
  [-15.59, -56.1]
]

function detail(route: UpstreamRoute, shape: Array<[number, number]>): UpstreamRouteDetail {
  return {
    ...route,
    empresa: null,
    directions: [
      {
        dir: 0,
        patterns: [
          {
            id: route.id === 'a' ? 1 : 2,
            dir: 0,
            headsign: 'Centro',
            trips: 4,
            stops: [
              { id: `${route.id}-1`, name: 'Início', code: null, lat: shape[0][0], lon: shape[0][1] },
              {
                id: `${route.id}-2`,
                name: 'Meio',
                code: null,
                lat: shape[1][0],
                lon: shape[1][1]
              },
              { id: `${route.id}-3`, name: 'Fim', code: null, lat: shape[2][0], lon: shape[2][1] }
            ],
            shape
          }
        ]
      }
    ]
  }
}

function snap<T>(value: T): Snapshot<T> {
  return { value, updatedAt: Date.now(), stale: false, error: null }
}

function fakeUpstream(): UpstreamClient {
  const details = new Map<string, UpstreamRouteDetail>([
    ['a', detail(routeA, horizontal)],
    ['b', detail(routeB, vertical)]
  ])
  return {
    routes: async () => snap([routeA, routeB]),
    route: async (id: string) => snap(details.get(id) ?? details.get('a')!),
    stopsSearch: async () => snap<UpstreamStop[]>([]),
    stopsNear: async () => snap<UpstreamStop[]>([]),
    stop: async () => snap<UpstreamStop>({ id: 'x', name: '', code: null, lat: 0, lon: 0 }),
    arrivals: async () => snap<UpstreamArrivals>({
      stop: { id: 'x', name: '', code: null, lat: 0, lon: 0 },
      now: '',
      realtimeOk: false,
      arrivals: []
    }),
    vehicles: async () => snap<UpstreamVehiclesFeed>({ updatedAt: null, error: null, vehicles: [] }),
    status: async () => snap<UpstreamStatus>({
      gtfs: null,
      gtfsError: null,
      realtime: { vehicles: 0, updatedAt: null, error: null }
    })
  }
}

async function waitReady(index: ShapeIndex): Promise<void> {
  for (let attempt = 0; attempt < 100 && !index.ready(); attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
  expect(index.ready()).toBe(true)
}

describe('índice de trajetos', () => {
  it('casa o veículo com o trajeto mais próximo e calcula progresso', async () => {
    const index = createShapeIndex({ upstream: fakeUpstream() })
    await waitReady(index)

    const match = index.match(-15.6001, -56.1, 90)
    expect(match).not.toBeNull()
    expect(match?.pattern.short).toBe('100')
    expect(match?.progress).toBeGreaterThan(500)
    expect(match?.progress).toBeLessThan(1_500)
    expect(match?.distance).toBeLessThan(30)

    const next = index.nextStop(match!.pattern, match!.progress)
    expect(next).not.toBeNull()
    expect(next!.dist).toBeGreaterThan(match!.progress)
    expect(['a-2', 'a-3']).toContain(next!.id)
  })

  it('respeita a linha informada pelo GPS mesmo com outro trajeto perto', async () => {
    const index = createShapeIndex({ upstream: fakeUpstream() })
    await waitReady(index)

    const match = index.match(-15.6001, -56.1, 0, { routeId: 'b' })
    expect(match?.pattern.routeId).toBe('b')
  })

  it('devolve nulo quando o veículo está longe de qualquer trajeto', async () => {
    const index = createShapeIndex({ upstream: fakeUpstream() })
    await waitReady(index)
    expect(index.match(-15.7, -56.2, 0)).toBeNull()
  })
})
