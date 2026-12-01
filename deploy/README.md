# Publicar o BusJá (sem custo)

## Publicar agora com o endereço `busja-mt`

Dê duplo clique em `publicar.bat` na pasta `bus-ja` (ou rode `node server.js` e, em outra janela, `npx --yes localtunnel --port 4173 --subdomain busja-mt`).

- Endereço: **https://busja-mt.loca.lt**
- Alternativa sem tela de confirmação: **https://furthermore-argument-wow-basically.trycloudflare.com** (gerada por `cloudflared tunnel --url http://127.0.0.1:4173`)
- **Importante:** túneis gratuitos funcionam enquanto este PC estiver ligado. O PC não precisa de nenhuma janela aberta: as tarefas agendadas cuidam disso.
- O localtunnel pode mostrar uma tela de confirmação na primeira visita (“Continue”); o Cloudflare não mostra.

### Automação já instalada (sem conta e sem custo)

Foram criadas duas tarefas no Agendador de Tarefas do Windows, no seu usuário:

| Tarefa | Quando executa | Função |
|---|---|---|
| `BusJa Publicar - Logon` | Ao entrar no Windows | Sobe o servidor e o túnel |
| `BusJa Publicar - Watchdog` | A cada 10 minutos | Verifica e reinicia se algo cair |

- Arquivo: `auto-publicar.ps1` · log: `publicar-log.txt`
- Reinstalar: duplo clique em `instalar-publicacao.bat`
- Desativar tudo: duplo clique em `parar-publicacao.bat`
- Manual imediato: duplo clique em `publicar.bat`

## Hospedagem gratuita permanente

O BusJá é um servidor Node puro, sem banco e sem chaves. Roda em qualquer plataforma com plano gratuito.

## Render (mais simples)

1. Crie um repositório no GitHub e envie a pasta `bus-ja/` (pelo site do GitHub, sem precisar de `git` instalado).
2. No Render → **New → Web Service** → conecte o repositório.
3. Configure:
   - **Runtime:** Node
   - **Build Command:** `npm install` (não instala nada; é inofensivo)
   - **Start Command:** `npm start`
   - **Instance Type:** Free
4. Variáveis de ambiente (opcionais):
   - `PORT` — definida automaticamente pelo Render
   - `HOST` = `0.0.0.0` (obrigatório em nuvem; localmente o padrão é `127.0.0.1`)
5. O `Procfile` já inclui `web: node server.js`.
6. Health check: use `/api/status` (responde JSON com `online`, `veiculos`, `geradoEm`).

> Planos gratuitos colocam o serviço para dormir após inatividade; a primeira requisição pode demorar alguns segundos.

## Railway / Fly.io

Mesmo fluxo: Start Command `npm start`, `HOST=0.0.0.0`, `PORT` definido pela plataforma.

## Importante

- O frontend usa o **mesmo domínio** do servidor (`/api/...`), então não precisa configurar CORS.
- Os dados vêm de endpoints públicos; não há secrets para configurar.
- Se quiser domínio próprio, use o DNS da plataforma (gratuito).

## Rodando localmente com HOST/PORT

```powershell
$env:HOST='0.0.0.0'
$env:PORT=4173
node server.js
```
