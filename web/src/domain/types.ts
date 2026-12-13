/** Contratos de dados devolvidos por /api/v1 (mesmos campos do servidor). */

export interface Line {
  id: string
  numero: string
  nome: string
  searchKey?: string
  veiculosAtivos?: number
}

export interface Stop {
  id: string
  nome: string
  endereco: string | null
  lat: number | null
  lng: number | null
  cidade: string | null
  distancia?: number
}

export interface Vehicle {
  id: string
  prefixo: string
  placa: string | null
  empresa: string | null
  lat: number
  lng: number
  angulo: number
  velocidade: number
  online: boolean
  sentido: string | null
  linhaId: string | null
  linhaNumero: string
  linhaNome: string | null
  trajetoId: string | null
  destino: string | null
  percentual: number | null
  geradoEm: number
  atrasoMin?: number | null
  idadeSinal?: number | null
  proximaParada?: string | null
  rotaEstimada?: boolean
}

export interface RouteDirection {
  id: string
  sentido: string
  headsign: string | null
  agency: string | null
  cidade: string | null
  km: number | null
  min: number | null
  path: Array<[number, number]>
  stops: Array<{ id: string; nome: string; lat: number; lng: number }>
}

export interface RouteResult {
  line: Line
  directions: RouteDirection[]
}

export type ArrivalOrigin = 'telemetria' | 'estimativa' | 'estimativa antiga'

export interface Arrival {
  id: string
  prefixo: string
  linhaNumero: string
  linhaNome: string | null
  destino: string | null
  trajetoId: string | null
  sentido: string | null
  empresa: string | null
  etaMs: number
  etaTexto: string
  origem: ArrivalOrigin
  confiavel: boolean
}

export interface Status {
  online: boolean
  stale: boolean
  geradoEm: string | null
  veiculos: number
  veiculosIdentificados?: number
  linhas: number
  pontos: number
  trajetos: number
  fonte: string
  cidade: string
  versao: string
  ultimoErro: string | null
}

export interface BoardGroup {
  linhaNumero: string
  linhaNome: string | null
  destino: string | null
  chegadas: Arrival[]
}

export interface Board {
  stop: Stop | null
  grupos: BoardGroup[]
  atualizadoEm: number
  tempoReal: boolean
}

export interface DonationInfo {
  enabled: boolean
  type: 'pix'
  pixCopiaECola: string
  pixKey: string | null
  name: string | null
  city: string | null
  currency: string
  country: string
  crcValid: boolean
  pixValid: boolean
  message: string
  disclaimer: string
}

export interface VersionInfo {
  name: string
  version: string
  city: string
  source: string
  official: boolean
}

export interface StopsQuery {
  q?: string
  lat?: number | null
  lng?: number | null
  radius?: number
}
