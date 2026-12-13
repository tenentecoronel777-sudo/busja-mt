import { delayText } from './format'
import type { Vehicle } from './types'

/** Estado observável de um veículo a partir do sinal de GPS. */
export type VehiclePhase = 'moving' | 'stopped' | 'stale'

export const phaseInfo: Record<
  VehiclePhase,
  { label: string; hint: string; dot: string; chip: string }
> = {
  moving: {
    label: 'Em movimento',
    hint: 'Sinal recente e velocidade acima de 3 km/h.',
    dot: 'bg-emerald-500',
    chip: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
  },
  stopped: {
    label: 'Parado',
    hint: 'Sinal recente, velocidade baixa. Pode ser terminal, semáforo ou trânsito.',
    dot: 'bg-amber-500',
    chip: 'bg-amber-500/10 text-amber-700 dark:text-amber-400'
  },
  stale: {
    label: 'Sem sinal',
    hint: 'Última posição conhecida tem mais de 5 minutos.',
    dot: 'bg-rose-500',
    chip: 'bg-rose-500/10 text-rose-700 dark:text-rose-400'
  }
}

export function vehiclePhase(
  vehicle: Pick<Vehicle, 'velocidade' | 'idadeSinal' | 'online'>
): VehiclePhase {
  const age = vehicle.idadeSinal ?? 0
  if (!vehicle.online || age >= 300) return 'stale'
  if ((vehicle.velocidade ?? 0) < 3) return 'stopped'
  return 'moving'
}

export function speedText(speed: number | null | undefined): string {
  if (speed === null || speed === undefined) return '—'
  const value = Number(speed)
  if (!Number.isFinite(value)) return '—'
  return `${Math.round(value)} km/h`
}

export function signalAgeText(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined) return 'sem info'
  const value = Number(seconds)
  if (!Number.isFinite(value)) return 'sem info'
  if (value < 10) return 'agora'
  if (value < 60) return `${Math.round(value)} s`
  if (value < 3_600) return `${Math.round(value / 60)} min`
  return `${Math.round(value / 3_600)} h`
}

export type FleetAlertKind = 'stale' | 'stopped' | 'late' | 'speed' | 'unassigned'

export const alertKindInfo: Record<FleetAlertKind, { label: string; chip: string }> = {
  stale: { label: 'sem sinal', chip: 'bg-rose-500/10 text-rose-700 dark:text-rose-400' },
  stopped: { label: 'parado', chip: 'bg-amber-500/10 text-amber-700 dark:text-amber-400' },
  late: { label: 'atraso', chip: 'bg-orange-500/10 text-orange-700 dark:text-orange-400' },
  speed: { label: 'velocidade', chip: 'bg-fuchsia-500/10 text-fuchsia-700 dark:text-fuchsia-400' },
  unassigned: { label: 'sem linha', chip: 'bg-slate-500/10 text-slate-600 dark:text-slate-400' }
}

export interface FleetAlert {
  key: string
  kind: FleetAlertKind
  severity: 'danger' | 'warn' | 'info'
  title: string
  detail: string
  vehicle: Vehicle
}

const severityOrder: Record<FleetAlert['severity'], number> = { danger: 0, warn: 1, info: 2 }

export function collectFleetAlerts(vehicles: Vehicle[]): {
  alerts: FleetAlert[]
  counts: Record<FleetAlertKind, number>
} {
  const alerts: FleetAlert[] = []
  const counts: Record<FleetAlertKind, number> = {
    stale: 0,
    stopped: 0,
    late: 0,
    speed: 0,
    unassigned: 0
  }

  const add = (
    vehicle: Vehicle,
    kind: FleetAlertKind,
    severity: FleetAlert['severity'],
    title: string,
    detail: string
  ) => {
    counts[kind] += 1
    alerts.push({ key: `${kind}:${vehicle.id}`, kind, severity, title, detail, vehicle })
  }

  for (const vehicle of vehicles) {
    const line = vehicle.linhaNumero || 'sem linha'
    const phase = vehiclePhase(vehicle)
    const age = vehicle.idadeSinal ?? 0
    const speed = vehicle.velocidade ?? 0

    if (phase === 'stale') {
      add(
        vehicle,
        'stale',
        'danger',
        'Ônibus sem sinal',
        `${line} · ${vehicle.prefixo} · última posição ${signalAgeText(age)}`
      )
    } else if (phase === 'stopped') {
      add(
        vehicle,
        'stopped',
        'info',
        'Ônibus parado',
        `${line} · ${vehicle.prefixo} · GPS ${signalAgeText(age)} atrás`
      )
    }

    if ((vehicle.atrasoMin ?? 0) >= 10) {
      add(vehicle, 'late', 'warn', 'Atraso alto', `${line} · ${vehicle.prefixo} · ${delayText(vehicle.atrasoMin)}`)
    }

    if (speed > 70) {
      add(vehicle, 'speed', 'warn', 'Velocidade suspeita', `${line} · ${vehicle.prefixo} · ${speedText(speed)}`)
    }

    if (!vehicle.linhaId && !vehicle.rotaEstimada && !vehicle.linhaNumero) {
      add(vehicle, 'unassigned', 'info', 'Linha não identificada', `${vehicle.prefixo} · GPS sem linha associada`)
    }
  }

  alerts.sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity])
  return { alerts, counts }
}

/** Aviso fixo: a telemetria não publica estado de defeito. */
export const TELEMETRY_NOTE =
  'A telemetria informa posição, velocidade e atraso. Ela não informa “quebrado”: “parado” pode ser terminal, semáforo ou trânsito.'
