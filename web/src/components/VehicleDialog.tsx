import {
  ArrowRight,
  BusFront,
  Clock,
  Gauge,
  MapPin,
  RefreshCw,
  Share2,
  Signal,
  TriangleAlert
} from 'lucide-react'
import type { ReactNode } from 'react'
import { formatDelay, formatSecondsAgo } from '../lib/format'
import type { Vehicle } from '../lib/types'
import { LineBadge } from './LineBadge'
import { Modal } from './Modal'

function Stat({
  icon,
  label,
  value,
  tone = 'normal'
}: {
  icon: ReactNode
  label: string
  value: string
  tone?: 'normal' | 'warn' | 'good'
}) {
  const color =
    tone === 'warn'
      ? 'text-amber-600 dark:text-amber-400'
      : tone === 'good'
        ? 'text-emerald-600 dark:text-emerald-400'
        : 'text-slate-800 dark:text-slate-100'
  return (
    <div className="rounded-xl bg-slate-50 px-2.5 py-2 dark:bg-slate-800/60">
      <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
        {icon}
        {label}
      </p>
      <p className={`mt-1 text-[13px] font-extrabold leading-tight ${color}`}>{value}</p>
    </div>
  )
}

export function VehicleDialog({
  vehicle,
  onClose,
  onOpenLine,
  onShare
}: {
  vehicle: Vehicle | null
  onClose: () => void
  onOpenLine: (vehicle: Vehicle) => void
  onShare: (vehicle: Vehicle) => void
}) {
  if (!vehicle) return null

  const numero = vehicle.linhaNumero || '—'
  const progresso =
    vehicle.percentual === null || vehicle.percentual === undefined
      ? null
      : Math.max(0, Math.min(100, vehicle.percentual))
  const idade = vehicle.idadeSinal ?? null
  const atraso = vehicle.atrasoMin ?? null
  const sinalBom = idade !== null && idade < 120

  return (
    <Modal
      open
      onClose={onClose}
      title={`Ônibus ${vehicle.prefixo || vehicle.id}`}
      subtitle={vehicle.empresa || 'Frota MTU'}
    >
      <div className="flex items-center gap-3">
        <LineBadge numero={numero} size="lg" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-extrabold text-slate-900 dark:text-slate-100">
            {vehicle.linhaNome || `Linha ${numero}`}
          </p>
          <p className="mt-0.5 truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">
            {vehicle.sentido ? `Sentido ${vehicle.sentido}` : 'Sentido não informado'}
            {vehicle.rotaEstimada ? ' · linha identificada pelo trajeto' : ''}
          </p>
        </div>
      </div>

      {progresso !== null && (
        <div className="mt-4">
          <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wide text-slate-400">
            <span>No itinerário</span>
            <span>{Math.round(progresso)}%</span>
          </div>
          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div
              className="h-full rounded-full bg-gradient-to-r from-brand-400 to-brand-600 transition-[width] duration-700"
              style={{ width: `${Math.max(2, progresso)}%` }}
            />
          </div>
        </div>
      )}

      <div className="mt-4 grid grid-cols-2 gap-2">
        <Stat
          icon={<Gauge size={11} />}
          label="Velocidade"
          value={`${Math.round(vehicle.velocidade || 0)} km/h`}
        />
        <Stat
          icon={<Signal size={11} />}
          label="Sinal"
          value={formatSecondsAgo(idade)}
          tone={sinalBom ? 'good' : 'warn'}
        />
        <Stat
          icon={<Clock size={11} />}
          label="Horário"
          value={formatDelay(atraso)}
          tone={atraso !== null && atraso > 2 ? 'warn' : 'normal'}
        />
        <Stat
          icon={<BusFront size={11} />}
          label="Prefixo"
          value={vehicle.prefixo || '—'}
        />
      </div>

      <div className="mt-4 rounded-2xl border border-slate-200 px-3 py-2.5 dark:border-slate-700">
        <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
          <MapPin size={11} /> Próxima parada
        </p>
        <p className="mt-1 text-sm font-semibold leading-snug text-slate-800 dark:text-slate-100">
          {vehicle.proximaParada || 'Não informada'}
        </p>
      </div>

      {!sinalBom && (
        <p className="mt-3 flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-[11px] font-medium leading-snug text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">
          <TriangleAlert size={14} className="mt-0.5 shrink-0" />
          O último sinal deste veículo está antigo. A posição pode estar defasada.
        </p>
      )}

      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <button
          type="button"
          onClick={() => onOpenLine(vehicle)}
          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-brand-700"
        >
          Ver linha e trajeto
          <ArrowRight size={14} />
        </button>
        <button
          type="button"
          onClick={() => onShare(vehicle)}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-bold text-slate-600 transition hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          <Share2 size={14} />
          Compartilhar
        </button>
      </div>

      <p className="mt-3 flex items-center justify-center gap-1 text-[10px] font-medium text-slate-400">
        <RefreshCw size={10} />
        Posição atualizada automaticamente
      </p>
    </Modal>
  )
}
