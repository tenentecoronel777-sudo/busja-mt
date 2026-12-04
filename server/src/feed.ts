import type { Line, Network, Stop, Trajeto, Vehicle } from './types.js'

const DEFAULT_TIMEOUT = 12_000

/** Busca JSON com timeout e User-Agent identificável. */
export async function fetchJson(url: string, timeoutMs = DEFAULT_TIMEOUT): Promise<unknown> {
  const response = await fetch(url, {
    headers: {
      Accept: 'application/json',
      'User-Agent': 'BusJa/1.2 (+https://busja-mt.onrender.com)'
    },
    signal: AbortSignal.timeout(timeoutMs)
  })
  if (!response.ok) throw new Error(`HTTP ${response.status} em ${url}`)
  return response.json()
}

export function parseBrNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  const raw = String(value).trim().replace(/\s+/g, '')
  if (!raw) return null
  const normalized = raw.includes(',') ? raw.replace(/\./g, '').replace(',', '.') : raw
  const parsed = Number(normalized)
  return Number.isFinite(parsed) ? parsed : null
}

/**
 * O coletor emite horários locais (UTC-3) com sufixo Z. Interpretar o Z
 * como UTC geraria idade de ~3h e zeraria todas as estimativas.
 */
export function parseFeedTime(value: unknown): number | null {
  if (!value || typeof value !== 'string') return null
  const normalized = /Z$/.test(value) ? `${value.slice(0, -1)}-03:00` : value
  const parsed = Date.parse(normalized)
  return Number.isFinite(parsed) ? parsed : null
}

