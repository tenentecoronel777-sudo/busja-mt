import type { Arrival, Stop, Trajeto, Vehicle } from './types.js'

const WALK_SPEED_KMH = 8
const MAX_SPEED_KMH = 50
const DETOUR_FACTOR = 0.8

export function formatEta(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(Number(ms))) return '—'
  const value = Number(ms)
  if (value < 45_000) return 'agora'
  const minutes = Math.round(value / 60_000)
  if (minutes < 60) return `${minutes} min`
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return `${hours} h ${String(rest).padStart(2, '0')}`
}

export function estimateByGeometry(vehicle: Vehicle, trajeto: Trajeto, stop: Stop): number | null {
  const index = trajeto.stopIds.indexOf(stop.id)
  const target = index >= 0 ? trajeto.distances[index] : null
  const percentual = Number(vehicle.percentual)
  if (!Number.isFinite(target) || target === null || !Number.isFinite(percentual)) return null

  const progress = (percentual / 100) * (trajeto.len || 0)
  const remaining = target - progress
  if (remaining < -50) return null

  const scheduledKmh = (trajeto.min ?? 0) > 0 ? (trajeto.len / ((trajeto.min ?? 1) * 60)) * 3.6 : 0
  const kmh = Math.min(MAX_SPEED_KMH, Math.max(vehicle.velocidade || 0, scheduledKmh, WALK_SPEED_KMH))
  const speedMs = (kmh / 3.6) * DETOUR_FACTOR
  return Math.max(0, (remaining / speedMs) * 1000)
}

export interface ArrivalContext {
  vehicles: Vehicle[]
  trajetos: Trajeto[]
  stopsById: Map<string, Stop>
  geradoEm: number
  stale: boolean
}

export function arrivalsAtStop(
  context: ArrivalContext,
  stopId: string,
  nowMs: number,
  limit = 6
): Arrival[] {
  const stop = context.stopsById.get(stopId)
  if (!stop) return []

  const now = Number(nowMs) || Date.now()
  const generated = Number(context.geradoEm) || now
  const rawAge = Math.max(0, now - generated)
  // Com o feed fora do ar, a idade real não pode zerar as previsões antigas.
  const age = Math.min(rawAge, 120_000)
  const antigo = context.stale === true || rawAge > 120_000

  const arrivals: Arrival[] = []
  for (const vehicle of context.vehicles) {
    let eta = Number(vehicle.previsoes[stopId])
    let origem: Arrival['origem'] = 'telemetria'
    if (!Number.isFinite(eta)) {
      const trajeto = context.trajetos.find((candidate) => candidate.id === vehicle.trajetoId)
      eta = trajeto ? estimateByGeometry(vehicle, trajeto, stop) ?? Number.NaN : Number.NaN
      origem = 'estimativa'
    }
    if (!Number.isFinite(eta) || eta < 0) continue

    const etaMs = Math.max(0, eta - age)
    arrivals.push({
      id: vehicle.id,
      prefixo: vehicle.prefixo,
      linhaNumero: vehicle.linhaNumero,
      linhaNome: vehicle.linhaNome,
      destino: vehicle.destino,
      trajetoId: vehicle.trajetoId,
      sentido: vehicle.sentido,
      empresa: vehicle.empresa,
      etaMs,
      etaTexto: formatEta(etaMs),
      origem: antigo ? 'estimativa antiga' : origem,
      confiavel: !antigo
    })
  }

  arrivals.sort((a, b) => a.etaMs - b.etaMs)
  return arrivals.slice(0, Math.max(1, Math.min(20, limit)))
}
