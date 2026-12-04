import { describe, expect, it } from 'vitest'
import { formatAge, formatClock, formatDistance, formatKm, plural } from '../lib/format'

describe('formatação', () => {
  it('formata distâncias em metros e quilômetros', () => {
    expect(formatDistance(0)).toBe('0 m')
    expect(formatDistance(640)).toBe('640 m')
    expect(formatDistance(1_250)).toBe('1,3 km')
    expect(formatDistance(null)).toBe('')
  })

  it('descreve a idade do dado', () => {
    const now = Date.parse('2026-12-03T15:00:00Z')
    expect(formatAge('2026-12-03T14:59:50Z', now)).toBe('agora')
    expect(formatAge('2026-12-03T14:58:00Z', now)).toBe('há 2 min')
    expect(formatAge('2026-12-03T13:00:00Z', now)).toBe('há 2 h')
    expect(formatAge(null, now)).toBe('sem horário')
  })

  it('formata horário e extensão', () => {
    expect(formatClock('2026-12-03T15:05:00Z')).toMatch(/\d{2}:\d{2}/)
    expect(formatClock(null)).toBe('—')
    expect(formatKm(12.34)).toBe('12,3 km')
    expect(formatKm(null)).toBe('—')
  })

  it('pluraliza', () => {
    expect(plural(1, 'linha', 'linhas')).toBe('linha')
    expect(plural(2, 'linha', 'linhas')).toBe('linhas')
  })
})
