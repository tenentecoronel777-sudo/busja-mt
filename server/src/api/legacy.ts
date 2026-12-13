import { Router } from 'express'
import type { BusService } from '../service/bus-service.js'
import { queryList, queryNumber, queryText } from './params.js'

/**
 * Aliases antigos mantidos para não quebrar links compartilhados e o PWA
 * instalado em versões anteriores.
 */
export function createLegacyRouter(service: BusService): Router {
  const router = Router()

  router.get('/status', async (_request, response) => {
    response.json(await service.getStatus())
  })

  router.get('/linhas', async (request, response) => {
    response.json(await service.getLines(queryText(request.query.q)))
  })

  router.get('/veiculos', async (request, response) => {
    response.json(
      await service.getVehicles({
        line: queryText(request.query.linha),
        q: queryText(request.query.q)
      })
    )
  })

  router.get('/trajetos', async (request, response) => {
    const route = await service.getRoute(queryText(request.query.linha))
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

  router.get('/pontos', async (request, response) => {
    response.json(
      await service.getStops({
        q: queryText(request.query.q),
        lat: queryNumber(request.query.lat),
        lng: queryNumber(request.query.lng),
        radius: queryNumber(request.query.raio ?? request.query.radius) ?? 800
      })
    )
  })

  router.get('/chegadas', async (request, response) => {
    const limit = queryNumber(request.query.limite ?? request.query.limit) ?? 6
    response.json(
      await service.getArrivals(queryText(request.query.ponto ?? request.query.stop), limit)
    )
  })

  router.get('/alertas', async (request, response) => {
    const alerts = await service.getAlerts({
      stops: queryList(request.query.pontos),
      lines: queryList(request.query.linhas),
      minutes: queryNumber(request.query.minutos) ?? 5
    })
    response.json(
      alerts.map((alert) => ({
        stopId: alert.ponto,
        stopNome: alert.stopNome,
        linhaNumero: alert.linha,
        destino: alert.destino ?? '',
        prefixo: alert.prefixo,
        etaMs: alert.etaMs,
        etaTexto: alert.etaTexto,
        confiavel: alert.confiavel
      }))
    )
  })

  router.get('/doacao', (_request, response) => {
    response.json(service.getDonation())
  })

  return router
}
