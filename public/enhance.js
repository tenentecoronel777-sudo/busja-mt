'use strict';

/* BusJá - camada de melhorias: perfis, avisos, offline e instalação. */

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

const STORAGE = {
  settings: 'ponto-local:settings',
  favorites: 'ponto-local:favorites',
  profiles: 'ponto-local:profiles',
  alerts: 'ponto-local:alerts',
};

const readJson = (key, fallback) => {
  try {
    const value = localStorage.getItem(key);
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
};
const writeJson = (key, value) => {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* modo privado */ }
};

const BANJAR = {
  repo: 'https://github.com/tenentecoronel777-sudo/busja-mt',
  version: '1.3.1',
};
const CHANGELOG = [
  {
    v: '1.3.1',
    date: '2026-12-14',
    added: [
      'Mapa mostra só os ônibus visíveis na tela (menos trabalho no celular fraco).',
      'Atualização de posição a cada 1 segundo em vez de 5.',
      'Pula projeção de trajeto se o ônibus se moveu pouco.',
      'Animações de mapa mais leves para não travar aparelhos simples.',
      'Painel inferior menor para deixar mais espaço ao mapa.',
    ],
    removed: [],
  },
  {
    v: '1.3',
    date: '2026-12-13',
    added: [
      'Acompanhar viagem: fixe um ônibus, escolha a parada e veja o tempo ao vivo, com aviso e vibração quando estiver perto.',
      'Logo BusJá nova e ícone de ônibus redesenhado no app e na tela inicial.',
      'Marcador retangular minimalista no mapa, com número da linha, ícone e seta de sentido.',
      'Botão flutuante do WhatsApp para entrar no grupo da comunidade.',
      'Feedback sem conta: envia direto para o servidor e o admin lê depois.',
      'QR code do PIX gerado dentro do próprio app.',
      'Filtros de frota: esconder parados ou esconder em movimento.',
      'Detalhe do ônibus com empresa, placa, estado, idade do sinal e ilustração.',
      'Mapa guarda os tiles já vistos para abrir offline.',
      'Tamanho de texto Pequeno, além de Normal, Grande e Maior.',
      'Animações suaves ao trocar de aba e ao abrir a lista de ônibus.',
      'PIX com chave fixa, sem risco de editar errado.',
      'Melhorias de contraste, toque no celular e desempenho do mapa.',
      'Menos marcadores no mapa: mostra só os ônibus visíveis na tela (ideal para celular fraco).',
      'Animações e projeção de trajeto mais leves para não travar aparelhos simples.',
    ],
    removed: [
      'Aba Rotas e o planejador de trajetos.',
      'Espaço vazio no menu depois da saída da aba Rotas.',
      'Marcador circular grande e o ícone antigo em vermelho.',
      'Feedback via GitHub, que exigia conta e login.',
      'Tiles de mapa com marca d’água no rodapé.',
    ],
  },
  {
    v: '1.2.0',
    date: '2026-12-13',
    items: [
      'Novo visual roxo, claro e escuro, com 7 cores e escala de texto.',
      'Planejador de rotas com opções diretas, 1 baldeação e caminhada.',
      'Perfis locais, avisos de chegada e aba Perto de mim.',
      'PWA offline para celular e computador.',
      'Aba BusJá com PIX voluntário, atualizações e feedback.',
    ],
  },
  {
    v: '1.1.0',
    date: '2026-12-13',
    items: [
      'Mapa ao vivo da frota com marcadores que se movem.',
      'Busca de linhas e paradas, favoritas e detalhe do ônibus.',
      'Horários programados e previsão de chegada por parada.',
    ],
  },
  {
    v: '1.0.0',
    date: '2026-12-13',
    items: ['Primeira versão local do BusJá sobre a rede de Cuiabá e Várzea Grande.'],
  },
];
const norm = (text) => String(text ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const esc = (text) => String(text ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const meters = (a, b) => {
  const R = 6371000;
  const rad = (value) => (value * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};
const fmtEta = (ms) => {
  if (!Number.isFinite(ms)) return '--';
  const minutes = Math.max(0, Math.round(ms / 60000));
  if (minutes < 1) return 'agora';
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')}`;
};

const app = {
  lines: [],
  stops: [],
  stopById: new Map(),
  lineById: new Map(),
  stopRefs: new Map(),
  lineStops: new Map(),
  vehicles: new Map(),
  installPrompt: null,
};

let alerts = readJson(STORAGE.alerts, []);
let profiles = readJson(STORAGE.profiles, { active: 'default', list: [{ id: 'default', name: 'Eu' }] });
if (!Array.isArray(profiles.list) || !profiles.list.length) profiles = { active: 'default', list: [{ id: 'default', name: 'Eu' }] };

function showToast(text) {
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.textContent = text;
  document.body.appendChild(toast);
  requestAnimationFrame(() => toast.classList.add('is-in'));
  setTimeout(() => {
    toast.classList.remove('is-in');
    setTimeout(() => toast.remove(), 320);
  }, 5200);
}

/* ---------------- dados ---------------- */

async function loadData() {
  const rede = await fetch('/data/rede.json').then((response) => {
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json();
  });
  const allStops = rede.stops.map(([id, nome, lat, lng, endereco]) => ({
    id, nome, lat, lng, endereco: endereco || '', search: norm(`${nome} ${endereco || ''}`),
  }));
  app.stops = allStops.filter((stop) => Number.isFinite(stop.lat) && Number.isFinite(stop.lng));
  app.stopById = new Map(app.stops.map((stop) => [stop.id, stop]));
  app.lines = rede.lines
    .map(([id, numero, nome]) => ({ id, numero, nome }))
    .sort((a, b) => a.numero.localeCompare(b.numero, 'pt-BR', { numeric: true }));
  app.lineById = new Map(app.lines.map((line) => [line.id, line]));

  const seenRefs = new Set();
  for (const raw of Object.values(rede.trajetos)) {
    const lineId = typeof raw.l === 'number' ? rede.lines[raw.l]?.[0] : raw.l;
    if (!lineId) continue;
    for (const stopIndex of raw.p || []) {
      const stop = allStops[stopIndex];
      if (!stop) continue;
      const key = `${stop.id}:${lineId}`;
      if (!seenRefs.has(key)) {
        seenRefs.add(key);
        if (!app.stopRefs.has(stop.id)) app.stopRefs.set(stop.id, []);
        app.stopRefs.get(stop.id).push({ lineId, numero: app.lineById.get(lineId)?.numero || '?', trajetoId: raw.id, sentido: raw.s });
      }
      if (!app.lineStops.has(lineId)) app.lineStops.set(lineId, new Set());
      app.lineStops.get(lineId).add(stop.id);
    }
  }
}

/* ---------------- frota ao vivo ---------------- */

function upsertVehicle(vehicle) {
  if (vehicle && vehicle.id) app.vehicles.set(vehicle.id, vehicle);
}

function connectEnhanceLive() {
  const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
  const socket = new WebSocket(`${protocol}//${location.host}/live`);
  socket.addEventListener('message', (event) => {
    let message;
    try { message = JSON.parse(event.data); } catch { return; }
    if (message.type === 'hello') {
      for (const vehicle of message.vehicles || []) upsertVehicle(vehicle);
      checkAlerts();
    }
    if (message.type === 'fleet') {
      for (const vehicle of message.changed || []) upsertVehicle(vehicle);
      for (const id of message.removed || []) app.vehicles.delete(id);
      checkAlerts();
    }
  });
  socket.addEventListener('close', () => setTimeout(connectEnhanceLive, 5000));
  socket.addEventListener('error', () => socket.close());
}

function etaFor(stopId, lineNumber = null) {
  let best = Infinity;
  for (const vehicle of app.vehicles.values()) {
    const sinotico = vehicle.sinotico || {};
    if (lineNumber && sinotico.numeroLinha !== lineNumber) continue;
    const eta = Number((sinotico.previsoesPontosParada || {})[stopId]);
    if (Number.isFinite(eta) && eta >= -30000 && eta < best) best = eta;
  }
  return Number.isFinite(best) ? best : null;
}

function etaForLine(lineId, stopId) {
  let best = Infinity;
  for (const vehicle of app.vehicles.values()) {
    if ((vehicle.sinotico || {}).idLinha !== lineId) continue;
    const eta = Number(((vehicle.sinotico || {}).previsoesPontosParada || {})[stopId]);
    if (Number.isFinite(eta) && eta >= -30000 && eta < best) best = eta;
  }
  return Number.isFinite(best) ? best : null;
}

/* ---------------- avisos ---------------- */

async function notifyAlert(alert, eta) {
  const title = 'Ônibus chegando';
  const body = `${alert.lineNumber || 'Linha'} em ${fmtEta(eta)} · ${alert.stopName}`;
  try {
    if ('Notification' in window && Notification.permission === 'granted') {
      const registration = await navigator.serviceWorker?.getRegistration();
      if (registration) {
        await registration.showNotification(title, { body, icon: '/icon.svg', tag: `alerta-${alert.stopId}` });
      } else {
        new Notification(title, { body, icon: '/icon.svg' });
      }
    }
  } catch { /* notificação indisponível */ }
  showToast(body);
}

function checkAlerts() {
  let changed = false;
  for (const alert of alerts) {
    const eta = etaFor(alert.stopId, alert.lineNumber);
    if (eta === null || eta > 300000) continue;
    if (Date.now() - (alert.notifiedAt || 0) < 120000) continue;
    alert.notifiedAt = Date.now();
    changed = true;
    notifyAlert(alert, eta);
  }
  if (changed) writeJson(STORAGE.alerts, alerts);
}

function toggleAlert(stopId) {
  const index = alerts.findIndex((alert) => alert.stopId === stopId);
  if (index >= 0) {
    alerts.splice(index, 1);
    writeJson(STORAGE.alerts, alerts);
    showToast('Aviso removido.');
    enhanceCurrentView();
    return;
  }
  const stop = app.stopById.get(stopId);
  if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => {});
  const firstLine = (app.stopRefs.get(stopId) || [])[0];
  alerts.push({ id: `a${Date.now().toString(36)}`, stopId, stopName: stop?.nome || 'Parada', lineNumber: firstLine?.numero || null, createdAt: Date.now(), notifiedAt: 0 });
  writeJson(STORAGE.alerts, alerts);
  showToast('Aviso ativo. Você será notificado quando faltar 5 min.');
  enhanceCurrentView();
}

/* ---------------- perfis ---------------- */

function activeProfile() {
  return profiles.list.find((profile) => profile.id === profiles.active) || profiles.list[0];
}

function saveActiveProfile() {
  const profile = activeProfile();
  if (!profile) return;
  profile.settings = readJson(STORAGE.settings, null) || profile.settings || null;
  profile.favorites = readJson(STORAGE.favorites, null) || profile.favorites || null;
  writeJson(STORAGE.profiles, profiles);
}

function switchProfile(id) {
  if (id === profiles.active) return;
  saveActiveProfile();
  const target = profiles.list.find((profile) => profile.id === id);
  if (!target) return;
  profiles.active = id;
  writeJson(STORAGE.profiles, profiles);
  writeJson(STORAGE.settings, target.settings || { theme: 'dark', accent: 'roxo', scale: 'normal', showStops: true, focusLine: false });
  writeJson(STORAGE.favorites, target.favorites || { lines: [], stops: [] });
  location.reload();
}

function addProfile() {
  const input = $('#profile-name');
  const name = input?.value.trim();
  if (!name) return showToast('Dê um nome ao perfil.');
  saveActiveProfile();
  const id = `p${Date.now().toString(36)}`;
  profiles.list.push({ id, name, settings: { theme: 'dark', accent: 'roxo', scale: 'normal', showStops: true, focusLine: false }, favorites: { lines: [], stops: [] } });
  profiles.active = id;
  writeJson(STORAGE.profiles, profiles);
  writeJson(STORAGE.settings, { theme: 'dark', accent: 'roxo', scale: 'normal', showStops: true, focusLine: false });
  writeJson(STORAGE.favorites, { lines: [], stops: [] });
  location.reload();
}

function profileCardHtml() {
  return `
    <div class="card" id="profile-card">
      <div class="card-head"><h3>Perfis</h3><span class="badge">local</span></div>
      <div class="chips">${profiles.list.map((profile) => `<button class="chip ${profile.id === profiles.active ? 'is-active' : ''}" data-profile="${esc(profile.id)}">${esc(profile.name)}</button>`).join('')}</div>
      <div class="field" style="margin-top:10px">
        <input class="text-input" id="profile-name" maxlength="18" placeholder="Nome do novo perfil" />
        <button class="chip" id="btn-add-profile">Criar</button>
      </div>
      <p class="small muted" style="margin:8px 0 0">Cada perfil guarda favoritas e ajustes próprios neste aparelho.</p>
    </div>`;
}

function alertsCardHtml() {
  return `
    <div class="card" id="alerts-card">
      <div class="card-head"><h3>Avisos de chegada</h3><span class="badge">${alerts.length}</span></div>
      ${alerts.length ? alerts.map((alert) => `
        <div class="field">
          <span class="label grow truncate">${esc(alert.lineNumber || 'Linha')} · ${esc(alert.stopName)}</span>
          <button class="chip" data-alert-remove="${esc(alert.id)}">remover</button>
        </div>`).join('') : '<p class="small muted" style="margin:0">Abra uma parada e toque em “Avisar quando faltar”.</p>'}
    </div>`;
}

function installCardHtml() {
  return `
    <div class="card" id="install-card">
      <div class="card-head"><h3>No celular</h3><span class="badge">PWA</span></div>
      ${app.installPrompt ? '<button class="chip is-active" id="btn-install">Instalar app</button>' : '<p class="small muted" style="margin:0 0 6px">Abra no Chrome ou Safari e use “Adicionar à tela inicial”.</p>'}
      <p class="small muted" style="margin:8px 0 0">Depois da primeira visita, o app guarda a rede, os horários e os tiles do mapa para uso offline.</p>
    </div>`;
}

/* ---------------- BusJá: PIX, versões, feedback ---------------- */

function crc16(text) {
  let crc = 0xffff;
  for (let index = 0; index < text.length; index += 1) {
    crc ^= text.charCodeAt(index) << 8;
    for (let bit = 0; bit < 8; bit += 1) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

function pixBrCode({ key, name, city, amount = null }) {
  if (!key || !name || !city) return '';
  const tlv = (id, value) => `${id}${String(value.length).padStart(2, '0')}${value}`;
  const merchant = tlv('00', 'BR.GOV.BCP.PIX') + tlv('01', key);
  const payload = [
    tlv('00', '01'),
    tlv('26', merchant),
    tlv('52', '0000'),
    tlv('53', '986'),
    amount ? tlv('54', Number(amount).toFixed(2)) : '',
    tlv('58', 'BR'),
    tlv('59', name.slice(0, 25)),
    tlv('60', city.slice(0, 15)),
    tlv('62', tlv('05', '***')),
    '6304',
  ].join('');
  return payload + crc16(payload);
}

function pixCardHtml() {
  const config = {
    key: 'fb2db43e-8b02-47c3-918a-d39fcc080782',
    name: 'Santhiago Luiz Cortez',
    city: 'SAO PAULO',
  };
  const code = pixBrCode(config);
  return `
    <div class="card" id="pix-card">
      <div class="card-head"><h3>PIX voluntário</h3><span class="badge">grátis</span></div>
      <p class="small muted" style="margin:0 0 10px">O BusJá é gratuito. Se quiser ajudar, o PIX é opcional.</p>
      ${code ? `
        <div class="pix-code">${esc(code)}</div>
        <div class="chips" style="margin-top:10px">
          <button class="chip is-active" data-copy-pix="${esc(code)}">Copiar código PIX</button>
        </div>` : '<p class="small muted" style="margin:0">PIX indisponível agora.</p>'}
    </div>`;
}

function updatesCardHtml() {
  const block = (label, tone, list) => (list && list.length ? `
    <div class="update-block ${tone}">
      <h4>${label}</h4>
      <ul>${list.map((item) => `<li>${esc(item)}</li>`).join('')}</ul>
    </div>` : '');
  return `
    <div class="card" id="updates-card">
      <div class="card-head"><h3>Atualizações</h3><span class="badge">v${esc(BANJAR.version)}</span></div>
      ${CHANGELOG.map((entry) => `
        <div class="update-item">
          <div class="update-head"><strong>v${esc(entry.v)}</strong><span class="small muted">${esc(entry.date)}</span></div>
          ${entry.added || entry.removed
            ? `${block('Adicionado', 'add', entry.added)}${block('Removido', 'del', entry.removed)}`
            : `<ul>${(entry.items || []).map((item) => `<li>${esc(item)}</li>`).join('')}</ul>`}
        </div>`).join('')}
    </div>`;
}

function feedbackCardHtml() {
  return `
    <div class="card" id="feedback-card">
      <div class="card-head"><h3>Feedback</h3><span class="badge">sem conta</span></div>
      <p class="small muted" style="margin:0 0 10px">Escreva o que achou, o que falta ou o que quebrou. Não precisa de conta nem de login.</p>
      <form id="feedback-form">
        <div class="field"><input class="text-input" id="fb-name" maxlength="40" placeholder="Seu nome (opcional)" /></div>
        <div class="field"><textarea class="text-input" id="fb-message" rows="4" maxlength="1200" placeholder="Seu feedback..." required></textarea></div>
        <button class="chip is-active" type="submit">Enviar feedback</button>
      </form>
      <p class="small muted" style="margin:8px 0 0">O texto fica guardado no servidor do BusJá e o admin lê depois.</p>
    </div>`;
}

function renderMore() {
  const panel = $('#panel');
  if (!panel) return;
  panel.innerHTML = `
    <div class="panel-head"><div class="grow"><span class="eyebrow">BusJá</span><h2>Apoie e acompanhe</h2></div></div>
    <div class="card">
      <div class="field"><span class="label">Versão</span><span class="mono">v${esc(BANJAR.version)}</span></div>
      <div class="field"><span class="label">Código</span><a class="mono small" href="${BANJAR.repo}" target="_blank" rel="noopener">GitHub</a></div>
      <div class="field"><span class="label">Cidade</span><span class="mono">Cuiabá e Várzea Grande</span></div>
    </div>
    ${pixCardHtml()}
    ${updatesCardHtml()}
    ${feedbackCardHtml()}`;
}

function fleetCardHtml() {
  const now = Date.now();
  const list = [...app.vehicles.values()];
  const stale = list.filter((vehicle) => vehicle.offline || now - vehicle.updatedAt >= 300000);
  const stopped = list.filter((vehicle) => !stale.includes(vehicle) && vehicle.speed < 3);
  const fast = list.filter((vehicle) => vehicle.speed > 70);
  const unassigned = list.filter((vehicle) => !vehicle.lineId);
  const alerts = [
    ...stale.slice(0, 3).map((vehicle) => ({ tone: 'danger', text: `${vehicle.lineNumber} sem sinal` })),
    ...fast.slice(0, 3).map((vehicle) => ({ tone: 'warn', text: `${vehicle.lineNumber} a ${Math.round(vehicle.speed)} km/h` })),
    ...unassigned.slice(0, 2).map((vehicle) => ({ tone: 'info', text: 'Ônibus sem linha' })),
  ];
  return `
    <div class="card" id="fleet-card">
      <div class="card-head"><h3>Alertas da frota</h3><span class="badge ${stale.length ? 'warn' : 'ok'}">${list.length} ônibus</span></div>
      <div class="field"><span class="label">Sem sinal há 5 min</span><span class="mono">${stale.length}</span></div>
      <div class="field"><span class="label">Parados</span><span class="mono">${stopped.length}</span></div>
      <div class="field"><span class="label">Acima de 70 km/h</span><span class="mono">${fast.length}</span></div>
      ${alerts.length ? alerts.map((alert) => `<div class="alert-row ${alert.tone}">${esc(alert.text)}</div>`).join('') : '<p class="small muted" style="margin:8px 0 0">Frota sem alertas agora.</p>'}
      <p class="small muted" style="margin:8px 0 0">A telemetria não informa quebra ou superlotação. Estes alertas são estimativas.</p>
    </div>`;
}

/* ---------------- perto de mim ---------------- */

function locateNearby() {
  if (!navigator.geolocation) return showToast('Sem geolocalização neste aparelho.');
  navigator.geolocation.getCurrentPosition((position) => {
    const point = { lat: position.coords.latitude, lng: position.coords.longitude };
    const list = app.stops.map((stop) => ({ stop, distance: meters(point, stop) })).sort((a, b) => a.distance - b.distance).slice(0, 20);
    const container = $('#stop-list');
    if (!container) return;
    container.innerHTML = list.map(({ stop, distance }) => `
      <button class="row" data-stop="${esc(stop.id)}">
        <span class="line-badge">${esc((app.stopRefs.get(stop.id) || [])[0]?.numero || '·')}</span>
        <span class="grow"><span class="name">${esc(stop.nome)}</span><span class="sub">${distance < 1000 ? `${Math.round(distance)} m` : `${(distance / 1000).toFixed(1)} km`} · ${Math.max(1, Math.round(distance / 1.3 / 60))} min a pé</span></span>
        <span class="chev">›</span>
      </button>`).join('');
    const search = $('#stop-search');
    if (search) search.value = '';
  }, () => showToast('Não consegui pegar sua localização.'), { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 });
}

/* ---------------- compartilhar ---------------- */

function shareCurrent() {
  const lineId = $('[data-fav-line]')?.dataset.favLine;
  const stopId = $('[data-fav-stop]')?.dataset.favStop;
  if (!lineId && !stopId) return;
  const url = new URL(location.href);
  url.search = '';
  if (lineId) url.searchParams.set('linha', lineId);
  if (stopId) url.searchParams.set('ponto', stopId);
  const text = lineId ? `Linha ${app.lineById.get(lineId)?.numero || ''}` : app.stopById.get(stopId)?.nome || 'BusJá';
  if (navigator.share) {
    navigator.share({ title: 'BusJá', text, url: url.href }).catch(() => {});
    return;
  }
  if (navigator.clipboard) {
    navigator.clipboard.writeText(url.href).then(() => showToast('Link copiado.')).catch(() => showToast(url.href));
  } else {
    showToast(url.href);
  }
}

function openDeepLink() {
  const params = new URLSearchParams(location.search);
  const lineId = params.get('linha');
  const stopId = params.get('ponto');
  if (lineId) {
    const line = app.lineById.get(lineId);
    if (!line) return;
    $('.dock-btn[data-tab="lines"]')?.click();
    setTimeout(() => {
      const input = $('#line-search');
      if (input) { input.value = line.numero; input.dispatchEvent(new Event('input', { bubbles: true })); }
      setTimeout(() => $(`[data-line="${lineId}"]`)?.click(), 120);
    }, 120);
  } else if (stopId) {
    const stop = app.stopById.get(stopId);
    if (!stop) return;
    $('.dock-btn[data-tab="stops"]')?.click();
    setTimeout(() => {
      const input = $('#stop-search');
      if (input) { input.value = stop.nome; input.dispatchEvent(new Event('input', { bubbles: true })); }
      setTimeout(() => $(`[data-stop="${stopId}"]`)?.click(), 120);
    }, 120);
  }
}

/* ---------------- melhorias de UI ---------------- */

function enhanceCurrentView() {
  const panel = $('#panel');
  if (!panel) return;

  if ($('#stop-search') && !$('#btn-nearby')) {
    $('#stop-search').closest('.search')?.insertAdjacentHTML('afterend', '<button class="chip" id="btn-nearby" style="margin-top:8px">Perto de mim</button>');
  }

  const arrivals = $('#arrivals');
  const favoriteStop = $('[data-fav-stop]');
  if (arrivals && favoriteStop && !$('#btn-alert-stop')) {
    const stopId = favoriteStop.dataset.favStop;
    const active = alerts.some((alert) => alert.stopId === stopId);
    arrivals.closest('.card')?.insertAdjacentHTML('beforeend', `<button class="chip ${active ? 'is-active' : ''}" id="btn-alert-stop" data-alert-stop="${esc(stopId)}" style="margin-top:10px">${active ? 'Aviso ativo' : 'Avisar quando faltar'}</button>`);
  }

  const head = panel.querySelector('.panel-head');
  if (head && ($('[data-fav-line]') || $('[data-fav-stop]')) && !$('[data-share]')) {
    head.insertAdjacentHTML('beforeend', '<button class="icon-btn" data-share aria-label="Compartilhar">↗</button>');
  }

  if ($('.panel-head h2')?.textContent === 'Do seu jeito') {
    if (!$('#profile-card')) panel.insertAdjacentHTML('beforeend', profileCardHtml());
    if (!$('#alerts-card')) panel.insertAdjacentHTML('beforeend', alertsCardHtml());
    if (!$('#install-card')) panel.insertAdjacentHTML('beforeend', installCardHtml());
    if (!$('#fleet-card')) panel.insertAdjacentHTML('beforeend', fleetCardHtml());
  }
}

function initOffline() {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  const pill = document.createElement('div');
  pill.id = 'offline-pill';
  pill.className = 'offline-pill';
  pill.textContent = 'Sem conexão · usando dados salvos';
  pill.hidden = navigator.onLine;
  document.body.appendChild(pill);
  window.addEventListener('offline', () => {
    pill.hidden = false;
    showToast('Sem conexão. O app continua com os dados salvos.');
  });
  window.addEventListener('online', () => {
    pill.hidden = true;
    showToast('Conexão de volta.');
  });
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    app.installPrompt = event;
    enhanceCurrentView();
  });
}

/* ---------------- eventos ---------------- */

const dock = $('.dock');
if (dock && !$('.dock-btn[data-tab="more"]')) {
  dock.insertAdjacentHTML('beforeend', `
    <button class="dock-btn" data-tab="more">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.7s-7.2-4.4-9.2-8.6A5.2 5.2 0 0 1 12 6.4a5.2 5.2 0 0 1 9.2 5.7c-2 4.2-9.2 8.6-9.2 8.6Z"/></svg>
      <span>BusJá</span>
    </button>`);
}

document.addEventListener('click', (event) => {
  const button = event.target.closest('.dock-btn');
  if (button?.dataset.tab !== 'more') return;
  window.busja?.setTab('more');
  setTimeout(renderMore, 0);
});

$('#panel')?.addEventListener('click', (event) => {
  const target = event.target.closest('[data-share],[data-alert-stop],[data-alert-remove],[data-profile],[data-nearby],[data-copy-pix],#btn-nearby,#btn-add-profile,#btn-install');
  if (!target) return;
  if (target.dataset.share !== undefined || target.matches('[data-share]')) return shareCurrent();
  if (target.dataset.alertStop) return toggleAlert(target.dataset.alertStop);
  if (target.dataset.alertRemove) {
    alerts = alerts.filter((alert) => alert.id !== target.dataset.alertRemove);
    writeJson(STORAGE.alerts, alerts);
    return enhanceCurrentView();
  }
  if (target.dataset.copyPix) {
    navigator.clipboard?.writeText(target.dataset.copyPix).then(() => showToast('PIX copiado.'), () => showToast('Não consegui copiar.'));
    return;
  }
  if (target.dataset.profile) return switchProfile(target.dataset.profile);
  if (target.id === 'btn-nearby' || target.dataset.nearby) return locateNearby();
  if (target.id === 'btn-add-profile') return addProfile();
  if (target.id === 'btn-install' && app.installPrompt) {
    app.installPrompt.prompt();
    app.installPrompt = null;
  }
});

document.addEventListener('submit', async (event) => {
  if (event.target.id !== 'feedback-form') return;
  event.preventDefault();
  const form = event.target;
  const name = $('#fb-name')?.value.trim();
  const message = $('#fb-message')?.value.trim();
  if (!message || message.length < 3) return showToast('Escreva um pouco mais antes de enviar.');
  const button = form.querySelector('button[type="submit"]');
  if (button) { button.disabled = true; button.textContent = 'Enviando…'; }
  try {
    const response = await fetch('/api/feedback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, message, page: location.pathname + location.search, version: BANJAR.version }),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    form.innerHTML = '<p class="small" style="margin:0">Obrigado! Seu feedback foi enviado e o admin vai ler.</p>';
    showToast('Feedback enviado. Obrigado!');
  } catch {
    if (button) { button.disabled = false; button.textContent = 'Enviar feedback'; }
    showToast('Não consegui enviar agora. Tente de novo.');
  }
});

new MutationObserver(enhanceCurrentView).observe($('#panel'), { childList: true, subtree: true });

(async function init() {
  initOffline();
  try {
    await loadData();
    connectEnhanceLive();
    enhanceCurrentView();
    openDeepLink();
  } catch (error) {
    console.warn('[BusJá] melhorias indisponíveis:', error);
  }
})();

/* ---------- QR do PIX ---------- */
function syncPixQr() {
  const codeEl = document.querySelector('.pix-code');
  if (!codeEl) return;
  const text = codeEl.textContent.trim();
  if (!/^0002/.test(text)) return;
  let img = document.querySelector('#pix-qr');
  if (!img) {
    img = document.createElement('img');
    img.id = 'pix-qr';
    img.className = 'pix-qr';
    img.alt = 'QR code PIX';
    codeEl.parentNode.insertBefore(img, codeEl);
  }
  const src = '/api/qr?text=' + encodeURIComponent(text);
  if (img.getAttribute('src') !== src) img.setAttribute('src', src);
}
new MutationObserver(syncPixQr).observe(document.getElementById('panel'), { childList: true, subtree: true });
syncPixQr();

/* ---------- filtros do mapa ---------- */
const FILTROS_KEY = 'banjar:filters';
const filtrosMapa = Object.assign({ esconderParados: false, esconderAndando: false }, readJson(FILTROS_KEY, {}));

function filtrosCardHtml() {
  return `
    <div class="card" id="filters-card">
      <div class="card-head"><h3>Filtros do mapa</h3><span class="badge">frota</span></div>
      <div class="field">
        <div><span class="label">Esconder parados</span><span class="hint">Mostra só quem está andando</span></div>
        <label class="switch"><input type="checkbox" id="f-parados" ${filtrosMapa.esconderParados ? 'checked' : ''} /><span></span></label>
      </div>
      <div class="field">
        <div><span class="label">Esconder em movimento</span><span class="hint">Mostra só quem está parado</span></div>
        <label class="switch"><input type="checkbox" id="f-andando" ${filtrosMapa.esconderAndando ? 'checked' : ''} /><span></span></label>
      </div>
    </div>`;
}

function aplicarFiltrosMapa() {
  const mapa = document.getElementById('map');
  if (!mapa) return;
  mapa.classList.toggle('oculta-parados', filtrosMapa.esconderParados);
  mapa.classList.toggle('oculta-andando', filtrosMapa.esconderAndando);
}

const filtrosObserver = new MutationObserver(() => {
  const profile = document.querySelector('#profile-card');
  if (profile && !document.querySelector('#filters-card')) profile.insertAdjacentHTML('afterend', filtrosCardHtml());
  aplicarFiltrosMapa();
});
filtrosObserver.observe(document.querySelector('#panel'), { childList: true, subtree: true });

document.querySelector('#panel').addEventListener('change', (event) => {
  if (event.target.id === 'f-parados') {
    filtrosMapa.esconderParados = event.target.checked;
    if (filtrosMapa.esconderParados) { filtrosMapa.esconderAndando = false; const other = document.querySelector('#f-andando'); if (other) other.checked = false; }
  } else if (event.target.id === 'f-andando') {
    filtrosMapa.esconderAndando = event.target.checked;
    if (filtrosMapa.esconderAndando) { filtrosMapa.esconderParados = false; const other = document.querySelector('#f-parados'); if (other) other.checked = false; }
  } else return;
  writeJson(FILTROS_KEY, filtrosMapa);
  aplicarFiltrosMapa();
});
aplicarFiltrosMapa();

/* ---------- WhatsApp ---------- */
(function () {
  if (document.querySelector('.zap-fab')) return;
  const zap = document.createElement('a');
  zap.className = 'zap-fab';
  zap.target = '_blank';
  zap.rel = 'noopener';
  zap.setAttribute('aria-label', 'Entrar no grupo do BusJá no WhatsApp');
  zap.href = 'https://chat.whatsapp.com/GGJvP0pNbzP0QVb66FN9vd';
  zap.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12.04 2a9.9 9.9 0 0 0-8.4 15.1L2 22l5-1.6A9.9 9.9 0 1 0 12.04 2Zm0 18.1a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .9.9-2.9-.2-.3a8.2 8.2 0 1 1 6.8 3.7Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1s-.7.8-.8 1c-.2.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.7-1.2.1-.2 0-.4 0-.5l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5c-.2 0-.5.1-.7.3-.3.3-1 1-1 2.4s1 2.8 1.2 3c.1.2 2 3.1 4.9 4.3.7.3 1.2.5 1.6.6.7.2 1.3.2 1.8.1.6-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.1-1.2-.1-.2-.2-.2-.5-.3Z"/></svg>';
  document.body.appendChild(zap);
})();
