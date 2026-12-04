import { describe, expect, it } from 'vitest'
import { arrivalsAtStop, estimateByGeometry, formatEta } from '../src/eta.js'
import type { Stop, Trajeto, Vehicle } from '../src/types.js'

const stop: Stop = {
  id: '10',
  nome: 'Ponto A',
  endereco: null,
  lat: -15.6,
  lng: -56.1,
  cidade: 'Cuiabá',
  searchKey: 'ponto a'
}

const trajeto: Trajeto = {
  id: 't1',
  lineId: '1',
  sentido: 'ida',
  km: 10,
  min: 30,
  len: 10000,
  stopIds: ['10'],
  distances: [8000],
  headsign: 'Centro',
  agency: null,
  cidade: 'Cuiabá',
  poly: null,
  horarios: null
}

const vehicle: Vehicle = {
  id: 'v1',
  prefixo: '1234',
  placa: null,
  empresa: null,
  lat: -15.6,
  lng: -56.1,
  angulo: 0,
  velocidade: 20,
  online: true,
  sinalGPS: 1,
  ignicao: 1,
  estadoViagem: null,
  transmitidoEm: null,
  linhaId: '1',
  linhaNumero: '024',
  linhaNome: 'Tijucal',
  trajetoId: 't1',
  sentido: 'ida',
  percentual: 50,
  destino: 'Centro',
  origem: null,
  previsaoChegada: null,
  previsoes: {},
  proximoPonto: null,
  foraCerca: false,
  geradoEm: Date.parse('2026-12-03T15:00:00Z')
}

describe('formatEta', () => {
  it('formata minutos, horas e agora', () => {
    expect(formatEta(30_000)).toBe('agora')
    expect(formatEta(5 * 60_000)).toBe('5 min')
    expect(formatEta(75 * 60_000)).toBe('1 h 15')
    expect(formatEta(null)).toBe('—')
  })
})

describe('estimateByGeometry', () => {
  it('estima o tempo restante até o ponto', () => {
    const eta = estimateByGeometry(vehicle, trajeto, stop)
    expect(eta).toBeTypeOf('number')
    expect(eta).toBeGreaterThan(0)
    expect(eta).toBeLessThan(30 * 60_000)
  })

  it('devolve null quando o ponto já ficou para trás', () => {
    expect(estimateByGeometry({ ...vehicle, percentual: 90 }, trajeto, stop)).toBeNull()
  })
})

describe('arrivalsAtStop', () => {
  it('prioriza a previsão oficial da telemetria', () => {
    const arrivals = arrivalsAtStop(
      {
        vehicles: [{ ...vehicle, previsoes: { '10': 4 * 60_000 } }],
        trajetos: [trajeto],
        stopsById: new Map([[stop.id, stop]]),
        geradoEm: Date.parse('2026-12-03T15:00:00Z'),
        stale: false
      },
      '10',
      Date.parse('2026-12-03T15:00:00Z'),
      5
    )

    expect(arrivals).toHaveLength(1)
    expect(arrivals[0]).toMatchObject({ linhaNumero: '024', origem: 'telemetria', etaTexto: '4 min' })
  })

  it('marca previsões antigas quando o feed está velho', () => {
    const now = Date.parse('2026-12-03T15:10:00Z')
    const arrivals = arrivalsAtStop(
      {
        vehicles: [{ ...vehicle, previsoes: { '10': 4 * 60_000 } }],
        trajetos: [trajeto],
        stopsById: new Map([[stop.id, stop]]),
        geradoEm: Date.parse('2026-12-03T15:00:00Z'),
        stale: true
      },
      '10',
      now,
      5
    )

    expect(arrivals[0]).toMatchObject({ origem: 'estimativa antiga', confiavel: false, etaTexto: '2 min' })
  })

  it('devolve lista vazia para ponto desconhecido', () => {
    expect(
      arrivalsAtStop(
        { vehicles: [], trajetos: [], stopsById: new Map(), geradoEm: 0, stale: false },
        'nope',
        Date.now(),
        5
      )
    ).toEqual([])
  })
})
