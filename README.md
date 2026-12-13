# BusJá

Ônibus ao vivo de Cuiabá e Várzea Grande, no mapa e no celular.

- Mapa ao vivo da frota (WebSocket, atualização a cada 5 s)
- Busca de linhas e paradas, favoritas e horários
- Modo **Acompanhar viagem**: fixe um ônibus, escolha a parada e receba aviso quando estiver perto
- Posição fundida: GPS + trajeto + percentual, com precisão exibida (± metros)
- Feedback sem conta; o admin lê em `/admin/feedback?key=...`
- PIX voluntário com QR gerado no servidor
- PWA offline: rede, horários e tiles do mapa em cache

## Rodar local

```bash
npm install
npm start
```

Abre em `http://localhost:4180` (porta via env `PORT`).

## Publicar (Render)

Build: `npm install` · Start: `npm start` · Health check: `/api/status`

Site: https://busja-mt.onrender.com
