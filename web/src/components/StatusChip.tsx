import type { Status } from '../lib/types'
import { formatAge } from '../lib/format'

export function StatusChip({
  status,
  now,
  compact = false,
  offline = false
}: {
  status: Status | undefined
  now: number
  compact?: boolean
  offline?: boolean
}) {
  if (!status) {
    if (offline) {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-100 px-2.5 py-1 text-[11px] font-semibold text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
          <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
          sem conexão
        </span>
      )
    }
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-500 dark:bg-slate-800 dark:text-slate-400">
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-slate-400" />
        conectando
      </span>
    )
  }

  if (status.stale || offline) {
    return (
      <span
        className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-semibold text-amber-700 dark:bg-amber-500/15 dark:text-amber-300"
        title={`Última atualização: ${formatAge(status.geradoEm, now)}`}
      >
        <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
        {compact ? 'atrasado' : `dados ${formatAge(status.geradoEm, now)}`}
      </span>
    )
  }

  if (!status.online) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-100 px-2.5 py-1 text-[11px] font-semibold text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
        <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
        sem sinal
      </span>
    )
  }

  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
      title={`Atualizado ${formatAge(status.geradoEm, now)}`}
    >
      <span className="relative flex h-1.5 w-1.5">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-60" />
        <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-600" />
      </span>
      ao vivo{!compact && ` · ${status.veiculos} ônibus`}
    </span>
  )
}