export function fold(text: unknown): string {
  return String(text ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

export function detectCidade(endereco: unknown): string | null {
  const value = fold(endereco)
  if (value.includes('varzea grande')) return 'Várzea Grande'
  if (value.includes('cuiaba')) return 'Cuiabá'
  return null
}

export function emptyNetwork(): Network {
  return {
    builtAt: null,
    lines: [],
    stops: [],
    trajetos: [],
    stopById: new Map(),
    lineById: new Map(),
    trajetoById: new Map()
  }
}

export function normalizeNetwork(raw: unknown): Network {
  const source = (raw ?? {}) as Record<string, unknown>
  if (!Array.isArray(source.lines) || !Array.isArray(source.stops) || !Array.isArray(source.trajetos)) {
    return emptyNetwork()
  }

  const lines: Line[] = source.lines.map((entry, index) => {
    const [id, numero, nome] = Array.isArray(entry) ? entry : []
    return {
      idx: index,
      id: String(id ?? ''),
      numero: String(numero ?? ''),
      nome: String(nome ?? ''),
      searchKey: fold(`${numero ?? ''} ${nome ?? ''}`)
    } as Line & { idx: number }
  })

  const stops: Stop[] = source.stops.map((entry, index) => {
    const [id, nome, lat, lng, endereco] = Array.isArray(entry) ? entry : []
    return {
      idx: index,
      id: String(id ?? ''),
      nome: String(nome ?? ''),
      endereco: endereco ? String(endereco) : null,
      lat: parseBrNumber(lat),
      lng: parseBrNumber(lng),
      cidade: detectCidade(endereco),
      searchKey: fold(`${nome ?? ''} ${endereco ?? ''}`)
    } as Stop & { idx: number }
  })

  const stopById = new Map(stops.map((stop) => [stop.id, stop]))

  const trajetos: Trajeto[] = source.trajetos.map((entry) => {
    const item = (entry ?? {}) as Record<string, unknown>
    const lineIdx = Number(item.l)
    const line = Number.isInteger(lineIdx) ? lines[lineIdx] : undefined
    const stopIds = (Array.isArray(item.p) ? item.p : [])
      .map((idx) => stops[Number(idx)]?.id)
      .filter((id): id is string => Boolean(id))

    const counts = new Map<string, number>()
    for (const id of stopIds) {
      const cidade = stopById.get(id)?.cidade
      if (cidade) counts.set(cidade, (counts.get(cidade) ?? 0) + 1)
    }
    const cidade = counts.size
      ? [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
      : null

    return {
      id: String(item.id ?? ''),
      lineId: line?.id ?? null,
      sentido: String(item.s ?? 'unico'),
      km: parseBrNumber(item.km),
      min: parseBrNumber(item.min),
      len: parseBrNumber(item.len) ?? 0,
      stopIds,
      distances: (Array.isArray(item.d) ? item.d : []).map((distance) => parseBrNumber(distance)),
      headsign: item.headsign ? String(item.headsign) : null,
      agency: item.ag ? String(item.ag) : null,
      cidade,
      poly: item.poly ? String(item.poly) : null,
      horarios: item.h ?? null
    }
  })

  return {
    builtAt: source.builtAt ? String(source.builtAt) : null,
    lines,
    stops,
    trajetos,
    stopById,
    lineById: new Map(lines.map((line) => [line.id, line])),
    trajetoById: new Map(trajetos.map((trajeto) => [trajeto.id, trajeto]))
  }
}

export function normalizeVehicles(feed: unknown): Vehicle[] {
  const source = (feed ?? {}) as Record<string, unknown>
  if (!Array.isArray(source.data)) return []
  const feedTime = parseFeedTime(source.geradoEm) ?? Date.now()

  return source.data.flatMap((entry) => {
    const raw = (entry ?? {}) as Record<string, any>
    const gps = raw.gps ?? {}
    if (gps.latitude === null || gps.latitude === undefined || gps.latitude === '' ||
        gps.longitude === null || gps.longitude === undefined || gps.longitude === '') return []
    const lat = parseBrNumber(gps.latitude)
    const lng = parseBrNumber(gps.longitude)
    if (lat === null || lng === null) return []

    const sinotico = raw.sinotico ?? {}
    const previsoes: Record<string, number> = {}
    for (const [stopId, value] of Object.entries(sinotico.previsoesPontosParada ?? {})) {
      const ms = Number(value)
      if (Number.isFinite(ms) && ms >= 0) previsoes[String(stopId)] = ms
    }

    return [{
      id: String(raw.id ?? raw.idVeiculo ?? ''),
      prefixo: String(raw.prefixoVeiculo ?? raw.numOrdem ?? raw.idVeiculo ?? ''),
      placa: raw.placaVeiculo ? String(raw.placaVeiculo) : null,
      empresa: raw.nomeEmpresa ? String(raw.nomeEmpresa) : null,
      lat,
      lng,
      angulo: Number(raw.orientacaoInt) || 0,
      velocidade: Number(raw.velocidadeAtual) || 0,
      online: !raw.offline && Number(raw.ignicao) === 1,
      sinalGPS: Number(raw.sinalGPS) || 0,
      ignicao: Number(raw.ignicao) || 0,
      estadoViagem: sinotico.estadoViagem ?? null,
      transmitidoEm: parseFeedTime(raw.dataTransmissao),
      linhaId: sinotico.idLinha ? String(sinotico.idLinha) : null,
      linhaNumero: String(sinotico.numeroLinha ?? ''),
      linhaNome: sinotico.nomeLinha ? String(sinotico.nomeLinha) : null,
      trajetoId: sinotico.idTrajeto ? String(sinotico.idTrajeto) : null,
      sentido: sinotico.sentidoTrajeto || null,
      percentual: parseBrNumber(sinotico.percentTrajeto),
      destino: sinotico.pontoInteresseFinal || sinotico.nomeTrajeto || null,
      origem: sinotico.pontoInteresseInicial || null,
      previsaoChegada: sinotico.previsaoChegada || null,
      previsoes,
      proximoPonto: sinotico.pontoMaisProximo || null,
      foraCerca: Boolean(sinotico.foraCerca),
      geradoEm: feedTime
    }]
  })
}
