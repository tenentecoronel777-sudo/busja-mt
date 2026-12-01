import test from 'node:test'
import assert from 'node:assert/strict'
import { parseBrNumber, parseFeedTime, normalizeNetwork, normalizeVehicles } from '../src/normalize.js'

const minimalNetwork = {
  v: 1,
  builtAt: '2026-11-30T12:00:00.000Z',
  lines: [['L1', '007', 'RODOVIÁRIA / AEROPORTO']],
  stops: [['P1', 'TERMINAL', '-15,58000', '-56,08000', 'Av. Um, Cuiabá']],
  trajetos: [{
    id: 'T1', l: 0, s: 'ida', km: '13,86', min: 55, len: 13863,
    p: [0], d: [0], headsign: 'Aeroporto', ag: 'VIP'
  }]
}

const minimalFeed = {
  error: null,
  geradoEm: '2026-11-30T12:00:10.000Z',
  data: [{
    _gtfs: true,
    id: '1170_2093',
    prefixoVeiculo: '2093',
    placaVeiculo: 'ABC1D23',
    nomeEmpresa: 'VIP',
    gps: { latitude: -15.58, longitude: -56.08 },
    velocidadeAtual: 24,
    orientacaoInt: 223,
    ignicao: 1,
    offline: false,
    dataTransmissao: '2026-11-30T12:00:09.000Z',
    sinotico: {
      idLinha: 'L1', numeroLinha: '007', nomeLinha: 'RODOVIÁRIA / AEROPORTO',
      idTrajeto: 'T1', nomeTrajeto: 'Aeroporto', sentidoTrajeto: 'ida',
      percentTrajeto: 25, previsaoChegada: '00:05:00',
      previsoesPontosParada: { P1: 300000 }
    }
  }]
}

test('parseBrNumber aceita decimais com vírgula e números', () => {
  assert.equal(parseBrNumber('13,86'), 13.86)
  assert.equal(parseBrNumber('-15,58144'), -15.58144)
  assert.equal(parseBrNumber(55), 55)
  assert.equal(parseBrNumber('abc'), null)
  assert.equal(parseBrNumber(null), null)
})

test('parseFeedTime interpreta horários com Z como UTC-3', () => {
  assert.equal(new Date(parseFeedTime('2026-11-30T15:30:54.337Z')).toISOString(), '2026-11-30T18:30:54.337Z')
  assert.equal(parseFeedTime(null), null)
})

test('normalizeNetwork converte índices em objetos navegáveis', () => {
  const net = normalizeNetwork(minimalNetwork)
  assert.equal(net.lines.length, 1)
  assert.equal(net.lines[0].numero, '007')
  assert.equal(net.stops[0].lat, -15.58)
  assert.equal(net.stops[0].lng, -56.08)
  assert.equal(net.trajetos[0].lineId, 'L1')
  assert.equal(net.trajetos[0].km, 13.86)
  assert.deepEqual(net.trajetos[0].stopIds, ['P1'])
  assert.equal(net.stopById.get('P1').nome, 'TERMINAL')
  assert.equal(net.lineById.get('L1').numero, '007')
})

test('normalizeVehicles extrai posição, linha e previsões', () => {
  const [v] = normalizeVehicles(minimalFeed)
  assert.equal(v.id, '1170_2093')
  assert.equal(v.prefixo, '2093')
  assert.equal(v.linhaNumero, '007')
  assert.equal(v.lat, -15.58)
  assert.equal(v.lng, -56.08)
  assert.equal(v.velocidade, 24)
  assert.equal(v.percentual, 25)
  assert.equal(v.previsoes.P1, 300000)
  assert.equal(v.online, true)
})

test('normalizeVehicles descarta veículos sem coordenadas válidas', () => {
  const feed = structuredClone(minimalFeed)
  feed.data[0].gps = { latitude: null, longitude: null }
  assert.equal(normalizeVehicles(feed).length, 0)
})

test('normalizeVehicles lida com feed vazio', () => {
  assert.deepEqual(normalizeVehicles({ data: [], geradoEm: null }), [])
  assert.deepEqual(normalizeVehicles(null), [])
})
