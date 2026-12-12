import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))

export const config = {
  port: Number(process.env.PORT || 4173),
  host: process.env.HOST || '0.0.0.0',
  version: process.env.APP_VERSION || '1.3.1',
  upstreamUrl: process.env.UPSTREAM_URL || 'https://mapamtu.hopto.org/api',
  networkTtlMs: 30 * 60 * 1000,
  shapeTtlMs: 30 * 60 * 1000,
  liveTtlMs: 10 * 1000,
  stopsTtlMs: 10 * 60 * 1000,
  arrivalsTtlMs: 15 * 1000,
  staleRetryMs: 5 * 1000,
  requestTimeoutMs: 12 * 1000,
  maxStops: 80,
  maxVehicles: 500,
  webDist: path.resolve(here, '../../web/dist'),
  center: { lat: -15.601, lng: -56.0974 },
  city: 'Cuiabá / Várzea Grande - MT',
  source: 'MTU/Cittati (GTFS + GPS) via mapamtu.hopto.org'
}
