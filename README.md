# BusJá 2.0 — ônibus de Cuiabá e Várzea Grande em tempo real

Site gratuito e sem anúncios para acompanhar a frota de ônibus de Cuiabá e Várzea Grande (MT) no mapa, em tempo real.

- **Site:** https://busja-mt.onrender.com
- **Versão:** 2.0.0
- **Fonte dos dados:** GTFS e GPS da frota MTU/Cittati, servidos por `mapamtu.hopto.org`

## Funcionalidades

- **Mapa ao vivo** com os ônibus atualizados a cada poucos segundos.
- **Detalhes do ônibus:** linha, sentido, destino, empresa, placa, velocidade, atraso, próximo ponto, idade do sinal e estado (em movimento, parado ou sem sinal).
- **Previsão de chegada por parada**, com indicação honesta de origem: telemetria em tempo real ou estimativa pela tabela do GTFS.
- **Busca de linhas e paradas**, incluindo paradas próximas pela localização.
- **Favoritos** de linhas e paradas, salvos no aparelho.
- **Filtros do mapa** por estado do veículo e camadas, com modo de desempenho automático/leve/completo.
- **Painel de alertas da frota:** sinal atrasado, ônibus parado, atraso alto, velocidade suspeita e veículo sem linha identificada.
- **PWA instalável** com shell offline e última resposta boa da API em cache.
- **Tema claro e escuro**, seguindo o sistema com botão de alternância.
- **Doação voluntária por Pix** com QR Code gerado localmente.

## Stack

- Front-end: React 19 + Vite + TypeScript + Tailwind CSS, React Query e Leaflet.
- Back-end: Node.js + Express 5 + TypeScript.
- Testes: Vitest e Supertest. Monorepo com npm workspaces.

## Estrutura

```
server/src/
  index.ts            inicialização e desligamento graceful
  app.ts              Express, segurança, rate limit e estáticos
  config.ts           portas, URLs, TTLs e constantes
  api/                rotas v1 e aliases legados
  domain/             tipos públicos, ETA, Pix, geo e texto
  upstream/           cliente MTU/Cittati, normalização e cache
  shapes/             casamento geométrico GPS -> trajeto
  service/            regras de linhas, veículos, paradas e chegadas
web/src/
  App.tsx             composição, queries e folhas de detalhe
  main.tsx            React Query, CSS do Leaflet e service worker
  api/                cliente tipado da API e hooks de query
  domain/             tipos, formatação, frota, cores e favoritos
  hooks/              tema, desempenho, geolocalização, rede, instalador
  components/
    layout/           AppLayout, Sidebar, MobileDrawer, MapChrome
    map/              BusMap (Leaflet carregado sob demanda)
    navigation/       ExplorerPanel e abas
    panels/           Linhas, Paradas, Favoritos, Alertas, Filtros, Doação
    sheets/           Linha, Parada, Veículo, Filtros e Menu
    ui/               primitivos visuais compartilhados
```

## Desenvolvimento

Requer Node.js 22+.

```bash
npm install
npm run dev     # API em :4173 e Vite em :5173
npm test        # testes do servidor e do front
npm run verify  # testes + build de produção
npm start       # serve a build em :4173 (após npm run build)
```

A build do Vite é servida pelo próprio Express, então um único serviço atende site e API.

Variáveis opcionais:

- `PORT` e `HOST`: endereço do servidor.
- `UPSTREAM_URL`: base da fonte de dados (padrão `https://mapamtu.hopto.org/api`).
- `APP_VERSION`: versão exibida pela API.

## API

```
GET /healthz
GET /api/v1/version
GET /api/v1/status
GET /api/v1/lines?q=
GET /api/v1/lines/:id
GET /api/v1/lines/:id/route
GET /api/v1/lines/:id/vehicles
GET /api/v1/vehicles?line=
GET /api/v1/stops?q=&lat=&lng=&radius=
GET /api/v1/stops/:id
GET /api/v1/stops/:id/arrivals?limit=
GET /api/v1/stops/:id/board
GET /api/v1/alerts
GET /api/v1/donation
```

Aliases legados: `/api/status`, `/api/linhas`, `/api/pontos`, `/api/veiculos`, `/api/trajetos`, `/api/chegadas`, `/api/alertas`, `/api/doacao`.

## Deploy

O deploy é feito no Render a partir da branch `main`:

- Build: `npm ci && npm run build`
- Start: `npm start`
- Health check: `/healthz`

`PORT` é fornecida pelo Render. Não há variáveis de ambiente obrigatórias.

## Fonte dos dados e avisos

Os dados vêm do GTFS e do GPS da frota de transporte coletivo de Cuiabá e Várzea Grande, publicados pelo sistema MTU/Cittati e acessados por meio do serviço aberto `mapamtu.hopto.org`. Todo o processamento, os cálculos de chegada, a interface e o mapa são deste projeto. Os tiles do mapa são da Esri.

Projeto **não oficial**, sem vínculo com prefeituras ou empresas de transporte. As previsões são estimativas e podem variar. A telemetria não informa se um ônibus está quebrado: o site mostra apenas o que os dados permitem afirmar. Não use o site para decisões de segurança.
