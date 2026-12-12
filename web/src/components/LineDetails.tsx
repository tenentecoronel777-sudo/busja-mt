import { ArrowLeft, Bus, Clock, MapPin, Route, Share2, Star } from 'lucide-react'
import { directionColor } from '../lib/colors'
import { formatKm, formatSecondsAgo, plural } from '../lib/format'
import type { Line, RouteResult, Vehicle } from '../lib/types'
import { LineBadge } from './LineBadge'

function senseLabel(sentido: string): string {
  if (sentido === 'ida') return 'Ida'
  if (sentido === 'volta') return 'Volta'
  return 'Sentido único'
}

export function LineDetails({
  line,
  route,
  routeLoading,
  vehicles,
  onBack,
  onFocusDirection,
  favorite = false,
  onFavorite,
  onShare
}: {
  line: Line
  route: RouteResult | undefined
  routeLoading: boolean
  vehicles: Vehicle[]
  onBack: () => void
  onFocusDirection: (index: number) => void
  favorite?: boolean
  onFavorite?: () => void
  onShare?: () => void
}) {
  const activeVehicles = vehicles.filter(
    (vehicle) => vehicle.linhaId === line.id || vehicle.linhaNumero === line.numero
  )
  const directions = route?.directions ?? []
  const longestKm = directions.reduce((best, direction) => Math.max(best, direction.km ?? 0), 0)
  const agency = directions.find((direction) => direction.agency)?.agency ?? null
  const freshest = activeVehicles.reduce<number | null>((best, vehicle) => {
    const age = vehicle.idadeSinal ?? null
    if (age === null) return best
    return best === null ? age : Math.min(best, age)
  }, null)

  return (
    <div className="animate-slide-up">
      <button
        type="button"
        onClick={onBack}
        className="mb-3 inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-xs font-semibold text-slate-500 transition hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
      >
        <ArrowLeft size={14} />
        Todas as linhas
      </button>

      <div className="flex items-start gap-3">
        <LineBadge numero={line.numero} size="lg" />
        <div className="min-w-0 flex-1 pt-0.5">
          <h2 className="text-base font-extrabold leading-tight text-slate-900 dark:text-slate-100">
            {line.nome}
          </h2>
          <p className="mt-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Linha {line.numero} · Cuiabá / Várzea Grande
            {agency ? ` · ${agency}` : ''}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {onFavorite && (
            <button
              type="button"
              onClick={onFavorite}
              aria-label={favorite ? 'Remover das linhas favoritas' : 'Salvar linha'}
              aria-pressed={favorite}
              className={`grid h-8 w-8 place-items-center rounded-full transition ${
                favorite
                  ? 'bg-amber-50 text-amber-500 dark:bg-amber-500/10'
                  : 'text-slate-400 hover:bg-slate-100 hover:text-amber-500 dark:hover:bg-slate-800'
              }`}
            >
              <Star size={15} className={favorite ? 'fill-amber-400' : ''} />
            </button>
          )}
          {onShare && (
            <button
              type="button"
              onClick={onShare}
              aria-label="Compartilhar linha"
              className="grid h-8 w-8 place-items-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <Share2 size={15} />
            </button>
          )}
        </div>
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2">
        <div className="rounded-xl bg-slate-50 px-2.5 py-2 dark:bg-slate-800/60">
          <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
            <Bus size={11} /> Na rua
          </p>
          <p className="mt-1 text-sm font-extrabold text-slate-800 dark:text-slate-100">
            {activeVehicles.length}
          </p>
        </div>
        <div className="rounded-xl bg-slate-50 px-2.5 py-2 dark:bg-slate-800/60">
          <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
            <Route size={11} /> Itinerários
          </p>
          <p className="mt-1 text-sm font-extrabold text-slate-800 dark:text-slate-100">
            {directions.length || '—'}
          </p>
        </div>
        <div className="rounded-xl bg-slate-50 px-2.5 py-2 dark:bg-slate-800/60">
          <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
            <MapPin size={11} /> Maior trajeto
          </p>
          <p className="mt-1 text-sm font-extrabold text-slate-800 dark:text-slate-100">
            {longestKm ? formatKm(longestKm) : '—'}
          </p>
        </div>
      </div>

      {freshest !== null && (
        <p className="mt-2 px-1 text-[10px] font-medium text-slate-400">
          Último sinal da frota: {formatSecondsAgo(freshest)}
        </p>
      )}

      <div className="mt-4">
        <p className="px-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
          Itinerário
        </p>

        {routeLoading && (
          <div className="mt-2 space-y-2">
            {[0, 1].map((item) => (
              <div
                key={item}
                className="h-16 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800"
              />
            ))}
          </div>
        )}

        {!routeLoading && directions.length === 0 && (
          <p className="mt-2 rounded-2xl border border-dashed border-slate-200 px-3 py-4 text-xs leading-relaxed text-slate-500 dark:border-slate-700 dark:text-slate-400">
            O itinerário desta linha ainda não está disponível na base pública.
          </p>
        )}

        <div className="stagger-in mt-2 space-y-2">
          {directions.map((direction, index) => {
            const color = directionColor(line.numero, index)
            const first = direction.stops[0]?.nome
            const last = direction.stops[direction.stops.length - 1]?.nome
            const endpoint =
              direction.headsign || (first && last ? `${first} → ${last}` : 'Itinerário')
            return (
              <button
                key={direction.id}
                type="button"
                onClick={() => onFocusDirection(index)}
                className="group flex w-full items-center gap-3 rounded-2xl border border-slate-200 bg-white px-3 py-2.5 text-left transition hover:border-slate-300 hover:shadow-soft dark:border-slate-700 dark:bg-slate-800/50 dark:hover:border-slate-600"
              >
                <span
                  className="mt-0.5 h-8 w-1.5 shrink-0 rounded-full"
                  style={{ background: color }}
                  aria-hidden
                />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span
                      className="rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white"
                      style={{ background: color }}
                    >
                      {senseLabel(direction.sentido)}
                    </span>
                    <span className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">
                      {endpoint}
                    </span>
                  </span>
                  <span className="mt-1 flex items-center gap-2.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <MapPin size={11} />
                      {direction.stops.length} {plural(direction.stops.length, 'parada', 'paradas')}
                    </span>
                    {direction.km ? <span>{formatKm(direction.km)}</span> : null}
                    {direction.min ? (
                      <span className="inline-flex items-center gap-1">
                        <Clock size={11} />
                        {Math.round(direction.min)} min
                      </span>
                    ) : null}
                  </span>
                </span>
              </button>
            )
          })}
        </div>
      </div>

      {activeVehicles.length === 0 && (
        <p className="mt-4 rounded-2xl bg-amber-50 px-3 py-2.5 text-[11px] font-medium leading-relaxed text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">
          Nenhum veículo desta linha está transmitindo agora. O itinerário continua disponível.
        </p>
      )}
    </div>
  )
}
