import test from 'node:test'
import assert from 'node:assert/strict'
import { formatEta, arrivalsAtStop, estimateByGeometry, crowdLabel } from '../src/eta.js'

const vehicle = (over = {}) => ({
  id: 'v1', prefixo: '2093', linhaNumero: '007', linhaNome: 'Aeroporto',
  trajetoId: 'T1', sentido: 'ida', destino: 'Aeroporto', velocidade: 6,
  percentual: 50, previsoes: { P1: 180000 }, ...over
})

const trajeto = {
  id: 'T1', lineId: 'L1', sentido: 'ida', len: 10000, min: 50,
  stopIds: ['A', 'P1'], distances: [0, 5000]
}
const stop = { id: 'P1', nome: 'Terminal', lat: -15.58, lng: -56.08 }

test('formatEta formata segundos, minutos e horas em pt-BR', () => {
  assert.equal(formatEta(30000), 'agora')
  assert.equal(formatEta(180000), '3 min')
  assert.equal(formatEta(3600000), '1 h 00')
  assert.equal(formatEta(3900000), '1 h 05')
  assert.equal(formatEta(null), '—')
})

test('arrivalsAtStop ordena previsões pelo menor tempo', () => {
  const arrivals = arrivalsAtStop({
    vehicles: [vehicle({ id: 'v2', prefixo: '2', previsoes: { P1: 600000 } }), vehicle()],
    trajetos: [trajeto],
    stopsById: new Map([['P1', stop]]),
    geradoEm: Date.parse('2026-11-30T12:00:00.000Z')
  }, 'P1', Date.parse('2026-11-30T12:00:10.000Z'), 5)
  assert.equal(arrivals.length, 2)
  assert.equal(arrivals[0].prefixo, '2093')
  assert.equal(arrivals[0].etaMs, 170000)
  assert.equal(arrivals[0].etaTexto, '3 min')
  assert.equal(arrivals[1].etaMs, 590000)
})

test('arrivalsAtStop ignora pontos inexistentes e previsões inválidas', () => {
  const arrivals = arrivalsAtStop({
    vehicles: [vehicle({ previsoes: { P1: -5 } }), vehicle({ id: 'v3', previsoes: {} })],
    trajetos: [trajeto],
    stopsById: new Map(),
    geradoEm: Date.now()
  }, 'P1', Date.now(), 5)
  assert.equal(arrivals.length, 0)
  assert.deepEqual(arrivalsAtStop({ vehicles: [], trajetos: [], stopsById: new Map(), geradoEm: 0 }, 'X'), [])
})

test('estimateByGeometry calcula ETA pelo progresso no trajeto', () => {
  const eta = estimateByGeometry(vehicle(), trajeto, stop)
  // 50% de 10.000 m = 5.000 m percorridos; ponto alvo em 5.000 m => chegando
  assert.equal(eta, 0)
  const late = estimateByGeometry(vehicle({ percentual: 10 }), trajeto, stop)
  assert.ok(late > 0)
  assert.ok(late < 3600000)
  assert.equal(estimateByGeometry(vehicle({ percentual: 90 }), trajeto, stop), null)
})

test('feed stale não zera previsões antigas e sinaliza baixa confiança', () => {
  const agora = Date.now()
  const ctx = {
    vehicles: [vehicle({ previsoes: { P1: 600000 } })],
    trajetos: [trajeto],
    stopsById: new Map([['P1', stop]]),
    geradoEm: agora - 10 * 60 * 1000,
    stale: true
  }
  const [arrival] = arrivalsAtStop(ctx, 'P1', agora, 5)
  assert.equal(arrival.etaMs, 480000)
  assert.equal(arrival.origem, 'estimativa antiga')
  assert.equal(arrival.confiavel, false)
})

test('crowdLabel descreve lotação sem inventar dados', () => {
  assert.equal(crowdLabel(null), 'não informada')
  assert.equal(crowdLabel(0.2), 'leve')
  assert.equal(crowdLabel(0.6), 'moderada')
  assert.equal(crowdLabel(0.9), 'cheia')
})
