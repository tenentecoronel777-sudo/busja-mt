import test from 'node:test'
import assert from 'node:assert/strict'
import { assessVehicleHealth, HealthTracker } from '../src/health.js'

const base = (over = {}) => ({
  id: 'v1', online: true, velocidade: 20, percentual: 50, transmitidoEm: Date.now(),
  foraCerca: false, sinalGPS: 1, ignicao: 1, lat: -15.6, lng: -56.1, ...over
})

test('em movimento = ok', () => {
  const h = assessVehicleHealth(base(), Date.now())
  assert.equal(h.status, 'ok')
  assert.equal(h.quebraSuspeita, false)
  assert.equal(h.semSinal, false)
})

test('offline ou transmissão antiga = sem_sinal', () => {
  assert.equal(assessVehicleHealth(base({ online: false }), Date.now()).status, 'sem_sinal')
  assert.equal(assessVehicleHealth(base({ transmitidoEm: Date.now() - 10 * 60 * 1000 }), Date.now()).status, 'sem_sinal')
  assert.equal(assessVehicleHealth(base({ transmitidoEm: null }), Date.now()).status, 'sem_sinal')
})

test('fora da cerca = fora_do_trajeto / suspeita', () => {
  const h = assessVehicleHealth(base({ velocidade: 0, foraCerca: true }), Date.now())
  assert.equal(h.status, 'fora_do_trajeto')
  assert.equal(h.quebraSuspeita, true)
})

test('parado fora do ponto por tempo = suspeita_parada', () => {
  const now = Date.now()
  const history = { lat: -15.6, lng: -56.1, percentual: 50, lastMovedAt: now - 20 * 60 * 1000, lastSeenAt: now }
  const h = assessVehicleHealth(base({ velocidade: 0 }), now, history)
  assert.equal(h.status, 'suspeita_parada')
  assert.equal(h.quebraSuspeita, true)
})

test('parado no terminal não é suspeita', () => {
  const now = Date.now()
  const history = { lat: -15.6, lng: -56.1, percentual: 99, lastMovedAt: now - 20 * 60 * 1000, lastSeenAt: now }
  const h = assessVehicleHealth(base({ velocidade: 0, percentual: 99 }), now, history)
  assert.equal(h.status, 'parado')
  assert.equal(h.quebraSuspeita, false)
})

test('HealthTracker acumula tempo parado entre atualizações', () => {
  const tracker = new HealthTracker({ stoppedThresholdMs: 1000, moveMeters: 25 })
  const t0 = Date.now()
  tracker.update([base({ velocidade: 0, percentual: 50 })], t0)
  const out = tracker.update([base({ velocidade: 0, percentual: 50 })], t0 + 5000)
  assert.equal(out[0].health.status, 'suspeita_parada')
})
