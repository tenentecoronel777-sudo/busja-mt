import { MessageCircle, Sparkles } from 'lucide-react'
import { CHANGELOG } from '../lib/changelog'
import { Modal } from './Modal'

export function NewsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Novidades do BusJá"
      subtitle="O que mudou nas últimas versões"
    >
      <div className="rounded-2xl bg-gradient-to-br from-brand-500 via-brand-600 to-sky-700 p-4 text-white shadow-soft">
        <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-white/80">
          <Sparkles size={13} />
          atualização 1.3.1
        </div>
        <p className="mt-1 text-sm font-extrabold leading-snug">
          Cada ônibus ligado ao seu trajeto, com desenho novo e detalhes ao tocar.
        </p>
        <p className="mt-1 text-[11px] leading-relaxed text-white/80">
          Linha, sentido, próxima parada e previsão calculada pela geometria em Cuiabá e Várzea
          Grande.
        </p>
      </div>

      <div className="relative mt-4 space-y-3 pl-4">
        <span
          className="absolute bottom-3 left-[5px] top-3 w-px bg-gradient-to-b from-brand-300 via-slate-200 to-transparent dark:from-brand-500/60 dark:via-slate-700"
          aria-hidden
        />
        {CHANGELOG.map((release, index) => (
          <section
            key={`${release.version}-${release.date}`}
            className="relative rounded-2xl border border-slate-200 bg-white p-3.5 dark:border-slate-700 dark:bg-slate-800/50"
          >
            <span
              className={`absolute -left-4 top-4 h-2.5 w-2.5 rounded-full ring-4 ring-white dark:ring-slate-900 ${
                index === 0 ? 'bg-brand-500' : 'bg-slate-300 dark:bg-slate-600'
              }`}
              aria-hidden
            />
            <div className="flex items-center gap-2">
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                  index === 0
                    ? 'bg-brand-500 text-white'
                    : 'bg-slate-100 text-slate-500 dark:bg-slate-700 dark:text-slate-300'
                }`}
              >
                v{release.version}
              </span>
              {index === 0 && (
                <span className="text-[10px] font-bold uppercase tracking-wide text-brand-600 dark:text-brand-300">
                  mais recente
                </span>
              )}
              <span className="ml-auto text-[10px] font-medium text-slate-400">{release.date}</span>
            </div>
            <p className="mt-2 text-xs font-extrabold text-slate-800 dark:text-slate-100">
              {release.title}
            </p>
            <ul className="mt-1.5 space-y-1">
              {release.items.map((item) => (
                <li
                  key={item}
                  className="flex gap-2 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400"
                >
                  <span className="mt-[5px] h-1 w-1 shrink-0 rounded-full bg-brand-400" aria-hidden />
                  {item}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <div className="mt-4 overflow-hidden rounded-2xl border border-emerald-200 bg-emerald-50 dark:border-emerald-500/30 dark:bg-emerald-500/10">
        <div className="flex items-start gap-3 p-3.5">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-emerald-500 text-white shadow-sm">
            <MessageCircle size={17} />
          </span>
          <div>
            <p className="text-xs font-extrabold text-emerald-800 dark:text-emerald-300">
              Grupo no WhatsApp em breve
            </p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-emerald-700/80 dark:text-emerald-200/70">
              Vamos criar um grupo para avisos de linhas, sugestões e novidades do BusJá. O link
              será publicado aqui quando estiver pronto.
            </p>
          </div>
        </div>
      </div>
    </Modal>
  )
}
