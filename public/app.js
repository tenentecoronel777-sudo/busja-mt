/* BusJá — frontend independente. Consome apenas a API local deste site. */
const $ = (selector) => document.querySelector(selector)
const MOBILE_TRANSITION_MS = 240

const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[c]))

async function api(path) {
  const response = await fetch(path, { headers: { Accept: 'application/json' }, cache: 'no-store' })
  const payload = await response.json()
  if (!response.ok || payload.ok === false) throw new Error(payload.error || `HTTP ${response.status}`)
  return payload.data
}

const safeStorage = {
  get(key) { try { return localStorage.getItem(key) } catch { return null } },
  set(key, value) { try { localStorage.setItem(key, value); return true } catch { return false } },
  remove(key) { try { localStorage.removeItem(key); return true } catch { return false } }
}

const state = {
  lines: [],
  vehicles: [],
  stops: [],
  favorites: readFavorites(),
  favoriteLines: readFavoriteLines(),
  alerts: [],
  onlyProblems: false,
  userLocation: null,
  query: '',
  area: '',
  tab: 'linhas',
  selectedLine: null,
  selectedStop: null,
  selectedVehicle: null,
  arrivals: [],
  refreshMs: 10000,
  timer: null,
  selectionGeneration: 0,
  refreshSeq: 0,
  stopsSeq: 0,
  theme: safeStorage.get('busja.theme') || 'dark',
  nearbyCenter: null
}

function setMobileView(view) {
  const isList = view === 'list'
  document.body.classList.toggle('view-list', isList)
  const sidebar = $('.sidebar')
  if (sidebar) sidebar.inert = !isList
  const mapBtn = $('#viewMap')
  const listBtn = $('#viewList')
  if (mapBtn) {
    mapBtn.classList.toggle('active', !isList)
    mapBtn.setAttribute('aria-pressed', String(!isList))
  }
  if (listBtn) {
    listBtn.classList.toggle('active', isList)
    listBtn.setAttribute('aria-pressed', String(isList))
  }
  if (!isList && window.innerWidth <= 900) {
    setTimeout(() => map.invalidateSize(), MOBILE_TRANSITION_MS)
  }
}

function readFavorites() {
  try {
    const value = JSON.parse(safeStorage.get('busja.favorites') || '[]')
    return Array.isArray(value) ? value : []
  } catch { return [] }
}
function saveFavorites() {
  safeStorage.set('busja.favorites', JSON.stringify(state.favorites))
}
function readFavoriteLines() {
  try {
    const value = JSON.parse(safeStorage.get('busja.favoriteLines') || '[]')
    return Array.isArray(value) ? value : []
  } catch { return [] }
}
function saveFavoriteLines() {
  safeStorage.set('busja.favoriteLines', JSON.stringify(state.favoriteLines))
}

function toggleFavoriteLine(line) {
  if (!line) return
  const index = state.favoriteLines.findIndex((f) => f.id === line.id)
  if (index >= 0) state.favoriteLines.splice(index, 1)
  else state.favoriteLines.unshift({ id: line.id, numero: line.numero, nome: line.nome })
  saveFavoriteLines()
  renderList()
  loadAlerts()
  toast(index >= 0 ? `Linha ${line.numero} removida dos alertas` : `Alerta da linha ${line.numero} ativado`)
}

/* ---------- Mapa ---------- */
const map = L.map('map', { zoomControl: true, preferCanvas: true }).setView([-15.601, -56.0974], 12)
const OSM_TILES = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png'
const OSM_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
const ESRI_TILES = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}'
const ESRI_ATTRIBUTION = 'Tiles &copy; Esri &mdash; Source: Esri, i-cubed, USDA, USGS, AEX, GeoEye, Getmapping, Aerogrid, IGN, IGP, UPR-EGP, and the GIS User Community'
const baseTiles = L.tileLayer(OSM_TILES, {
  maxZoom: 19,
  attribution: OSM_ATTRIBUTION
}).addTo(map)

// Se o servidor público do OSM bloquear/limitar (403), troca uma vez para os
// tiles da Esri (sem chave) em vez de deixar o mapa vazio.
let tileErrors = 0
let tileFallbackUsed = false
baseTiles.on('tileload', () => { tileErrors = 0 })
baseTiles.on('tileerror', () => {
  tileErrors += 1
  if (tileFallbackUsed || tileErrors < 6) return
  tileFallbackUsed = true
  baseTiles.setUrl(ESRI_TILES)
  map.attributionControl.removeAttribution(OSM_ATTRIBUTION)
  map.attributionControl.addAttribution(ESRI_ATTRIBUTION)
})

