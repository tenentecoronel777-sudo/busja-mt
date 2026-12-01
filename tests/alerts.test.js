import test from 'node:test'
import assert from 'node:assert/strict'
import { buildAlerts } from '../src/alerts.js'

const stops = new Map([['P1', { nome: 'Estação Ipiranga' }]])
const arrivals = {
  P1: [
    { linhaNumero: '313', destino: 'APAE', prefixo: '2093', etaMs: 120000, etaTexto: '2 min', confiavel: true },
    { linhaNumero: '390', destino: 'Centro', prefixo: '1186', etaMs: 600000, etaTexto: '10 min', confiavel: true }
  ]
}

test('buildAlerts filtra por linha e janela de tempo', () => {
  const alerts = buildAlerts({ stopsById: stops, arrivalsByStop: arrivals, lineNumbers: ['313'], minutos: 5 })
  assert.equal(alerts.length, 1)
  assert.equal(alerts[0].linhaNumero, '313')
  assert.equal(alerts[0].stopNome, 'Estação Ipiranga')
  assert.equal(alerts[0].etaTexto, '2 min')
})

test('buildAlerts sem filtro de linha retorna todas dentro da janela', () => {
  const alerts = buildAlerts({ stopsById: stops, arrivalsByStop: arrivals, minutos: 15 })
  assert.equal(alerts.length, 2)
  assert.equal(alerts[0].etaMs, 120000)
})

test('buildAlerts ignora dados inválidos e limita a 12 itens', () => {
  const many = { P1: Array.from({ length: 20 }, (_, i) => ({ linhaNumero: '313', etaMs: i * 1000, etaTexto: 'agora' })) }
  const alerts = buildAlerts({ stopsById: stops, arrivalsByStop: many, minutos: 60 })
  assert.equal(alerts.length, 12)
  assert.equal(alerts[0].etaMs, 0)
  assert.deepEqual(buildAlerts({ arrivalsByStop: { P1: [{ etaMs: null }] } }), [])
})
