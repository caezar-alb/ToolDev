# Configuração da GitHub App — ProofLoop

## Secrets do Cloudflare Pages

No projeto `tooldev-35l`, em **Settings → Variables and Secrets**, configure para Production (e Preview se for testar em Preview):

| Nome | Valor |
|---|---|
| `GITHUB_APP_ID` | ID numérico da GitHub App |
| `GITHUB_APP_SLUG` | `forgedevsworks` |
| `GITHUB_CLIENT_SECRET` | Client Secret da seção Credentials |
| `GITHUB_PRIVATE_KEY` | Arquivo PEM completo, incluindo BEGIN/END |

A chave privada deve permanecer como Secret. Nunca a coloque em variáveis `VITE_*`, no Firebase client ou no código do navegador.

## Configuração na GitHub App

Em **Settings → Developer settings → GitHub Apps → forgedevsworks → General**:

- **Setup URL:** `https://tooldev-35l.pages.dev/api/github/callback`
- Se existir a opção de redirecionar após atualização, mantenha-a desativada para o MVP.
- **Where can this GitHub App be installed?** deve permitir instalação em qualquer conta, para que outros usuários ForgeDev também possam conectar suas contas.

Em **Permissions & events → Repository permissions**:

- **Metadata:** Read-only (obrigatório).
- **Contents:** Read-only (necessário para a futura análise do código).
- Não conceda permissões de escrita.

## Fluxo implementado

1. O usuário autenticado clica em Conectar GitHub no ProofLoop.
2. O backend valida o Firebase ID token e cria um state assinado com validade de 10 minutos.
3. O usuário instala a GitHub App e escolhe os repositórios na tela do próprio GitHub.
4. O GitHub retorna para o Setup URL com `installation_id` e `state`.
5. O backend valida o state e confirma que a instalação pertence à GitHub App.
6. O backend devolve uma credencial de conexão assinada, vinculada ao UID do usuário ForgeDev. O frontend a guarda localmente; ela não contém a chave privada nem o token de instalação.
7. O backend gera tokens de instalação de curta duração e lista somente os repositórios e branches autorizados.

## Endpoints

- `POST /api/github/connect`
- `GET /api/github/callback`
- `GET /api/github/repositories`
- `GET /api/github/branches?repository=owner/name`

O frontend do Google AI Studio usa a API hospedada no Cloudflare Pages. O retorno do GitHub volta à URL do frontend que iniciou a conexão, inclusive quando o ForgeDev está aberto no preview do Google AI Studio.

## Limites atuais

A conexão, listagem de repositórios e listagem de branches foram implementadas. O botão **Iniciar análise** ainda não executa testes: o worker isolado Docker/Playwright e a persistência de relatórios precisam ser implantados separadamente. Nenhum webhook ou push dispara análise automática.
