import http from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { CONFIG } from './src/config.js'
import { createService } from './src/service.js'
import { handleApi } from './src/http.js'
import { resolveStaticPath } from './src/static.js'
import { applySecurityHeaders, createRateLimiter } from './src/security.js'

const root = path.dirname(fileURLToPath(import.meta.url))
const publicDir = path.join(root, 'public')
const service = createService({ config: CONFIG })
const RATE_LIMIT_MAX = Number(process.env.RATE_LIMIT_MAX || 240)
const apiLimiter = createRateLimiter({
  windowMs: Number(process.env.RATE_LIMIT_WINDOW_MS || 60_000),
  max: RATE_LIMIT_MAX
})

// Atrás de proxy (Render/localtunnel) o IP real vem no X-Forwarded-For.
// Só confia no header quando TRUST_PROXY=1/RENDER=true, para não permitir spoof local.
function clientIp(req) {
  const trustProxy = process.env.TRUST_PROXY === '1' || process.env.RENDER === 'true'
  const forwarded = req.headers['x-forwarded-for']
  if (trustProxy && typeof forwarded === 'string') {
    const first = forwarded.split(',')[0].trim()
    if (first) return first
  }
  return req.socket?.remoteAddress || 'unknown'
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp'
}

function sendJson(res, status, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload)
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    ...extraHeaders
  })
  res.end(body)
}

async function serveStatic(res, pathname) {
  const resolved = resolveStaticPath(publicDir, pathname)
  if (!resolved.ok) {
    sendJson(res, resolved.status, { ok: false, error: resolved.error })
    return
  }

  const target = resolved.target
  try {
    const info = await stat(target)
    if (!info.isFile()) throw new Error('Não é arquivo')
    const body = await readFile(target)
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(target).toLowerCase()] || 'application/octet-stream',
      'Content-Length': body.length,
      'Cache-Control': pathname.startsWith('/vendor/') ? 'public, max-age=86400' : 'no-cache'
    })
    res.end(body)
  } catch {
    sendJson(res, 404, { ok: false, error: 'Arquivo não encontrado.' })
  }
}

const server = http.createServer(async (req, res) => {
  const isHttps = Boolean(req.socket?.encrypted) || req.headers['x-forwarded-proto'] === 'https'
  applySecurityHeaders(res, { https: isHttps })

  try {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`)
    const pathname = url.pathname

    if (pathname.startsWith('/api/')) {
      const limit = apiLimiter.check(clientIp(req))
      res.setHeader('X-RateLimit-Limit', String(RATE_LIMIT_MAX))
      res.setHeader('X-RateLimit-Reset', String(Math.ceil(limit.resetAt / 1000)))
      if (!limit.ok) {
        sendJson(res, 429, { ok: false, error: 'Muitas requisições. Tente em instantes.' }, {
          'Retry-After': String(Math.max(1, Math.ceil((limit.resetAt - Date.now()) / 1000))),
          'X-RateLimit-Remaining': '0'
        })
        return
      }
      res.setHeader('X-RateLimit-Remaining', String(limit.remaining))

      try {
        const result = await handleApi(pathname, url.searchParams, service)
        if (result === null) {
          sendJson(res, 404, { ok: false, error: 'Endpoint desconhecido.' })
          return
        }
        sendJson(res, result.ok === false ? 400 : 200, result)
      } catch (error) {
        console.error('Erro na API:', error)
        sendJson(res, 500, { ok: false, error: 'Erro interno no servidor.' })
      }
      return
    }

    await serveStatic(res, pathname === '/sobre' ? '/sobre.html' : pathname)
  } catch (error) {
    console.error('Erro no servidor:', error)
    if (!res.headersSent) sendJson(res, 500, { ok: false, error: 'Erro interno no servidor.' })
    else res.end()
  }
})

server.listen(CONFIG.port, CONFIG.host, () => {
  console.log(`BusJá rodando em http://${CONFIG.host}:${CONFIG.port}`)
  console.log(`Dados: ${CONFIG.redeUrl}`)
})
