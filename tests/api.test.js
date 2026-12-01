import test from 'node:test'
import assert from 'node:assert/strict'
import { handleApi } from '../src/http.js'
import { createService } from '../src/service.js'

const fakeService = {
  getStatus: async () => ({ online: true, veiculos: 2 }),
  getLines: async (q) => [{ numero: '007', nome: 'Aeroporto' }].filter((l) => !q || l.nome.includes(q)),
  getStops: async ({ query }) => [{ id: 'P1', nome: 'Terminal' }].filter((s) => !query || s.nome.includes(query)),
  getVehicles: async ({ linha }) => [{ id: 'v1', linhaNumero: '007' }].filter((v) => !linha || v.linhaNumero === linha),
  getArrivals: async (stopId, limit) => [{ prefixo: '2093', etaMs: 120000, stopId, limit }],
  getAlerts: async ({ minutos }) => [{ linhaNumero: '313', etaTexto: '2 min', minutos }],
  getDonationInfo: async () => ({ enabled: true })
}

test('handleApi responde status, linhas, pontos, veículos e chegadas', async () => {
  const checks = [
    ['/api/status', {}, (r) => r.data.online === true],
    ['/api/linhas', { q: 'Aeroporto' }, (r) => r.data.length === 1 && r.meta.total === 1],
    ['/api/pontos', { q: 'nope' }, (r) => r.data.length === 0],
    ['/api/veiculos', { linha: '007' }, (r) => r.data.length === 1],
    ['/api/chegadas', { ponto: 'P1', limite: '3' }, (r) => r.data[0].limit === 3],
    ['/api/alertas', { pontos: 'P1', linhas: '313', minutos: '5' }, (r) => r.data[0].minutos === 5],
    ['/api/doacao', {}, (r) => r.data.type === 'pix' && r.data.crcValid === true]
  ]
  for (const [path, params, assertFn] of checks) {
    const response = await handleApi(path, new URLSearchParams(params), fakeService)
    assert.equal(response.ok, true, path)
    assert.equal(assertFn(response), true, `falhou: ${path} -> ${JSON.stringify(response)}`)
  }
})

test('handleApi exige parâmetro ponto em chegadas', async () => {
  const response = await handleApi('/api/chegadas', new URLSearchParams(), fakeService)
  assert.equal(response.ok, false)
  assert.match(response.error, /ponto/)
})

test('handleApi retorna null para rotas desconhecidas', async () => {
  assert.equal(await handleApi('/api/nada', new URLSearchParams(), fakeService), null)
})
