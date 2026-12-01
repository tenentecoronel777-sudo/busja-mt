import { getDonationInfo } from './donation.js'

/** Roteamento da API do BusJá. As funções são puras o suficiente para testes. */

function numberParam(params, name, fallback = null) {
  const raw = params.get(name)
  if (raw === null || raw === '') return fallback
  const value = Number(raw)
  return Number.isFinite(value) ? value : fallback
}

export async function handleApi(pathname, params, service) {
  switch (pathname) {
    case '/api/status': {
      const data = await service.getStatus()
      return { ok: true, data, meta: { geradoEm: data.geradoEm } }
    }
    case '/api/linhas': {
      const data = await service.getLines(params.get('q') || '')
      return { ok: true, data, meta: { total: data.length } }
    }
    case '/api/pontos': {
      const data = await service.getStops({
        query: params.get('q') || '',
        lat: numberParam(params, 'lat'),
        lng: numberParam(params, 'lng'),
        raio: numberParam(params, 'raio', 800)
      })
      return { ok: true, data, meta: { total: data.length } }
    }
    case '/api/veiculos': {
      const data = await service.getVehicles({
        query: params.get('q') || '',
        linha: params.get('linha') || '',
        area: params.get('area') || ''
      })
      return { ok: true, data, meta: { total: data.length } }
    }
    case '/api/doacao': {
      const enabled = !['0', 'false', 'off', 'no'].includes(String(process.env.DONATION_ENABLED || 'true').toLowerCase())
      const data = getDonationInfo(undefined, { enabled })
      return { ok: true, data, meta: { total: data.enabled ? 1 : 0 } }
    }
    case '/api/problemas': {
      const data = await service.getVehicles({})
      const problems = data.filter((v) => v.health?.semSinal || v.health?.quebraSuspeita)
      return { ok: true, data: problems, meta: { total: problems.length } }
    }
    case '/api/alertas': {
      const data = await service.getAlerts({
        pontos: params.get('pontos') || '',
        linhas: params.get('linhas') || '',
        minutos: numberParam(params, 'minutos', 5)
      })
      return { ok: true, data, meta: { total: data.length } }
    }
    case '/api/trajetos': {
      const linha = params.get('linha') || ''
      if (!linha) return { ok: false, error: 'Informe o parâmetro "linha".' }
      const data = await service.getTrajetoPaths(linha)
      return { ok: true, data, meta: { linha, total: data.length } }
    }
    case '/api/chegadas': {
      const stopId = params.get('ponto') || ''
      if (!stopId) return { ok: false, error: 'Informe o parâmetro "ponto".' }
      const limite = numberParam(params, 'limite', 6)
      const data = await service.getArrivals(stopId, limite)
      return { ok: true, data, meta: { ponto: stopId, total: data.length } }
    }
    default:
      return null
  }
}
