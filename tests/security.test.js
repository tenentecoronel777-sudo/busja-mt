import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { applySecurityHeaders, createRateLimiter } from '../src/security.js'

function fakeRes() { return { headers: {}, setHeader(name, value) { this.headers[name] = value } } }

test('applySecurityHeaders define CSP e headers seguros', () => {
  const res = fakeRes()
  applySecurityHeaders(res, { https: true })
  assert.match(res.headers['Content-Security-Policy'], /default-src 'self'/)
  assert.match(res.headers['Content-Security-Policy'], /frame-ancestors 'none'/)
  assert.match(res.headers['Content-Security-Policy'], /object-src 'none'/)
  assert.match(res.headers['Content-Security-Policy'], /worker-src 'self'/)
  assert.equal(res.headers['X-Content-Type-Options'], 'nosniff')
  assert.equal(res.headers['X-Frame-Options'], 'DENY')
  // O servidor público de tiles do OSM exige Referer identificando o app.
  assert.equal(res.headers['Referrer-Policy'], 'strict-origin-when-cross-origin')
  assert.match(res.headers['Content-Security-Policy'], /connect-src .*tile\.openstreetmap\.org/)
  assert.match(res.headers['Permissions-Policy'], /geolocation=\(self\)/)
  assert.match(res.headers['Permissions-Policy'], /payment=\(\)/)
  assert.equal(res.headers['Strict-Transport-Security'], 'max-age=15552000; includeSubDomains')
})

test('upgrade-insecure-requests só aparece em HTTPS', () => {
  const httpRes = fakeRes()
  applySecurityHeaders(httpRes, { https: false })
  assert.doesNotMatch(httpRes.headers['Content-Security-Policy'], /upgrade-insecure-requests/)

  const httpsRes = fakeRes()
  applySecurityHeaders(httpsRes, { https: true })
  assert.match(httpsRes.headers['Content-Security-Policy'], /upgrade-insecure-requests/)
})

test('service worker nunca cacheia /api e usa rede primeiro no app', () => {
  const sw = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8')
  assert.match(sw, /pathname\.startsWith\('\/api\/'\)/)
  assert.match(sw, /CORE = \['\/app\.js', '\/styles\.css'\]/)
  assert.match(sw, /event\.respondWith\(fetch\(request\)\)/)
})

test('createRateLimiter bloqueia após max e reseta por janela', () => {
  const limiter = createRateLimiter({ windowMs: 60_000, max: 2 })
  assert.equal(limiter.check('ip').ok, true)
  assert.equal(limiter.check('ip').ok, true)
  const blocked = limiter.check('ip')
  assert.equal(blocked.ok, false)
  assert.equal(blocked.remaining, 0)
  limiter.reset('ip')
  assert.equal(limiter.check('ip').ok, true)
})
