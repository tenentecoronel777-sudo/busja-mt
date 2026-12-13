import { describe, expect, it } from 'vitest'
import {
  collectFleetAlerts,
  signalAgeText,
  speedText,
  vehiclePhase
} from './fleet'
import type { Vehicle } from './types'

function makeVehicle(overrides: Partial<Vehicle> = {}): Vehicle {
  return {
    id: 'v-1',
    prefixo: '101',
    placa: 'ABC1D23',
    empresa: 'MTU',
    lat: -15.601,
    lng: -56.097,
    angulo: 90,
    velocidade: 32,
    online: true,
    sentido: 'Centro',
    linhaId: 'linha-1',
    linhaNumero: '024',
    linhaNome: 'Linha 024',
    trajetoId: 'trajeto-1',
    destino: 'Centro',
    percentual: 42,
    geradoEm: Date.now(),
    atrasoMin: 0,
    idadeSinal: 30,
    proximaParada: 'Praça',
    rotaEstimada: false,
    ...overrides
  }
}

describe('estado da frota', () => {
  it('classifica em movimento, parado e sem sinal', () => {
    expect(vehiclePhase(makeVehicle())).toBe('moving')
    expect(vehiclePhase(makeVehicle({ velocidade: 0 }))).toBe('stopped')
    expect(vehiclePhase(makeVehicle({ idadeSinal: 300 }))).toBe('stale')
    expect(vehiclePhase(makeVehicle({ online: false }))).toBe('stale')
  })

  it('escreve velocidade e idade do sinal', () => {
    expect(speedText(32.4)).toBe('32 km/h')
    expect(speedText(null)).toBe('—')
    expect(signalAgeText(8)).toBe('agora')
    expect(signalAgeText(42)).toBe('42 s')
    expect(signalAgeText(125)).toBe('2 min')
    expect(signalAgeText(7_300)).toBe('2 h')
    expect(signalAgeText(null)).toBe('sem info')
  })

  it('monta alertas honestos por tipo', () => {
    const stale = makeVehicle({ id: 'stale', idadeSinal: 600 })
    const stopped = makeVehicle({ id: 'stopped', velocidade: 0 })
    const late = makeVehicle({ id: 'late', atrasoMin: 14 })
    const fast = makeVehicle({ id: 'fast', velocidade: 88 })
    const unassigned = makeVehicle({
      id: 'unassigned',
      linhaId: null,
      linhaNumero: '',
      linhaNome: null,
      rotaEstimada: false
    })

    const { alerts, counts } = collectFleetAlerts([stale, stopped, late, fast, unassigned])

    expect(counts).toEqual({ stale: 1, stopped: 1, late: 1, speed: 1, unassigned: 1 })
    expect(alerts[0]?.kind).toBe('stale')
    expect(alerts.some((alert) => alert.kind === 'late')).toBe(true)
    expect(alerts.some((alert) => alert.kind === 'speed')).toBe(true)
  })

  it('não inventa alerta para frota saudável', () => {
    const { alerts, counts } = collectFleetAlerts([makeVehicle()])
    expect(alerts).toHaveLength(0)
    expect(counts.stale).toBe(0)
  })
})
