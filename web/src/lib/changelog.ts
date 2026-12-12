export interface Release {
  version: string
  date: string
  title: string
  items: string[]
}

export const CHANGELOG: Release[] = [
  {
    version: '1.3.0',
    date: '12/12/2026',
    title: 'Nova fonte de dados e mapa mais leve',
    items: [
      'Dados do GTFS e do GPS da frota MTU/Cittati, no lugar da telemetria antiga.',
      'Previsão por parada com horário do GPS ou da tabela programada.',
      'Mapa em canvas, limitado à área visível, com modo leve automático.',
      'Tema claro/escuro, PWA instalável e doação por Pix continuam.',
      'Correções no mapa do celular e no arrasto da gaveta inferior.'
    ]
  },
  {
    version: '1.2.0',
    date: '04/12/2026',
    title: 'BusJá reconstruído',
    items: [
      'Nova interface React com painel lateral no PC e gaveta no celular.',
      'Busca de linhas e paradas, itinerário no mapa e previsão de chegada.',
      'Status honesto de dados atrasados e shell offline.',
      'API v1 em /api/v1 mantendo os endpoints antigos.'
    ]
  },
  {
    version: '1.1.0',
    date: '01/12/2026',
    title: 'Primeira versão pública',
    items: [
      'Mapa ao vivo dos ônibus de Cuiabá e Várzea Grande.',
      'Lista de linhas, pontos próximos e detalhes de cada linha.',
      'Versão instalável no celular.'
    ]
  }
]
