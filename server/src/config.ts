import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))

export const config = {
  port: Number(process.env.PORT || 4173),
  host: process.env.HOST || '0.0.0.0',
  version: process.env.APP_VERSION || '1.2.0',
  redeUrl: process.env.REDE_URL || 'https://pontoos.com.br/data/rede.json',
  veiculosUrl: process.env.VEICULOS_URL || 'https://api.pontoos.com.br/api/veiculos',
  networkTtlMs: 30 * 60 * 1000,
  liveTtlMs: 8 * 1000,
  staleRetryMs: 5 * 1000,
  requestTimeoutMs: 12 * 1000,
  maxStops: 80,
  maxVehicles: 500,
  webDist: path.resolve(here, '../../web/dist'),
  center: { lat: -15.601, lng: -56.0974 },
  city: 'Cuiabá / Várzea Grande - MT',
  source: 'pontoos.com.br (telemetria pública)'
}
