/** Alertas de chegada para linhas e pontos favoritos (lógica pura). */
export function buildAlerts({
  stopsById = new Map(),
  arrivalsByStop = {},
  lineNumbers = [],
  minutos = 5
} = {}) {
  const linhas = new Set((Array.isArray(lineNumbers) ? lineNumbers : []).map(String))
  const limite = Math.max(1, Math.min(60, Number(minutos) || 5)) * 60000
  const alerts = []

  for (const [stopId, arrivals] of Object.entries(arrivalsByStop || {})) {
    const stop = stopsById.get(stopId)
    for (const arrival of arrivals || []) {
      if (linhas.size && !linhas.has(String(arrival.linhaNumero))) continue
      if (!Number.isFinite(arrival.etaMs) || arrival.etaMs > limite) continue
      alerts.push({
        stopId,
        stopNome: stop?.nome || '',
        linhaNumero: arrival.linhaNumero,
        destino: arrival.destino || arrival.linhaNome || '',
        prefixo: arrival.prefixo,
        etaMs: arrival.etaMs,
        etaTexto: arrival.etaTexto,
        confiavel: arrival.confiavel !== false
      })
    }
  }

  return alerts.sort((a, b) => a.etaMs - b.etaMs).slice(0, 12)
}
