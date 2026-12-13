import type { Status } from '../../domain/types'
import { countText } from '../../domain/format'

export function StatusFooter({
  status,
  loading,
  error
}: {
  status: Status | null
  loading: boolean
  error: boolean
}) {
  return (
    <footer className="shrink-0 border-t border-[var(--line)] px-4 py-2.5 safe-bottom">
      <p className="text-[10px] leading-snug text-[var(--muted)]">
        {error
          ? 'Status indisponível agora.'
          : loading
            ? 'Carregando status…'
            : status
              ? `${countText(status.veiculos, 'ônibus', 'ônibus')} · ${countText(status.linhas, 'linha', 'linhas')} · ${countText(status.pontos, 'parada', 'paradas')}`
              : 'Sem status da fonte.'}
      </p>
    </footer>
  )
}
