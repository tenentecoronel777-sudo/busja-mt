/** Textos curtos em pt-BR usados em toda a interface. */

const numberPtBr = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 })

export function stopName(raw: string | null | undefined): string {
  const name = (raw ?? '').trim()
  if (!name || /^\d+$/.test(name)) return 'Ponto de ônibus'
  return name
}

export function distanceText(meters: number | null | undefined): string {
  if (meters === null || meters === undefined) return ''
  const value = Number(meters)
  if (!Number.isFinite(value)) return ''
  if (value < 1_000) return `${Math.round(value)} m`
  return `${numberPtBr.format(value / 1_000)} km`
}

export function kmText(km: number | null | undefined): string {
  if (km === null || km === undefined) return '—'
  const value = Number(km)
  if (!Number.isFinite(value)) return '—'
  return `${numberPtBr.format(value)} km`
}

function shortAge(seconds: number): string {
  if (seconds < 20) return 'agora'
  if (seconds < 60) return `há ${Math.round(seconds)} s`
  const minutes = Math.round(seconds / 60)
  if (minutes < 60) return `há ${minutes} min`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `há ${hours} h`
  const days = Math.round(hours / 24)
  return `há ${days} d`
}

export function agoFromSeconds(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined) return 'sem dados'
  const value = Number(seconds)
  if (!Number.isFinite(value)) return 'sem dados'
  return shortAge(Math.max(0, value))
}

export function agoFromIso(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return 'sem horário'
  const timestamp = Date.parse(iso)
  if (!Number.isFinite(timestamp)) return 'sem horário'
  return shortAge(Math.max(0, Math.round((now - timestamp) / 1_000)))
}

export function clockTime(value: string | number | Date | null | undefined): string {
  if (value === null || value === undefined) return '—'
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
}

export function delayText(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined) return '—'
  const value = Number(minutes)
  if (!Number.isFinite(value)) return '—'
  const rounded = Math.round(value)
  if (Math.abs(rounded) < 1) return 'no horário'
  return rounded > 0 ? `${rounded} min atrasado` : `${Math.abs(rounded)} min adiantado`
}

export function pluralize(count: number, singular: string, plural: string): string {
  return count === 1 ? singular : plural
}

export function countText(count: number, singular: string, plural: string): string {
  return `${count} ${pluralize(count, singular, plural)}`
}

export function percentText(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—'
  const number = Number(value)
  if (!Number.isFinite(number)) return '—'
  return `${Math.round(Math.min(100, Math.max(0, number)))}%`
}
