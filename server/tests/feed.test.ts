import { describe, expect, it } from 'vitest'
import {
  detectCidade,
  fold,
  normalizeNetwork,
  normalizeVehicles,
  parseBrNumber,
  parseFeedTime
} from '../src/feed.js'

describe('parseBrNumber', () => {
  it('aceita número e string com vírgula', () => {
    expect(parseBrNumber(12.5)).toBe(12.5)
    expect(parseBrNumber('1.234,56')).toBe(1234.56)
    expect(parseBrNumber(' 42 ')).toBe(42)
  })

  it('devolve null para valores inválidos', () => {
    expect(parseBrNumber('')).toBeNull()
    expect(parseBrNumber(null)).toBeNull()
    expect(parseBrNumber('abc')).toBeNull()
  })
})

describe('parseFeedTime', () => {
  it('interpreta o Z do coletor como horário local (UTC-3)', () => {
    const parsed = parseFeedTime('2026-12-03T12:00:00Z')
    expect(parsed).toBe(Date.parse('2026-12-03T15:00:00Z'))
  })

  it('respeita offsets explícitos', () => {
    expect(parseFeedTime('2026-12-03T12:00:00-03:00')).toBe(Date.parse('2026-12-03T15:00:00Z'))
  })
})

describe('fold e detectCidade', () => {
  it('remove acentos e normaliza caixa', () => {
    expect(fold('Várzea Grande')).toBe('varzea grande')
  })

  it('detecta a cidade pelo endereço', () => {
    expect(detectCidade('Rua X, Várzea Grande')).toBe('Várzea Grande')
    expect(detectCidade('Av. Y, Cuiabá')).toBe('Cuiabá')
    expect(detectCidade('Rua sem cidade')).toBeNull()
  })
})

describe('normalizeNetwork', () => {
  it('monta linhas, pontos e trajetos com índices', () => {
    const network = normalizeNetwork({
      builtAt: '2026-12-01',
      lines: [[1, '024', 'Tijucal']],
      stops: [[10, 'Ponto A', '-15,6', '-56,1', 'Cuiabá']],
      trajetos: [{ id: 't1', l: 0, s: 'ida', p: [0], d: [0], len: 1200, min: 30, headsign: 'Centro', poly: 'abc' }]
    })

    expect(network.lines[0]).toMatchObject({ id: '1', numero: '024', nome: 'Tijucal' })
    expect(network.stops[0]).toMatchObject({ id: '10', lat: -15.6, lng: -56.1, cidade: 'Cuiabá' })
    expect(network.trajetos[0]).toMatchObject({ lineId: '1', sentido: 'ida', len: 1200, headsign: 'Centro' })
    expect(network.stopById.get('10')?.nome).toBe('Ponto A')
  })

  it('devolve rede vazia para payload inválido', () => {
    const network = normalizeNetwork({ lines: [] })
    expect(network.lines).toHaveLength(0)
    expect(network.stops).toHaveLength(0)
  })
})

describe('normalizeVehicles', () => {
  it('converte o feed bruto em veículos utilizáveis', () => {
    const vehicles = normalizeVehicles({
      geradoEm: '2026-12-03T12:00:00Z',
      data: [
        {
          id: 7,
          prefixoVeiculo: '1234',
          gps: { latitude: '-15,6', longitude: '-56,1' },
          ignicao: 1,
          velocidadeAtual: 30,
          sinotico: {
            idLinha: 1,
            numeroLinha: '024',
            nomeLinha: 'Tijucal',
            idTrajeto: 't1',
            percentTrajeto: '40,5',
            previsoesPontosParada: { 10: 120000 }
          }
        }
      ]
    })

    expect(vehicles).toHaveLength(1)
    expect(vehicles[0]).toMatchObject({
      id: '7',
      linhaNumero: '024',
      percentual: 40.5,
      online: true,
      previsoes: { '10': 120000 }
    })
    expect(vehicles[0]?.geradoEm).toBe(Date.parse('2026-12-03T15:00:00Z'))
  })

  it('descarta veículos sem GPS', () => {
    expect(normalizeVehicles({ data: [{ id: 1, gps: {} }] })).toHaveLength(0)
  })
})
