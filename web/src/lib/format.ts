/** Alguns nomes do GTFS vêm como código numérico; troca por rótulo legível. */
export function stopLabel(nome: string | null | undefined): string {
  const value = (nome ?? '').trim()
  if (!value || /^\d+$/.test(value)) return 'Ponto de ônibus'
  return value
}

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

export function formatSecondsAgo(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(Number(seconds))) return '—'
  const value = Math.max(0, Math.round(Number(seconds)))
  if (value < 20) return 'agora'
  if (value < 60) return `há ${value} s`
  const minutes = Math.round(value / 60)
  if (minutes < 60) return `há ${minutes} min`
  const hours = Math.round(minutes / 60)
  return `há ${hours} h`
}

export function formatDelay(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined || !Number.isFinite(Number(minutes))) return '—'
  const value = Math.round(Number(minutes))
  if (Math.abs(value) < 1) return 'no horário'
  if (value > 0) return `${value} min atrasado`
  return `${Math.abs(value)} min adiantado`
}
