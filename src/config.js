export const CONFIG = {
  port: Number(process.env.PORT || 4173),
  host: process.env.HOST || '127.0.0.1',
  redeUrl: 'https://pontoos.com.br/data/rede.json',
  veiculosUrl: 'https://api.pontoos.com.br/api/veiculos',
  frotaUrl: 'https://api.pontoos.com.br/api/frota',
  networkTtlMs: 30 * 60 * 1000,
  liveTtlMs: 8 * 1000,
  requestTimeoutMs: 12000,
  maxStops: 80,
  maxVehicles: 400,
  center: { lat: -15.601, lng: -56.0974 },
  city: 'Cuiabá / Várzea Grande - MT',
  sourceLabel: 'Telemetria pública da frota (MTU)'
}
