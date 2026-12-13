import { describe, expect, it } from 'vitest'
import {
  agoFromIso,
  agoFromSeconds,
  clockTime,
  delayText,
  distanceText,
  kmText,
  percentText,
  stopName
} from './format'

describe('formatadores', () => {
  it('encurta distâncias', () => {
    expect(distanceText(0)).toBe('0 m')
    expect(distanceText(640)).toBe('640 m')
    expect(distanceText(1_250)).toBe('1,3 km')
    expect(distanceText(null)).toBe('')
    expect(distanceText(Number.NaN)).toBe('')
  })

  it('descreve a idade do sinal', () => {
    const now = Date.parse('2026-12-03T15:00:00Z')
    expect(agoFromIso('2026-12-03T14:59:50Z', now)).toBe('agora')
    expect(agoFromIso('2026-12-03T14:58:00Z', now)).toBe('há 2 min')
    expect(agoFromIso('2026-12-03T13:00:00Z', now)).toBe('há 2 h')
    expect(agoFromIso(null, now)).toBe('sem horário')
    expect(agoFromIso('não é data', now)).toBe('sem horário')
  })

  it('aceita segundos ou null', () => {
    expect(agoFromSeconds(12)).toBe('agora')
    expect(agoFromSeconds(42)).toBe('há 42 s')
    expect(agoFromSeconds(90)).toBe('há 2 min')
    expect(agoFromSeconds(null)).toBe('sem dados')
  })

  it('formata relógio, extensão e atraso', () => {
    expect(clockTime('2026-12-03T15:05:00Z')).toMatch(/\d{2}:\d{2}/)
    expect(clockTime(null)).toBe('—')
    expect(kmText(12.34)).toBe('12,3 km')
    expect(kmText(null)).toBe('—')
    expect(delayText(0)).toBe('no horário')
    expect(delayText(7)).toBe('7 min atrasado')
    expect(delayText(-3)).toBe('3 min adiantado')
    expect(delayText(null)).toBe('—')
    expect(percentText(53.6)).toBe('54%')
    expect(percentText(160)).toBe('100%')
  })

  it('troca nome numérico de parada por rótulo legível', () => {
    expect(stopName('   ')).toBe('Ponto de ônibus')
    expect(stopName('12345')).toBe('Ponto de ônibus')
    expect(stopName('Terminal CPA')).toBe('Terminal CPA')
  })
})
