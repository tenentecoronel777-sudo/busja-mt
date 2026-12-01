import test from 'node:test'
import assert from 'node:assert/strict'
import { createService } from '../src/service.js'

const rede = {
  v: 1,
  builtAt: '2026-11-30T12:00:00.000Z',
  lines: [['L1', '007', 'AEROPORTO']],
  stops: [['P1', 'Terminal', '-15,58', '-56,08', 'Av. Um, Várzea Grande, Mato Grosso']],
  trajetos: [{ id: 'T1', l: 0, s: 'ida', km: '10', min: 30, len: 10000, p: [0], d: [0], cidade: 'VG' }]
}
const feed = {
  geradoEm: '2026-11-30T12:00:00.000Z',
  data: [{
    id: '1170_1', prefixoVeiculo: '1', gps: { latitude: -15.58, longitude: -56.08 },
    velocidadeAtual: 20, ignicao: 1, offline: false, dataTransmissao: '2026-11-30T12:00:00.000Z',
    sinotico: { idLinha: 'L1', numeroLinha: '007', idTrajeto: 'T1', sentidoTrajeto: 'ida', percentTrajeto: 10, previsoesPontosParada: { P1: 600000 } }
  }]
}

function fakeFetcher(calls, failLive = false) {
  return async (url) => {
    calls.push(url)
    if (url.includes('rede.json')) return rede
    if (failLive) throw new Error('feed fora do ar')
    return feed
  }
}

test('service normaliza e aplica filtros', async () => {
  const calls = []
  const service = createService({ fetchJson: fakeFetcher(calls), config: { redeUrl: 'rede.json', veiculosUrl: 'veiculos.json', networkTtlMs: 1000, liveTtlMs: 1000, maxStops: 10, maxVehicles: 10, sourceLabel: 'teste' } })
  assert.equal((await service.getLines()).length, 1)
  assert.equal((await service.getVehicles({ linha: '007' })).length, 1)
  assert.equal((await service.getVehicles({ linha: '008' })).length, 0)
  assert.equal((await service.getStops({ query: 'terminal' })).length, 1)
  assert.equal((await service.getArrivals('P1')).length, 1)
  assert.equal((await service.getStatus()).online, true)
})

test('service faz uma única requisição para chamadas paralelas', async () => {
  let calls = 0
  const service = createService({
    config: { redeUrl: 'rede.json', veiculosUrl: 'veiculos.json', networkTtlMs: 1000, liveTtlMs: 1000, maxStops: 10, maxVehicles: 10, sourceLabel: 'teste' },
    fetchJson: async (url) => {
      calls += 1
      if (url === 'rede.json') return rede
      await new Promise((resolve) => setImmediate(resolve))
      return feed
    }
  })
  await Promise.all([service.getLive(), service.getLive(), service.getLive()])
  assert.equal(calls, 1)
})

test('service reaproveita cache e marca stale quando o feed falha', async () => {
  const calls = []
  const config = { redeUrl: 'rede.json', veiculosUrl: 'veiculos.json', networkTtlMs: 60000, liveTtlMs: 60000, maxStops: 10, maxVehicles: 10, sourceLabel: 'teste' }
  let failing = false
  const service = createService({
    config,
    fetchJson: async (url) => {
      calls.push(url)
      if (url === 'rede.json') return rede
      if (failing) throw new Error('indisponível')
      return feed
    }
  })
  await service.getVehicles()
  const before = calls.length
  await service.getVehicles()
  assert.equal(calls.length, before, 'deve usar cache')

  failing = true
  await service.getLive(true)
  const status = await service.getStatus()
  assert.equal(status.stale, true)
  assert.equal(status.online, false)
  assert.equal(status.veiculos, 1)
  assert.match(status.ultimoErro, /indisponível/)

  failing = false
  await service.getLive(true)
  const recovered = await service.getStatus()
  assert.equal(recovered.stale, false)
  assert.equal(recovered.online, true)
  assert.equal(recovered.ultimoErro, null)
})
