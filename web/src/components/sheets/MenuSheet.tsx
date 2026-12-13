import { Download, Info, MessageCircle, Smartphone } from 'lucide-react'
import type { DonationInfo, Status, VersionInfo } from '../../domain/types'
import { Chip } from '../ui/Bits'
import { SheetDialog } from '../ui/SheetDialog'
import { DonationCard } from '../panels/DonationCard'

export function MenuSheet({
  open,
  onClose,
  donation,
  donationLoading,
  donationError,
  version,
  status,
  canInstall,
  installed,
  onInstall
}: {
  open: boolean
  onClose: () => void
  donation: DonationInfo | null
  donationLoading: boolean
  donationError: string | null
  version: VersionInfo | null
  status: Status | null
  canInstall: boolean
  installed: boolean
  onInstall: () => void
}) {
  return (
    <SheetDialog open={open} onClose={onClose} title="BusJá" subtitle="Apoio, instalação e informações">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="rounded-full bg-brand-600 px-2.5 py-1 text-[10px] font-black text-white">
            v{version?.version ?? '2.0.0'}
          </span>
          <Chip className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
            {status?.veiculos ?? 0} ônibus ao vivo
          </Chip>
          {status?.stale ? (
            <Chip className="bg-amber-500/10 text-amber-700 dark:text-amber-400">dados atrasados</Chip>
          ) : null}
        </div>

        {canInstall && !installed ? (
          <button
            type="button"
            onClick={onInstall}
            className="press flex w-full items-center gap-3 rounded-2xl border border-brand-500/30 bg-brand-500/10 px-3 py-3 text-left"
          >
            <Smartphone size={18} className="shrink-0 text-brand-600 dark:text-brand-300" />
            <span className="min-w-0 flex-1">
              <span className="block text-xs font-bold">Instalar o BusJá</span>
              <span className="block text-[10px] text-[var(--muted)]">
                Abre como app e guarda a última tela para usar offline.
              </span>
            </span>
            <Download size={15} className="shrink-0 text-[var(--muted)]" />
          </button>
        ) : null}

        <DonationCard donation={donation} loading={donationLoading} error={donationError} />

        <section className="flex items-center gap-3 rounded-2xl border border-[var(--line)] p-3.5">
          <MessageCircle size={16} className="shrink-0 text-emerald-600" />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold">Grupo do WhatsApp</p>
            <p className="text-[10px] text-[var(--muted)]">Avisos de novidades e mudanças. Em breve.</p>
          </div>
          <Chip className="bg-[var(--panel-soft)] text-[var(--muted)]">em breve</Chip>
        </section>

        <section className="rounded-2xl border border-[var(--line)] p-3.5">
          <div className="flex items-center gap-2">
            <Info size={15} className="text-[var(--muted)]" />
            <h3 className="text-xs font-bold">Sobre os dados</h3>
          </div>
          <p className="mt-1.5 text-[10px] leading-relaxed text-[var(--muted)]">
            Fonte: {version?.source ?? 'MTU/Cittati (GTFS + GPS)'}. Cidade:{' '}
            {version?.city ?? 'Cuiabá / Várzea Grande - MT'}. Projeto não oficial, sem vínculo com prefeituras ou
            empresas de transporte. Não use para decisões de segurança.
          </p>
          <p className="mt-1.5 text-[10px] leading-relaxed text-[var(--muted)]">
            Mapa com tiles da Esri. O tempo real só aparece onde a fonte publica GPS. Posição parada não significa
            ônibus quebrado.
          </p>
        </section>
      </div>
    </SheetDialog>
  )
}
