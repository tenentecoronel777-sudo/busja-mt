import { describe, expect, it } from 'vitest'
import { estimateEtaMs, formatEta } from '../src/domain/eta.js'

describe('formatEta', () => {
  it('usa "agora" para menos de 45 segundos', () => {
    expect(formatEta(0)).toBe('agora')
    expect(formatEta(44_999)).toBe('agora')
  })

  it('formata minutos e horas com dois dígitos nos minutos', () => {
    expect(formatEta(45_000)).toBe('1 min')
    expect(formatEta(5 * 60_000)).toBe('5 min')
    expect(formatEta(75 * 60_000)).toBe('1 h 15')
    expect(formatEta(2 * 60 * 60_000)).toBe('2 h 00')
  })

  it('devolve travessão para valor inválido', () => {
    expect(formatEta(null)).toBe('—')
    expect(formatEta(undefined)).toBe('—')
    expect(formatEta(Number.NaN)).toBe('—')
  })
})

describe('estimateEtaMs', () => {
  it('estima o tempo para percorrer a distância restante', () => {
    // 1 km a 18 km/h = 5 m/s => 200 s.
    expect(estimateEtaMs(1_000, 18)).toBeCloseTo(200_000, -2)
  })

  it('limita velocidades absurdas e usa piso quando não há dado', () => {
    expect(estimateEtaMs(1_000, 999)).toBeCloseTo((1_000 / (70 / 3.6)) * 1000, -3)
    expect(estimateEtaMs(1_000, 0)).toBeCloseTo((1_000 / (18 / 3.6)) * 1000, -3)
    expect(estimateEtaMs(-50, 20)).toBe(0)
  })
})
