import type { VehiclePhase } from '../../domain/fleet'
import type { PerformanceMode } from '../../hooks/usePerformanceMode'
import { FiltersPanel } from '../panels/FiltersPanel'
import { SheetDialog } from '../ui/SheetDialog'

export function FiltersSheet({
  open,
  statuses,
  showStops,
  mode,
  detectedLite,
  lineLabel,
  onToggleStatus,
  onToggleStops,
  onMode,
  onClearLine,
  onClose
}: {
  open: boolean
  statuses: Record<VehiclePhase, boolean>
  showStops: boolean
  mode: PerformanceMode
  detectedLite: boolean
  lineLabel: string | null
  onToggleStatus: (phase: VehiclePhase) => void
  onToggleStops: () => void
  onMode: (mode: PerformanceMode) => void
  onClearLine: () => void
  onClose: () => void
}) {
  return (
    <SheetDialog open={open} onClose={onClose} title="Filtros do mapa" subtitle="O que aparece no mapa agora">
      <FiltersPanel
        statuses={statuses}
        showStops={showStops}
        mode={mode}
        detectedLite={detectedLite}
        lineLabel={lineLabel}
        onToggleStatus={onToggleStatus}
        onToggleStops={onToggleStops}
        onMode={onMode}
        onClearLine={onClearLine}
      />
    </SheetDialog>
  )
}