const busLayer = L.layerGroup().addTo(map)
const stopLayer = L.layerGroup().addTo(map)
const routeGroup = L.layerGroup().addTo(map)
const highlightLayer = L.layerGroup().addTo(map)
const vehicleMarkers = new Map()

function vehicleClass(vehicle) {
  const h = vehicle.health || {}
  if (!vehicle.online || h.semSinal) return 'offline'
  if (h.quebraSuspeita) return 'problema'
  if (vehicle.velocidade < 3) return 'stopped'
  return ''
}

function busIcon(vehicle) {
  const cls = vehicleClass(vehicle)
  const active = vehicle.id === state.selectedVehicle ? 'selected' : ''
  if (map.getZoom() <= 12) {
    const dot = `<div class="bus-dot ${cls} ${active}" title="${escapeHtml(vehicle.linhaNumero)}"></div>`
    return L.divIcon({ className: 'bus-moving', html: dot, iconSize: [14, 14], iconAnchor: [7, 7], popupAnchor: [0, -7] })
  }
  const angle = Number(vehicle.angulo) || 0
  const html = `<div class="bus-pin ${cls} ${active}" style="--rot:${angle - 45}deg">${escapeHtml(vehicle.linhaNumero || '?')}</div>`
  return L.divIcon({ className: 'bus-moving', html, iconSize: [46, 26], iconAnchor: [23, 13], popupAnchor: [0, -12] })
}

function vehiclePopup(vehicle) {
  const linha = [vehicle.linhaNumero, vehicle.linhaNome].filter(Boolean).join(' — ')
  return `<div class="pop-title"><strong>${escapeHtml(vehicle.linhaNumero || 'Ônibus')}</strong><span>${escapeHtml(vehicle.prefixo)}</span></div>
    <div class="pop-grid">
      <span>Linha</span><b>${escapeHtml(linha || '—')}</b>
      <span>Destino</span><b>${escapeHtml(vehicle.destino || '—')}</b>
      <span>Empresa</span><b>${escapeHtml(vehicle.empresa || '—')}</b>
      <span>Velocidade</span><b>${Math.round(vehicle.velocidade)} km/h</b>
      <span>Trajeto</span><b>${Math.round(vehicle.percentual || 0)}%</b>
      <span>Sinal</span><b>${vehicle.online ? 'ativo' : 'sem sinal'}</b>
      <span>Saúde</span><b>${escapeHtml(vehicle.health?.label || 'não avaliado')}</b>
      ${vehicle.health?.reasons?.length ? `<span>Indícios</span><b>${escapeHtml(vehicle.health.reasons.join('; '))}</b>` : ''}
      <span>Transmissão</span><b>${vehicle.transmitidoEm ? new Date(vehicle.transmitidoEm).toLocaleTimeString('pt-BR') : '—'}</b>
    </div>
    <button class="pop-btn" data-line="${escapeHtml(vehicle.linhaId || '')}">Ver trajeto da linha</button>`
}

function normText(value) {
  return String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
}

function vehicleMatchesLine(vehicle, line) {
  if (!line) return true
  if (vehicle.linhaId && vehicle.linhaId === line.id) return true
  const number = normText(vehicle.linhaNumero)
  return number === normText(line.numero) || number === normText(line.id)
}

function updateLineFilterUi() {
  const button = $('#clearLineFilter')
  if (!button) return
  button.hidden = !state.selectedLine
  button.title = state.selectedLine ? `Só ${state.selectedLine.numero} · limpar` : 'Mostrar todos'
}

function renderVehicles() {
  const ids = new Set()
  let source = state.vehicles
  if (state.selectedLine) source = source.filter((v) => vehicleMatchesLine(v, state.selectedLine))
  if (state.onlyProblems) source = source.filter((v) => v.health?.semSinal || v.health?.quebraSuspeita)
  for (const vehicle of source) {
    let marker = vehicleMarkers.get(vehicle.id)
    if (!marker) {
      marker = L.marker([vehicle.lat, vehicle.lng], { icon: busIcon(vehicle) })
      marker.addTo(busLayer)
      marker.on('click', () => {
        state.selectedVehicle = marker.vehicle.id
        marker.bindPopup(vehiclePopup(marker.vehicle)).openPopup()
        marker.getPopup().getElement()?.querySelector('[data-line]')?.addEventListener('click', (event) => {
          const lineId = event.currentTarget.dataset.line
          const line = state.lines.find((l) => l.id === lineId)
          if (line) selectLine(line)
        })
        renderVehicles()
      })
      vehicleMarkers.set(vehicle.id, marker)
    } else {
      marker.setLatLng([vehicle.lat, vehicle.lng])
      marker.setIcon(busIcon(vehicle))
    }
    marker.vehicle = vehicle
    ids.add(vehicle.id)
  }
  for (const [id, marker] of vehicleMarkers) {
    if (!ids.has(id)) { busLayer.removeLayer(marker); vehicleMarkers.delete(id) }
  }
  updateLineFilterUi()
}

