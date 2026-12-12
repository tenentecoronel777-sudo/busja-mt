import { BusFront, Database, ExternalLink, Heart, MapPinned, ShieldCheck } from 'lucide-react'
import { Logo } from './Logo'
import { Modal } from './Modal'

export function AboutDialog({
  open,
  onClose,
  version,
  onOpenDonation
}: {
  open: boolean
  onClose: () => void
  version: string
  onOpenDonation: () => void
}) {
  return (
    <Modal open={open} onClose={onClose} title="Sobre o BusJá" subtitle={`Versão ${version}`}>
      <div className="flex items-center gap-3">
        <Logo />
      </div>

      <p className="mt-4 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
        O BusJá é um monitor independente dos ônibus de <strong>Cuiabá e Várzea Grande</strong>.
        Mostra as posições em tempo real, o itinerário de cada linha e a previsão de chegada nos
        pontos.
      </p>

      <div className="mt-4 space-y-3">
        <div className="flex gap-3 rounded-2xl bg-slate-50 p-3 dark:bg-slate-800/60">
          <MapPinned size={18} className="mt-0.5 shrink-0 text-brand-500" />
          <div>
            <p className="text-xs font-bold text-slate-800 dark:text-slate-100">Mapa ao vivo</p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
              Posições atualizadas a cada 10 a 20 segundos, com a cor de cada linha e os dois sentidos
              do itinerário.
            </p>
          </div>
        </div>

        <div className="flex gap-3 rounded-2xl bg-slate-50 p-3 dark:bg-slate-800/60">
          <Database size={18} className="mt-0.5 shrink-0 text-brand-500" />
          <div>
            <p className="text-xs font-bold text-slate-800 dark:text-slate-100">Fonte dos dados</p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
              Horários e posições da frota MTU/Cittati, via{' '}
              <a
                href="https://mapamtu.hopto.org"
                target="_blank"
                rel="noreferrer noopener"
                className="inline-flex items-center gap-0.5 font-semibold text-brand-600 hover:underline dark:text-brand-300"
              >
                mapa MTU
                <ExternalLink size={10} />
              </a>
              . O BusJá não é o site oficial do transporte municipal.
            </p>
          </div>
        </div>

        <div className="flex gap-3 rounded-2xl bg-slate-50 p-3 dark:bg-slate-800/60">
          <ShieldCheck size={18} className="mt-0.5 shrink-0 text-brand-500" />
          <div>
            <p className="text-xs font-bold text-slate-800 dark:text-slate-100">Privacidade</p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
              Não pedimos cadastro para usar o mapa. A localização, quando autorizada, fica apenas
              no seu aparelho e serve para mostrar paradas próximas.
            </p>
          </div>
        </div>
      </div>

      <div className="mt-4 rounded-2xl border border-dashed border-slate-200 p-3 text-[11px] leading-relaxed text-slate-500 dark:border-slate-700 dark:text-slate-400">
        <p className="flex items-center gap-1.5 font-bold text-slate-700 dark:text-slate-200">
          <BusFront size={13} />
          Projeto independente
        </p>
        <p className="mt-1">
          Os horários podem variar por trânsito, clima e operação. Confirme sempre no ponto. Este
          site não vende passagens e não recebe dados de cartão.
        </p>
      </div>

      <button
        type="button"
        onClick={() => {
          onClose()
          onOpenDonation()
        }}
        className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-rose-50 px-4 py-2.5 text-xs font-bold text-rose-600 transition hover:bg-rose-100 dark:bg-rose-500/10 dark:text-rose-300 dark:hover:bg-rose-500/20"
      >
        <Heart size={14} />
        Apoiar o projeto com Pix
      </button>

      <p className="mt-4 text-center text-[10px] font-medium text-slate-400">
        BusJá v{version} · feito para quem espera o ônibus
      </p>
    </Modal>
  )
}
