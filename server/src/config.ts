import path from 'node:path'
import { fileURLToPath } from 'node:url'

const moduleDir = path.dirname(fileURLToPath(import.meta.url))

function envNumber(name: string, fallback: number): number {
  const raw = process.env[name]
  if (!raw) return fallback
  const parsed = Number(raw)
  return Number.isFinite(parsed) ? parsed : fallback
}

export interface AppConfig {
  port: number
  host: string
  version: string
  city: string
  center: { lat: number; lng: number }
  upstreamUrl: string
  source: string
  webDist: string
  requestTimeoutMs: number
  retryMs: number
  ttl: {
    liveMs: number
    arrivalsMs: number
    stopsMs: number
    networkMs: number
    shapesMs: number
  }
  limits: {
    maxStops: number
    maxVehicles: number
  }
}

/** Defaults para a frota de Cuiabá / Várzea Grande. Tudo pode vir do ambiente. */
export const config: AppConfig = {
  port: envNumber('PORT', 4173),
  host: process.env.HOST || '0.0.0.0',
  version: process.env.APP_VERSION || '2.0.0',
  city: 'Cuiabá / Várzea Grande - MT',
  center: { lat: -15.601, lng: -56.0974 },
  upstreamUrl: process.env.UPSTREAM_URL || 'https://mapamtu.hopto.org/api',
  source: 'MTU/Cittati (GTFS + GPS) via mapamtu.hopto.org',
  webDist: path.resolve(moduleDir, '../../web/dist'),
  requestTimeoutMs: 12_000,
  retryMs: 5_000,
  ttl: {
    liveMs: 10_000,
    arrivalsMs: 15_000,
    stopsMs: 10 * 60_000,
    networkMs: 30 * 60_000,
    shapesMs: 30 * 60_000
  },
  limits: {
    maxStops: 80,
    maxVehicles: 500
  }
}