function renderStopDots(stops) {
  stopLayer.clearLayers()
  for (const stop of stops.slice(0, 120)) {
    if (!Number.isFinite(stop.lat) || !Number.isFinite(stop.lng)) continue
    L.circleMarker([stop.lat, stop.lng], {
      radius: 4, color: '#5aa9ff', weight: 1.5, fillColor: '#5aa9ff', fillOpacity: 0.35
    }).bindTooltip(escapeHtml(stop.nome), { direction: 'top' }).addTo(stopLayer)
  }
}

async function clearLineFilter() {
  const generation = ++state.selectionGeneration
  state.selectedLine = null
  state.selectedStop = null
  routeGroup.clearLayers()
  highlightLayer.clearLayers()
  $('#arrivalPanel').classList.add('hidden')
  document.body.classList.remove('has-arrivals')
  renderVehicles()
  renderList()
  toast('Mostrando todos os ônibus')
  return generation
}

async function selectLine(line) {
  if (!line) return
  setMobileView('map')
  if (state.selectedLine?.id === line.id) { await clearLineFilter(); return }
  const generation = ++state.selectionGeneration
  state.selectedLine = line
  state.selectedStop = null
  $('#arrivalPanel').classList.add('hidden')
  document.body.classList.remove('has-arrivals')
  highlightLayer.clearLayers()
  renderList()
  renderVehicles()
  try {
    const trajetos = await api(`/api/trajetos?linha=${encodeURIComponent(line.id)}`)
    if (generation !== state.selectionGeneration) return
    routeGroup.clearLayers()
    const cores = ['#5aa9ff', '#38d39f', '#f5b942', '#c084fc']
    trajetos.forEach((t, index) => {
      if (t.path.length < 2) return
      L.polyline(t.path, { color: cores[index % cores.length], weight: 4, opacity: 0.75, className: 'route-anim' })
        .bindTooltip(`${escapeHtml(t.headsign || t.sentido)}`, { sticky: true })
        .addTo(routeGroup)
    })
    const pontos = trajetos.flatMap((t) => t.path)
    if (pontos.length > 1) {
      const bounds = L.latLngBounds(pontos)
      const span = Math.max(bounds.getNorth() - bounds.getSouth(), bounds.getEast() - bounds.getWest())
      if (span > 0 && span < 1) map.fitBounds(bounds, { padding: [40, 40], maxZoom: 15 })
    }
    toast(`Trajetos da linha ${line.numero} exibidos`)
  } catch (error) {
    if (generation === state.selectionGeneration) toast(`Não foi possível carregar o trajeto: ${error.message}`)
  }
}

async function selectStop(stop) {
  if (!stop || !Number.isFinite(stop.lat) || !Number.isFinite(stop.lng)) return
  setMobileView('map')
  const generation = ++state.selectionGeneration
  state.selectedStop = stop
  state.selectedLine = null
  routeGroup.clearLayers()
  highlightLayer.clearLayers()
  renderVehicles()
  L.circleMarker([stop.lat, stop.lng], {
    radius: 9, color: '#ffffff', weight: 3, fillColor: '#38d39f', fillOpacity: 0.9
  }).addTo(highlightLayer)

  $('#apName').textContent = stop.nome
  $('#apAddress').textContent = stop.endereco || ''
  $('#favStop').textContent = state.favorites.some((f) => f.id === stop.id) ? '★' : '☆'
  $('#arrivalPanel').classList.remove('hidden')
  document.body.classList.add('has-arrivals')
  renderList()
  await loadArrivals(generation)
}

