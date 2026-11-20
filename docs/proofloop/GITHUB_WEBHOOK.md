# GitHub webhook do ForgeDev

## Onde alterar no código

- Preview do Google AI Studio: `server/index.js`, rota `/api/webhooks/github`.
- Produção no Cloudflare Pages: será necessário portar a validação para uma Pages Function em `functions/api/webhooks/github.ts` (o Pages não executa este servidor Express). Depois, cadastrar no GitHub a URL do domínio de produção com o mesmo caminho.

## Endpoint

A rota implementada no servidor é:

`GET /api/webhooks/github` — informa a URL pública da instância atual e se o segredo está configurado.

`POST /api/webhooks/github` — recebe entregas do GitHub, valida `X-Hub-Signature-256` com HMAC-SHA256 e responde ao evento `ping`. Outros eventos assinados são reconhecidos e respondidos com HTTP 202, mas ainda não disparam automações nem análises.

## Google AI Studio (preview)

Enquanto o ForgeDev estiver rodando no preview do Google AI Studio, use a URL pública atual desse preview seguida de:

`/api/webhooks/github`

Exemplo ilustrativo (não copie literalmente):

`https://URL-ATUAL-DO-PREVIEW/api/webhooks/github`

Abra a rota GET no próprio preview para conferir a URL que o servidor está anunciando. O endereço do preview pode mudar ou deixar de funcionar quando a sessão/preview for encerrada.

## Segredo

Configure no ambiente de execução do servidor a variável:

`GITHUB_WEBHOOK_SECRET`

Gere um segredo aleatório forte e cadastre exatamente o mesmo valor no campo **Secret** do Webhook do GitHub. Não coloque esse valor no frontend, no repositório ou em mensagens. Sem essa variável, o POST responde HTTP 503; com assinatura ausente ou inválida, responde HTTP 401.

## Cadastro no GitHub

- Payload URL: URL pública atual do preview + `/api/webhooks/github`
- Content type: `application/json`
- Secret: valor de `GITHUB_WEBHOOK_SECRET`
- Para validar a conexão inicial, selecione **Let me select individual events** e marque somente **Ping**. Os demais eventos ainda não são processados.

## Ao lançar o ForgeDev

Antes do lançamento, porte a rota Express para uma Cloudflare Pages Function, pois o deploy estático do Pages não executa `server/index.js`. Depois substitua a origem (domínio/host) do preview pela origem de produção, mantendo o caminho:

`https://SEU-DOMINIO-DE-PRODUCAO/api/webhooks/github`

Atualize também a URL cadastrada nas configurações do GitHub App e configure `GITHUB_WEBHOOK_SECRET` no ambiente de produção. Não reutilize o endereço temporário do Google AI Studio.

## Limite atual

O ProofLoop continua com execução manual. Esta rota já recebe e valida webhooks assinados, mas não inicia análises quando chega um push. A integração OAuth/instalação do GitHub App e o processamento específico de eventos são etapas separadas.
