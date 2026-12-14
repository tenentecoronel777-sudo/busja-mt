'use strict';

/* BusJá - cliente pessoal dos ônibus de Cuiabá.
   Dados de rede/horários: arquivos locais. Posições: API pública de telemetria
   via servidor local. Sem cookies, sem rastreamento. */

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

const STORAGE = { settings: 'ponto-local:settings', favorites: 'ponto-local:favorites', profiles: 'ponto-local:profiles', alerts: 'ponto-local:alerts', follow: 'ponto-local:follow' };
const ACCENTS = ['vermelho', 'roxo', 'azul', 'verde', 'amarelo', 'oceano', 'kawaii'];
const ACCENT_HEX = {
  vermelho: '#e30613', roxo: '#a855f7', azul: '#3b82f6', verde: '#22c55e',
  amarelo: '#eab308', oceano: '#06b6d4', kawaii: '#ec4899',
};
const CUIABA = 'America/Cuiaba';

const storage = {
  get(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* modo privado */ }
  },
};

const settings = Object.assign({
  theme: 'dark', accent: 'roxo', scale: 'normal',
  showStops: true, focusLine: false,
}, storage.get(STORAGE.settings, {}));

const favorites = Object.assign({ lines: [], stops: [] }, storage.get(STORAGE.favorites, {}));

const state = {
  lines: [],
  stops: [],
  stopById: new Map(),
  lineById: new Map(),
  trajetos: [],
  trajetosByLine: new Map(),
  stopRefs: new Map(),
  trajetoById: new Map(),
  vehicles: new Map(),
  markers: new Map(),
  motion: new Map(),
  accuracyCircle: null,
  selectedLine: null,
  selectedTrajeto: null,
  selectedStop: null,
  selectedBus: null,
  follow: storage.get(STORAGE.follow, null),
  followLastNotify: 0,
  tab: 'lines',
  ws: null,
  reconnect: 0,
  lastUpdate: null,
  situacao: null,
};

/* ---------------- utilidades ---------------- */

function norm(value) {
  return String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[ch]));
}

function fmtMinutes(seconds) {
  if (!Number.isFinite(seconds)) return '--';
  if (seconds <= 45) return 'agora';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')}`;
}

function fmtClock(seconds) {
  const s = ((Math.round(seconds) % 86400) + 86400) % 86400;
  return `${String(Math.floor(s / 3600)).padStart(2, '0')}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}`;
}

function fmtTime(ts) {
  if (!ts) return '--';
  return new Intl.DateTimeFormat('pt-BR', { timeZone: CUIABA, hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(new Date(ts));
}

const cuiabaFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: CUIABA, year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', weekday: 'short', hourCycle: 'h23',
});

function cuiabaClock() {
  const now = Date.now();
  const secOfDay = (() => {
    const p = Object.fromEntries(cuiabaFormat.formatToParts(new Date(now)).map((x) => [x.type, x.value]));
    return Number(p.hour) * 3600 + Number(p.minute) * 60 + Number(p.second);
  })();
  const base = secOfDay < 10800 ? now - 86400000 : now;
  const parts = Object.fromEntries(cuiabaFormat.formatToParts(new Date(base)).map((x) => [x.type, x.value]));
  const weekday = parts.weekday;
  const dayType = weekday === 'Sun' ? 'd' : weekday === 'Sat' ? 's' : 'u';
  return { dayType, seconds: secOfDay < 10800 ? secOfDay + 86400 : secOfDay };
}

function toast(message) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = message;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 3200);
}

function decodePolyline(encoded, precision = 5) {
  const factor = 10 ** precision;
  let index = 0;
  let lat = 0;
  let lng = 0;
  const coordinates = [];
  while (index < encoded.length) {
    let shift = 0;
    let result = 0;
    let byte;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    lat += result & 1 ? ~(result >> 1) : result >> 1;

    shift = 0;
    result = 0;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    lng += result & 1 ? ~(result >> 1) : result >> 1;

    coordinates.push([lat / factor, lng / factor]);
  }
  return coordinates;
}

function accentColor() {
  return ACCENT_HEX[settings.accent] || ACCENT_HEX.vermelho;
}

/* ---------------- geometria e posicionamento ---------------- */