async function loadArrivals(generation = state.selectionGeneration) {
  if (!state.selectedStop) return
  const lista = $('#apList')
  lista.innerHTML = '<div class="empty">Calculando chegadas…</div>'
  try {
    const arrivals = await api(`/api/chegadas?ponto=${encodeURIComponent(state.selectedStop.id)}&limite=8`)
    if (generation !== state.selectionGeneration || !state.selectedStop) return
    state.arrivals = arrivals
    $('#apSub').textContent = arrivals.length ? `Próximos ônibus · ${arrivals.length} previstos` : 'Nenhum ônibus previsto agora'
    if (!arrivals.length) {
      lista.innerHTML = '<div class="empty">Nenhuma previsão para este ponto no momento.</div>'
      return
    }
    lista.innerHTML = arrivals.map((a) => `
      <div class="arrival">
        <span class="badge green">${escapeHtml(a.linhaNumero || '—')}</span>
        <div class="row-main">
          <div class="dest">${escapeHtml(a.destino || a.linhaNome || 'Destino não informado')}</div>
          <div class="meta">${escapeHtml(a.prefixo)} · ${escapeHtml(a.origem)}</div>
        </div>
        <div class="eta"><b>${escapeHtml(a.etaTexto)}</b><small>chegada</small></div>
      </div>`).join('')
  } catch (error) {
    if (generation === state.selectionGeneration) lista.innerHTML = `<div class="empty">${escapeHtml(error.message)}</div>`
  }
}

/* ---------- Listas ---------- */
function renderList() {
  const list = $('#list')
  if (state.tab === 'linhas') {
    const lines = state.lines.filter((l) => state.area ? l.veiculosAtivos > 0 : true)
    $('#countLinhas').textContent = `(${lines.length})`
    if (!lines.length) { list.innerHTML = '<div class="empty">Nenhuma linha encontrada.</div>'; return }
    list.innerHTML = lines.map((line) => {
      const fav = state.favoriteLines.some((f) => f.id === line.id)
      return `
      <button class="row ${state.selectedLine?.id === line.id ? 'active' : ''}" data-line-id="${escapeHtml(line.id)}">
        <span class="badge">${escapeHtml(line.numero)}</span>
        <span class="row-main"><span class="row-title">${escapeHtml(line.nome)}</span>
          <span class="row-sub">Clique para ver o trajeto</span></span>
        <span class="star-btn" data-fav-line="${escapeHtml(line.id)}" title="Alertas desta linha">${fav ? '★' : '☆'}</span>
        <span class="row-count">${line.veiculosAtivos} 🚌</span>
      </button>`
    }).join('')
    list.querySelectorAll('[data-line-id]').forEach((el) => el.addEventListener('click', (event) => {
      const star = event.target.closest('[data-fav-line]')
      if (star) {
        toggleFavoriteLine(state.lines.find((l) => l.id === star.dataset.favLine))
        return
      }
      selectLine(state.lines.find((l) => l.id === el.dataset.lineId))
    }))
    return
  }

  if (state.tab === 'pontos') {
    const stops = state.stops
    if (!stops.length) { list.innerHTML = '<div class="empty">Digite um bairro ou aproxime o mapa para ver pontos.</div>'; return }
    list.innerHTML = stops.map((stop) => `
      <button class="row ${state.selectedStop?.id === stop.id ? 'active' : ''}" data-stop-id="${escapeHtml(stop.id)}">
        <span class="badge green">P</span>
        <span class="row-main"><span class="row-title">${escapeHtml(stop.nome)}</span>
          <span class="row-sub">${escapeHtml(stop.endereco || '')}${stop.distancia != null ? ' · ' + Math.round(stop.distancia) + ' m' : ''}</span></span>
      </button>`).join('')
    list.querySelectorAll('[data-stop-id]').forEach((el) => el.addEventListener('click', () => {
      const stop = stops.find((s) => s.id === el.dataset.stopId)
      if (stop) selectStop(stop)
    }))
    return
  }

  if (!state.favorites.length && !state.favoriteLines.length) {
    list.innerHTML = '<div class="empty">Toque na ☆ de uma linha ou selecione um ponto em “Pontos” para salvar aqui.</div>'
    return
  }
  const linhasFav = state.favoriteLines.map((line) => `
    <button class="row" data-fav-line-id="${escapeHtml(line.id)}">
      <span class="badge">${escapeHtml(line.numero)}</span>
      <span class="row-main"><span class="row-title">${escapeHtml(line.nome || 'Linha favorita')}</span>
        <span class="row-sub">Alerta de chegada ativo</span></span>
      <span class="star-btn" data-remove-line="${escapeHtml(line.id)}">★</span>
    </button>`).join('')
  const pontosFav = state.favorites.map((stop) => `
    <button class="row ${state.selectedStop?.id === stop.id ? 'active' : ''}" data-fav-id="${escapeHtml(stop.id)}">
      <span class="badge amber">P</span>
      <span class="row-main"><span class="row-title">${escapeHtml(stop.nome)}</span>
        <span class="row-sub">${escapeHtml(stop.endereco || '')}</span></span>
    </button>`).join('')
  list.innerHTML = linhasFav + pontosFav
  list.querySelectorAll('[data-fav-line-id]').forEach((el) => el.addEventListener('click', (event) => {
    if (event.target.closest('[data-remove-line]')) {
      toggleFavoriteLine(state.favoriteLines.find((f) => f.id === el.dataset.favLineId))
      return
    }
    const line = state.lines.find((l) => l.id === el.dataset.favLineId)
    if (line) selectLine(line)
  }))
  list.querySelectorAll('[data-fav-id]').forEach((el) => el.addEventListener('click', () => {
    selectStop(state.favorites.find((f) => f.id === el.dataset.favId))
  }))
}

