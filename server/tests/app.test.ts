import request from 'supertest'
import { describe, expect, it, vi } from 'vitest'
import { createApp } from '../src/app.js'
import { getDonationInfo } from '../src/donation.js'
import type { BusService } from '../src/service.js'

const line = { id: '1', numero: '024', nome: 'Tijucal', searchKey: '024 tijucal', veiculosAtivos: 2 }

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
                id: 't1',
                sentido: 'ida',
                headsign: 'Centro',
                agency: null,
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
    getVehicles: vi.fn(async () => [{ id: 'v1', linhaNumero: '024' }]),
    getStops: vi.fn(async () => [{ id: '10', nome: 'Ponto A' }]),
    getArrivals: vi.fn(async () => [{ id: 'v1', linhaNumero: '024', etaTexto: '5 min' }]),
    getAlerts: vi.fn(async () => [
      {
        tipo: 'chegando' as const,
        ponto: '10',
        stopNome: 'Ponto A',
        linha: '024',
        destino: 'Centro',
        prefixo: '1234',
        etaMs: 300000,
        etaTexto: '5 min',
        confiavel: true
      }
    ]),
    getStatus: vi.fn(async () => ({
      online: true,
      stale: false,
      geradoEm: '2026-12-03T15:00:00.000Z',
      veiculos: 2,
      linhas: 2,
      pontos: 2,
      trajetos: 2,
      fonte: 'teste',
      cidade: 'Cuiabá',
      versao: '1.2.0',
      ultimoErro: null
    })),
    getDonation: vi.fn(() => getDonationInfo()),
    getVersion: vi.fn(() => ({ name: 'BusJá', version: '1.2.0' }))
  }
  return { ...base, ...overrides } as unknown as BusService
}

const appFor = (service = fakeService()) => createApp({ service, webDist: 'C:/pasta-que-nao-existe' })

describe('API v1', () => {
  it('responde healthz', async () => {
    const response = await request(appFor()).get('/healthz')
    expect(response.status).toBe(200)
    expect(response.body).toMatchObject({ ok: true, version: '1.2.0' })
  })

  it('lista linhas', async () => {
    const response = await request(appFor()).get('/api/v1/lines?q=024')
    expect(response.status).toBe(200)
    expect(response.body).toHaveLength(1)
  })

  it('devolve 404 para linha inexistente', async () => {
    const response = await request(appFor()).get('/api/v1/lines/999')
    expect(response.status).toBe(404)
    expect(response.body.error).toBeTruthy()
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

  it('repassa coordenadas e raio de pontos', async () => {
    const service = fakeService()
    await request(appFor(service)).get('/api/v1/stops?lat=-15.6&lng=-56.1&radius=500')
    expect(service.getStops).toHaveBeenCalledWith({
      q: '',
      lat: -15.6,
      lng: -56.1,
      radius: 500
    })
  })

  it('usa padrões quando os filtros numéricos são omitidos', async () => {
    const service = fakeService()
    await request(appFor(service)).get('/api/v1/stops?q=ipiranga')
    expect(service.getStops).toHaveBeenCalledWith({
      q: 'ipiranga',
      lat: null,
      lng: null,
      radius: 800
    })

    const arrivals = fakeService()
    await request(appFor(arrivals)).get('/api/v1/stops/10/arrivals')
    expect(arrivals.getArrivals).toHaveBeenCalledWith('10', 6)

    const alerts = fakeService()
    await request(appFor(alerts)).get('/api/v1/alerts?stops=10')
    expect(alerts.getAlerts).toHaveBeenCalledWith({ stops: ['10'], lines: [], minutes: 5 })
  })

  it('repassa limite de chegadas', async () => {
    const service = fakeService()
    await request(appFor(service)).get('/api/v1/stops/10/arrivals?limit=3')
    expect(service.getArrivals).toHaveBeenCalledWith('10', 3)
  })

  it('repassa filtros de alertas', async () => {
    const service = fakeService()
    await request(appFor(service)).get('/api/v1/alerts?stops=10,11&lines=024&minutes=7')
    expect(service.getAlerts).toHaveBeenCalledWith({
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
    expect(version.body.version).toBe('1.2.0')
  })
})

describe('compatibilidade com endpoints antigos', () => {
  it('mantém /api/linhas', async () => {
    const response = await request(appFor()).get('/api/linhas')
    expect(response.status).toBe(200)
    expect(response.body[0].numero).toBe('024')
  })

  it('mantém /api/trajetos no formato antigo', async () => {
    const response = await request(appFor()).get('/api/trajetos?linha=024')
    expect(response.status).toBe(200)
    expect(response.body[0]).toMatchObject({ id: 't1', sentido: 'ida', headsign: 'Centro' })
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
    expect(response.body[0]).toMatchObject({ stopId: '10', stopNome: 'Ponto A', linhaNumero: '024' })
  })
})

describe('segurança e erros', () => {
  it('envia cabeçalhos de segurança', async () => {
    const response = await request(appFor()).get('/healthz')
    expect(response.headers['x-content-type-options']).toBe('nosniff')
    expect(response.headers['x-frame-options']).toBe('DENY')
    expect(response.headers['content-security-policy']).toContain("default-src 'self'")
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
