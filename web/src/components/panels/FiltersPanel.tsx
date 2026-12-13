import { Check, MapPin } from 'lucide-react'
import { phaseInfo, type VehiclePhase } from '../../domain/fleet'
import type { PerformanceMode } from '../../hooks/usePerformanceMode'
import { Segmented } from '../ui/Bits'

const PHASES: VehiclePhase[] = ['moving', 'stopped', 'stale']

export function FiltersPanel({
  statuses,
  showStops,
  mode,
  detectedLite,
  lineLabel,
  onToggleStatus,
  onToggleStops,
  onMode,
  onClearLine
}: {
  statuses: Record<VehiclePhase, boolean>
  showStops: boolean
  mode: PerformanceMode
  detectedLite: boolean
  lineLabel: string | null
  onToggleStatus: (phase: VehiclePhase) => void
  onToggleStops: () => void
  onMode: (mode: PerformanceMode) => void
  onClearLine: () => void
}) {
  return (
    <div className="space-y-5">
      <section>
        <h3 className="pb-1 text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--muted)]">
          Ônibus por estado
        </h3>
        <div className="space-y-1">
          {PHASES.map((phase) => {
            const info = phaseInfo[phase]
            return (
              <button
                key={phase}
                type="button"
                aria-pressed={statuses[phase]}
                onClick={() => onToggleStatus(phase)}
                className="press flex w-full items-center gap-3 rounded-2xl px-2 py-2 text-left hover:bg-[var(--panel-soft)]"
              >
                <span
                  className={`grid h-5 w-5 place-items-center rounded-md border ${
                    statuses[phase]
                      ? 'border-brand-600 bg-brand-600 text-white'
                      : 'border-[var(--line)]'
                  }`}
                >
                  {statuses[phase] ? <Check size={12} /> : null}
                </span>
                <span className={`h-2 w-2 rounded-full ${info.dot}`} />
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-bold">{info.label}</span>
                  <span className="block text-[10px] leading-snug text-[var(--muted)]">{info.hint}</span>
                </span>
              </button>
            )
          })}
        </div>
      </section>

      <section>
        <h3 className="pb-1 text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--muted)]">
          Camadas
        </h3>
        <button
          type="button"
          aria-pressed={showStops}
          onClick={onToggleStops}
          className="press flex w-full items-center gap-3 rounded-2xl px-2 py-2 text-left hover:bg-[var(--panel-soft)]"
        >
          <span
            className={`grid h-5 w-5 place-items-center rounded-md border ${
              showStops ? 'border-brand-600 bg-brand-600 text-white' : 'border-[var(--line)]'
            }`}
          >
            {showStops ? <Check size={12} /> : null}
          </span>
          <MapPin size={13} className="text-[var(--muted)]" />
          <span className="flex-1 text-xs font-bold">Paradas no mapa</span>
        </button>
      </section>

      <section>
        <h3 className="pb-1 text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--muted)]">
          Desempenho
        </h3>
        <Segmented
          label="Modo de desempenho"
          value={mode}
          onChange={onMode}
          options={[
            { value: 'auto', label: 'Automático' },
            { value: 'lite', label: 'Leve' },
            { value: 'full', label: 'Completo' }
          ]}
        />
        <p className="px-1 pt-1.5 text-[10px] leading-snug text-[var(--muted)]">
          O automático detectou {detectedLite ? 'um aparelho limitado' : 'um aparelho capaz'} agora. O modo leve
          reduz marcadores, animações e a frequência de atualização.
        </p>
      </section>

      {lineLabel ? (
        <section className="flex items-center gap-2 rounded-2xl border border-brand-500/30 bg-brand-500/10 px-3 py-2">
          <span className="min-w-0 flex-1 truncate text-xs font-bold">Linha em destaque: {lineLabel}</span>
          <button
            type="button"
            onClick={onClearLine}
            className="press rounded-full bg-[var(--panel)] px-2.5 py-1 text-[10px] font-bold"
          >
            Limpar
          </button>
        </section>
      ) : null}
    </div>
  )
}