function metersBetween(a, b) {
  const R = 6371000;
  const rad = (value) => (value * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function prepareGeometry(trajeto) {
  if (!trajeto?.path?.length) return null;
  const cum = [0];
  for (let index = 1; index < trajeto.path.length; index += 1) {
    const previous = trajeto.path[index - 1];
    const current = trajeto.path[index];
    cum[index] = cum[index - 1] + metersBetween(
      { lat: previous[0], lng: previous[1] },
      { lat: current[0], lng: current[1] },
    );
  }
  trajeto.cum = cum;
  trajeto.total = cum[cum.length - 1] || 1;
  return trajeto;
}

/* Projeta um ponto no traçado e devolve o ponto mais próximo, o desvio e a
   distância percorrida ao longo da linha. */
function projectOnPath(trajeto, point) {
  if (!trajeto?.path?.length || !trajeto.cum) return null;
  let best = null;
  for (let index = 1; index < trajeto.path.length; index += 1) {
    const a = trajeto.path[index - 1];
    const b = trajeto.path[index];
    const ax = a[1];
    const ay = a[0];
    const bx = b[1];
    const by = b[0];
    const dx = bx - ax;
    const dy = by - ay;
    const length2 = dx * dx + dy * dy;
    let t = length2 ? ((point.lng - ax) * dx + (point.lat - ay) * dy) / length2 : 0;
    t = Math.max(0, Math.min(1, t));
    const projected = { lat: ay + dy * t, lng: ax + dx * t };
    const offRoute = metersBetween(point, projected);
    if (!best || offRoute < best.offRoute) {
      best = {
        point: projected,
        offRoute,
        along: trajeto.cum[index - 1] + t * (trajeto.cum[index] - trajeto.cum[index - 1]),
      };
    }
  }
  return best;
}

function pointAtDistance(trajeto, distance) {
  if (!trajeto?.path?.length || !trajeto.cum) return null;
  const target = Math.max(0, Math.min(trajeto.total, distance));
  let index = 1;
  while (index < trajeto.path.length - 1 && trajeto.cum[index] < target) index += 1;
  const start = trajeto.path[index - 1];
  const end = trajeto.path[index];
  const span = trajeto.cum[index] - trajeto.cum[index - 1] || 1;
  const t = Math.max(0, Math.min(1, (target - trajeto.cum[index - 1]) / span));
  return {
    lat: start[0] + (end[0] - start[0]) * t,
    lng: start[1] + (end[1] - start[1]) * t,
  };
}

/* Combina todas as fontes de posição disponíveis:
   GPS atual, GPS anterior, percentual do trajeto e o traçado local. */
function locateVehicle(vehicle) {
  const trajeto = vehicle.idTrajeto ? state.trajetoById.get(vehicle.idTrajeto) : null;
  const percent = Number(vehicle.percent);
  const hasPercent = Number.isFinite(percent) && percent >= 0 && percent <= 100;
  const gps = { lat: vehicle.lat, lng: vehicle.lng };
  const raw = { lat: vehicle.lat, lng: vehicle.lng, source: 'gps', error: 10, along: null, trajeto };

  if (!trajeto) return raw;
  const projection = projectOnPath(trajeto, gps);
  if (!projection) return raw;

  const percentPoint = hasPercent ? pointAtDistance(trajeto, (percent / 100) * trajeto.total) : null;
  if (!vehicle.gpsFix) {
    if (percentPoint) return { ...percentPoint, source: 'percentual', error: 80, along: (percent / 100) * trajeto.total, trajeto, projection };
    return raw;
  }
  if (projection.offRoute <= 120) {
    return { ...projection.point, source: 'gps+trajeto', error: Math.max(8, projection.offRoute), along: projection.along, trajeto, projection, percentPoint };
  }
  if (percentPoint) {
    return { ...percentPoint, source: 'percentual', error: 120, along: (percent / 100) * trajeto.total, trajeto, projection };
  }
  return { ...raw, error: Math.max(8, projection.offRoute), along: projection.along, trajeto, projection, percentPoint };
}


/* ---------------- mapa ---------------- */

const map = L.map('map', {
  zoomControl: false,
  attributionControl: true,
  preferCanvas: true,
}).setView([-15.601, -56.0974], 13);

const TILES = {
  dark: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
  light: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}',
};
const baseLayer = L.tileLayer(TILES.dark, {
  maxZoom: 19,
  maxNativeZoom: 16,
  attribution: 'Tiles &copy; Esri &mdash; Esri, HERE, Garmin, &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
}).addTo(map);

const routeLayer = L.layerGroup().addTo(map);
const stopLayer = L.layerGroup().addTo(map);
const busLayer = L.layerGroup().addTo(map);
const userLayer = L.layerGroup().addTo(map);
const followLayer = L.layerGroup().addTo(map);

/* ---------------- culling de viewport (celular fraco) ---------------- */

let viewportBounds = null;
const VIEWPORT_PAD = 0.08; // 8% de margem ao redor da tela visível

function computeViewportBounds() {
  if (!map) return null;
  const b = map.getBounds();
  const padLat = (b.getNorth() - b.getSouth()) * VIEWPORT_PAD;
  const padLng = (b.getEast() - b.getWest()) * VIEWPORT_PAD;
  return {
    south: b.getSouth() - padLat,
    north: b.getNorth() + padLat,
    west: b.getWest() - padLng,
    east: b.getEast() + padLng,
  };
}

function pointInViewport(lat, lng, bounds) {
  if (!bounds) return true;
  return lat >= bounds.south && lat <= bounds.north && lng >= bounds.west && lng <= bounds.east;
}

const MAX_VISIBLE_BUSES = 40;

function updateViewportMarkers() {
  viewportBounds = computeViewportBounds();
  const selectedId = state.selectedBus;
  const followId = state.follow?.busId;
  const center = viewportBounds
    ? { lat: (viewportBounds.south + viewportBounds.north) / 2, lng: (viewportBounds.west + viewportBounds.east) / 2 }
    : null;

  const candidates = [];
  for (const [id, marker] of state.markers) {
    const vehicle = state.vehicles.get(id);
    if (!vehicle) continue;
    const important = id === selectedId || id === followId;
    const inView = pointInViewport(vehicle.lat, vehicle.lng, viewportBounds);
    if (!inView && !important) {
      if (map.hasLayer(marker)) marker.remove();
      continue;
    }
    let dist = 0;
    if (center) {
      const dLat = vehicle.lat - center.lat;
      const dLng = vehicle.lng - center.lng;
      dist = Math.sqrt(dLat * dLat + dLng * dLng);
    }
    candidates.push({ id, marker, important, dist });
  }

  candidates.sort((a, b) => (a.important === b.important ? a.dist - b.dist : b.important - a.important));

  const toKeep = new Set(candidates.slice(0, MAX_VISIBLE_BUSES).map((c) => c.id));
  for (const c of candidates) {
    if (toKeep.has(c.id)) {
      if (!map.hasLayer(c.marker)) c.marker.addTo(busLayer);
    } else {
      if (map.hasLayer(c.marker)) c.marker.remove();
    }
  }
}

map.on('moveend zoomend', () => {
  updateViewportMarkers();
});

$('#btn-zoom-in').addEventListener('click', () => map.zoomIn());
$('#btn-zoom-out').addEventListener('click', () => map.zoomOut());

$('#btn-locate').addEventListener('click', () => {
  if (!('geolocation' in navigator)) return toast('Este aparelho não oferece geolocalização.');
  navigator.geolocation.getCurrentPosition((position) => {
    const { latitude, longitude, accuracy } = position.coords;
    userLayer.clearLayers();
    L.circle([latitude, longitude], {
      radius: Math.min(accuracy || 30, 800), color: '#2b8cff', weight: 1,
      fillColor: '#2b8cff', fillOpacity: 0.12, interactive: false,
    }).addTo(userLayer);
    L.marker([latitude, longitude], {
      interactive: false,
      icon: L.divIcon({ className: '', html: '<div class="user-dot"></div>', iconSize: [16, 16], iconAnchor: [8, 8] }),
    }).addTo(userLayer);
    map.flyTo([latitude, longitude], Math.max(map.getZoom(), 16));
  }, (error) => {
    const messages = {
      1: 'Permissão de localização negada.',
      2: 'Localização indisponível no momento.',
      3: 'A localização demorou demais para responder.',
    };
    toast(messages[error.code] || 'Não foi possível obter sua localização.');
  }, { enableHighAccuracy: true, timeout: 20000, maximumAge: 5000 });
});

/* ---------------- dados da rede ---------------- */

async function loadRede() {
  const response = await fetch('/data/rede.json');
  if (!response.ok) throw new Error(`Rede: HTTP ${response.status}`);
  const rede = await response.json();
  if (!rede || rede.v !== 1 || !Array.isArray(rede.lines) || !Array.isArray(rede.stops) || !rede.trajetos) {
    throw new Error('Dataset da rede em formato inesperado.');
  }

  state.lines = rede.lines.map(([id, numero, nome]) => ({
    id, numero, nome, search: norm(`${numero} ${nome}`),
  })).sort((a, b) => a.numero.localeCompare(b.numero, 'pt-BR', { numeric: true }));
  state.lineById = new Map(state.lines.map((line) => [line.id, line]));

  const allStops = rede.stops.map(([id, nome, lat, lng, endereco]) => ({
    id, nome, lat, lng, endereco, search: norm(`${nome} ${endereco || ''}`),
  }));
  state.stops = allStops.filter((stop) => Number.isFinite(stop.lat) && Number.isFinite(stop.lng));
  state.stopById = new Map(state.stops.map((stop) => [stop.id, stop]));

  state.trajetos = Object.values(rede.trajetos).map((raw) => {
    const refs = (raw.p || []).map((stopIndex, i) => ({
      stop: allStops[stopIndex],
      dist: raw.d?.[i] ?? 0,
      sec: raw.t?.[i] ?? 0,
    })).filter((ref) => ref.stop);
    return {
      id: raw.id,
      lineId: typeof raw.l === 'number' ? rede.lines[raw.l]?.[0] : raw.l,
      sentido: raw.s || 'unico',
      km: raw.km,
      min: raw.min,
      headsign: raw.headsign || '',
      agency: raw.ag || '',
      path: raw.poly ? decodePolyline(raw.poly, 5) : [],
      refs,
      schedule: raw.h || {},
    };
  }).filter((trajeto) => trajeto.path.length > 1 && trajeto.refs.length > 1);

  state.trajetos.forEach(prepareGeometry);
  state.trajetoById = new Map(state.trajetos.map((trajeto) => [trajeto.id, trajeto]));

  state.trajetosByLine = new Map();
  for (const trajeto of state.trajetos) {
    if (!state.trajetosByLine.has(trajeto.lineId)) state.trajetosByLine.set(trajeto.lineId, []);
    state.trajetosByLine.get(trajeto.lineId).push(trajeto);
  }

  state.stopRefs = new Map();
  for (const trajeto of state.trajetos) {
    const line = state.lineById.get(trajeto.lineId);
    if (!line) continue;
    for (const ref of trajeto.refs) {
      if (!state.stopRefs.has(ref.stop.id)) state.stopRefs.set(ref.stop.id, []);
      state.stopRefs.get(ref.stop.id).push({
        lineId: line.id, numero: line.numero, lineNome: line.nome,
        trajetoId: trajeto.id, sentido: trajeto.sentido, headsign: trajeto.headsign,
      });
    }
  }
}

/* ---------------- veículos ---------------- */

function normalizeVehicle(raw) {
  const gps = raw.gps || {};
  const sinotico = raw.sinotico || {};
  const lat = Number(gps.latitude);
  const lng = Number(gps.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  const previousGps = raw.gpsAnterior || {};
  const previousLat = Number(previousGps.latitude);
  const previousLng = Number(previousGps.longitude);
  const previous = Number.isFinite(previousLat) && Number.isFinite(previousLng)
    ? { lat: previousLat, lng: previousLng } : null;
  const derivedHeading = previous
    ? ((Math.atan2(lng - previous.lng, lat - previous.lat) * 180) / Math.PI + 360) % 360
    : 0;
  return {
    id: raw.id,
    lat, lng,
    previous,
    gpsFix: raw.sinalGPS == null ? true : Number(raw.sinalGPS) !== 0,
    heading: Number(raw.orientacaoInt) || derivedHeading,
    speed: Math.max(0, Number(raw.velocidadeAtual) || 0),
    lineId: sinotico.idLinha || null,
    lineNumber: sinotico.numeroLinha || '?',
    lineName: sinotico.nomeLinha || '',
    destination: sinotico.pontoInteresseFinal || sinotico.nomeTrajeto || '',
    sentido: sinotico.sentidoTrajeto || '',
    progress: Math.max(0, Math.min(100, Number(sinotico.percentTrajeto) || 0)),
    etaByStop: sinotico.previsoesPontosParada && typeof sinotico.previsoesPontosParada === 'object' ? sinotico.previsoesPontosParada : {},
    nearest: raw.pontoMaisProximo || '',
    updatedAt: Date.parse(raw.dataTransmissao) || Date.now(),
    passengers: Number(sinotico.qtPassageiroViagem) || 0,
    placa: raw.placaVeiculo || '',
    empresa: raw.nomeEmpresa || '',
    offline: raw.offline === true,
    ignition: raw.ignicao == null ? null : Number(raw.ignicao) !== 0,
    idTrajeto: sinotico.idTrajeto || null,
    percent: Math.max(0, Math.min(100, Number(sinotico.percentTrajeto) || 0)),
    kmTrajeto: Number(sinotico.kmTrajeto) || 0,
    tempoViagem: sinotico.tempoViagem || '',
    estadoViagem: sinotico.estadoViagem ?? null,
    previsaoChegada: sinotico.previsaoChegada || '',
    partidaProgramada: sinotico.partidaProgramada || '',
    ultimoPonto: sinotico.ultimoPonto || null,
    foraCerca: sinotico.foraCerca === true,
  };
}

function busIcon(vehicle) {
  const heading = Number.isFinite(Number(vehicle.heading)) ? Number(vehicle.heading) : 0;
  return L.divIcon({
    className: 'bus-icon-wrap',
    html: `<div class="bus-icon" style="--rot:${heading}deg">
      <svg class="bus-glyph" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M4.2 4h13.1A2.7 2.7 0 0 1 20 6.7v9.8a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 16.5V5.5A1.5 1.5 0 0 1 5.5 4Z" fill="currentColor"/>
        <path d="M6.4 6.6h3.2v3.4H6.4zM11 6.6h3.2v3.4H11zM15.6 6.6h2.2v6.2h-2.2z" fill="#120a1e"/>
        <circle cx="8.2" cy="17.4" r="1.5" fill="#120a1e"/>
        <circle cx="15.4" cy="17.4" r="1.5" fill="#120a1e"/>
      </svg>
      <span class="bus-num">${escapeHtml(vehicle.lineNumber)}</span>
      <span class="bus-arrow" aria-hidden="true"></span>
    </div>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

function updateMarkerStyle(vehicle) {
  const marker = state.markers.get(vehicle.id);
  const el = marker?._icon?.querySelector('.bus-icon');
  if (!el) return;
  el.style.setProperty('--rot', `${vehicle.heading}deg`);
  el.querySelector('.bus-num').textContent = vehicle.lineNumber;
  const active = Boolean(state.selectedLine && vehicle.lineId === state.selectedLine);
  el.classList.toggle('is-active', active);
  el.classList.toggle('is-dim', Boolean(state.selectedLine && !active && settings.focusLine));
  el.classList.toggle('is-moving', vehicle.speed > 3);
  el.classList.toggle('is-hidden', Boolean(state.selectedBus && vehicle.id !== state.selectedBus));
  el.classList.toggle('is-focused', vehicle.id === state.selectedBus);
  el.classList.toggle('is-followed', state.follow?.busId === vehicle.id);
}

function tickMotion() {
  if (state.motion.size === 0) return;
  const now = performance.now();
  for (const [id, marker] of state.markers) {
    const motion = state.motion.get(id);
    if (!motion) continue;
    const progress = Math.min(1, (now - motion.start) / motion.duration);
    const lat = motion.from.lat + (motion.to.lat - motion.from.lat) * progress;
    const lng = motion.from.lng + (motion.to.lng - motion.from.lng) * progress;
    marker.setLatLng([lat, lng]);
    if (state.accuracyCircle && state.selectedBus === id) state.accuracyCircle.setLatLng([lat, lng]);
    if (progress >= 1) state.motion.delete(id);
  }
}

function startMarkerMotion(id, marker, target, duration = 4200) {
  const current = marker.getLatLng();
  const from = { lat: current.lat, lng: current.lng };
  if (metersBetween(from, target) < 1) {
    marker.setLatLng([target.lat, target.lng]);
    return;
  }
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (reduce) {
    marker.setLatLng([target.lat, target.lng]);
    return;
  }
  state.motion.set(id, { from, to: target, start: performance.now(), duration });
}

function updateAccuracyCircle() {
  if (!state.selectedBus) {
    state.accuracyCircle?.remove();
    state.accuracyCircle = null;
    return;
  }
  const vehicle = state.vehicles.get(state.selectedBus);
  if (!vehicle?.located) return;
  const marker = state.markers.get(vehicle.id);
  const position = marker?.getLatLng() || vehicle.located;
  const radius = Math.max(12, Math.min(400, Math.round(vehicle.located.error || 15)));
  if (!state.accuracyCircle) {
    state.accuracyCircle = L.circle([position.lat, position.lng], {
      radius,
      color: accentColor(),
      weight: 1,
      opacity: 0.55,
      fillColor: accentColor(),
      fillOpacity: 0.07,
      interactive: false,
      dashArray: '3 6',
    }).addTo(busLayer);
  } else {
    state.accuracyCircle.setLatLng([position.lat, position.lng]);
    state.accuracyCircle.setRadius(radius);
  }
}

function upsertVehicle(raw) {
  const vehicle = normalizeVehicle(raw);
  if (!vehicle) return;
  const previous = state.vehicles.get(vehicle.id);
  const located = previous && previous.located && metersBetween(
    { lat: vehicle.lat, lng: vehicle.lng },
    { lat: previous.located.lat, lng: previous.located.lng }
  ) < 10
    ? previous.located
    : locateVehicle(vehicle);
  vehicle.located = located;
  state.vehicles.set(vehicle.id, vehicle);
  let marker = state.markers.get(vehicle.id);
  if (!marker) {
    marker = L.marker([located.lat, located.lng], {
      icon: busIcon(vehicle),
      keyboard: false,
      riseOnHover: true,
      title: `Linha ${vehicle.lineNumber} · ${vehicle.lineName}`,
    });
    marker.on('click', () => openBus(vehicle.id));
    state.markers.set(vehicle.id, marker);
    updateMarkerStyle(vehicle);
    const important = vehicle.id === state.selectedBus || vehicle.id === state.follow?.busId;
    if (important || pointInViewport(located.lat, located.lng, viewportBounds)) marker.addTo(busLayer);
  } else {
    startMarkerMotion(vehicle.id, marker, located);
    updateMarkerStyle(vehicle);
    if (!marker.getElement()?.querySelector('.bus-icon')) marker.setIcon(busIcon(vehicle));
  }
  updateAccuracyCircle();
}

function removeVehicle(id) {
  state.markers.get(id)?.remove();
  state.markers.delete(id);
  state.vehicles.delete(id);
  state.motion.delete(id);
  if (state.selectedBus === id) {
    state.selectedBus = null;
    state.accuracyCircle?.remove();
    state.accuracyCircle = null;
  }
}

function refreshMarkerStyles() {
  for (const vehicle of state.vehicles.values()) updateMarkerStyle(vehicle);
  updateAccuracyCircle();
}

/* ---------------- tempo real ---------------- */

function setLive(kind, text) {
  const wrap = $('#live-status');
  wrap.classList.toggle('is-live', kind === 'live');
  wrap.classList.toggle('is-error', kind === 'error');
  $('#live-text').textContent = text;
}

function handleMessage(message) {
  if (!message || typeof message !== 'object') return;
  if (message.type === 'hello') {
    for (const raw of message.vehicles || []) upsertVehicle(raw);
    state.situacao = message.situacao || null;
    state.lastUpdate = message.lastUpdate || null;
    setLive('live', `ao vivo · ${state.vehicles.size} ônibus`);
    refreshPanels();
    updateViewportMarkers();
    return;
  }
  if (message.type === 'fleet') {
    for (const raw of message.changed || []) upsertVehicle(raw);
    for (const id of message.removed || []) removeVehicle(id);
    state.lastUpdate = Date.now();
    setLive('live', `ao vivo · ${state.vehicles.size} ônibus`);
    refreshPanels();
    updateViewportMarkers();
    return;
  }
  if (message.type === 'status') {
    state.situacao = message.situacao || null;
    refreshPanels();
    return;
  }
  if (message.type === 'error') {
    setLive('error', `reconectando · ${message.message || 'sem resposta'}`);
  }
}

function connectLive() {
  const protocol = location.protocol === 'https:' ? 'wss' : 'ws';
  const socket = new WebSocket(`${protocol}://${location.host}/live`);
  state.ws = socket;
  socket.addEventListener('open', () => {
    state.reconnect = 0;
    setLive('live', 'ao vivo · conectando frota');
  });
  socket.addEventListener('message', (event) => {
    try { handleMessage(JSON.parse(event.data)); } catch { /* ignora quadro inválido */ }
  });
  socket.addEventListener('close', () => {
    setLive('error', 'reconectando…');
    const delay = Math.min(8000, 1000 * (state.reconnect + 1));
    state.reconnect += 1;
    setTimeout(connectLive, delay);
  });
  socket.addEventListener('error', () => socket.close());
}

/* ---------------- mapa: rota, paradas, veículos ---------------- */

function clearMapLayers() {
  routeLayer.clearLayers();
  stopLayer.clearLayers();
}

function drawTrajeto(trajeto) {
  clearMapLayers();
  if (!trajeto) return;
  const color = accentColor();
  L.polyline(trajeto.path, { color: '#000', weight: 9, opacity: 0.22, interactive: false }).addTo(routeLayer);
  L.polyline(trajeto.path, { color, weight: 5, opacity: 0.92, interactive: false, className: 'route-glow' }).addTo(routeLayer);
  L.polyline(trajeto.path, { color: '#fff', weight: 2, opacity: 0.6, dashArray: '2 10', interactive: false, className: 'route-flow' }).addTo(routeLayer);

  if (settings.showStops) {
    for (const ref of trajeto.refs) {
      L.circleMarker([ref.stop.lat, ref.stop.lng], {
        radius: 4, color, weight: 2, fillColor: 'var(--bg)', fillOpacity: 1,
      }).bindTooltip(ref.stop.nome, { direction: 'top' }).on('click', () => selectStop(ref.stop.id)).addTo(stopLayer);
    }
  }

  const bounds = L.latLngBounds(trajeto.path);
  map.fitBounds(bounds, { paddingTopLeft: [30, 90], paddingBottomRight: [30, 140] });
}

function drawStop(stop) {
  stopLayer.clearLayers();
  L.circleMarker([stop.lat, stop.lng], {
    radius: 10, color: accentColor(), weight: 3, fillColor: accentColor(), fillOpacity: 0.25,
  }).addTo(stopLayer).bindTooltip(stop.nome, { direction: 'top' });
  map.flyTo([stop.lat, stop.lng], Math.max(map.getZoom(), 16));
}

/* ---------------- painéis ---------------- */

const panel = $('#panel');
const sheet = $('#sheet');

function openSheet() {
  sheet.classList.remove('is-closed');
}

function setTab(tab) {
  state.tab = tab;
  state.selectedLine = null;
  state.selectedTrajeto = null;
  state.selectedStop = null;
  state.selectedBus = null;
  $$('.dock-btn').forEach((button) => {
    const active = button.dataset.tab === tab;
    button.classList.toggle('is-active', active);
    if (active) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  });
  openSheet();
  render();
}

function back() {
  if (state.selectedBus) state.selectedBus = null;
  else if (state.selectedStop) state.selectedStop = null;
  else if (state.selectedLine) { state.selectedLine = null; state.selectedTrajeto = null; clearMapLayers(); }
  refreshMarkerStyles();
  render();
}

function render() {
  if (!state.lines.length && !state.stops.length) {
    panel.innerHTML = '<div class="empty">Carregando a rede de ônibus…</div>';
    return;
  }
  if (state.selectedBus) return renderBus();
  if (state.selectedStop) return renderStop();
  if (state.selectedLine) return renderLine();
  if (state.tab === 'lines') return renderLines();
  if (state.tab === 'stops') return renderStops();
  if (state.tab === 'favorites') return renderFavorites();
  return renderSettings();
}

function refreshPanels() {
  const arrivals = $('#arrivals');
  if (arrivals && state.selectedStop) arrivals.innerHTML = arrivalsHtml(state.selectedStop);
  const live = $('#line-live-count');
  if (live && state.selectedLine) live.textContent = `${[...state.vehicles.values()].filter((v) => v.lineId === state.selectedLine).length} ônibus ao vivo`;
  const busBody = $('#bus-live');
  if (busBody && state.selectedBus) busBody.innerHTML = busLiveHtml(state.selectedBus);
  const followSlot = $('#follow-slot');
  if (followSlot && state.selectedBus) {
    const vehicle = state.vehicles.get(state.selectedBus);
    if (vehicle) followSlot.innerHTML = followCardHtml(vehicle);
  }
  checkFollow();
}

/* ----- linhas ----- */

function renderLines() {
  panel.innerHTML = `
    <div class="panel-head">
      <div class="grow">
        <span class="eyebrow">Linhas</span>
        <h2>Qual linha você vai pegar?</h2>
      </div>
    </div>
    <label class="search">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 2a8 8 0 1 0 4.9 14.3l5.4 5.4 1.4-1.4-5.4-5.4A8 8 0 0 0 10 2Zm0 2a6 6 0 1 1 0 12 6 6 0 0 1 0-12Z"/></svg>
      <input id="line-search" type="search" placeholder="Número ou nome da linha" autocomplete="off" />
    </label>
    <div class="list" id="line-list"></div>`;
  renderLineList('');
  $('#line-search').addEventListener('input', (event) => renderLineList(event.target.value));
}

function renderLineList(query) {
  const q = norm(query);
  const list = state.lines.filter((line) => !q || line.search.includes(q)).slice(0, 80);
  const container = $('#line-list');
  if (!container) return;
  if (!list.length) {
    container.innerHTML = '<div class="empty">Nenhuma linha encontrada.</div>';
    return;
  }
  container.innerHTML = list.map((line) => {
    const trajetos = state.trajetosByLine.get(line.id) || [];
    return `<button class="row" data-line="${escapeHtml(line.id)}">
      <span class="line-badge">${escapeHtml(line.numero)}</span>
      <span class="grow"><span class="name">${escapeHtml(line.nome)}</span><span class="sub">${trajetos.length} trajeto${trajetos.length === 1 ? '' : 's'}</span></span>
      <span class="chev">›</span>
    </button>`;
  }).join('');
}

function renderLine() {
  const line = state.lineById.get(state.selectedLine);
  if (!line) { state.selectedLine = null; return render(); }
  const trajetos = state.trajetosByLine.get(line.id) || [];
  if (!trajetos.length) {
    panel.innerHTML = `<div class="panel-head"><button class="icon-btn" data-back aria-label="Voltar">←</button><div class="grow"><h2>${escapeHtml(line.numero)} · ${escapeHtml(line.nome)}</h2></div></div><div class="empty">Sem traçado para esta linha.</div>`;
    return;
  }
  const directions = new Map();
  for (const trajeto of trajetos) {
    const key = trajeto.sentido;
    const current = directions.get(key);
    if (!current || trajeto.path.length > current.path.length) directions.set(key, trajeto);
  }
  const selected = trajetos.find((t) => t.id === state.selectedTrajeto)
    || directions.get('ida') || directions.values().next().value;
  state.selectedTrajeto = selected.id;
  const isFavorite = favorites.lines.includes(line.id);
  const liveCount = [...state.vehicles.values()].filter((vehicle) => vehicle.lineId === line.id).length;

  panel.innerHTML = `
    <div class="panel-head">
      <button class="icon-btn" data-back aria-label="Voltar">←</button>
      <div class="grow">
        <span class="eyebrow">Linha ${escapeHtml(line.numero)}</span>
        <h2>${escapeHtml(line.nome)}</h2>
        <span class="small muted" id="line-live-count">${liveCount} ônibus ao vivo</span>
      </div>
      <button class="star-btn ${isFavorite ? 'is-on' : ''}" data-fav-line="${escapeHtml(line.id)}" aria-label="Favoritar linha">${isFavorite ? '★' : '☆'}</button>
    </div>
    <div class="chips">
      ${[...directions.entries()].map(([sentido, trajeto]) => `
        <button class="chip ${trajeto.id === selected.id ? 'is-active' : ''}" data-trajeto="${escapeHtml(trajeto.id)}">
          ${sentido === 'ida' ? 'Ida' : sentido === 'volta' ? 'Volta' : 'Único'}${trajeto.headsign ? ` · ${escapeHtml(trajeto.headsign)}` : ''}
        </button>`).join('')}
    </div>
    <div class="card">
      <div class="card-head"><h3>Próximas saídas</h3><span class="badge">${escapeHtml(selected.agency || 'horário oficial')}</span></div>
      <div class="departures">${departuresHtml(selected)}</div>
      <p class="small muted" style="margin:8px 0 0">Quadro programado. Sem feriados automáticos.</p>
    </div>
    <div class="card">
      <div class="card-head"><h3>Paradas do trajeto</h3><span class="badge">${selected.refs.length}</span></div>
      <ul class="stop-list">
        ${selected.refs.map((ref, index) => `
          <li>
            <span class="stop-dot"></span>
            <span class="grow"><button class="row" style="padding:2px 0" data-stop="${escapeHtml(ref.stop.id)}"><span class="name">${escapeHtml(ref.stop.nome)}</span></button></span>
            <span class="t">${index === 0 ? 'início' : `${(ref.dist / 1000).toFixed(1)} km`}</span>
          </li>`).join('')}
      </ul>
    </div>`;
  drawTrajeto(selected);
  refreshMarkerStyles();
}

function departuresHtml(trajeto) {
  const { dayType, seconds } = cuiabaClock();
  const raw = trajeto.schedule?.[dayType] || trajeto.schedule?.u || [];
  const normalized = raw.map((value) => (value < 10800 ? value + 86400 : value)).sort((a, b) => a - b);
  let next = normalized.filter((value) => value > seconds).slice(0, 6);
  if (!next.length) next = normalized.slice(0, 6);
  if (!next.length) return '<span class="small muted">Sem horário para este trajeto.</span>';
  return next.map((value) => `<span class="departure">${fmtClock(value)}</span>`).join('');
}

/* ----- paradas ----- */

function renderStops() {
  panel.innerHTML = `
    <div class="panel-head">
      <div class="grow"><span class="eyebrow">Pontos</span><h2>Onde você está?</h2></div>
    </div>
    <label class="search">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 2a8 8 0 1 0 4.9 14.3l5.4 5.4 1.4-1.4-5.4-5.4A8 8 0 0 0 10 2Zm0 2a6 6 0 1 1 0 12 6 6 0 0 1 0-12Z"/></svg>
      <input id="stop-search" type="search" placeholder="Nome da parada ou endereço" autocomplete="off" />
    </label>
    <div class="list" id="stop-list"></div>`;
  renderStopList('');
  $('#stop-search').addEventListener('input', (event) => renderStopList(event.target.value));
}

function renderStopList(query) {
  const q = norm(query);
  const list = state.stops.filter((stop) => !q || stop.search.includes(q)).slice(0, 80);
  const container = $('#stop-list');
  if (!container) return;
  if (!list.length) {
    container.innerHTML = '<div class="empty">Nenhuma parada encontrada.</div>';
    return;
  }
  container.innerHTML = list.map((stop) => {
    const refs = state.stopRefs.get(stop.id) || [];
    const lines = [...new Set(refs.map((ref) => ref.numero))].slice(0, 8).join(' · ');
    return `<button class="row" data-stop="${escapeHtml(stop.id)}">
      <span class="line-badge">${refs.length ? escapeHtml(lines.split(' · ')[0]) : '·'}</span>
      <span class="grow"><span class="name">${escapeHtml(stop.nome)}</span><span class="sub">${escapeHtml(lines || stop.endereco || '')}</span></span>
      <span class="chev">›</span>
    </button>`;
  }).join('');
}

function renderStop() {
  const stop = state.stopById.get(state.selectedStop);
  if (!stop) { state.selectedStop = null; return render(); }
  const refs = state.stopRefs.get(stop.id) || [];
  const lines = new Map();
  for (const ref of refs) if (!lines.has(ref.lineId)) lines.set(ref.lineId, ref);
  const isFavorite = favorites.stops.includes(stop.id);

  panel.innerHTML = `
    <div class="panel-head">
      <button class="icon-btn" data-back aria-label="Voltar">←</button>
      <div class="grow">
        <span class="eyebrow">Parada</span>
        <h2>${escapeHtml(stop.nome)}</h2>
        <span class="small muted">${escapeHtml(stop.endereco || '')}</span>
      </div>
      <button class="star-btn ${isFavorite ? 'is-on' : ''}" data-fav-stop="${escapeHtml(stop.id)}" aria-label="Favoritar parada">${isFavorite ? '★' : '☆'}</button>
    </div>
    <div class="card">
      <div class="card-head"><h3>Próximas chegadas</h3><span class="badge ok">ao vivo</span></div>
      <div id="arrivals">${arrivalsHtml(stop.id)}</div>
    </div>
    <div class="card">
      <div class="card-head"><h3>Linhas nesta parada</h3><span class="badge">${lines.size}</span></div>
      <div class="chips" style="margin:0">
        ${[...lines.values()].map((ref) => `<button class="chip" data-line="${escapeHtml(ref.lineId)}" data-trajeto="${escapeHtml(ref.trajetoId)}">${escapeHtml(ref.numero)}</button>`).join('') || '<span class="small muted">Sem linha cadastrada.</span>'}
      </div>
    </div>`;
  drawStop(stop);
}

function arrivalsHtml(stopId) {
  const arrivals = [];
  for (const vehicle of state.vehicles.values()) {
    const etaMs = Number(vehicle.etaByStop?.[stopId]);
    const eta = etaMs / 1000;
    if (Number.isFinite(eta) && eta >= -30) arrivals.push({ vehicle, eta: Math.max(0, eta) });
  }
  arrivals.sort((a, b) => a.eta - b.eta);
  if (!arrivals.length) return '<div class="empty">Sem previsão agora. Os ônibus aparecem quando entram no trajeto.</div>';
  return arrivals.slice(0, 10).map(({ vehicle, eta }) => `
    <div class="arrival">
      <span class="line-badge">${escapeHtml(vehicle.lineNumber)}</span>
      <span class="grow truncate">${escapeHtml(vehicle.destination || vehicle.lineName)}</span>
      <span class="eta">${fmtMinutes(eta)}</span>
    </div>`).join('');
}

/* ----- ônibus ----- */

function openBus(id) {
  state.selectedBus = id;
  refreshMarkerStyles();
  openSheet();
  render();
}

function busHeroHtml(vehicle) {
  return `<div class="bus-hero" aria-hidden="true">
    <svg viewBox="0 0 320 120">
      <rect x="38" y="24" width="236" height="68" rx="15" fill="var(--accent)"/>
      <rect x="38" y="24" width="236" height="10" rx="5" fill="#ffffff" opacity="0.22"/>
      <rect x="50" y="40" width="64" height="18" rx="5" fill="#120a1e"/>
      <text x="82" y="53" text-anchor="middle" fill="#ffffff" font-family="ui-monospace,monospace" font-size="11" font-weight="700">${escapeHtml(vehicle.lineNumber)}</text>
      <rect x="126" y="40" width="42" height="24" rx="5" fill="#120a1e" opacity="0.72"/>
      <rect x="176" y="40" width="42" height="24" rx="5" fill="#120a1e" opacity="0.72"/>
      <rect x="242" y="38" width="24" height="32" rx="6" fill="#120a1e" opacity="0.55"/>
      <circle cx="82" cy="96" r="16" fill="#120a1e"/>
      <circle cx="82" cy="96" r="6" fill="var(--accent)"/>
      <circle cx="230" cy="96" r="16" fill="#120a1e"/>
      <circle cx="230" cy="96" r="6" fill="var(--accent)"/>
      <path d="M46 112h228" stroke="var(--accent)" stroke-width="2" stroke-linecap="round" stroke-dasharray="2 10" opacity="0.55"/>
    </svg>
  </div>`;
}

function renderBus() {
  const vehicle = state.vehicles.get(state.selectedBus);
  if (!vehicle) { state.selectedBus = null; return render(); }
  panel.innerHTML = `
    <div class="panel-head">
      <button class="icon-btn" data-back aria-label="Voltar">←</button>
      <div class="grow">
        <span class="eyebrow">Ônibus</span>
        <h2>${escapeHtml(vehicle.lineNumber)} · ${escapeHtml(vehicle.lineName)}</h2>
        <span class="small muted">${escapeHtml(vehicle.destination)}</span>
      </div>
    </div>
    ${busHeroHtml(vehicle)}
    <div class="card" id="bus-live">${busLiveHtml(vehicle.id)}</div>
    <div id="follow-slot">${followCardHtml(vehicle)}</div>
    <div class="chips">
      ${vehicle.lineId ? `<button class="chip is-active" data-line="${escapeHtml(vehicle.lineId)}">Ver linha</button>` : ''}
    </div>`;
  updateFollowLayer();
}

/* ----- acompanhar viagem ----- */

let hadGesture = false;
const markGesture = () => { hadGesture = true; };
document.addEventListener('pointerdown', markGesture, { once: true, passive: true });
document.addEventListener('keydown', markGesture, { once: true });

function followVehicle() {
  return state.follow ? state.vehicles.get(state.follow.busId) || null : null;
}

function followGeometry(vehicle) {
  const trajeto = vehicle?.idTrajeto ? state.trajetoById.get(vehicle.idTrajeto) : null;
  if (!trajeto) return null;
  let along = Number(vehicle.located?.along);
  if (!Number.isFinite(along)) {
    const position = { lat: vehicle.located?.lat ?? vehicle.lat, lng: vehicle.located?.lng ?? vehicle.lng };
    along = projectOnPath(trajeto, position)?.along ?? (vehicle.percent / 100) * trajeto.total;
  }
  return { trajeto, along };
}

function followStops(vehicle, limit = 10) {
  const geometry = followGeometry(vehicle);
  if (!geometry) return [];
  return geometry.trajeto.refs
    .filter((ref) => ref.dist > geometry.along - 20)
    .slice(0, limit)
    .map((ref) => ({ ...ref, remaining: Math.max(0, ref.dist - geometry.along) }));
}

function followEta(vehicle) {
  const geometry = followGeometry(vehicle);
  const target = geometry && state.follow?.stopId
    ? geometry.trajeto.refs.find((ref) => ref.stop.id === state.follow.stopId)
    : null;
  if (!geometry || !target) return null;
  const remaining = Math.max(0, target.dist - geometry.along);
  const speed = Math.max(Number(vehicle.speed) || 0, 12) / 3.6;
  return { stop: target.stop, remaining, seconds: remaining / speed, passed: target.dist <= geometry.along };
}

function fmtDistance(meters) {
  return meters >= 1000 ? `${(meters / 1000).toFixed(1).replace('.', ',')} km` : `${Math.round(meters)} m`;
}

function followCardHtml(vehicle) {
  const active = state.follow?.busId === vehicle.id;
  if (!active) {
    return `<div class="card follow-card" id="follow-card">
      <div class="card-head"><h3>Acompanhar viagem</h3></div>
      <p class="small muted" style="margin:0 0 10px">Fixe este ônibus e escolha a parada. O app mostra quanto falta e vibra quando estiver perto.</p>
      <button class="chip is-active" data-follow="${escapeHtml(vehicle.id)}">Acompanhar este ônibus</button>
    </div>`;
  }
  const eta = followEta(vehicle);
  const stops = followStops(vehicle, 10);
  return `<div class="card follow-card is-following" id="follow-card">
    <div class="card-head"><h3>Acompanhando</h3><span class="badge">fixado</span></div>
    ${eta ? `<div class="follow-eta">
      <strong>${eta.passed ? 'passou' : `${Math.max(1, Math.round(eta.seconds / 60))} min`}</strong>
      <span class="small muted">${escapeHtml(eta.stop.nome)}<br>${fmtDistance(eta.remaining)} pela rota</span>
    </div>` : '<p class="small muted" style="margin:0 0 10px">Escolha a parada de destino para ver o tempo.</p>'}
    <div class="chips follow-stop-chips">
      ${stops.map((ref) => `<button class="chip ${eta && eta.stop.id === ref.stop.id ? 'is-active' : ''}" data-follow-stop="${escapeHtml(ref.stop.id)}">${escapeHtml(ref.stop.nome)}</button>`).join('') || '<span class="small muted">Sem paradas à frente.</span>'}
    </div>
    <div class="chips">
      <button class="chip" data-follow-center="${escapeHtml(vehicle.id)}">Centralizar</button>
      <button class="chip" data-follow-off>Encerrar</button>
    </div>
  </div>`;
}

function updateFollowLayer() {
  followLayer.clearLayers();
  const vehicle = followVehicle();
  if (!vehicle) return;
  const located = vehicle.located || { lat: vehicle.lat, lng: vehicle.lng };
  L.circleMarker([located.lat, located.lng], {
    radius: 17, color: accentColor(), weight: 2, opacity: 0.85, fillOpacity: 0.06, interactive: false,
  }).addTo(followLayer);
  const eta = followEta(vehicle);
  if (!eta) return;
  L.circleMarker([eta.stop.lat, eta.stop.lng], {
    radius: 8, color: accentColor(), weight: 3, fillColor: accentColor(), fillOpacity: 0.35, interactive: false,
  }).bindTooltip(`Sua parada: ${eta.stop.nome}`, { direction: 'top' }).addTo(followLayer);
  L.polyline([[located.lat, located.lng], [eta.stop.lat, eta.stop.lng]], {
    color: accentColor(), weight: 2, opacity: 0.5, dashArray: '4 8', interactive: false,
  }).addTo(followLayer);
}

function checkFollow() {
  const vehicle = followVehicle();
  if (!vehicle) {
    followLayer.clearLayers();
    return;
  }
  updateFollowLayer();
  const eta = followEta(vehicle);
  if (!eta || eta.passed) return;
  if (eta.remaining > 400 && eta.seconds > 120) return;
  if (Date.now() - state.followLastNotify < 180000) return;
  state.followLastNotify = Date.now();
  const minutes = Math.max(1, Math.round(eta.seconds / 60));
  const message = `${vehicle.lineNumber} chega em ${minutes} min · ${eta.stop.nome}`;
  toast(message);
  if (hadGesture) { try { navigator.vibrate?.([180, 90, 180]); } catch { /* sem vibração */ } }
  if ('Notification' in window && Notification.permission === 'granted') {
    const options = { body: message, icon: '/icon.svg', tag: 'follow-busja' };
    navigator.serviceWorker?.getRegistration()
      .then((registration) => registration?.showNotification('Ônibus chegando', options))
      .catch(() => {});
  }
}

function startFollow(busId) {
  const vehicle = state.vehicles.get(busId);
  if (!vehicle) return;
  state.follow = { busId, stopId: null };
  state.followLastNotify = 0;
  storage.set(STORAGE.follow, state.follow);
  if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => {});
  refreshMarkerStyles();
  render();
  toast('Acompanhando. Escolha a parada de destino.');
}

function stopFollow() {
  state.follow = null;
  state.followLastNotify = 0;
  storage.set(STORAGE.follow, null);
  updateFollowLayer();
  refreshMarkerStyles();
  render();
  toast('Acompanhamento encerrado.');
}

function setFollowStop(stopId) {
  if (!state.follow) return;
  state.follow.stopId = stopId;
  state.followLastNotify = 0;
  storage.set(STORAGE.follow, state.follow);
  updateFollowLayer();
  render();
}

function busLiveHtml(id) {
  const vehicle = state.vehicles.get(id);
  if (!vehicle) return '<div class="empty">Ônibus saiu da frota.</div>';
  return `
    <div class="field"><span class="label">Velocidade</span><span class="mono">${Math.round(vehicle.speed)} km/h</span></div>
    <div class="field"><span class="label">Progresso no trajeto</span><span class="mono">${Math.round(vehicle.progress)}%</span></div>
    <div class="field"><span class="label">Ponto mais próximo</span><span class="mono small truncate">${escapeHtml(vehicle.nearest || '--')}</span></div>
    <div class="field"><span class="label">Passageiros estimados</span><span class="mono">${vehicle.passengers || 0}</span></div>
    <div class="field"><span class="label">Estado</span><span class="mono">${vehicle.offline ? 'sem sinal' : vehicle.speed > 3 ? 'andando' : 'parado'}</span></div>
    <div class="field"><span class="label">Ignição</span><span class="mono small">${vehicle.ignition == null ? '--' : vehicle.ignition ? 'ligada' : 'desligada'}</span></div>
    <div class="field"><span class="label">Estado da viagem</span><span class="mono small">${vehicle.estadoViagem == null ? '--' : vehicle.estadoViagem}</span></div>
    <div class="field"><span class="label">Posição usada</span><span class="mono small">${vehicle.located?.source === 'gps+trajeto' ? 'GPS na via' : vehicle.located?.source === 'percentual' ? 'percentual do trajeto' : 'GPS bruto'} · ±${Math.round(vehicle.located?.error || 0)} m</span></div>
    <div class="field"><span class="label">Desvio da via</span><span class="mono small">${vehicle.located?.projection ? `${Math.round(vehicle.located.projection.offRoute)} m` : '--'}</span></div>
    <div class="field"><span class="label">Sinal de GPS</span><span class="mono">${vehicle.gpsFix ? 'bom' : 'perdido'}</span></div>
    <div class="field"><span class="label">Percentual do trajeto</span><span class="mono">${Math.round(vehicle.percent)}%</span></div>
    <div class="field"><span class="label">Restante no trajeto</span><span class="mono small">${vehicle.kmTrajeto ? `${(vehicle.kmTrajeto * (1 - vehicle.percent / 100)).toFixed(1)} km` : '--'}</span></div>
    <div class="field"><span class="label">Tempo de viagem</span><span class="mono small">${escapeHtml(vehicle.tempoViagem || '--')}</span></div>
    <div class="field"><span class="label">Chegada prevista</span><span class="mono small">${escapeHtml(vehicle.previsaoChegada || '--')}</span></div>
    ${vehicle.partidaProgramada ? `<div class="field"><span class="label">Partida programada</span><span class="mono small">${escapeHtml(vehicle.partidaProgramada)}</span></div>` : ''}
    <div class="field"><span class="label">Último ponto</span><span class="mono small truncate">${vehicle.ultimoPonto?.nomePonto ? `${escapeHtml(vehicle.ultimoPonto.nomePonto)} · ${vehicle.ultimoPonto.dataEntrada ? fmtTime(Date.parse(vehicle.ultimoPonto.dataEntrada)) : '--'}` : '--'}</span></div>
    <div class="field"><span class="label">Fora da cerca</span><span class="mono small">${vehicle.foraCerca ? 'sim' : 'não'}</span></div>
    <div class="field"><span class="label">Empresa</span><span class="mono small truncate">${escapeHtml(vehicle.empresa || '--')}</span></div>
    <div class="field"><span class="label">Placa</span><span class="mono small">${escapeHtml(vehicle.placa || '--')}</span></div>
    <div class="field"><span class="label">Idade do sinal</span><span class="mono small">${Math.max(0, Math.round((Date.now() - vehicle.updatedAt) / 1000))} s</span></div>
    <div class="field"><span class="label">Última transmissão</span><span class="mono small">${fmtTime(vehicle.updatedAt)}</span></div>`;
}

/* ----- favoritas ----- */

function renderFavorites() {
  const lines = favorites.lines.map((id) => state.lineById.get(id)).filter(Boolean);
  const stops = favorites.stops.map((id) => state.stopById.get(id)).filter(Boolean);
  panel.innerHTML = `
    <div class="panel-head"><div class="grow"><span class="eyebrow">Favoritas</span><h2>Seu atalho</h2></div></div>
    <div class="card">
      <div class="card-head"><h3>Linhas</h3><span class="badge">${lines.length}</span></div>
      <div class="list">
        ${lines.map((line) => `<button class="row" data-line="${escapeHtml(line.id)}">
          <span class="line-badge">${escapeHtml(line.numero)}</span>
          <span class="grow"><span class="name">${escapeHtml(line.nome)}</span></span>
          <span class="chev">›</span></button>`).join('') || '<div class="empty">Nenhuma linha favorita.</div>'}
      </div>
    </div>
    <div class="card">
      <div class="card-head"><h3>Paradas</h3><span class="badge">${stops.length}</span></div>
      <div class="list">
        ${stops.map((stop) => `<button class="row" data-stop="${escapeHtml(stop.id)}">
          <span class="line-badge">•</span>
          <span class="grow"><span class="name">${escapeHtml(stop.nome)}</span><span class="sub">${escapeHtml(stop.endereco || '')}</span></span>
          <span class="chev">›</span></button>`).join('') || '<div class="empty">Nenhuma parada favorita.</div>'}
      </div>
    </div>`;
}

/* ----- ajustes ----- */

function renderSettings() {
  panel.innerHTML = `
    <div class="panel-head"><div class="grow"><span class="eyebrow">Ajustes</span><h2>Do seu jeito</h2></div></div>
    <div class="card">
      <div class="field">
        <div><span class="label">Cor de destaque</span><span class="hint">${escapeHtml(settings.accent)}</span></div>
        <div class="swatches">
          ${ACCENTS.map((accent) => `<button class="swatch ${settings.accent === accent ? 'is-active' : ''}" data-accent="${accent}" style="background:${ACCENT_HEX[accent]}" aria-label="Cor ${accent}"></button>`).join('')}
        </div>
      </div>
      <div class="field">
        <span class="label">Tema</span>
        <div class="seg">
          <button data-theme="dark" class="${settings.theme === 'dark' ? 'is-active' : ''}">Escuro</button>
          <button data-theme="light" class="${settings.theme === 'light' ? 'is-active' : ''}">Claro</button>
        </div>
      </div>
      <div class="field">
        <span class="label">Tamanho do texto</span>
        <div class="seg">
          <button data-scale="pequeno" class="${settings.scale === 'pequeno' ? 'is-active' : ''}">Pequeno</button>
          <button data-scale="normal" class="${settings.scale === 'normal' ? 'is-active' : ''}">Normal</button>
          <button data-scale="grande" class="${settings.scale === 'grande' ? 'is-active' : ''}">Grande</button>
          <button data-scale="maior" class="${settings.scale === 'maior' ? 'is-active' : ''}">Maior</button>
        </div>
      </div>
      <div class="field">
        <div><span class="label">Mostrar paradas no mapa</span><span class="hint">Ao abrir uma linha</span></div>
        <label class="switch"><input type="checkbox" id="opt-stops" ${settings.showStops ? 'checked' : ''} /><span></span></label>
      </div>
      <div class="field">
        <div><span class="label">Focar na linha</span><span class="hint">Apaga os outros ônibus</span></div>
        <label class="switch"><input type="checkbox" id="opt-focus" ${settings.focusLine ? 'checked' : ''} /><span></span></label>
      </div>
    </div>
    <div class="card">
      <div class="card-head"><h3>Conexão</h3><span class="badge ${state.situacao?.nivel === 'normal' ? 'ok' : 'warn'}">${escapeHtml(state.situacao?.nivel || 'sem dado')}</span></div>
      <div class="field"><span class="label">Ônibus no mapa</span><span class="mono">${state.vehicles.size}</span></div>
      <div class="field"><span class="label">Andando agora</span><span class="mono">${state.situacao?.andando ?? '--'}</span></div>
      <div class="field"><span class="label">Esperados</span><span class="mono">${state.situacao?.esperados ?? '--'}</span></div>
      <div class="field"><span class="label">Idade do dado</span><span class="mono">${state.situacao?.idadeS != null ? `${state.situacao.idadeS} s` : '--'}</span></div>
      <div class="field"><span class="label">Última atualização</span><span class="mono small">${state.lastUpdate ? fmtTime(state.lastUpdate) : '--'}</span></div>
    </div>
    <div class="card">
      <div class="card-head"><h3>Dados</h3><span class="badge">pessoal</span></div>
      <p class="small muted" style="margin:0 0 8px">Rede e horários vêm de arquivos locais. Posições vêm da API pública de telemetria, passando pelo seu servidor local. Nada é enviado de volta além do que a API já recebe.</p>
      <button class="chip" id="btn-clear-favs">Limpar favoritas</button>
    </div>`;
}

/* ---------------- eventos ---------------- */

panel.addEventListener('click', (event) => {
  const target = event.target.closest('[data-back],[data-line],[data-stop],[data-trajeto],[data-fav-line],[data-fav-stop],[data-accent],[data-theme],[data-scale],[data-follow],[data-follow-stop],[data-follow-center],[data-follow-off],#btn-clear-favs');
  if (!target || !panel.contains(target)) return;

  if (target.dataset.back !== undefined) return back();
  if (target.dataset.follow) return startFollow(target.dataset.follow);
  if (target.dataset.followStop) return setFollowStop(target.dataset.followStop);
  if (target.dataset.followCenter) {
    const vehicle = state.vehicles.get(target.dataset.followCenter);
    const located = vehicle?.located;
    if (located) map.flyTo([located.lat, located.lng], Math.max(map.getZoom(), 15));
    return;
  }
  if (target.dataset.followOff !== undefined) return stopFollow();
  if (target.dataset.line) {
    state.selectedLine = target.dataset.line;
    state.selectedTrajeto = target.dataset.trajeto || null;
    state.selectedStop = null;
    state.selectedBus = null;
    openSheet();
    return render();
  }
  if (target.dataset.stop) return selectStop(target.dataset.stop);
  if (target.dataset.trajeto) {
    state.selectedTrajeto = target.dataset.trajeto;
    return render();
  }
  if (target.dataset.favLine) return toggleFavoriteLine(target.dataset.favLine);
  if (target.dataset.favStop) return toggleFavoriteStop(target.dataset.favStop);
  if (target.dataset.accent) {
    settings.accent = target.dataset.accent;
    applySettings();
    render();
    if (state.selectedLine) drawTrajeto(state.trajetos.find((t) => t.id === state.selectedTrajeto));
    return;
  }
  if (target.dataset.theme) {
    settings.theme = target.dataset.theme;
    applySettings();
    return render();
  }
  if (target.dataset.scale) {
    settings.scale = target.dataset.scale;
    applySettings();
    return render();
  }
  if (target.id === 'btn-clear-favs') {
    favorites.lines = [];
    favorites.stops = [];
    storage.set(STORAGE.favorites, favorites);
    return render();
  }
});

panel.addEventListener('change', (event) => {
  if (event.target.id === 'opt-stops') {
    settings.showStops = event.target.checked;
    applySettings();
    if (state.selectedTrajeto) drawTrajeto(state.trajetos.find((t) => t.id === state.selectedTrajeto));
  }
  if (event.target.id === 'opt-focus') {
    settings.focusLine = event.target.checked;
    applySettings();
    refreshMarkerStyles();
  }
});

function selectStop(stopId) {
  state.selectedStop = stopId;
  state.selectedBus = null;
  openSheet();
  render();
}

function toggleFavoriteLine(lineId) {
  const index = favorites.lines.indexOf(lineId);
  if (index >= 0) favorites.lines.splice(index, 1);
  else favorites.lines.unshift(lineId);
  storage.set(STORAGE.favorites, favorites);
  render();
}

function toggleFavoriteStop(stopId) {
  const index = favorites.stops.indexOf(stopId);
  if (index >= 0) favorites.stops.splice(index, 1);
  else favorites.stops.unshift(stopId);
  storage.set(STORAGE.favorites, favorites);
  render();
}

$$('.dock-btn').forEach((button) => button.addEventListener('click', () => setTab(button.dataset.tab)));

$('#sheet-handle').addEventListener('click', () => sheet.classList.toggle('is-expanded'));

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && (state.selectedBus || state.selectedStop || state.selectedLine)) back();
});

