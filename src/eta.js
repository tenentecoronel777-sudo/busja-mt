/**
 * Cálculo e formatação de estimativas de chegada (ETA).
 * Usa a previsão oficial da telemetria quando disponível e faz
 * uma estimativa geométrica como fallback.
 */

const WALK_SPEED_KMH = 8
const MAX_SPEED_KMH = 50
const DETOUR_FACTOR = 0.8

export function formatEta(ms) {
  if (ms === null || ms === undefined || !Number.isFinite(Number(ms))) return '—'
  const value = Number(ms)
  if (value < 45000) return 'agora'
  const minutes = Math.round(value / 60000)
  if (minutes < 60) return `${minutes} min`
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return `${hours} h ${String(rest).padStart(2, '0')}`
}

export function crowdLabel(value) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return 'não informada'
  const ratio = Number(value)
  if (ratio < 0.35) return 'leve'
  if (ratio < 0.75) return 'moderada'
  return 'cheia'
}

export function estimateByGeometry(vehicle, trajeto, stop) {
  const index = trajeto?.stopIds?.indexOf(stop?.id) ?? -1
  const target = index >= 0 ? trajeto.distances?.[index] : null
  const percentual = Number(vehicle?.percentual)
  if (!Number.isFinite(target) || !Number.isFinite(percentual)) return null

  const progress = (percentual / 100) * (trajeto.len || 0)
  const remaining = target - progress
  if (remaining < -50) return null

  const scheduledKmh = trajeto.min > 0 ? (trajeto.len / (trajeto.min * 60)) * 3.6 : 0
  const kmh = Math.min(MAX_SPEED_KMH, Math.max(vehicle.velocidade || 0, scheduledKmh, WALK_SPEED_KMH))
  const speedMs = (kmh / 3.6) * DETOUR_FACTOR
  return Math.max(0, (remaining / speedMs) * 1000)
}

export function arrivalsAtStop(context, stopId, nowMs, limit = 6) {
  const stop = context?.stopsById?.get?.(stopId)
  if (!stop) return []

  const now = Number(nowMs) || Date.now()
  const generated = Number(context.geradoEm) || now
  const rawAge = Math.max(0, now - generated)
  // Com o feed fora do ar, a idade real não pode zerar as previsões antigas.
  const age = Math.min(rawAge, 120000)
  const antigo = context.stale === true || rawAge > 120000
  const trajetos = context.trajetos || []

  const arrivals = []
  for (const vehicle of context.vehicles || []) {
    let eta = Number(vehicle.previsoes?.[stopId])
    let origem = 'telemetria'
    if (!Number.isFinite(eta)) {
      const trajeto = trajetos.find((t) => t.id === vehicle.trajetoId)
      eta = trajeto ? estimateByGeometry(vehicle, trajeto, stop) : null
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
