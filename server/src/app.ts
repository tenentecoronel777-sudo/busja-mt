import compression from 'compression'
import express, { type NextFunction, type Request, type Response } from 'express'
import rateLimit from 'express-rate-limit'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { config } from './config.js'
import { createService, type BusService } from './service.js'

type Handler = (request: Request, response: Response) => Promise<unknown>
const wrap = (handler: Handler) => (request: Request, response: Response, next: NextFunction) => {
  handler(request, response).catch(next)
}

const text = (value: unknown): string => {
  if (Array.isArray(value)) return String(value[0] ?? '')
  return typeof value === 'string' ? value : ''
}

const number = (value: unknown): number | null => {
  const raw = text(value).trim()
  if (!raw) return null
  const parsed = Number(raw)
  return Number.isFinite(parsed) ? parsed : null
}

const list = (value: unknown): string[] =>
  text(value)
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)

export interface AppOptions {
  service?: BusService
  webDist?: string
  version?: string
}

export function createApp(options: AppOptions = {}) {
  const service = options.service ?? createService()
  const webDist = options.webDist ?? config.webDist
  const version = options.version ?? config.version
  const app = express()

  app.disable('x-powered-by')
  app.set('trust proxy', 1)

  app.use(compression())
  app.use((_request, response, next) => {
    response.setHeader('X-Content-Type-Options', 'nosniff')
    response.setHeader('X-Frame-Options', 'DENY')
    response.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
    response.setHeader('Permissions-Policy', 'geolocation=(self), camera=(), microphone=()')
    response.setHeader(
      'Content-Security-Policy',
      [
        "default-src 'self'",
        "base-uri 'self'",
        "form-action 'self'",
        "frame-ancestors 'none'",
        "img-src 'self' data: blob: https://*.tile.openstreetmap.org https://server.arcgisonline.com",
        "style-src 'self' 'unsafe-inline'",
        "script-src 'self'",
        "connect-src 'self'",
        "font-src 'self' data:",
        "worker-src 'self' blob:",
        "manifest-src 'self'"
      ].join('; ')
    )
    next()
  })

  app.use(
    '/api',
    rateLimit({
      windowMs: 60_000,
      limit: 300,
      standardHeaders: 'draft-7',
      legacyHeaders: false,
      skip: () => process.env.NODE_ENV === 'test'
    })
  )

  app.use('/api', (_request, response, next) => {
    // Revalida com ETag: o celular fraco baixa de novo só o que mudou.
    response.setHeader('Cache-Control', 'no-cache')
    next()
  })

  app.get('/healthz', (_request, response) => {
    response.json({ ok: true, version })
  })

  app.get(
    '/api/v1/version',
    wrap(async (_request, response) => {
      response.json(service.getVersion())
    })
  )

  app.get(
    '/api/v1/status',
    wrap(async (_request, response) => {
      response.json(await service.getStatus())
    })
  )

  app.get(
    '/api/v1/lines',
    wrap(async (request, response) => {
      response.json(await service.getLines(text(request.query.q)))
    })
  )

  app.get(
    '/api/v1/lines/:id',
    wrap(async (request, response) => {
      const line = await service.findLine(String(request.params.id))
      if (!line) {
        response.status(404).json({ error: 'Linha não encontrada' })
        return
      }
      response.json(line)
    })
  )

  app.get(
    '/api/v1/lines/:id/route',
    wrap(async (request, response) => {
      const route = await service.getRoute(String(request.params.id))
      if (!route) {
        response.status(404).json({ error: 'Linha não encontrada' })
        return
      }
      response.json(route)
    })
  )

  app.get(
    '/api/v1/lines/:id/vehicles',
    wrap(async (request, response) => {
      response.json(await service.getLineVehicles(String(request.params.id)))
    })
  )

  app.get(
    '/api/v1/vehicles',
    wrap(async (request, response) => {
      response.json(
        await service.getVehicles({
          line: text(request.query.line ?? request.query.linha),
          q: text(request.query.q)
        })
      )
    })
  )

  app.get(
    '/api/v1/stops',
    wrap(async (request, response) => {
      response.json(
        await service.getStops({
          q: text(request.query.q),
          lat: number(request.query.lat),
          lng: number(request.query.lng),
          radius: number(request.query.radius ?? request.query.raio) ?? 800
        })
      )
    })
  )

  app.get(
    '/api/v1/stops/:id',
    wrap(async (request, response) => {
      const stop = await service.getStop(String(request.params.id))
      if (!stop) {
        response.status(404).json({ error: 'Ponto não encontrado' })
        return
      }
      response.json(stop)
    })
  )

  app.get(
    '/api/v1/stops/:id/arrivals',
    wrap(async (request, response) => {
      const limit = number(request.query.limit ?? request.query.limite) ?? 6
      response.json(await service.getArrivals(String(request.params.id), limit))
    })
  )

  app.get(
    '/api/v1/stops/:id/board',
    wrap(async (request, response) => {
      response.json(await service.getBoard(String(request.params.id)))
    })
  )

  app.get(
    '/api/v1/alerts',
    wrap(async (request, response) => {
      response.json(
        await service.getAlerts({
          stops: list(request.query.stops ?? request.query.pontos),
          lines: list(request.query.lines ?? request.query.linhas),
          minutes: number(request.query.minutes ?? request.query.minutos) ?? 5
        })
      )
    })
  )

  app.get(
    '/api/v1/donation',
    wrap(async (_request, response) => {
      response.json(service.getDonation())
    })
  )

  // Compatibilidade com os endpoints antigos (links compartilhados).
  app.get(
    '/api/linhas',
    wrap(async (request, response) => {
      response.json(await service.getLines(text(request.query.q)))
    })
  )

  app.get(
    '/api/veiculos',
    wrap(async (request, response) => {
      response.json(
        await service.getVehicles({
          line: text(request.query.linha),
          q: text(request.query.q)
        })
      )
    })
  )

  app.get(
    '/api/trajetos',
    wrap(async (request, response) => {
      const route = await service.getRoute(text(request.query.linha))
      response.json(
        route
          ? route.directions.map((direction) => ({
              id: direction.id,
              sentido: direction.sentido,
              headsign: direction.headsign,
              agency: direction.agency,
              cidade: direction.cidade,
              path: direction.path
            }))
          : []
      )
    })
  )

  app.get(
    '/api/pontos',
    wrap(async (request, response) => {
      response.json(
        await service.getStops({
          q: text(request.query.q),
          lat: number(request.query.lat),
          lng: number(request.query.lng),
          radius: number(request.query.raio ?? request.query.radius) ?? 800
        })
      )
    })
  )

  app.get(
    '/api/chegadas',
    wrap(async (request, response) => {
      const limit = number(request.query.limite ?? request.query.limit) ?? 6
      response.json(await service.getArrivals(text(request.query.ponto ?? request.query.stop), limit))
    })
  )

  app.get(
    '/api/status',
    wrap(async (_request, response) => {
      response.json(await service.getStatus())
    })
  )

  app.get(
    '/api/doacao',
    wrap(async (_request, response) => {
      response.json(service.getDonation())
    })
  )

  app.get(
    '/api/alertas',
    wrap(async (request, response) => {
      const alerts = await service.getAlerts({
        stops: list(request.query.pontos),
        lines: list(request.query.linhas),
        minutes: number(request.query.minutos) ?? 5
      })
      response.json(
        alerts.map((alert) => ({
          stopId: alert.ponto,
          stopNome: alert.stopNome ?? '',
          linhaNumero: alert.linha,
          destino: alert.destino ?? '',
          prefixo: alert.prefixo ?? '',
          etaMs: alert.etaMs,
          etaTexto: alert.etaTexto,
          confiavel: alert.confiavel
        }))
      )
    })
  )

  if (existsSync(path.join(webDist, 'index.html'))) {
    app.use(
      express.static(webDist, {
        index: false,
        maxAge: '1y',
        immutable: true,
        setHeaders: (response, filePath) => {
          if (filePath.endsWith('index.html') || filePath.endsWith('sw.js') || filePath.endsWith('manifest.webmanifest')) {
            response.setHeader('Cache-Control', 'no-cache')
          }
        }
      })
    )

    app.get(/^(?!\/api(?:\/|$)).*/, (_request, response) => {
      response.setHeader('Cache-Control', 'no-cache')
      response.sendFile(path.join(webDist, 'index.html'))
    })
  } else {
    app.get('/', (_request, response) => {
      response
        .status(503)
        .type('text/plain')
        .send('BusJá: front-end não compilado. Rode `npm run build`.')
    })
  }

  app.use((_request, response) => {
    response.status(404).json({ error: 'Não encontrado' })
  })

  app.use((error: unknown, _request: Request, response: Response, _next: NextFunction) => {
    const message = error instanceof Error ? error.message : 'Erro inesperado'
    console.error('[busja]', message)
    response.status(500).json({ error: 'Erro interno', detail: process.env.NODE_ENV === 'production' ? undefined : message })
  })

  return app
}
