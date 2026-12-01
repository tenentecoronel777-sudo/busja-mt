import { CONFIG } from './config.js'
import { normalizeNetwork, normalizeVehicles, parseFeedTime, fold } from './normalize.js'
import { arrivalsAtStop } from './eta.js'
import { decodePolyline } from './polyline.js'
import { buildAlerts } from './alerts.js'
import { HealthTracker } from './health.js'

/** Busca JSON com timeout e headers seguros. Sem dependências externas. */
export async function fetchJson(url, timeoutMs = CONFIG.requestTimeoutMs) {
  const response = await fetch(url, {
    headers: { Accept: 'application/json', 'User-Agent': 'BusJa/1.0 (+monitor local)' },
    signal: AbortSignal.timeout(timeoutMs)
  })
  if (!response.ok) throw new Error(`HTTP ${response.status} em ${url}`)
  return response.json()
}

const emptyNetwork = () => normalizeNetwork(null)

/**
 * Serviço com cache em memória. Nunca derruba a aplicação se o feed falhar:
 * reaproveita o último snapshot e marca `stale`.
 */
export function createService({ fetchJson: fetcher = fetchJson, config = CONFIG, now = () => Date.now() } = {}) {
  let network = null
  let networkAt = 0
  let networkPromise = null
  let networkError = null
  let live = []
  let hasLive = false
  let liveAt = 0
  let livePromise = null
  let generatedAt = 0
  let stale = false
  let liveError = null
  let fetchedCount = 0
  const healthTracker = new HealthTracker()

  async function getNetwork(force = false) {
    if (network && !force && now() - networkAt < config.networkTtlMs) return network
    if (networkPromise) return networkPromise
    networkPromise = (async () => {
      try {
        const raw = await fetcher(config.redeUrl)
        const next = normalizeNetwork(raw)
        if (!next.lines.length || !next.stops.length) throw new Error('Rede vazia')
        network = next
        networkAt = now()
        networkError = null
        return network
      } catch (error) {
        networkError = error.message
        if (!network) network = emptyNetwork()
        return network
      } finally {
        networkPromise = null
      }
    })()
    return networkPromise
  }

  async function getLive(force = false) {
    if (hasLive && !force && now() - liveAt < config.liveTtlMs) return { vehicles: live, generatedAt, stale }
    if (livePromise) return livePromise
    livePromise = (async () => {
      try {
        const raw = await fetcher(config.veiculosUrl)
        if (!Array.isArray(raw?.data)) throw new Error('Feed de veículos inválido')
        live = healthTracker.update(normalizeVehicles(raw), parseFeedTime(raw.geradoEm) || now())
        generatedAt = parseFeedTime(raw.geradoEm) || now()
        hasLive = true
        liveAt = now()
        stale = false
        liveError = null
        fetchedCount += 1
      } catch (error) {
        liveError = error.message
        stale = true
      } finally {
        livePromise = null
      }
      return { vehicles: live, generatedAt, stale }
    })()
    return livePromise
  }

  function linhasComContagem(vehicles) {
    const counts = new Map()
    for (const v of vehicles) {
      if (!v.linhaId) continue
      counts.set(v.linhaId, (counts.get(v.linhaId) || 0) + 1)
    }
    return (network?.lines || []).map((line) => ({
      ...line,
      veiculosAtivos: counts.get(line.id) || 0
    }))
  }

  async function getLines(query = '') {
    await getNetwork()
    const q = fold(query)
    return linhasComContagem((await getLive()).vehicles)
      .filter((line) => !q || line.searchKey.includes(q))
      .sort((a, b) => b.veiculosAtivos - a.veiculosAtivos || a.numero.localeCompare(b.numero, 'pt-BR', { numeric: true }))
  }

  async function getStops({ query = '', lat = null, lng = null, raio = 800 } = {}) {
    await getNetwork()
    const q = fold(query)
    let stops = (network?.stops || []).filter((s) => !q || s.searchKey.includes(q) || s.id === q)
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      stops = stops
        .map((s) => ({ ...s, distancia: distanceMeters(lat, lng, s.lat, s.lng) }))
        .filter((s) => s.distancia <= raio)
        .sort((a, b) => a.distancia - b.distancia)
    }
    return stops.slice(0, config.maxStops)
  }

  async function getVehicles({ query = '', linha = '', area = '' } = {}) {
    await getNetwork()
    const { vehicles } = await getLive()
    const q = fold(query)
    const lineFilter = fold(linha)
    const areaFilter = fold(area)
    return vehicles.filter((v) => {
      if (lineFilter && fold(v.linhaNumero) !== lineFilter && fold(v.linhaNome || '') !== lineFilter) return false
      if (q && !fold(`${v.linhaNumero} ${v.linhaNome || ''} ${v.prefixo} ${v.empresa || ''} ${v.destino || ''}`).includes(q)) return false
      if (areaFilter) {
        const trajeto = network?.trajetoById?.get(v.trajetoId)
        const cidade = fold(trajeto?.cidade || '')
        if (!cidade.includes(areaFilter)) return false
      }
      return true
    }).slice(0, config.maxVehicles)
  }

  async function getTrajetoPaths(lineId) {
    await getNetwork()
    if (!lineId) return []
    return (network?.trajetos || [])
      .filter((t) => t.lineId === lineId)
      .map((t) => ({
        id: t.id,
        sentido: t.sentido,
        headsign: t.headsign,
        agency: t.agency,
        cidade: t.cidade,
        path: decodePolyline(t.poly || '')
      }))
  }

  async function getArrivals(stopId, limit = 6) {
    await getNetwork()
    const { vehicles, generatedAt: generated, stale: isStale } = await getLive()
    return arrivalsAtStop({
      vehicles,
      trajetos: network?.trajetos || [],
      stopsById: network?.stopById || new Map(),
      geradoEm: generated,
      stale: isStale
    }, stopId, now(), limit)
  }

  async function getAlerts({ pontos = [], linhas = [], minutos = 5 } = {}) {
    await getNetwork()
    const stopIds = Array.isArray(pontos) ? pontos : String(pontos || '').split(',').filter(Boolean)
    const lineNumbers = Array.isArray(linhas) ? linhas : String(linhas || '').split(',').filter(Boolean)
    const arrivalsByStop = {}
    for (const stopId of stopIds.slice(0, 20)) {
      arrivalsByStop[stopId] = await getArrivals(stopId, 8)
    }
    return buildAlerts({
      stopsById: network?.stopById || new Map(),
      arrivalsByStop,
      lineNumbers,
      minutos
    })
  }

  async function getStatus() {
    const net = await getNetwork()
    const { vehicles, generatedAt: generated, stale: isStale } = await getLive()
    return {
      online: vehicles.length > 0 && !isStale,
      stale: isStale,
      geradoEm: generated ? new Date(generated).toISOString() : null,
      redeEm: net?.builtAt || null,
      veiculos: vehicles.length,
      linhas: net?.lines.length || 0,
      pontos: net?.stops.length || 0,
      trajetos: net?.trajetos.length || 0,
      atualizacoes: fetchedCount,
      semSinal: vehicles.filter((v) => v.health?.semSinal).length,
      suspeitaAvaria: vehicles.filter((v) => v.health?.quebraSuspeita).length,
      foraDoTrajeto: vehicles.filter((v) => v.health?.foraDoTrajeto).length,
      parados: vehicles.filter((v) => v.health?.parado).length,
      ultimoErro: liveError || networkError || null,
      fonte: config.sourceLabel,
      cidade: config.city
    }
  }

  return { getNetwork, getLive, getLines, getStops, getVehicles, getTrajetoPaths, getArrivals, getAlerts, getStatus }
}

export function distanceMeters(lat1, lng1, lat2, lng2) {
  if (![lat1, lng1, lat2, lng2].every((n) => Number.isFinite(Number(n)))) return Infinity
  const rad = Math.PI / 180
  const dLat = (Number(lat2) - Number(lat1)) * rad
  const dLng = (Number(lng2) - Number(lng1)) * rad
  const a = Math.sin(dLat / 2) ** 2 +
    Math.cos(Number(lat1) * rad) * Math.cos(Number(lat2) * rad) * Math.sin(dLng / 2) ** 2
  return 2 * 6371000 * Math.asin(Math.sqrt(a))
}