/* ---------- Carregamento ---------- */
async function loadVehicles() {
  const seq = ++state.refreshSeq
  const params = new URLSearchParams()
  if (state.query) params.set('q', state.query)
  if (state.area) params.set('area', state.area)
  try {
    const [vehicles, status] = await Promise.all([
      api(`/api/veiculos?${params}`),
      api('/api/status')
    ])
    if (seq !== state.refreshSeq) return
    state.vehicles = vehicles
    renderVehicles()
    setStatus(status)
    loadAlerts()
    if (state.selectedStop) await loadArrivals()
    if (state.tab === 'linhas') {
      const lines = await api(`/api/linhas?q=${encodeURIComponent(state.query)}`)
      if (seq !== state.refreshSeq) return
      state.lines = lines
      renderList()
    }
    await tryApplyShare()
  } catch (error) {
    if (seq === state.refreshSeq) setStatus(null, error.message)
  }
}

async function loadStops(query = '') {
  const seq = ++state.stopsSeq
  try {
    let stops = []
    if (query) {
      stops = await api(`/api/pontos?q=${encodeURIComponent(query)}`)
    } else if (state.nearbyCenter) {
      const { lat, lng } = state.nearbyCenter
      stops = await api(`/api/pontos?lat=${lat}&lng=${lng}&raio=1800`)
    }
    if (seq !== state.stopsSeq) return
    state.stops = stops
    renderStopDots(stops)
    renderList()
    await tryApplyShare()
  } catch (error) {
    if (seq === state.stopsSeq) toast(`Falha ao carregar pontos: ${error.message}`)
  }
}

let notifiedKeys = new Set()

async function loadAlerts() {
  if (!state.favoriteLines.length || !state.favorites.length) {
    state.alerts = []
    renderAlerts()
    return
  }
  const params = new URLSearchParams()
  params.set('pontos', state.favorites.map((s) => s.id).join(','))
  params.set('linhas', state.favoriteLines.map((l) => l.numero).join(','))
  params.set('minutos', '5')
  try {
    const alerts = await api(`/api/alertas?${params}`)
    state.alerts = alerts
    renderAlerts()
    maybeNotify(alerts)
  } catch {
    // Alertas são coadjuvantes: uma falha aqui não afeta o mapa.
  }
}

function renderAlerts() {
  const badge = $('#alertCount')
  const list = $('#alertList')
  badge.textContent = String(state.alerts.length)
  badge.classList.toggle('has-alerts', state.alerts.length > 0)
  badge.classList.remove('pop')
  void badge.offsetWidth
  if (state.alerts.length) badge.classList.add('pop')

  if (!state.favoriteLines.length || !state.favorites.length) {
    list.innerHTML = '<div class="alert-empty">Favoritas uma linha (☆) e um ponto para receber alertas.</div>'
    return
  }
  if (!state.alerts.length) {
    list.innerHTML = '<div class="alert-empty">Nenhuma chegada nos próximos 5 minutos.</div>'
    return
  }
  list.innerHTML = state.alerts.map((a) => `
    <div class="alert-item">
      <span class="badge green">${escapeHtml(a.linhaNumero)}</span>
      <span><span class="a-dest">${escapeHtml(a.destino || 'Destino')}</span>
        <span class="a-stop">${escapeHtml(a.stopNome)} · ${escapeHtml(a.prefixo || '')}</span></span>
      <span class="a-eta">${escapeHtml(a.etaTexto)}</span>
    </div>`).join('')
}

