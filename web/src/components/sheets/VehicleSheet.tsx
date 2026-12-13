import { Navigation, Star } from 'lucide-react'
import { delayText, percentText } from '../../domain/format'
import {
  phaseInfo,
  signalAgeText,
  speedText,
  TELEMETRY_NOTE,
  vehiclePhase
} from '../../domain/fleet'
import type { SavedLine } from '../../domain/favorites'
import type { Vehicle } from '../../domain/types'
import { Chip, MetricTile } from '../ui/Bits'
import { LineBadge } from '../ui/LineBadge'
import { SheetDialog } from '../ui/SheetDialog'

export function VehicleSheet({
  vehicle,
  open,
  following,
  lineSaved,
  onClose,
  onToggleFollow,
  onToggleSaveLine
}: {
  vehicle: Vehicle | null
  open: boolean
  following: boolean
  lineSaved: boolean
  onClose: () => void
  onToggleFollow: () => void
  onToggleSaveLine: (line: SavedLine) => void
}) {
  const phase = vehicle ? vehiclePhase(vehicle) : 'stale'
  const info = phaseInfo[phase]

  return (
    <SheetDialog
      open={open && Boolean(vehicle)}
      onClose={onClose}
      title={vehicle ? `Ônibus ${vehicle.prefixo}` : 'Ônibus'}
      subtitle={
        vehicle
          ? `${vehicle.linhaNumero || 'sem linha'} · ${vehicle.destino ?? vehicle.linhaNome ?? 'destino não informado'}`
          : undefined
      }
    >
      {vehicle ? (
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <LineBadge numero={vehicle.linhaNumero || '—'} size="lg" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold">{vehicle.linhaNome ?? 'Linha não informada'}</p>
              <p className="truncate text-[11px] text-[var(--muted)]">
                {vehicle.empresa ?? 'Empresa não informada'} · {vehicle.placa ?? vehicle.prefixo}
              </p>
            </div>
            <Chip className={info.chip}>
              <span className={`h-1.5 w-1.5 rounded-full ${info.dot}`} />
              {info.label}
            </Chip>
          </div>

          <div className="rounded-2xl border border-[var(--line)] bg-[var(--panel-soft)] p-4">
            <div className="flex items-end justify-between gap-2">
              <div>
                <p className="text-[9px] font-bold uppercase tracking-[0.12em] text-[var(--muted)]">Velocidade</p>
                <p className="text-3xl font-black leading-none">{speedText(vehicle.velocidade)}</p>
              </div>
              <p className="text-right text-[11px] leading-snug text-[var(--muted)]">
                sinal {signalAgeText(vehicle.idadeSinal)}
                <br />
                {vehicle.online ? 'online' : 'offline'}
              </p>
            </div>
            {vehicle.percentual !== null && Number.isFinite(vehicle.percentual) ? (
              <div className="mt-3">
                <div className="h-1.5 overflow-hidden rounded-full bg-[var(--line)]">
                  <div
                    className="h-full rounded-full bg-brand-500"
                    style={{ width: percentText(vehicle.percentual) }}
                  />
                </div>
                <p className="mt-1 text-[10px] text-[var(--muted)]">
                  {percentText(vehicle.percentual)} do trajeto
                </p>
              </div>
            ) : null}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <MetricTile label="Atraso" value={delayText(vehicle.atrasoMin)} hint="pelo horário previsto" />
            <MetricTile label="Próximo ponto" value={vehicle.proximaParada ?? '—'} />
            <MetricTile label="Sentido" value={vehicle.sentido ?? '—'} />
            <MetricTile label="Destino" value={vehicle.destino ?? '—'} />
            <MetricTile
              label="Trajeto"
              value={vehicle.trajetoId ?? '—'}
              hint={vehicle.rotaEstimada ? 'rota estimada pela geometria' : 'informado pelo GPS'}
            />
            <MetricTile
              label="Coordenadas"
              value={
                <span className="text-xs">
                  {vehicle.lat.toFixed(4)}, {vehicle.lng.toFixed(4)}
                </span>
              }
            />
          </div>

          <p className="rounded-2xl bg-[var(--panel-soft)] px-3 py-2 text-[10px] leading-snug text-[var(--muted)]">
            {TELEMETRY_NOTE}
          </p>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={onToggleFollow}
              className="press flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-brand-600 px-3 py-2.5 text-xs font-bold text-white"
            >
              <Navigation size={14} />
              {following ? 'Parar de seguir' : 'Seguir no mapa'}
            </button>
            {vehicle.linhaNumero ? (
              <button
                type="button"
                onClick={() =>
                  onToggleSaveLine({
                    id: vehicle.linhaId ?? vehicle.linhaNumero,
                    numero: vehicle.linhaNumero,
                    nome: vehicle.linhaNome ?? 'Linha'
                  })
                }
                className="press flex items-center justify-center gap-1.5 rounded-2xl border border-[var(--line)] px-3 py-2.5 text-xs font-bold"
              >
                <Star size={14} className={lineSaved ? 'fill-brand-500 text-brand-500' : ''} />
                {lineSaved ? 'Favorita' : 'Favoritar'}
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </SheetDialog>
  )
}
