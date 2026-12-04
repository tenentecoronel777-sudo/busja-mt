export function formatDistance(meters: number | null | undefined): string {
  if (meters === null || meters === undefined || !Number.isFinite(Number(meters))) return ''
  const value = Number(meters)
  if (value < 1_000) return `${Math.round(value)} m`
  return `${(value / 1_000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} km`
}

export function formatAge(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return 'sem horário'
  const timestamp = Date.parse(iso)
  if (!Number.isFinite(timestamp)) return 'sem horário'
  const seconds = Math.max(0, Math.round((now - timestamp) / 1_000))
  if (seconds < 20) return 'agora'
  if (seconds < 60) return `há ${seconds} s`
  const minutes = Math.round(seconds / 60)
  if (minutes < 60) return `há ${minutes} min`
  const hours = Math.round(minutes / 60)
  return `há ${hours} h`
}

export function formatClock(iso: string | null | undefined): string {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
}

export function plural(count: number, singular: string, pluralForm: string): string {
  return count === 1 ? singular : pluralForm
}

export function formatKm(km: number | null | undefined): string {
  if (km === null || km === undefined || !Number.isFinite(Number(km))) return '—'
  return `${Number(km).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} km`
}