async function maybeNotify(alerts) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return
  for (const alert of alerts) {
    const key = `${alert.stopId}-${alert.prefixo}-${Math.floor(alert.etaMs / 60000)}`
    if (notifiedKeys.has(key)) continue
    const title = `Linha ${alert.linhaNumero} · ${alert.etaTexto}`
    const options = { body: `${alert.destino || ''} — ${alert.stopNome || ''}` }
    try {
      // No Android/PWA o construtor Notification lança; o caminho correto é o SW.
      if (navigator.serviceWorker?.controller) {
        const registration = await navigator.serviceWorker.ready
        await registration.showNotification(title, options)
      } else {
        new Notification(title, options)
      }
      notifiedKeys.add(key)
    } catch {
      // Permissão revogada/contexto sem suporte: tenta de novo na próxima rodada.
    }
    if (notifiedKeys.size > 200) notifiedKeys = new Set([...notifiedKeys].slice(-100))
    break
  }
}

function setStatus(status, error = null) {
  const pill = $('#livePill')
  const text = $('#liveText')
  if (error || !status) {
    pill.className = 'pill stale'
    text.textContent = 'sem conexão'
    $('#statusText').textContent = error || 'Erro ao consultar o feed'
    return
  }
  pill.className = status.online ? 'pill live' : 'pill stale'
  text.textContent = status.online ? 'ao vivo' : (status.stale ? 'dados em cache' : 'iniciando')
  const problemas = (status.suspeitaAvaria || 0) + (status.semSinal || 0)
  $('#statusText').textContent = `${status.veiculos} ônibus · ${status.linhas} linhas · ${status.pontos} pontos` +
    (problemas ? ` · ⚠ ${problemas} com problema/suspeita` : '')
  $('#updatedText').textContent = status.geradoEm
    ? `atualizado ${new Date(status.geradoEm).toLocaleTimeString('pt-BR', { timeZone: 'America/Cuiaba' })}`
    : '—'
}

function toast(message) {
  const el = $('#toast')
  el.textContent = message
  el.classList.remove('hidden')
  clearTimeout(toast._timer)
  toast._timer = setTimeout(() => el.classList.add('hidden'), 4200)
}

function tickClock() {
  $('#clock').textContent = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Cuiaba', hour: '2-digit', minute: '2-digit', second: '2-digit'
  }).format(new Date())
}

function restartTimer() {
  clearInterval(state.timer)
  state.timer = setInterval(loadVehicles, state.refreshMs)
}

/* ---------- Eventos ---------- */
let searchTimer
$('#search').addEventListener('input', (event) => {
  state.query = event.target.value.trim()
  clearTimeout(searchTimer)
  searchTimer = setTimeout(async () => {
    await loadVehicles()
    if (state.tab === 'pontos' || state.tab === 'favoritos') await loadStops(state.query)
  }, 280)
})

$('#chips').addEventListener('click', (event) => {
  const chip = event.target.closest('[data-area]')
  if (!chip) return
  document.querySelectorAll('.chip').forEach((c) => c.classList.toggle('active', c === chip))
  state.area = chip.dataset.area
  loadVehicles()
})

document.querySelectorAll('.tab').forEach((tab) => tab.addEventListener('click', () => {
  document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t === tab))
  state.tab = tab.dataset.tab
  if (state.tab === 'pontos') loadStops(state.query)
  if (state.tab === 'favoritos') { state.stops = [...state.favorites]; renderStopDots(state.stops) }
  renderList()
}))

$('#refresh').addEventListener('change', (event) => {
  state.refreshMs = Number(event.target.value)
  restartTimer()
  toast(`Atualização a cada ${state.refreshMs / 1000} segundos`)
})
$('#refreshBtn').addEventListener('click', () => { loadVehicles(); toast('Atualizando…') })
$('#viewMap')?.addEventListener('click', () => setMobileView('map'))
$('#viewList')?.addEventListener('click', () => setMobileView('list'))
$('#viewDonate')?.addEventListener('click', () => {
  setMobileView('list')
  const hidden = isDonationHidden()
  const target = hidden ? $('#showDonation') : $('#donationCard')
  if (!hidden && target) target.open = true
  setTimeout(() => target?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), MOBILE_TRANSITION_MS)
})
setMobileView('map')
$('#closeArrivals').addEventListener('click', () => {
  state.selectionGeneration += 1
  $('#arrivalPanel').classList.add('hidden')
  document.body.classList.remove('has-arrivals')
  state.selectedStop = null
  highlightLayer.clearLayers()
  renderList()
})
$('#favStop').addEventListener('click', () => {
  if (!state.selectedStop) return
  const index = state.favorites.findIndex((f) => f.id === state.selectedStop.id)
  if (index >= 0) state.favorites.splice(index, 1)
  else state.favorites.unshift(state.selectedStop)
  saveFavorites()
  $('#favStop').textContent = index >= 0 ? '☆' : '★'
  toast(index >= 0 ? 'Ponto removido dos favoritos' : 'Ponto salvo nos favoritos')
  renderList()
  loadAlerts()
})
$('#problemFilter').addEventListener('change', (event) => {
  state.onlyProblems = event.target.checked
  renderVehicles()
})

