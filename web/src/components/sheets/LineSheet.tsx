import { ArrowRight, Star } from 'lucide-react'
import { directionColor } from '../../domain/palette'
import { kmText } from '../../domain/format'
import type { Line, RouteResult } from '../../domain/types'
import { EmptyState, Spinner } from '../ui/Bits'
import { LineBadge } from '../ui/LineBadge'
import { SheetDialog } from '../ui/SheetDialog'

export function LineSheet({
  line,
  open,
  route,
  loading,
  error,
  saved,
  activeVehicles,
  onClose,
  onToggleSave,
  onFocusDirection
}: {
  line: Line | null
  open: boolean
  route: RouteResult | null
  loading: boolean
  error: string | null
  saved: boolean
  activeVehicles: number
  onClose: () => void
  onToggleSave: (line: Line) => void
  onFocusDirection: (index: number) => void
}) {
  return (
    <SheetDialog
      open={open && Boolean(line)}
      onClose={onClose}
      title={line ? `Linha ${line.numero}` : 'Linha'}
      subtitle={line?.nome}
    >
      {line ? (
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <LineBadge numero={line.numero} size="lg" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold">{line.nome}</p>
              <p className="text-[11px] text-[var(--muted)]">
                {activeVehicles > 0 ? `${activeVehicles} ônibus ao vivo` : 'sem ônibus ao vivo agora'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onToggleSave(line)}
              aria-label={saved ? 'Remover dos favoritos' : 'Favoritar linha'}
              aria-pressed={saved}
              className="press grid h-9 w-9 place-items-center rounded-full border border-[var(--line)] text-[var(--muted)]"
            >
              <Star size={15} className={saved ? 'fill-brand-500 text-brand-500' : ''} />
            </button>
          </div>

          {loading ? (
            <div className="flex items-center justify-center gap-2 py-8 text-xs text-[var(--muted)]">
              <Spinner /> Carregando itinerário…
            </div>
          ) : error ? (
            <p className="rounded-2xl bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-400">{error}</p>
          ) : route && route.directions.length > 0 ? (
            <ul className="space-y-1.5">
              {route.directions.map((direction, index) => (
                <li key={direction.id}>
                  <button
                    type="button"
                    onClick={() => onFocusDirection(index)}
                    className="press flex w-full items-center gap-3 rounded-2xl border border-[var(--line)] px-3 py-2.5 text-left hover:bg-[var(--panel-soft)]"
                  >
                    <span
                      className="h-9 w-1.5 shrink-0 rounded-full"
                      style={{ background: directionColor(line.numero, index) }}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-bold">
                        {direction.headsign ?? direction.sentido ?? `Sentido ${index + 1}`}
                      </span>
                      <span className="mt-0.5 block text-[10px] text-[var(--muted)]">
                        {kmText(direction.km)}
                        {direction.min ? ` · ~${direction.min} min` : ''} · {direction.stops.length} paradas
                      </span>
                    </span>
                    <ArrowRight size={14} className="shrink-0 text-[var(--muted)]" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              icon={<ArrowRight size={18} />}
              title="Itinerário indisponível"
              description="A fonte não retornou o trajeto desta linha agora. Tente de novo em instantes."
            />
          )}

          <p className="text-[10px] leading-snug text-[var(--muted)]">
            Quilômetros e minutos vêm do GTFS (tabela oficial). Ao tocar num sentido, o trajeto é desenhado no mapa.
          </p>
        </div>
      ) : null}
    </SheetDialog>
  )
}