map.on('click', () => {
  if (state.selectedBus) { state.selectedBus = null; refreshMarkerStyles(); render(); }
});

/* ---------------- inicialização ---------------- */

function applySettings() {
  const root = document.documentElement;
  root.dataset.theme = settings.theme;
  root.dataset.accent = settings.accent;
  root.dataset.scale = settings.scale;
  if (typeof baseLayer !== 'undefined') baseLayer.setUrl(settings.theme === 'light' ? TILES.light : TILES.dark);
  const themeColor = $('meta[name="theme-color"]');
  if (themeColor) themeColor.setAttribute('content', settings.theme === 'dark' ? '#0a0808' : '#f6f1fc');
  storage.set(STORAGE.settings, settings);
}

function hideSplash() {
  const splash = $('#splash');
  if (!splash) return;
  splash.classList.add('is-hidden');
  setTimeout(() => splash.remove(), 450);
}

window.busja = { setTab, state, render, refreshMarkerStyles };

(async function init() {
  applySettings();
  setInterval(tickMotion, 1000);
  try {
    await loadRede();
    render();
    connectLive();
  } catch (error) {
    panel.innerHTML = `<div class="error-box">Não foi possível carregar a rede: ${escapeHtml(error.message)}</div>`;
  } finally {
    hideSplash();
  }
  setTimeout(hideSplash, 2500);
})();
