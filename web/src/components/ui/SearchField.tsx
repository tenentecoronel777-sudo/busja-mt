import { LocateFixed, Search, X } from 'lucide-react'

export function SearchField({
  value,
  onChange,
  placeholder,
  disabled = false,
  onLocate,
  locating = false,
  showLocate = false
}: {
  value: string
  onChange: (value: string) => void
  placeholder: string
  disabled?: boolean
  onLocate?: () => void
  locating?: boolean
  showLocate?: boolean
}) {
  return (
    <div className="relative">
      <Search
        size={15}
        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)]"
      />
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
        placeholder={placeholder}
        aria-label={placeholder}
        className="h-10 w-full rounded-2xl border border-[var(--line)] bg-[var(--panel-soft)] pl-9 pr-10 text-sm text-[var(--ink)] outline-none transition-colors placeholder:text-[var(--muted)] focus:border-brand-500 disabled:opacity-60 [&::-webkit-search-cancel-button]:hidden"
      />
      {value ? (
        <button
          type="button"
          aria-label="Limpar busca"
          onClick={() => onChange('')}
          className="press absolute right-1.5 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-full text-[var(--muted)]"
        >
          <X size={14} />
        </button>
      ) : showLocate && onLocate ? (
        <button
          type="button"
          aria-label="Usar minha localização"
          onClick={onLocate}
          className="press absolute right-1.5 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-full text-brand-600 dark:text-brand-300"
        >
          <LocateFixed size={15} className={locating ? 'animate-spin' : ''} />
        </button>
      ) : null}
    </div>
  )
}
