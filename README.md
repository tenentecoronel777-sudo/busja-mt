# BusJá — ônibus em tempo real (Cuiabá / Várzea Grande)

Site próprio, leve e **gratuito**: mapa ao vivo, lista de linhas, pontos de parada e estimativa de chegada. Sem iframe, sem anúncios, sem chave de API e sem serviços pagos.

## Como usar

1. Dê duplo clique em `start.bat` (ou rode `node server.js` na pasta).
2. Abra `http://127.0.0.1:4173` no navegador.
3. Para encerrar, pressione `Ctrl+C` na janela do terminal.

Requer Node.js 18+ (instalado: v26.13.1).

## O que o site faz

- **Mapa ao vivo** com os ônibus da frota (posição, linha, velocidade, sentido e empresa).
- **Listas** de linhas com contagem de veículos ativos, pontos de parada e favoritos.
- **Filtros** por cidade (Cuiabá / Várzea Grande) e busca por linha, prefixo, ponto ou bairro.
- **Estimativa de chegada** por ponto, usando a previsão da telemetria com fallback geométrico.
- **Trajetos** desenhados no mapa ao selecionar uma linha (com animação de fluxo).
- **Alertas**: favorite linhas (☆) e pontos; o painel “Alertas” mostra chegadas em até 5 min e pode emitir notificações do navegador.
- **Detecção de problema no ônibus**: sinaliza “Sem sinal”, “Fora do trajeto”, “Parado fora do ponto — possível problema” e transmissão antiga com base na telemetria. Honesto: sinaliza **indícios/suspeitas**, não afirma avaria mecânica. Filtro “Só com problema”, marcador vermelho, contador no status e endpoint `/api/problemas`.
- Atualização automática configurável (5/10/20/30 s), tema claro/escuro, animações suaves e layout responsivo.
- **Doação voluntária por PIX**: card “Apoie o BusJá” com QR local, chave pública, **CRC-16 verificado**, botão copiar, sem pagamento no site, sem dados bancários e sem promessa de retorno. API `/api/doacao`.
- **Não oficial / informativo**: não use para segurança; ETA estimada; dados podem atrasar/cache; suspeita ≠ avaria; `/sobre.html`.
- **Privacidade/LGPD**: sem conta, sem dado pessoal, sem analytics, sem anúncios hoje; `localStorage` só preferências/favoritos/tema/ocultar doação; localização opcional não salva nem vai a terceiros; PIX sem dados bancários.
- **Segurança**: CSP + `X-Content-Type-Options` + `X-Frame-Options` + `Referrer-Policy` + `Permissions-Policy` + HSTS em HTTPS + rate limit `/api/*`; sem segredos no frontend.
- **PWA gratuita**: `manifest.webmanifest`, `sw.js`, ícone SVG, instalável; cache só estáticos; `/api` sempre rede; offline com aviso; real-time exige internet.
- **Compartilhar link** da linha/ponto/site; `?linha=022&ponto=ID`; **cópia de link ≠ Copiar PIX**.
- **Só `022`**: clique na linha; `⊗`/clique de novo/`clearLineFilter` mostra todas.
- **Localização opcional**: 📍; pede permissão; pontos perto; não salva.
- Preparado para hospedagem gratuita em nuvem — veja `deploy/README.md`.

## Arquitetura (ECC: many small files)

```
server.js            servidor HTTP + arquivos estáticos (zero dependências)
src/config.js        constantes e TTLs de cache
src/normalize.js     conversão dos dados brutos para o formato do site
src/eta.js           cálculo/formatação de ETA
src/alerts.js        alertas de linhas/pontos favoritos
src/health.js        avaliação de problema/suspeita no ônibus
src/donation.js      doação PIX voluntária + validação CRC-16
src/polyline.js      decodificação de trajetos
src/static.js        resolução segura de arquivos estáticos
src/service.js       cache, filtros, tolerância a falha do feed
src/http.js          rotas da API
public/              frontend (index.html, styles.css, app.js)
public/vendor/       Leaflet 1.9.4 (open source, embutido localmente)
tests/               testes com node:test (sem dependências)
```

Endpoints: `/api/status`, `/api/linhas`, `/api/pontos`, `/api/veiculos`, `/api/trajetos`, `/api/chegadas`, `/api/alertas`, `/api/problemas`, `/api/doacao`.

## Fonte dos dados

Não existe GTFS-Realtime público para Cuiabá/Várzea Grande. O site consome o **JSON público da telemetria da frota (MTU)** através do coletor aberto, sem credenciais e sem custo. Todo o processamento, cálculo de ETA, interface e mapa são deste projeto. As balizas do mapa são do OpenStreetMap (licença ODbL) — atribuição exibida no rodapé. Se o servidor público de tiles bloquear (HTTP 403), o site troca automaticamente para os tiles da Esri (sem chave) e atualiza a atribuição, em vez de mostrar o mapa vazio.

## Verificação

```bash
npm test      # 44 testes unitários/de integração
npm run verify
```

## Observações

- Se o feed estiver indisponível, o site mantém o último snapshot e marca “dados em cache”.
- O servidor escuta apenas em `127.0.0.1` (seguro, sem exposição externa).
- Para hospedar, use qualquer plataforma gratuita com suporte a Node; não há variáveis de ambiente obrigatórias (`PORT` é opcional).
