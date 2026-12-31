# GitHub webhook do TemperDevWorks

## Endereço de produção no Cloudflare Pages

O domínio publicado do TemperDevWorks é:

`https://tooldev-35l.pages.dev`

A URL do webhook do GitHub é:

`https://tooldev-35l.pages.dev/api/webhooks/github`

A rota de produção está implementada em `functions/api/webhooks/github.ts`, como Cloudflare Pages Function. Ela não depende do servidor Express nem do preview do Google AI Studio.

- `GET /api/webhooks/github` — informa o estado da rota e se o segredo está configurado.
- `POST /api/webhooks/github` — recebe entregas do GitHub e valida `X-Hub-Signature-256` com HMAC-SHA256.
- O evento `ping` retorna HTTP 200.
- Outros eventos assinados retornam HTTP 202, mas não iniciam análises.

## Configuração no Cloudflare

No projeto Cloudflare Pages, configure a variável/secret de ambiente:

`GITHUB_WEBHOOK_SECRET`

Gere um segredo aleatório forte e cadastre exatamente o mesmo valor no campo **Secret** do Webhook do GitHub. Configure-o para o ambiente Production (e Preview, se quiser testar nos previews). Não coloque esse valor no frontend, no repositório ou em mensagens.

Sem a variável, o POST responde HTTP 503. Com assinatura ausente ou inválida, responde HTTP 401.

## Cadastro no GitHub

- Payload URL: `https://tooldev-35l.pages.dev/api/webhooks/github`
- Content type: `application/json`
- Secret: o mesmo valor configurado em `GITHUB_WEBHOOK_SECRET`
- Para validar a conexão inicial, selecione **Let me select individual events** e marque somente **Ping**. Os demais eventos ainda não são processados.

Depois de salvar e publicar o deploy do Cloudflare Pages, abra a URL acima no navegador. A resposta GET deve informar `status: "ready"`, `runtime: "cloudflare-pages"` e `configured: true`.

## Google AI Studio (preview)

O servidor Express em `server/index.js` mantém uma rota equivalente para o preview do Google AI Studio. O endereço do preview pode mudar ou deixar de funcionar quando a sessão/preview for encerrada. Para o webhook permanente do GitHub, use o domínio publicado do Cloudflare Pages acima.

## Origem das APIs

O servidor de desenvolvimento/preview encaminha as APIs de processamento para `https://tooldev-35l.pages.dev` por meio de `TEMPERDEVWORKS_PAGES_API_ORIGIN` (definida em `.env.example` como referência). No frontend, as chamadas continuam relativas (`/api/...`) para que usem a origem atual do app; não devem ser substituídas por URLs absolutas do Google AI Studio.

## Limite atual

O ProofLoop continua com execução manual. Esta rota recebe e valida webhooks assinados, mas não inicia análises quando chega um push. A integração OAuth/instalação do GitHub App e o processamento específico de eventos são etapas separadas.
