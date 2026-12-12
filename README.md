# BusJá 1.3 — ônibus em tempo real (Cuiabá / Várzea Grande)

Site gratuito e sem anúncios: mapa ao vivo, busca de linhas e paradas, itinerário no mapa e previsão de chegada com dados da frota de Cuiabá e Várzea Grande.

- **Site:** https://busja-mt.onrender.com
- **Versão:** 1.3.0
- **Fonte dos dados:** GTFS e GPS da frota MTU/Cittati, servidos por `mapamtu.hopto.org`

## Novidades da 1.3

- **Nova fonte de dados**: saiu a telemetria do `pontoos.com.br`; entrou o GTFS oficial (Cittati) e o GPS ao vivo da frota MTU.
- **Mais informação por veículo**: linha, sentido, `tripId`, atraso, próximo ponto, rumo e velocidade.
- **Horários programados**: o GTFS permite previsão por tabela quando não há GPS.
- **Celular fraco**: carregamento dividido em partes, mapa sob demanda, marcadores em canvas, modo leve automático e polling adaptativo.
- **Mapa mais leve**: tiles CARTO, sem retina em modo leve, sem animações e com menos marcadores.

## Funcionalidades

- **Mapa ao vivo** (Leaflet) com ônibus atualizados a cada 10 s (20 s em modo leve).
- **Layout responsivo mobile-first**: gaveta arrastável no celular e painel lateral no PC.
- **Busca de linhas e paradas**, com detalhes, itinerário e sentidos (ida/volta) em duas cores.
- **Previsão de chegada** por parada, usando GPS quando disponível e a tabela do GTFS como alternativa, sem inventar dados.
- **Status honesto**: online/atrasado/offline e aviso “dados de X minutos atrás” quando a fonte falha, mantendo a última posição conhecida.
- **Tema claro e escuro**, mapa minimalista com tiles CARTO.
- **PWA instalável** (manifest, service worker, ícones) com shell offline.
- **Sobre** com versão, fonte dos dados, aviso de projeto não oficial e créditos.
- **Doação voluntária por Pix** com QR Code local e payload validado.
- **API v1** em `/api/v1`, mantendo os endpoints antigos por compatibilidade.

## Stack

- Front-end: React 19 + Vite + TypeScript + Tailwind CSS, React Query e Leaflet.
- Back-end: Node.js + Express 5 + TypeScript.
- Testes: Vitest (front e back). Monorepo com npm workspaces.

## Estrutura

```
server/src/
  app.ts          rotas da API v1, compatibilidade e segurança
  service.ts      linhas, trajetos, veículos, paradas, chegadas e status
  upstream.ts     cliente da fonte MTU/Cittati, normalização e cache
  cache.ts        cache com stale-if-error
  eta.ts          formatação e estimativa de chegada
  donation.ts     payload Pix com CRC-16
  config.ts       constantes, URLs e versão
  types.ts        tipos compartilhados
web/src/
  App.tsx         estado central, queries e composição do layout
  components/     mapa, painel, gaveta, busca, detalhes, Sobre e Pix
  hooks/          geolocalização, tema e detecção de celular fraco
  lib/            cliente da API, formatação e tipos
  styles.css      tokens, Tailwind, mapa e marcadores
server/tests/     testes do back-end
web/src/          testes do front-end junto aos módulos
render.yaml       blueprint de deploy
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

Endpoints novos:

```
GET /healthz
GET /api/v1/version
GET /api/v1/status
GET /api/v1/lines?q=
GET /api/v1/lines/:id
GET /api/v1/lines/:id/route
GET /api/v1/vehicles
GET /api/v1/stops?q=&lat=&lng=&radius=
GET /api/v1/stops/:id/arrivals
GET /api/v1/alerts
GET /api/v1/donation
```

Endpoints legados mantidos: `/api/status`, `/api/linhas`, `/api/pontos`, `/api/veiculos`, `/api/trajetos`, `/api/chegadas`, `/api/alertas`, `/api/doacao`.

## Deploy

O deploy é feito no Render a partir da branch `main`:

- Build: `npm ci && npm run build`
- Start: `npm start`
- Health check: `/healthz`

`PORT` é fornecida pelo Render. Não há variáveis de ambiente obrigatórias.

## Fonte dos dados e avisos

Os dados vêm do GTFS e do GPS da frota de transporte coletivo de Cuiabá e Várzea Grande, publicados pelo sistema MTU/Cittati e acessados por meio do serviço aberto `mapamtu.hopto.org`. Todo o processamento, os cálculos de chegada, a interface e o mapa são deste projeto. Os tiles do mapa são do OpenStreetMap/CARTO.

Projeto **não oficial**, sem vínculo com prefeituras ou empresas de transporte. As previsões são estimativas e podem variar. Não use o site para decisões de segurança.