$('#alertToggle').addEventListener('click', () => {
  const body = $('#alertBody')
  const opened = body.classList.toggle('hidden') === false
  $('#alertToggle').setAttribute('aria-expanded', String(opened))
})

$('#notifyBtn').addEventListener('click', async () => {
  if (!('Notification' in window)) { toast('Este navegador não suporta notificações.'); return }
  try {
    const permission = await Notification.requestPermission()
    $('#notifyBtn').textContent = permission === 'granted' ? 'Notificações ativas' : 'Ativar notificações'
    toast(permission === 'granted' ? 'Notificações ativadas!' : 'Permissão negada pelo navegador.')
  } catch {
    $('#notifyBtn').textContent = 'Ativar notificações'
    toast('Não foi possível pedir permissão de notificação.')
  }
})

$('#themeBtn').addEventListener('click', () => {
  state.theme = state.theme === 'light' ? 'dark' : 'light'
  document.body.classList.toggle('light', state.theme === 'light')
  safeStorage.set('busja.theme', state.theme)
})

map.on('zoomstart', () => document.body.classList.add('zooming'))
map.on('zoomend', () => { document.body.classList.remove('zooming'); renderVehicles() })
map.on('moveend', () => {
  if (state.tab !== 'pontos' || state.query) return
  state.nearbyCenter = map.getCenter()
  loadStops('')
})

/* ---------- Doação PIX ---------- */
let donationSeq = 0

function isDonationHidden() {
  return safeStorage.get('busja.hideDonation') === '1'
}

function setDonationHidden(hidden) {
  const card = $('#donationCard')
  const restore = $('#showDonation')
  card?.classList.toggle('hidden', hidden)
  restore?.classList.toggle('hidden', !hidden)
}

async function loadDonation() {
  const seq = ++donationSeq
  const card = $('#donationCard')
  const restore = $('#showDonation')
  if (isDonationHidden()) { setDonationHidden(true); return }
  try {
    const info = await api('/api/doacao')
    if (seq !== donationSeq || isDonationHidden()) return
    if (!info?.enabled) { card?.classList.add('hidden'); restore?.classList.add('hidden'); return }
    setDonationHidden(false)
    const setText = (id, value) => { const el = $(id); if (el && value) el.textContent = value }
    setText('#donationName', info.name)
    setText('#donationPixKey', info.pixKey)
    setText('#donationCity', info.city)
    setText('#donationCurrency', info.currency)
    const payloadEl = $('#pixPayload')
    if (info.pixCopiaECola && payloadEl) payloadEl.textContent = info.pixCopiaECola
    const note = $('#donationNote')
    if (note) {
      note.textContent = `${info.message || ''}${info.pixValid ? ' Payload PIX íntegro.' : ''} ${info.disclaimer || ''}`.trim()
    }
    const img = $('#donationCard img')
    if (img && info.qrSvg) img.src = info.qrSvg
  } catch {
    // Doação é opcional; nunca quebra o site.
  }
}

$('#hideDonation').addEventListener('click', () => {
  donationSeq += 1
  safeStorage.set('busja.hideDonation', '1')
  setDonationHidden(true)
  toast('Deixa pra próxima. Nada foi removido; pode reabrir quando quiser.')
})

$('#showDonation').addEventListener('click', () => {
  donationSeq += 1
  safeStorage.remove('busja.hideDonation')
  setDonationHidden(false)
  loadDonation()
})

async function copyToClipboard(text) {
  const value = String(text ?? '')
  if (!value) return false
  if (navigator.clipboard?.writeText && window.isSecureContext) {
    try { await navigator.clipboard.writeText(value); return true } catch { /* fallback abaixo */ }
  }
  const textarea = document.createElement('textarea')
  textarea.value = value
  textarea.setAttribute('readonly', '')
  textarea.style.position = 'fixed'
  textarea.style.left = '-9999px'
  textarea.style.top = '0'
  textarea.style.opacity = '0'
  document.body.appendChild(textarea)
  textarea.focus()
  textarea.select()
  textarea.setSelectionRange(0, value.length)
  let copied = false
  try { copied = document.execCommand('copy') } catch { copied = false }
  textarea.remove()
  return copied
}

