import { AlertTriangle, Bus, MapPin, Star } from 'lucide-react'

export type PanelId = 'lines' | 'stops' | 'favorites' | 'alerts'

const TABS: Array<{ id: PanelId; label: string; icon: typeof Bus }> = [
  { id: 'lines', label: 'Linhas', icon: Bus },
  { id: 'stops', label: 'Paradas', icon: MapPin },
  { id: 'favorites', label: 'Favoritos', icon: Star },
  { id: 'alerts', label: 'Alertas', icon: AlertTriangle }
]

export function PanelTabs({
  active,
  onChange,
  alertCount
}: {
  active: PanelId
  onChange: (panel: PanelId) => void
  alertCount: number
}) {
  return (
    <div className="grid grid-cols-4 gap-1 rounded-2xl bg-[var(--panel-soft)] p-1" role="tablist">
      {TABS.map((tab) => {
        const Icon = tab.icon
        const selected = tab.id === active
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(tab.id)}
            className={`press relative flex flex-col items-center gap-0.5 rounded-xl px-1 py-1.5 text-[10px] font-bold transition-colors ${
              selected
                ? 'bg-[var(--panel)] text-brand-600 shadow-soft dark:text-brand-300'
                : 'text-[var(--muted)]'
            }`}
          >
            <Icon size={14} />
            {tab.label}
            {tab.id === 'alerts' && alertCount > 0 ? (
              <span className="absolute right-1 top-0.5 rounded-full bg-rose-500 px-1 text-[8px] font-black leading-3 text-white">
                {alertCount > 99 ? '99+' : alertCount}
              </span>
            ) : null}
          </button>
        )
      })}
    </div>
  )
}
