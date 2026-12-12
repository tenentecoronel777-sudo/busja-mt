import { ChevronRight, Sparkles, X } from 'lucide-react'
import { useState } from 'react'

const DISMISS_KEY = 'busja.news.dismissed.1.3.1'

export function NewsBanner({ onOpen }: { onOpen: () => void }) {
  const [hidden, setHidden] = useState(() => {
    try {
      return localStorage.getItem(DISMISS_KEY) === '1'
    } catch {
      return false
    }
  })

  if (hidden) return null

  const dismiss = () => {
    setHidden(true)
    try {
      localStorage.setItem(DISMISS_KEY, '1')
    } catch {
      // Sem localStorage o banner volta na próxima visita.
    }
  }

  return (
    <div className="anim-enter-up mb-2 overflow-hidden rounded-2xl border border-brand-200/80 bg-gradient-to-br from-brand-50 via-white to-sky-50 p-3 dark:border-brand-500/30 dark:from-brand-500/10 dark:via-slate-900 dark:to-sky-500/10">
      <div className="flex items-start gap-2.5">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-brand-500 to-sky-600 text-white shadow-sm">
          <Sparkles size={15} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-extrabold text-slate-800 dark:text-slate-100">
            Novidades da versão 1.3.1
          </p>
          <p className="mt-0.5 text-[10px] leading-relaxed text-slate-500 dark:text-slate-400">
            Mais ônibus identificados, desenho novo no mapa e favoritos.
          </p>
          <button
            type="button"
            onClick={onOpen}
            className="press mt-1.5 inline-flex items-center gap-0.5 rounded-full bg-white px-2.5 py-1 text-[10px] font-bold text-brand-700 shadow-sm ring-1 ring-brand-200 dark:bg-slate-800 dark:text-brand-300 dark:ring-brand-500/40"
          >
            Ver novidades
            <ChevronRight size={11} />
          </button>
        </div>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Fechar aviso de novidades"
          className="press grid h-6 w-6 shrink-0 place-items-center rounded-full text-slate-400 hover:bg-white/70 hover:text-slate-600 dark:hover:bg-slate-800"
        >
          <X size={13} />
        </button>
      </div>
    </div>
  )
}
