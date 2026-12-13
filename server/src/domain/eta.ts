/**
 * Texto de chegada e estimativa simples por distância percorrida.
 * A unidade de entrada é milissegundos.
 */
export function formatEta(ms: number | null | undefined): string {
  if (ms === null || ms === undefined) return '—'
  const value = Number(ms)
  if (!Number.isFinite(value)) return '—'
  if (value < 45_000) return 'agora'
  const minutes = Math.round(value / 60_000)
  if (minutes < 60) return `${minutes} min`
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return `${hours} h ${String(rest).padStart(2, '0')}`
}

/** Tempo estimado para percorrer `remainingMeters` na velocidade informada. */
export function estimateEtaMs(remainingMeters: number, speedKmh: number): number {
  const distance = Math.max(0, Number(remainingMeters) || 0)
  const speed = Math.min(70, Math.max(8, Number(speedKmh) || 18))
  return (distance / (speed / 3.6)) * 1000
}
