/** Tipos compartilhados da API do BusJá. */

export interface Line {
  id: string
  numero: string
  nome: string
  searchKey: string
  veiculosAtivos?: number
}

export interface Stop {
  id: string
  nome: string
  endereco: string | null
  lat: number | null
  lng: number | null
  cidade: string | null
  searchKey: string
  distancia?: number
}

export interface Trajeto {
  id: string
  lineId: string | null
  sentido: string
  km: number | null
  min: number | null
  len: number
  stopIds: string[]
  distances: Array<number | null>
  headsign: string | null
  agency: string | null
  cidade: string | null
  poly: string | null
  horarios: unknown
}

export interface Network {
  builtAt: string | null
  lines: Line[]
  stops: Stop[]
  trajetos: Trajeto[]
  stopById: Map<string, Stop>
  lineById: Map<string, Line>
  trajetoById: Map<string, Trajeto>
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
  sinalGPS: number
  ignicao: number
  estadoViagem: string | null
  transmitidoEm: number | null
  linhaId: string | null
  linhaNumero: string
  linhaNome: string | null
  trajetoId: string | null
  sentido: string | null
  percentual: number | null
  destino: string | null
  origem: string | null
  previsaoChegada: string | null
  previsoes: Record<string, number>
  proximoPonto: string | null
  foraCerca: boolean
  geradoEm: number
  /** Atraso em minutos segundo o GPS; nulo quando não confiável. */
  atrasoMin: number | null
  /** Idade do último sinal do veículo, em segundos. */
  idadeSinal: number | null
  /** Nome da próxima parada do itinerário. */
  proximaParada: string | null
  /** A linha foi inferida pela geometria, não veio no GPS. */
  rotaEstimada: boolean
}

export interface LiveFeed {
  vehicles: Vehicle[]
  generatedAt: number
}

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
  origem: 'telemetria' | 'estimativa' | 'estimativa antiga'
  confiavel: boolean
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

export interface Status {
  online: boolean
  stale: boolean
  geradoEm: string | null
  veiculos: number
  veiculosIdentificados: number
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
