/** Cabeçalhos de segurança + rate limit simples em memória. */

const CSP_DIRECTIVES = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "connect-src 'self' https://tile.openstreetmap.org https://*.tile.openstreetmap.org https://server.arcgisonline.com",
  "worker-src 'self'",
  "manifest-src 'self'",
  "media-src 'self'"
]
const CSP = CSP_DIRECTIVES.join('; ')

const PERMISSIONS = [
  'camera=()',
  'microphone=()',
  'payment=()',
  'usb=()',
  'geolocation=(self)',
  'clipboard-read=(self)',
  'clipboard-write=(self)',
  'fullscreen=(self)'
].join(', ')

export function applySecurityHeaders(res, { https = false } = {}) {
  // Só em HTTPS: em HTTP local o upgrade quebraria os próprios assets.
  res.setHeader('Content-Security-Policy', https ? `${CSP}; upgrade-insecure-requests` : CSP)
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
  res.setHeader('Permissions-Policy', PERMISSIONS)
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin')
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none')
  res.setHeader('Origin-Agent-Cluster', '?1')
  if (https) res.setHeader('Strict-Transport-Security', 'max-age=15552000; includeSubDomains')
}

export function createRateLimiter({ windowMs = 60_000, max = 240 } = {}) {
  const hits = new Map()
  return {
    check(key) {
      const now = Date.now()
      const id = String(key || 'unknown')
      let entry = hits.get(id)
      if (!entry || now >= entry.resetAt) {
        entry = { count: 0, resetAt: now + windowMs }
        hits.set(id, entry)
      }
      entry.count += 1
      if (hits.size > 5000) {
        for (const [k, v] of hits) if (now >= v.resetAt) hits.delete(k)
      }
      return {
        ok: entry.count <= max,
        remaining: Math.max(0, max - entry.count),
        resetAt: entry.resetAt
      }
    },
    reset(key) {
      if (key === undefined) hits.clear()
      else hits.delete(String(key))
    }
  }
}
