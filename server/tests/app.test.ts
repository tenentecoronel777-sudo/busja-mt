import request from 'supertest'
import { describe, expect, it, vi } from 'vitest'
import { createApp } from '../src/app.js'
import { getDonationInfo } from '../src/domain/donation.js'
import type { BusService } from '../src/service/bus-service.js'

const line = { id: '1', numero: '024', nome: 'Tijucal', veiculosAtivos: 2 }

function fakeService(overrides: Partial<Record<keyof BusService, unknown>> = {}) {
  const base = {
    getLines: vi.fn(async () => [line]),
    findLine: vi.fn(async (reference: string) => (reference === '999' ? null : line)),
    getRoute: vi.fn(async (reference: string) =>
      reference === '999'
        ? null
        : {
            line,
            directions: [
              {
                id: '1-56',
                sentido: 'ida',
                headsign: 'Centro',
                agency: 'CMT',
                cidade: 'Cuiabá',
                km: 10,
                min: 30,
                path: [
                  [-15.6, -56.1],
                  [-15.61, -56.11]
                ],
                stops: []
              }
            ]
          }
    ),
    getLineVehicles: vi.fn(async () => [{ id: 'v1', linhaNumero: '024' }]),
    getVehicles: vi.fn(async () => [{ id: 'v1', linhaNumero: '024' }]),
    getStops: vi.fn(async () => [{ id: '10', nome: 'Ponto A' }]),
    getStop: vi.fn(async () => ({ id: '10', nome: 'Ponto A' })),
    getArrivals: vi.fn(async () => [{ id: 'v1', linhaNumero: '024', etaTexto: '5 min' }]),
    getBoard: vi.fn(async () => ({ stop: null, grupos: [], atualizadoEm: 0, tempoReal: false })),
    getAlerts: vi.fn(async () => [
      {
        tipo: 'chegando' as const,
        ponto: '10',
        stopNome: 'Ponto A',
        linha: '024',
        destino: 'Centro',
        prefixo: '1234',
        etaMs: 300_000,
        etaTexto: '5 min',
        confiavel: true
      }
    ]),
    getStatus: vi.fn(async () => ({
      online: true,
      stale: false,
      geradoEm: '2026-12-03T15:00:00.000Z',
      veiculos: 2,
      veiculosIdentificados: 2,
      linhas: 2,
      pontos: 2,
      trajetos: 2,
      fonte: 'teste',
      cidade: 'Cuiabá',
      versao: '2.0.0',
      ultimoErro: null
    })),
    getDonation: vi.fn(() => getDonationInfo()),
    getVersion: vi.fn(() => ({ name: 'BusJá', version: '2.0.0' }))
  }
  return { ...base, ...overrides } as unknown as BusService
}

const appFor = (service = fakeService()) =>
  createApp({ service, webDist: 'C:/pasta-que-nao-existe' })

