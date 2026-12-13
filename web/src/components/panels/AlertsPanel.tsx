import { AlertTriangle, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import {
  alertKindInfo,
  TELEMETRY_NOTE,
  type FleetAlert,
  type FleetAlertKind
} from '../../domain/fleet'
import type { Vehicle } from '../../domain/types'
import { Chip, EmptyState } from '../ui/Bits'
import { LineBadge } from '../ui/LineBadge'

const ORDER: FleetAlertKind[] = ['stale', 'stopped', 'late', 'speed', 'unassigned']

export function AlertsPanel({
  alerts,
  counts,
  onSelectVehicle
}: {
  alerts: FleetAlert[]
  counts: Record<FleetAlertKind, number>
  onSelectVehicle: (vehicle: Vehicle) => void
}) {
  const [limit, setLimit] = useState(20)

  if (alerts.length === 0) {
    return (
      <EmptyState
        icon={<AlertTriangle size={20} />}
        title="Nenhum alerta agora"
        description="Nenhum ônibus com sinal velho, atraso alto ou velocidade suspeita neste momento."
      />
    )
  }

  return (
    <div className="pb-6">
      <div className="flex flex-wrap gap-1 px-2 pb-2 pt-1">
        {ORDER.filter((kind) => counts[kind] > 0).map((kind) => (
          <Chip key={kind} className={alertKindInfo[kind].chip}>
            {alertKindInfo[kind].label} · {counts[kind]}
          </Chip>
        ))}
      </div>

      <ul className="space-y-1">
        {alerts.slice(0, limit).map((alert) => (
          <li key={alert.key}>
            <button
              type="button"
              onClick={() => onSelectVehicle(alert.vehicle)}
              className="press flex w-full items-start gap-3 rounded-2xl px-2 py-2 text-left hover:bg-[var(--panel-soft)]"
            >
              <LineBadge numero={alert.vehicle.linhaNumero || alert.vehicle.prefixo || '—'} />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5">
                  <span className="truncate text-xs font-bold">{alert.title}</span>
                  <Chip className={alertKindInfo[alert.kind].chip}>{alertKindInfo[alert.kind].label}</Chip>
                </span>
                <span className="mt-0.5 block text-[11px] leading-snug text-[var(--muted)]">{alert.detail}</span>
              </span>
              <ChevronRight size={14} className="mt-1 shrink-0 text-[var(--muted)]" />
            </button>
          </li>
        ))}
      </ul>

      {alerts.length > limit ? (
        <button
          type="button"
          onClick={() => setLimit((value) => value + 20)}
          className="press mx-2 mt-2 w-[calc(100%-1rem)] rounded-2xl border border-[var(--line)] py-2 text-xs font-bold text-brand-600 dark:text-brand-300"
        >
          Mostrar mais ({alerts.length - limit})
        </button>
      ) : null}

      <p className="px-2 pt-3 text-[10px] leading-snug text-[var(--muted)]">{TELEMETRY_NOTE}</p>
    </div>
  )
}