let pixCopyTimer
$('#copyPix').addEventListener('click', async () => {
  try {
    const pre = $('#pixPayload')
    const payload = (pre?.textContent || '').trim()
    const button = $('#copyPix')
    button.disabled = true
    const copied = payload ? await copyToClipboard(payload) : false
    if (copied) {
      button.textContent = 'Copiado!'
    } else {
      if (pre) pre.hidden = false
      const selection = window.getSelection()
      if (selection && pre) { selection.removeAllRanges(); const range = document.createRange(); range.selectNodeContents(pre); selection.addRange(range) }
      button.textContent = 'Selecionado: Ctrl+C'
    }
    clearTimeout(pixCopyTimer)
    pixCopyTimer = setTimeout(() => { button.textContent = 'Copiar PIX'; button.disabled = false }, 2400)
    setTimeout(() => { button.disabled = false }, 2500)
  } catch {
    const button = $('#copyPix'); button.textContent = 'Selecionado: Ctrl+C'; button.disabled = false
  }
})

/* ---------- Compartilhar / localização / PWA ---------- */
let pendingShare = null
let shareApplied = false

function readPendingShare() {
  const params = new URLSearchParams(location.search)
  pendingShare = { linha: params.get('linha'), ponto: params.get('ponto') }
}

async function tryApplyShare() {
  if (shareApplied || !pendingShare) return
  if (pendingShare.linha && state.lines.length) {
    const line = state.lines.find((l) => normText(l.numero) === normText(pendingShare.linha) || l.id === pendingShare.linha)
    if (line) { shareApplied = true; await selectLine(line); return }
  }
  if (pendingShare.ponto) {
    let stop = state.stops.find((s) => s.id === pendingShare.ponto)
    if (!stop) {
      try { const found = await api(`/api/pontos?q=${encodeURIComponent(pendingShare.ponto)}`); stop = (found || [])[0] } catch { stop = null }
    }
    if (stop) { shareApplied = true; await selectStop(stop); }
  }
}

function currentShareUrl() {
  const url = new URL(location.href)
  url.search = ''
  if (state.selectedLine?.numero) url.searchParams.set('linha', state.selectedLine.numero)
  if (state.selectedStop?.id) url.searchParams.set('ponto', state.selectedStop.id)
  return url.toString()
}

async function copySiteLink() {
  const url = currentShareUrl()
  const copied = await copyToClipboard(url)
  toast(copied ? 'Link copiado. Nada foi removido.' : 'Copie o endereço na barra do navegador.')
}

async function shareSite() {
  const url = currentShareUrl()
  try {
    if (navigator.share) { await navigator.share({ title: 'BusJá', text: 'Ônibus em tempo real (informativo; não oficial)', url }); return }
  } catch { /* cancelado/unsupported */ }
  await copySiteLink()
}

$('#shareSite').addEventListener('click', shareSite)
$('#clearLineFilter').addEventListener('click', clearLineFilter)

$('#nearMe').addEventListener('click', () => {
  if (!navigator.geolocation) { toast('Este navegador não suporta localização.'); return }
  toast('Solicitando permissão de localização…')
  navigator.geolocation.getCurrentPosition(async (position) => {
    const lat = position.coords.latitude
    const lng = position.coords.longitude
    state.userLocation = { lat, lng }
    map.setView([lat, lng], 15)
    state.nearbyCenter = map.getCenter()
    state.tab = 'pontos'
    document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t.dataset.tab === 'pontos'))
    await loadStops('')
    toast('Pontos perto de você. Localização não foi salva.')
  }, (error) => {
    toast(error.code === 1 ? 'Permissão de localização negada.' : 'Não consegui obter sua localização.')
  }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 })
})

window.addEventListener('online', () => { toast('Conexão voltou. Atualizando…'); loadVehicles() })
window.addEventListener('offline', () => { toast('Sem internet. Dados podem estar em cache/antigos.') })

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}))
}

/* ---------- Início ---------- */
document.body.classList.toggle('light', state.theme === 'light')
$('#refresh').value = String(state.refreshMs)
state.nearbyCenter = map.getCenter()
tickClock()
setInterval(tickClock, 1000)
if ('Notification' in window && Notification.permission === 'granted') {
  $('#notifyBtn').textContent = 'Notificações ativas'
}
readPendingShare()
renderAlerts()
loadDonation()
loadVehicles()
loadStops('')
restartTimer()
