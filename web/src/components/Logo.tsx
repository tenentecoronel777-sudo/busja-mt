import { BusFront } from 'lucide-react'

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-brand-400 to-brand-600 text-white shadow-soft">
        <BusFront size={22} strokeWidth={2.4} aria-hidden />
      </div>
      <div className="leading-none">
        <p className="text-lg font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
          BusJá
        </p>
        {!compact && (
          <p className="mt-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Cuiabá · Várzea Grande
          </p>
        )}
      </div>
    </div>
  )
}
