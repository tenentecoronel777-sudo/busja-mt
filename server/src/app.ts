import compression from 'compression'
import express, { type Express, type NextFunction, type Request, type Response } from 'express'
import rateLimit from 'express-rate-limit'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { createLegacyRouter } from './api/legacy.js'
import { createV1Router } from './api/v1.js'
import { config as defaultConfig, type AppConfig } from './config.js'
import { securityHeaders } from './middleware/security.js'
import { createService, type BusService } from './service/bus-service.js'

export interface CreateAppOptions {
  service?: BusService
  webDist?: string
  version?: string
  cfg?: AppConfig
}

function serveFrontend(app: Express, webDist: string): void {
  const indexFile = path.join(webDist, 'index.html')
  if (!existsSync(indexFile)) {
    app.get('/', (_request, response) => {
      response
        .status(503)
        .type('text/plain')
        .send('BusJá: front-end não compilado. Rode `npm run build`.')
    })
    return
  }

  app.use(
    express.static(webDist, {
      index: false,
      maxAge: '1y',
      immutable: true,
      setHeaders: (response, filePath) => {
        if (
          filePath.endsWith('index.html') ||
          filePath.endsWith('sw.js') ||
          filePath.endsWith('manifest.webmanifest')
        ) {
          response.setHeader('Cache-Control', 'no-cache')
        }
      }
    })
  )

  // SPA fallback: qualquer GET fora de /api devolve o shell do app.
  app.use((request, response, next) => {
    if (request.method !== 'GET' && request.method !== 'HEAD') return next()
    if (request.path === '/api' || request.path.startsWith('/api/')) return next()
    response.setHeader('Cache-Control', 'no-cache')
    response.sendFile(indexFile)
  })
}

export function createApp(options: CreateAppOptions = {}): Express {
  const cfg = options.cfg ?? defaultConfig
  const service = options.service ?? createService({ cfg })
  const webDist = options.webDist ?? cfg.webDist
  const version = options.version ?? cfg.version
  const app = express()

  app.disable('x-powered-by')
  app.set('trust proxy', 1)

  app.use(compression())
  app.use(securityHeaders())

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
    // Deixa o cliente revalidar com ETag; dados ao vivo não podem ser cacheados.
    response.setHeader('Cache-Control', 'no-cache')
    next()
  })

  app.get('/healthz', (_request, response) => {
    response.json({ ok: true, version })
  })

  app.use('/api', createV1Router(service))
  app.use('/api', createLegacyRouter(service))

  serveFrontend(app, webDist)

  app.use((_request, response) => {
    response.status(404).json({ error: 'Não encontrado' })
  })

  app.use((error: unknown, _request: Request, response: Response, _next: NextFunction) => {
    const message = error instanceof Error ? error.message : 'Erro inesperado'
    console.error('[busja]', message)
    response.status(500).json({
      error: 'Erro interno',
      ...(process.env.NODE_ENV === 'production' ? {} : { detail: message })
    })
  })

  return app
}