describe('API v1', () => {
  it('responde healthz com versão', async () => {
    const response = await request(appFor()).get('/healthz')
    expect(response.status).toBe(200)
    expect(response.body).toMatchObject({ ok: true, version: '2.0.0' })
  })

  it('lista linhas e devolve 404 para linha inexistente', async () => {
    const app = appFor()
    const lines = await request(app).get('/api/v1/lines?q=024')
    expect(lines.status).toBe(200)
    expect(lines.body).toHaveLength(1)

    const missing = await request(app).get('/api/v1/lines/999')
    expect(missing.status).toBe(404)
    expect(missing.body.error).toBeTruthy()
  })

  it('devolve rota com direções', async () => {
    const response = await request(appFor()).get('/api/v1/lines/1/route')
    expect(response.status).toBe(200)
    expect(response.body.directions).toHaveLength(1)
  })

  it('repassa filtros de veículos', async () => {
    const service = fakeService()
    await request(appFor(service)).get('/api/v1/vehicles?line=1&q=centro')
    expect(service.getVehicles).toHaveBeenCalledWith({ line: '1', q: 'centro' })
  })

  it('repassa coordenadas, raio e usa padrões quando omitidos', async () => {
    const service = fakeService()
    await request(appFor(service)).get('/api/v1/stops?lat=-15.6&lng=-56.1&radius=500')
    expect(service.getStops).toHaveBeenCalledWith({
      q: '',
      lat: -15.6,
      lng: -56.1,
      radius: 500
    })

    const defaults = fakeService()
    await request(appFor(defaults)).get('/api/v1/stops?q=ipiranga')
    expect(defaults.getStops).toHaveBeenCalledWith({
      q: 'ipiranga',
      lat: null,
      lng: null,
      radius: 800
    })
  })

  it('repassa limite de chegadas e filtros de alertas', async () => {
    const arrivals = fakeService()
    await request(appFor(arrivals)).get('/api/v1/stops/10/arrivals?limit=3')
    expect(arrivals.getArrivals).toHaveBeenCalledWith('10', 3)

    const alerts = fakeService()
    await request(appFor(alerts)).get('/api/v1/alerts?stops=10,11&lines=024&minutes=7')
    expect(alerts.getAlerts).toHaveBeenCalledWith({
      stops: ['10', '11'],
      lines: ['024'],
      minutes: 7
    })
  })

  it('expõe doação e versão', async () => {
    const app = appFor()
    const donation = await request(app).get('/api/v1/donation')
    expect(donation.body.enabled).toBe(true)
    const version = await request(app).get('/api/v1/version')
    expect(version.body.version).toBe('2.0.0')
  })
})

describe('aliases antigos', () => {
  it('mantém /api/linhas', async () => {
    const response = await request(appFor()).get('/api/linhas')
    expect(response.status).toBe(200)
    expect(response.body[0].numero).toBe('024')
  })

  it('mantém /api/trajetos no formato antigo', async () => {
    const response = await request(appFor()).get('/api/trajetos?linha=024')
    expect(response.status).toBe(200)
    expect(response.body[0]).toMatchObject({ id: '1-56', sentido: 'ida', headsign: 'Centro' })
    expect(Array.isArray(response.body[0].path)).toBe(true)
  })

  it('mantém /api/chegadas', async () => {
    const response = await request(appFor()).get('/api/chegadas?ponto=10&limite=3')
    expect(response.status).toBe(200)
    expect(response.body[0].linhaNumero).toBe('024')
  })

  it('mantém /api/alertas no formato antigo', async () => {
    const response = await request(appFor()).get('/api/alertas?pontos=10&linhas=024')
    expect(response.status).toBe(200)
    expect(response.body[0]).toMatchObject({
      stopId: '10',
      stopNome: 'Ponto A',
      linhaNumero: '024'
    })
  })
})

describe('segurança e erros', () => {
  it('envia cabeçalhos de segurança e CSP com tiles Esri', async () => {
    const response = await request(appFor()).get('/healthz')
    expect(response.headers['x-content-type-options']).toBe('nosniff')
    expect(response.headers['x-frame-options']).toBe('DENY')
    expect(response.headers['content-security-policy']).toContain("default-src 'self'")
    expect(response.headers['content-security-policy']).toContain('https://server.arcgisonline.com')
  })

  it('marca respostas da API como no-cache', async () => {
    const response = await request(appFor()).get('/api/v1/version')
    expect(response.headers['cache-control']).toContain('no-cache')
  })

  it('devolve 404 JSON para rota de API desconhecida', async () => {
    const response = await request(appFor()).get('/api/nao-existe')
    expect(response.status).toBe(404)
    expect(response.body.error).toBeTruthy()
  })

  it('avisa quando o front-end não foi compilado', async () => {
    const response = await request(appFor()).get('/')
    expect(response.status).toBe(503)
    expect(response.text).toContain('npm run build')
  })
})
