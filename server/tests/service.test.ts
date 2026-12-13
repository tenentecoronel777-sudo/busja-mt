import { describe, expect, it } from 'vitest'
import { createService } from '../src/service/bus-service.js'

const T0 = Date.parse('2026-12-03T15:00:00Z')

const routes = [
  { id: '1', short: '024', long: 'Tijucal', color: null, textColor: null, type: 3 },
  { id: '2', short: '101', long: 'Centro', color: null, textColor: null, type: 3 }
]

const stops = [
  {
    id: '10',
    name: 'Ponto A',
    code: 'ESTAÇÃO',
    lat: -15.6,
    lon: -56.1,
    routes: [routes[0]]
  },
  {
    id: '11',
    name: 'Ponto B',
    code: '',
    lat: -15.61,
    lon: -56.11,
    routes: [routes[0]]
  }
]

const routeDetail = {
  ...routes[0],
  empresa: { id: 'cmt', nome: 'CMT', cor: '#1F3D99', logo: null },
  directions: [
    {
      dir: 0,
      patterns: [
        {
          id: 56,
          dir: 0,
          headsign: 'Centro',
          trips: 10,
          stops,
          shape: [
            [-15.6, -56.1],
            [-15.61, -56.11]
          ]
        }
      ]
    },
    {
      dir: 1,
      patterns: [
        {
          id: 57,
          dir: 1,
          headsign: 'Tijucal',
          trips: 10,
          stops: [...stops].reverse(),
          shape: [
            [-15.61, -56.11],
            [-15.6, -56.1]
          ]
        }
      ]
    }
  ]
}

const vehicles = {
  updatedAt: '2026-12-03T15:00:00Z',
  error: null,
  vehicles: [
    {
      id: 'v1',
      label: '1234',
      lat: -15.6,
      lon: -56.1,
      bearing: 90,
      speed: 25,
      routeId: '1',
      patternId: 56,
      dir: 0,
      ts: 1797000000,
      headsign: 'Centro',
      nextStop: 'Avenida A',
      delay: 120,
      age: 20,
      empresa: { id: 'cmt', nome: 'CMT', cor: '#1F3D99', logo: null },
      route: routes[0]
    },
    {
      id: 'v2',
      label: '5678',
      lat: -15.605,
      lon: -56.105,
      bearing: null,
      speed: null,
      routeId: '2',
      dir: 0,
      headsign: null,
      patternId: null,
      nextStop: null,
      delay: null,
      age: null,
      empresa: null,
      route: routes[1]
    }
  ]
}

const arrivals = {
  stop: { id: '10', name: 'Ponto A', code: 'ESTAÇÃO', lat: -15.6, lon: -56.1 },
  now: '12:00',
  realtimeOk: true,
  arrivals: [
    {
      route: routes[0],
      headsign: 'Centro',
      patternId: 56,
      next: [
        {
          secs: 300,
          sched: 300,
          realtime: true,
          vehicle: '1234',
          tripId: 'trip-1',
          time: '12:05',
          minutes: 5
        }
      ]
    }
  ]
}

const status = {
  gtfs: { loadedAt: '2026-12-01T00:00:00Z', routes: 2, stops: 2, trips: 2 },
  gtfsError: null,
  realtime: { vehicles: 2, updatedAt: '2026-12-03T15:00:00Z', error: null }
}

type Fetcher = (url: string, timeoutMs?: number) => Promise<unknown>

function makeService(overrides: { fetcher?: Fetcher } = {}) {
  let time = T0
  const fetcher: Fetcher =
    overrides.fetcher ??
    (async (url) => {
      if (url.endsWith('/routes')) return routes
      if (url.includes('/routes/1')) return routeDetail
      if (url.includes('/vehicles')) return vehicles
      if (url.includes('/stops/near')) return stops
      if (url.includes('/stops/search')) return stops
      if (url.includes('/stops/10/arrivals')) return arrivals
      if (url.includes('/stops/10')) return stops[0]
      if (url.includes('/status')) return status
      throw new Error(`URL inesperada: ${url}`)
    })
  const service = createService({
    fetchJson: fetcher,
    now: () => time,
    shapes: null
  })
  return {
    service,
    advance: (ms: number) => {
      time += ms
    }
  }
}

