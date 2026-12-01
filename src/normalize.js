/**
 * Normalização dos dados brutos de telemetria para o formato do BusJá.
 * Nenhuma função aqui faz rede: apenas transforma JSON.
 */

export function parseBrNumber(value) {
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
 * como UTC geraria idade de ~3h e zerava todas as estimativas.
 */
export function parseFeedTime(value) {
  if (!value || typeof value !== 'string') return null
  const normalized = /Z$/.test(value) ? `${value.slice(0, -1)}-03:00` : value
  const parsed = Date.parse(normalized)
  return Number.isFinite(parsed) ? parsed : null
}

export function fold(text) {
  return String(text ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

export function detectCidade(endereco) {
  const value = fold(endereco)
  if (value.includes('varzea grande')) return 'Várzea Grande'
  if (value.includes('cuiaba')) return 'Cuiabá'
  return null
}

export function normalizeNetwork(raw) {
  if (!raw || !Array.isArray(raw.lines) || !Array.isArray(raw.stops) || !Array.isArray(raw.trajetos)) {
    return { builtAt: null, lines: [], stops: [], trajetos: [], stopById: new Map(), lineById: new Map(), trajetoById: new Map() }
  }

  const lines = raw.lines.map((entry, index) => {
    const [id, numero, nome] = Array.isArray(entry) ? entry : []
    return {
      idx: index,
      id: String(id ?? ''),
      numero: String(numero ?? ''),
      nome: String(nome ?? ''),
      searchKey: fold(`${numero ?? ''} ${nome ?? ''}`)
    }
  })

  const stops = raw.stops.map((entry, index) => {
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
    }
  })

  const stopByIdLocal = new Map(stops.map((s) => [s.id, s]))

  const trajetos = raw.trajetos.map((item) => {
    const line = lines[item?.l]
    const stopIds = (Array.isArray(item?.p) ? item.p : [])
      .map((idx) => stops[idx]?.id)
      .filter(Boolean)
    const counts = new Map()
    for (const id of stopIds) {
      const cidade = stopByIdLocal.get(id)?.cidade
      if (cidade) counts.set(cidade, (counts.get(cidade) || 0) + 1)
    }
    const cidade = counts.size
      ? [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0]
      : null
    return {
      id: String(item?.id ?? ''),
      lineId: line?.id ?? null,
      lineIdx: Number.isInteger(item?.l) ? item.l : null,
      sentido: item?.s || 'unico',
      km: parseBrNumber(item?.km),
      min: parseBrNumber(item?.min),
      len: parseBrNumber(item?.len) ?? 0,
      stopIds,
      distances: (Array.isArray(item?.d) ? item.d : []).map((d) => parseBrNumber(d)),
      headsign: item?.headsign || null,
      agency: item?.ag || null,
      cidade,
      poly: item?.poly || null,
      horarios: item?.h || null
    }
  })

  return {
    builtAt: raw.builtAt || null,
    lines,
    stops,
    trajetos,
    stopById: new Map(stops.map((s) => [s.id, s])),
    lineById: new Map(lines.map((l) => [l.id, l])),
    trajetoById: new Map(trajetos.map((t) => [t.id, t]))
  }
}

export function normalizeVehicles(feed) {
  if (!feed || !Array.isArray(feed.data)) return []
  const geradoEm = parseFeedTime(feed.geradoEm) || Date.now()

  return feed.data.flatMap((raw) => {
    const gps = raw?.gps || {}
    if (gps.latitude === null || gps.latitude === undefined || gps.latitude === '' ||
        gps.longitude === null || gps.longitude === undefined || gps.longitude === '') return []
    const lat = Number(gps.latitude)
    const lng = Number(gps.longitude)
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return []

    const s = raw.sinotico || {}
    const previsoes = {}
    for (const [stopId, value] of Object.entries(s.previsoesPontosParada || {})) {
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
      estadoViagem: s.estadoViagem ?? null,
      transmitidoEm: parseFeedTime(raw.dataTransmissao),
      linhaId: s.idLinha ? String(s.idLinha) : null,
      linhaNumero: String(s.numeroLinha ?? ''),
      linhaNome: s.nomeLinha ? String(s.nomeLinha) : null,
      trajetoId: s.idTrajeto ? String(s.idTrajeto) : null,
      sentido: s.sentidoTrajeto || null,
      percentual: parseBrNumber(s.percentTrajeto),
      destino: s.pontoInteresseFinal || s.nomeTrajeto || null,
      origem: s.pontoInteresseInicial || null,
      previsaoChegada: s.previsaoChegada || null,
      previsoes,
      proximoPonto: s.pontoMaisProximo || null,
      foraCerca: Boolean(s.foraCerca),
      geradoEm
    }]
  })
}
