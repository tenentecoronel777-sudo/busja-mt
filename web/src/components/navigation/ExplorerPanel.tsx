import type { ReactNode } from 'react'
import { PanelTabs, type PanelId } from './PanelTabs'
import { SearchField } from '../ui/SearchField'

const PLACEHOLDER: Record<PanelId, string> = {
  lines: 'Buscar linha…',
  stops: 'Buscar parada…',
  favorites: 'Favoritos salvos',
  alerts: 'Alertas da frota'
}

export function ExplorerPanel({
  panel,
  onPanelChange,
  query,
  onQueryChange,
  onLocate,
  locating,
  alertCount,
  children
}: {
  panel: PanelId
  onPanelChange: (panel: PanelId) => void
  query: string
  onQueryChange: (query: string) => void
  onLocate: () => void
  locating: boolean
  alertCount: number
  children: ReactNode
}) {
  const searchable = panel === 'lines' || panel === 'stops'

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="shrink-0 space-y-2 px-3 pb-2 pt-2">
        <SearchField
          value={query}
          onChange={onQueryChange}
          placeholder={PLACEHOLDER[panel]}
          disabled={!searchable}
          onLocate={onLocate}
          locating={locating}
          showLocate={panel === 'stops'}
        />
        <PanelTabs active={panel} onChange={onPanelChange} alertCount={alertCount} />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-2 thin-scroll">{children}</div>
    </div>
  )
}
