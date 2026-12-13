import type { ReactNode } from 'react'
import { Bus } from 'lucide-react'

export function Sidebar({ children, footer }: { children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="flex h-full min-h-0 flex-col bg-[var(--panel)]">
      <header className="shrink-0 border-b border-[var(--line)] px-4 pb-3 pt-4 safe-top">
        <div className="flex items-center gap-2.5">
          <span className="grid h-10 w-10 place-items-center rounded-2xl bg-brand-600 text-white shadow-soft">
            <Bus size={19} />
          </span>
          <div className="min-w-0 flex-1 leading-none">
            <p className="text-lg font-black tracking-tight">BusJá</p>
            <p className="mt-1 text-[10px] font-medium text-[var(--muted)]">Cuiabá · Várzea Grande</p>
          </div>
          <span className="rounded-full bg-brand-500/10 px-2 py-1 text-[9px] font-bold text-brand-600 dark:text-brand-300">
            MT
          </span>
        </div>
      </header>
      <div className="flex min-h-0 flex-1 flex-col">{children}</div>
      {footer}
    </div>
  )
}
