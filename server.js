'use strict';

const express = require('express');
const http = require('http');
const path = require('path');
const os = require('os');
const fs = require('fs');
const { WebSocketServer } = require('ws');

const PORT = Number(process.env.PORT || 4180);
const HOST = process.env.HOST || '0.0.0.0';
const UPSTREAM = 'https://api.pontoos.com.br';
const POLL_MS = 5_000;
const STATUS_MS = 30_000;
const REQUEST_MS = 9_000;

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '16kb' }));
app.use(express.static(path.join(__dirname, 'public')));
app.use('/data', express.static(path.join(__dirname, 'data')));
app.use('/vendor/leaflet', express.static(path.join(__dirname, 'node_modules', 'leaflet', 'dist')));

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/live' });

/** @type {Map<string, any>} */
let vehicles = new Map();
let lastUpdate = null;
let lastError = null;
let situacao = null;

function broadcast(payload) {
  const text = JSON.stringify(payload);
  for (const client of wss.clients) {
    if (client.readyState === 1) client.send(text);
  }
}

async function getJson(url, timeoutMs = REQUEST_MS) {
  const res = await fetch(url, {
    headers: { accept: 'application/json' },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function pollFleet() {
  try {
    const json = await getJson(`${UPSTREAM}/api/veiculos?subs=${encodeURIComponent('*:*:*')}`);
    const list = Array.isArray(json?.data) ? json.data : [];
    const next = new Map();
    const changed = [];

    for (const vehicle of list) {
      if (!vehicle || typeof vehicle.id !== 'string') continue;
      next.set(vehicle.id, vehicle);
      const previous = vehicles.get(vehicle.id);
      if (!previous || previous.dataTransmissao !== vehicle.dataTransmissao) {
        changed.push(vehicle);
      }
    }

    const removed = [];
    for (const id of vehicles.keys()) if (!next.has(id)) removed.push(id);

    vehicles = next;
    lastUpdate = Date.now();
    lastError = null;

    if (changed.length || removed.length) {
      broadcast({ type: 'fleet', changed, removed, geradoEm: json?.geradoEm ?? null });
    }
  } catch (error) {
    lastError = error instanceof Error ? error.message : String(error);
    broadcast({ type: 'error', message: lastError, at: Date.now() });
  } finally {
    setTimeout(pollFleet, POLL_MS);
  }
}

async function pollStatus() {
  try {
    situacao = await getJson(`${UPSTREAM}/api/situacao`, 8_000);
    broadcast({ type: 'status', situacao, at: Date.now() });
  } catch {
    // silencioso: a situação é informativa
  } finally {
    setTimeout(pollStatus, STATUS_MS);
  }
}

wss.on('connection', (socket) => {
  socket.isAlive = true;
  socket.on('pong', () => {
    socket.isAlive = true;
  });
  socket.send(
    JSON.stringify({
      type: 'hello',
      vehicles: [...vehicles.values()],
      situacao,
      lastUpdate,
      lastError,
    }),
  );
});

const heartbeat = setInterval(() => {
  for (const socket of wss.clients) {
    if (socket.isAlive === false) {
      socket.terminate();
      continue;
    }
    socket.isAlive = false;
    socket.ping();
  }
}, 30_000);
wss.on('close', () => clearInterval(heartbeat));

app.get('/api/status', (_req, res) => {
  res.json({
    ok: lastError === null,
    vehicles: vehicles.size,
    lastUpdate,
    lastError,
    situacao,
  });
});

app.get('/api/veiculos', async (req, res) => {
  const subs = typeof req.query.subs === 'string' && req.query.subs ? req.query.subs : '*:*:*';
  try {
    const json = await getJson(`${UPSTREAM}/api/veiculos?subs=${encodeURIComponent(subs)}`);
    res.json(json);
  } catch (error) {
    res.status(502).json({ error: error instanceof Error ? error.message : String(error), data: [] });
  }
});

app.get('/api/situacao', async (_req, res) => {
  try {
    res.json(await getJson(`${UPSTREAM}/api/situacao`, 8_000));
  } catch (error) {
    res.status(502).json({ error: error instanceof Error ? error.message : String(error) });
  }
});

function lanAddresses() {
  const addresses = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const entry of list || []) {
      if (entry.family === 'IPv4' && !entry.internal) addresses.push(entry.address);
    }
  }
  return addresses;
}

app.get('/api/qr', async (req, res) => {
  const text = String(req.query.text || '');
  if (!text || text.length > 512) return res.status(400).end();
  try {
    const QRCode = require('qrcode');
    const svg = await QRCode.toString(text, { type: 'svg', margin: 1, width: 220, errorCorrectionLevel: 'M' });
    res.type('image/svg+xml').set('Cache-Control', 'public, max-age=3600').send(svg);
  } catch {
    res.status(500).end();
  }
});

/* ---------------- feedback sem conta ---------------- */

const FEEDBACK_FILE = path.join(__dirname, 'data', 'feedback.json');
const FEEDBACK_KEY = process.env.FEEDBACK_KEY || 'busja-admin';
const FEEDBACK_LIMIT = 2000;
const feedbackHits = new Map();

function readFeedback() {
  try {
    const value = JSON.parse(fs.readFileSync(FEEDBACK_FILE, 'utf8'));
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

function saveFeedback(list) {
  fs.mkdirSync(path.dirname(FEEDBACK_FILE), { recursive: true });
  fs.writeFileSync(FEEDBACK_FILE, JSON.stringify(list.slice(0, FEEDBACK_LIMIT), null, 2), 'utf8');
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[char]));
}

app.post('/api/feedback', (req, res) => {
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const message = String(body.message || '').trim().slice(0, 1200);
  const name = String(body.name || '').trim().slice(0, 40);
  const page = String(body.page || '').trim().slice(0, 160);
  const version = String(body.version || '').trim().slice(0, 20);
  if (message.length < 3) return res.status(400).json({ error: 'Escreva um pouco mais no feedback.' });

  const ip = req.ip || req.socket?.remoteAddress || 'desconhecido';
  const now = Date.now();
  if (now - (feedbackHits.get(ip) || 0) < 15000) {
    return res.status(429).json({ error: 'Aguarde alguns segundos para enviar outro feedback.' });
  }
  feedbackHits.set(ip, now);

  const entry = {
    id: `f${now.toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    at: new Date(now).toISOString(),
    name: name || 'anônimo',
    message,
    page,
    version,
    ua: String(req.get('user-agent') || '').slice(0, 160),
  };
  const list = readFeedback();
  list.unshift(entry);
  saveFeedback(list);
  res.json({ ok: true, id: entry.id });
});

function feedbackAuthorized(req) {
  return String(req.query.key || '') === FEEDBACK_KEY;
}

app.get('/api/feedback', (req, res) => {
  if (!feedbackAuthorized(req)) return res.status(401).json({ error: 'Chave inválida.' });
  const list = readFeedback();
  res.json({ count: list.length, items: list });
});

app.get('/admin/feedback', (req, res) => {
  if (!feedbackAuthorized(req)) {
    return res.status(401).type('html').send(`<!doctype html><meta charset="utf-8"><title>BusJá · feedback</title>
      <body style="font:16px system-ui;background:#0b0714;color:#eee;display:grid;place-items:center;min-height:100vh;margin:0">
      <div style="text-align:center"><h1>Área do desenvolvedor</h1><p>Adicione ?key=SUA_CHAVE na URL.</p></div></body>`);
  }
  const list = readFeedback();
  const cards = list.length ? list.map((item) => `
    <article>
      <header><strong>${escapeHtml(item.name)}</strong><time>${escapeHtml(new Date(item.at).toLocaleString('pt-BR', { timeZone: 'America/Cuiaba' }))}</time></header>
      <p>${escapeHtml(item.message).replace(/\n/g, '<br>')}</p>
      <footer>${escapeHtml(item.version || '--')} · ${escapeHtml(item.page || '--')}</footer>
    </article>`).join('') : '<p class="empty">Nenhum feedback ainda.</p>';
  res.type('html').send(`<!doctype html><html lang="pt-BR"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <title>BusJá · feedback (${list.length})</title>
    <style>
      :root{color-scheme:dark}
      *{box-sizing:border-box}
      body{margin:0;background:radial-gradient(60% 50% at 50% 0%,#2a0f4d,#0b0714 70%);color:#eee;font:15px/1.5 system-ui,sans-serif;min-height:100vh}
      main{max-width:820px;margin:0 auto;padding:32px 18px 64px}
      h1{margin:0 0 4px;font-size:1.5rem}
      .sub{color:#a78bca;font-size:.85rem;margin-bottom:24px}
      article{background:#151022e6;border:1px solid #a855f733;border-radius:16px;padding:14px 16px;margin-bottom:12px;box-shadow:0 8px 24px #0006}
      article header{display:flex;justify-content:space-between;gap:12px;align-items:baseline;margin-bottom:6px}
      article header strong{color:#d8b4fe}
      time{color:#8f7fa8;font-size:.75rem;white-space:nowrap}
      p{margin:0;white-space:normal;overflow-wrap:anywhere}
      footer{margin-top:8px;color:#7c6b94;font-size:.7rem;font-family:ui-monospace,monospace}
      .empty{color:#9b8bb4}
    </style>
    <main><h1>Feedback do BusJá</h1><div class="sub">${list.length} mensagem${list.length === 1 ? '' : 's'} · sem conta, sem login</div>${cards}</main></html>`);
});

server.listen(PORT, HOST, () => {
  console.log(`BusJá em http://localhost:${PORT}`);
  for (const address of lanAddresses()) {
    console.log(`  celular na mesma rede: http://${address}:${PORT}`);
  }
  pollFleet();
  pollStatus();
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    clearInterval(heartbeat);
    wss.close();
    server.close(() => process.exit(0));
  });
}