describe('serviço de ônibus', () => {
  it('lista linhas com frota ativa e busca sem acento', async () => {
    const { service } = makeService()
    const lines = await service.getLines('tijucal')
    expect(lines).toHaveLength(1)
    expect(lines[0]).toMatchObject({ numero: '024', veiculosAtivos: 1 })
  })

  it('encontra linha por id, número ou nome', async () => {
    const { service } = makeService()
    expect((await service.findLine('024'))?.id).toBe('1')
    expect((await service.findLine('1'))?.numero).toBe('024')
    expect((await service.findLine('024 Tijucal'))?.id).toBe('1')
    expect(await service.findLine('999')).toBeNull()
  })

  it('devolve as duas direções da rota com traçado e paradas', async () => {
    const { service } = makeService()
    const route = await service.getRoute('024')
    expect(route?.directions).toHaveLength(2)
    expect(route?.directions[0]?.sentido).toBe('ida')
    expect(route?.directions[0]?.path[0]?.[0]).toBeCloseTo(-15.6, 4)
    expect(route?.directions[0]?.stops).toHaveLength(2)
    expect(route?.directions[0]?.agency).toBe('CMT')
  })

  it('ordena pontos próximos por distância e respeita o raio', async () => {
    const { service } = makeService()
    const nearby = await service.getStops({ lat: -15.6, lng: -56.1, radius: 500 })
    expect(nearby).toHaveLength(1)
    expect(nearby[0]).toMatchObject({ id: '10', distancia: 0 })
  })

  it('monta veículos com atraso, idade do sinal e próxima parada', async () => {
    const { service } = makeService()
    const list = await service.getVehicles({ line: '024' })
    expect(list).toHaveLength(1)
    expect(list[0]).toMatchObject({
      id: 'v1',
      prefixo: '1234',
      linhaNumero: '024',
      atrasoMin: 2,
      idadeSinal: 20,
      proximaParada: 'Avenida A',
      rotaEstimada: false
    })
    expect(list[0]?.geradoEm).toBe(T0)
  })

  it('calcula chegadas no ponto com telemetria', async () => {
    const { service } = makeService()
    const list = await service.getArrivals('10', 5)
    expect(list).toHaveLength(1)
    expect(list[0]).toMatchObject({
      linhaNumero: '024',
      etaTexto: '5 min',
      origem: 'telemetria',
      confiavel: true
    })
  })

  it('mantém o último dado bom quando a fonte cai e reporta stale', async () => {
    let fail = false
    const { service, advance } = makeService({
      fetcher: async (url) => {
        if (fail) throw new Error('fonte fora do ar')
        if (url.includes('/vehicles')) return vehicles
        if (url.endsWith('/routes')) return routes
        if (url.includes('/status')) return status
        return []
      }
    })

    expect(await service.getVehicles()).toHaveLength(2)
    fail = true
    advance(11_000)

    expect(await service.getVehicles()).toHaveLength(2)
    const result = await service.getStatus()
    expect(result.stale).toBe(true)
    expect(result.ultimoErro).toContain('fora do ar')
  })

  it('resume o status do sistema', async () => {
    const { service } = makeService()
    const result = await service.getStatus()
    expect(result).toMatchObject({
      online: true,
      stale: false,
      veiculos: 2,
      linhas: 2,
      pontos: 2,
      trajetos: 2,
      versao: '2.0.0'
    })
    expect(result.veiculosIdentificados).toBe(2)
  })

  it('gera alertas de chegada por ponto e linha', async () => {
    const { service } = makeService()
    const alerts = await service.getAlerts({ stops: ['10'], lines: ['024'], minutes: 10 })
    expect(alerts).toHaveLength(1)
    expect(alerts[0]).toMatchObject({ ponto: '10', stopNome: 'Ponto A', linha: '024' })
  })

  it('monta o painel do ponto agrupado por linha', async () => {
    const { service } = makeService()
    const board = await service.getBoard('10')
    expect(board.stop).toMatchObject({ id: '10', nome: 'Ponto A' })
    expect(board.grupos[0]).toMatchObject({ linhaNumero: '024' })
    expect(board.tempoReal).toBe(true)
  })
})
