import { describe, expect, it } from 'vitest'
import { createService } from '../src/service.js'

const T0 = Date.parse('2026-12-03T15:00:00Z')

function encodePolyline(points: Array<[number, number]>): string {
  let lastLat = 0
  let lastLng = 0
  let output = ''
  const encodeValue = (value: number) => {
    let current = value < 0 ? ~(value << 1) : value << 1
    let encoded = ''
    while (current >= 0x20) {
      encoded += String.fromCharCode((0x20 | (current & 0x1f)) + 63)
      current >>= 5
    }
    return encoded + String.fromCharCode(current + 63)
  }
  for (const [lat, lng] of points) {
    const latE = Math.round(lat * 1e5)
    const lngE = Math.round(lng * 1e5)
    output += encodeValue(latE - lastLat) + encodeValue(lngE - lastLng)
    lastLat = latE
    lastLng = lngE
  }
  return output
}

const path = encodePolyline([
  [-15.6, -56.1],
  [-15.61, -56.11]
])

const rawNetwork = {
  builtAt: '2026-12-01',
  lines: [
    [1, '024', 'Tijucal'],
    [2, '101', 'Centro']
  ],
  stops: [
    [10, 'Ponto A', '-15.6', '-56.1', 'Cuiabá'],
    [11, 'Ponto B', '-15.61', '-56.11', 'Várzea Grande']
  ],
  trajetos: [
    { id: 't1', l: 0, s: 'ida', p: [0, 1], d: [0, 1000], len: 1000, min: 30, headsign: 'Centro', poly: path },
    { id: 't2', l: 0, s: 'volta', p: [1, 0], d: [0, 1000], len: 1000, min: 30, headsign: 'Tijucal', poly: path }
  ]
}

const rawVehicles = {
  geradoEm: '2026-12-03T12:00:00Z',
  data: [
    {
      id: 'v1',
      prefixoVeiculo: '1234',
      gps: { latitude: '-15.6', longitude: '-56.1' },
      ignicao: 1,
      velocidadeAtual: 25,
      sinotico: {
        idLinha: 1,
        numeroLinha: '024',
        nomeLinha: 'Tijucal',
        idTrajeto: 't1',
        percentTrajeto: '10',
        previsoesPontosParada: { 10: 300000 }
      }
    },
    {
      id: 'v2',
      prefixoVeiculo: '5678',
      gps: { latitude: '-15.605', longitude: '-56.105' },
      ignicao: 1,
      sinotico: { idLinha: 2, numeroLinha: '101', nomeLinha: 'Centro' }
    }
  ]
}

function makeService(overrides: { fetcher?: (url: string, timeoutMs?: number) => Promise<unknown> } = {}) {
  let time = T0
  const fetcher =
    overrides.fetcher ??
    (async (url: string) => (url.includes('rede') ? rawNetwork : rawVehicles))
  const service = createService({ fetchJson: fetcher, now: () => time })
  return {
    service,
    advance: (ms: number) => {
      time += ms
    }
  }
}

describe('service', () => {
  it('lista linhas com contagem de veículos e busca sem acento', async () => {
    const { service } = makeService()
    const lines = await service.getLines('tijucal')
    expect(lines).toHaveLength(1)
    expect(lines[0]).toMatchObject({ numero: '024', veiculosAtivos: 1 })
  })

  it('encontra linha por id ou número', async () => {
    const { service } = makeService()
    expect((await service.findLine('024'))?.id).toBe('1')
    expect((await service.findLine('1'))?.numero).toBe('024')
    expect(await service.findLine('999')).toBeNull()
  })

  it('devolve as duas direções da rota com polyline decodificada', async () => {
    const { service } = makeService()
    const route = await service.getRoute('024')
    expect(route?.directions).toHaveLength(2)
    expect(route?.directions[0]?.sentido).toBe('ida')
    expect(route?.directions[0]?.path[0]?.[0]).toBeCloseTo(-15.6, 4)
    expect(route?.directions[0]?.stops).toHaveLength(2)
  })

  it('ordena pontos próximos por distância e respeita o raio', async () => {
    const { service } = makeService()
    const stops = await service.getStops({ lat: -15.6, lng: -56.1, radius: 500 })
    expect(stops).toHaveLength(1)
    expect(stops[0]).toMatchObject({ id: '10', distancia: 0 })
  })

  it('calcula chegadas no ponto a partir da telemetria', async () => {
    const { service } = makeService()
    const arrivals = await service.getArrivals('10', 5)
    expect(arrivals).toHaveLength(1)
    expect(arrivals[0]).toMatchObject({ linhaNumero: '024', etaTexto: '5 min' })
  })

  it('mantém o último dado bom quando a fonte cai', async () => {
    let fail = false
    const { service, advance } = makeService({
      fetcher: async (url: string) => {
        if (fail) throw new Error('fonte fora do ar')
        return url.includes('rede') ? rawNetwork : rawVehicles
      }
    })

    expect(await service.getVehicles()).toHaveLength(2)
    fail = true
    advance(9_000)

    expect(await service.getVehicles()).toHaveLength(2)
    const status = await service.getStatus()
    expect(status.stale).toBe(true)
    expect(status.ultimoErro).toContain('fora do ar')
  })

  it('resume o status do sistema', async () => {
    const { service } = makeService()
    const status = await service.getStatus()
    expect(status).toMatchObject({
      online: true,
      veiculos: 2,
      linhas: 2,
      pontos: 2,
      trajetos: 2,
      versao: '1.2.0'
    })
  })

  it('gera alertas de chegada por ponto e linha', async () => {
    const { service } = makeService()
    const alerts = await service.getAlerts({ stops: ['10'], lines: ['024'], minutes: 10 })
    expect(alerts).toHaveLength(1)
    expect(alerts[0]).toMatchObject({ ponto: '10', stopNome: 'Ponto A', linha: '024' })
  })
})
