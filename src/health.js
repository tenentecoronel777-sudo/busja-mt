/**
 * Avaliação de "saúde" do ônibus a partir da telemetria disponível.
 * IMPORTANTE: não afirma avaria mecânica; sinaliza indícios/suspeitas.
 */

export const DEFAULT_HEALTH = {
  staleMs: 5 * 60 * 1000, // sem transmissão há 5 min => sem sinal
  stoppedThresholdMs: 8 * 60 * 1000, // parado há 8 min fora do ponto => suspeita
  movingKmh: 3,
  moveMeters: 25,
  terminalPct: 5 // 0-5% ou 95-100% = no ponto terminal
}

const LABELS = {
  ok: 'Em movimento',
  parado: 'Parado',
  sem_sinal: 'Sem sinal',
  fora_do_trajeto: 'Fora do trajeto',
  suspeita_parada: 'Parado fora do ponto — possível problema'
}

export function distanceMeters(lat1, lng1, lat2, lng2) {
  if (![lat1, lng1, lat2, lng2].every((n) => Number.isFinite(Number(n)))) return Infinity
  const rad = Math.PI / 180
  const dLat = (Number(lat2) - Number(lat1)) * rad
  const dLng = (Number(lng2) - Number(lng1)) * rad
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(Number(lat1) * rad) * Math.cos(Number(lat2) * rad) * Math.sin(dLng / 2) ** 2
  return 2 * 6371000 * Math.asin(Math.sqrt(a))
}

function atTerminal(vehicle, pct) {
  return pct !== null && pct !== undefined && (pct <= DEFAULT_HEALTH.terminalPct || pct >= 100 - DEFAULT_HEALTH.terminalPct)
}

export class HealthTracker {
  constructor(thresholds = {}) {
    this.thresholds = { ...DEFAULT_HEALTH, ...thresholds }
    this.memory = new Map()
  }

  update(vehicles, now = Date.now()) {
    const seen = new Set()
    const result = vehicles.map((vehicle) => {
      seen.add(vehicle.id)
      const previous = this.memory.get(vehicle.id)
      const moved = !previous ||
        distanceMeters(previous.lat, previous.lng, vehicle.lat, vehicle.lng) >= this.thresholds.moveMeters ||
        Math.abs((vehicle.percentual ?? 0) - (previous.percentual ?? 0)) >= 1
      const lastMovedAt = moved ? now : (previous?.lastMovedAt ?? now)

      const entry = { lat: vehicle.lat, lng: vehicle.lng, percentual: vehicle.percentual ?? 0, lastMovedAt, lastSeenAt: now }
      this.memory.set(vehicle.id, entry)

      const health = assessVehicleHealth(vehicle, now, entry, this.thresholds)
      return { ...vehicle, health }
    })

    for (const id of this.memory.keys()) {
      if (!seen.has(id)) this.memory.delete(id)
    }
    return result
  }
}

export function assessVehicleHealth(vehicle, now = Date.now(), history = null, thresholds = DEFAULT_HEALTH) {
  const reasons = []
  const transmittedAt = Number(vehicle.transmitidoEm) || null
  const ageMs = transmittedAt ? Math.max(0, now - transmittedAt) : Infinity
  const stale = ageMs >= thresholds.staleMs
  const offline = vehicle.online === false || !transmittedAt || stale
  const moving = Number(vehicle.velocidade) >= thresholds.movingKmh
  const pct = vehicle.percentual === null || vehicle.percentual === undefined ? null : Number(vehicle.percentual)
  const noTerminal = !atTerminal(vehicle, pct)
  const stoppedMs = history?.lastMovedAt ? Math.max(0, now - history.lastMovedAt) : 0

  if (offline) {
    reasons.push(!transmittedAt ? 'sem registro de transmissão' : (vehicle.online === false ? 'ignição/sinal indica offline' : `sem transmissão há ${Math.round(ageMs / 60000)} min`))
  }
  if (vehicle.foraCerca) reasons.push('fora da cerca/virtual do trajeto')

  let status = 'ok'
  if (offline) {
    status = 'sem_sinal'
  } else if (vehicle.foraCerca && !moving) {
    status = 'fora_do_trajeto'
  } else if (!moving && noTerminal && stoppedMs >= thresholds.stoppedThresholdMs) {
    status = 'suspeita_parada'
    reasons.push(`parado há ~${Math.round(stoppedMs / 60000)} min fora do ponto`)
  } else if (!moving) {
    status = 'parado'
  } else if (vehicle.foraCerca) {
    status = 'fora_do_trajeto'
  }

  const quebraSuspeita = status === 'fora_do_trajeto' || status === 'suspeita_parada'
  const semSinal = status === 'sem_sinal'

  return {
    status,
    label: LABELS[status],
    semSinal,
    quebraSuspeita,
    parado: !moving && !offline,
    foraDoTrajeto: Boolean(vehicle.foraCerca),
    sinalGPS: vehicle.sinalGPS ?? null,
    idadeTransmissaoMs: transmittedAt ? ageMs : null,
    stoppedMs,
    reasons
  }
}
