import { AlertTriangle, WifiOff } from 'lucide-react'

export function StaleNotice({ message, offline }: { message: string | null; offline: boolean }) {
  if (!message) return null
  return (
    <div className="pointer-events-none absolute left-3 right-3 top-[6.2rem] z-20 lg:top-[4.4rem]">
      <div className="pointer-events-auto flex max-w-md items-start gap-2 rounded-2xl border border-amber-500/30 bg-amber-50/95 px-3 py-2 text-[11px] font-semibold leading-snug text-amber-800 shadow-soft dark:bg-amber-500/10 dark:text-amber-300">
        {offline ? (
          <WifiOff size={13} className="mt-0.5 shrink-0" />
        ) : (
          <AlertTriangle size={13} className="mt-0.5 shrink-0" />
        )}
        <span>{message}</span>
      </div>
    </div>
  )
}
