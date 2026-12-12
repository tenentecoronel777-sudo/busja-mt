export interface Release {
  version: string
  date: string
  title: string
  items: string[]
}

export const CHANGELOG: Release[] = [
  {
    version: '1.3.1',
    date: '12/12/2026',
    title: 'Mais ônibus identificados e mapa com vida',
    items: [
      'Todo veículo agora é casado com o trajeto: linha, sentido, próxima parada e posição no itinerário.',
      'Previsão de chegada calculada também pela geometria, quando o feed oficial não cobre a parada.',
      'Ônibus desenhado com rodas, janelas e faróis, com rastro de movimento e pulso no selecionado.',
      'Toque no ônibus para ver velocidade, atraso, idade do sinal e próxima parada.',
      'Favoritos de linhas e paradas, links compartilháveis e “Perto de mim” melhorado.',
      'Itinerário com extensão em km e duração média por sentido.'
    ]
  },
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
