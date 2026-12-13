import { Router } from 'express'
import type { BusService } from '../service/bus-service.js'
import { queryList, queryNumber, queryText } from './params.js'

/** Rotas novas da API v1. */
export function createV1Router(service: BusService): Router {
  const router = Router()

  router.get('/v1/version', (_request, response) => {
    response.json(service.getVersion())
  })

  router.get('/v1/status', async (_request, response) => {
    response.json(await service.getStatus())
  })

  router.get('/v1/lines', async (request, response) => {
    response.json(await service.getLines(queryText(request.query.q)))
  })

  router.get('/v1/lines/:id', async (request, response) => {
    const line = await service.findLine(String(request.params.id))
    if (!line) {
      response.status(404).json({ error: 'Linha não encontrada' })
      return
    }
    response.json(line)
  })

  router.get('/v1/lines/:id/route', async (request, response) => {
    const route = await service.getRoute(String(request.params.id))
    if (!route) {
      response.status(404).json({ error: 'Linha não encontrada' })
      return
    }
    response.json(route)
  })

  router.get('/v1/lines/:id/vehicles', async (request, response) => {
    response.json(await service.getLineVehicles(String(request.params.id)))
  })

  router.get('/v1/vehicles', async (request, response) => {
    response.json(
      await service.getVehicles({
        line: queryText(request.query.line ?? request.query.linha),
        q: queryText(request.query.q)
      })
    )
  })

  router.get('/v1/stops', async (request, response) => {
    response.json(
      await service.getStops({
        q: queryText(request.query.q),
        lat: queryNumber(request.query.lat),
        lng: queryNumber(request.query.lng),
        radius: queryNumber(request.query.radius ?? request.query.raio) ?? 800
      })
    )
  })

  router.get('/v1/stops/:id', async (request, response) => {
    const stop = await service.getStop(String(request.params.id))
    if (!stop) {
      response.status(404).json({ error: 'Ponto não encontrado' })
      return
    }
    response.json(stop)
  })

  router.get('/v1/stops/:id/arrivals', async (request, response) => {
    const limit = queryNumber(request.query.limit ?? request.query.limite) ?? 6
    response.json(await service.getArrivals(String(request.params.id), limit))
  })

  router.get('/v1/stops/:id/board', async (request, response) => {
    response.json(await service.getBoard(String(request.params.id)))
  })

  router.get('/v1/alerts', async (request, response) => {
    response.json(
      await service.getAlerts({
        stops: queryList(request.query.stops ?? request.query.pontos),
        lines: queryList(request.query.lines ?? request.query.linhas),
        minutes: queryNumber(request.query.minutes ?? request.query.minutos) ?? 5
      })
    )
  })

  router.get('/v1/donation', (_request, response) => {
    response.json(service.getDonation())
  })

  return router
}
