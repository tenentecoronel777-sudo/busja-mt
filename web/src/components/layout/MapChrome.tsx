import { Bus, Filter, Menu, Moon, Sun, Wifi, WifiOff } from 'lucide-react'
import { agoFromSeconds } from '../../domain/format'
import { IconButton } from '../ui/IconButton'

export function MapChrome({
  desktop,
  dark,
  online,
  count,
  ageSeconds,
  stale,
  onToggleTheme,
  onOpenFilters,
  onOpenMenu,
  onDiagnostics
}: {
  desktop: boolean
  dark: boolean
  online: boolean
  count: number
  ageSeconds: number | null
  stale: boolean
  onToggleTheme: () => void
  onOpenFilters: () => void
  onOpenMenu: () => void
  onDiagnostics?: () => void
}) {
  const tone = stale ? 'bg-amber-500' : 'bg-emerald-500'
  const connectionLabel = stale
    ? 'dados antigos'
    : ageSeconds === null
      ? 'sem dados'
      : 'ao vivo agora'
  const connectionTone = stale ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'

  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-30 flex items-start justify-between gap-2 p-3 safe-top">
      <div className="pointer-events-auto flex flex-col items-start gap-1.5">
        {!desktop ? (
          <div className="flex items-center gap-2 rounded-2xl border border-[var(--line)] glass px-2.5 py-1.5 shadow-soft">
            <span className="grid h-8 w-8 place-items-center rounded-xl bg-brand-600 text-white">
              <Bus size={16} />
            </span>
            <div className="leading-none">
              <p className="text-sm font-black tracking-tight">BusJá</p>
              <p className="mt-0.5 text-[9px] font-medium text-[var(--muted)]">Cuiabá · Várzea Grande</p>
            </div>
          </div>
        ) : null}

        <div className="flex items-center gap-2 rounded-full border border-[var(--line)] glass px-3 py-1.5 text-[11px] font-semibold shadow-soft">
          <span className="relative flex h-2 w-2">
            {!stale ? (
              <span className={`absolute inline-flex h-full w-full animate-ping rounded-full ${tone} opacity-60`} />
            ) : null}
            <span className={`relative inline-flex h-2 w-2 rounded-full ${tone}`} />
          </span>
          <span className={`font-bold ${connectionTone}`}>{connectionLabel}</span>
          <span>{count} ônibus</span>
          <span className="text-[var(--muted)]">
            · {ageSeconds === null ? 'sem dados' : agoFromSeconds(ageSeconds)}
          </span>
        </div>
        <IconButton
          label={online ? 'Diagnóstico da conexão' : 'Sem conexão'}
          onClick={onDiagnostics ?? (() => {})}
          className="text-[11px] px-2"
        >
          {online ? <Wifi size={16} /> : <WifiOff size={16} />}
        </IconButton>
      </div>

      <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-1.5">
        {!online ? (
          <span className="flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-1.5 text-[11px] font-bold text-amber-700 dark:text-amber-400">
            <WifiOff size={12} /> offline
          </span>
        ) : null}
        <IconButton label={dark ? 'Tema claro' : 'Tema escuro'} onClick={onToggleTheme}>
          {dark ? <Sun size={16} /> : <Moon size={16} />}
        </IconButton>
        <IconButton label="Filtros do mapa" onClick={onOpenFilters}>
          <Filter size={16} />
        </IconButton>
        <IconButton label="Menu" onClick={onOpenMenu}>
          <Menu size={16} />
        </IconButton>
      </div>
    </div>
  )
}
