/** Leitura tolerante de query strings do Express. */

export function queryText(value: unknown): string {
  if (Array.isArray(value)) return String(value[0] ?? '')
  return typeof value === 'string' ? value : ''
}

export function queryNumber(value: unknown): number | null {
  const raw = queryText(value).trim()
  if (!raw) return null
  const parsed = Number(raw)
  return Number.isFinite(parsed) ? parsed : null
}

export function queryList(value: unknown): string[] {
  return queryText(value)
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
}
