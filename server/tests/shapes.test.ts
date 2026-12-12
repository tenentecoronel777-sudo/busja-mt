import { describe, expect, it } from 'vitest'
import { createShapeIndex, type ShapeIndex } from '../src/shapes.js'
import type { Upstream } from '../src/upstream.js'

const routeA = { id: 'a', short: '100', long: 'Norte / Sul', color: null, textColor: null, type: 3 }
const routeB = { id: 'b', short: '200', long: 'Leste / Oeste', color: null, textColor: null, type: 3 }

const horizontal = [
  [-15.6, -56.11],
  [-15.6, -56.1],
  [-15.6, -56.09]
] as Array<[number, number]>
const vertical = [
  [-15.61, -56.1],
  [-15.6, -56.1],
  [-15.59, -56.1]
] as Array<[number, number]>

function detail(route: typeof routeA, shape: Array<[number, number]>, stopLat: number, stopLng: number) {
  return {
    ...route,
    empresa: null,
    directions: [
      {
        dir: 0,
        patterns: [
          {
            id: 1,
            dir: 0,
            headsign: 'Centro',
            trips: 4,
            stops: [
              { id: `${route.id}-1`, name: 'Início', code: null, lat: shape[0][0], lon: shape[0][1] },
              { id: `${route.id}-2`, name: 'Meio', code: null, lat: stopLat, lon: stopLng },
              { id: `${route.id}-3`, name: 'Fim', code: null, lat: shape[2][0], lon: shape[2][1] }
            ],
            shape
          }
        ]
      }
    ]
  }
}

function fakeUpstream(): Upstream {
  const routes = [routeA, routeB]
  const details = new Map([
    ['a', detail(routeA, horizontal, -15.6, -56.1)],
    ['b', detail(routeB, vertical, -15.6, -56.1)]
  ])
  const snapshot = <T>(data: T) => ({ data, at: Date.now(), stale: false, error: null })
  return {
    routes: async () => snapshot(routes),
    route: async (id: string) => snapshot(details.get(id) ?? details.get('a')),
    stopsSearch: async () => snapshot([]),
    stopsNear: async () => snapshot([]),
    stop: async () => snapshot({ id: 'x', name: '', code: null, lat: 0, lon: 0 }),
    arrivals: async () =>
      snapshot({
        stop: { id: 'x', name: '', code: null, lat: 0, lon: 0 },
        now: '',
        realtimeOk: false,
        arrivals: []
      }),
    vehicles: async () => snapshot({ updatedAt: null, error: null, vehicles: [] }),
    status: async () =>
      snapshot({
        gtfs: null,
        gtfsError: null,
        realtime: { vehicles: 0, updatedAt: null, error: null }
      })
  } as unknown as Upstream
}

async function waitReady(index: ShapeIndex): Promise<void> {
  for (let attempt = 0; attempt < 50 && !index.ready(); attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
  expect(index.ready()).toBe(true)
}

describe('shape index', () => {
  it('casa o veículo com o trajeto mais próximo e calcula o progresso', async () => {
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
