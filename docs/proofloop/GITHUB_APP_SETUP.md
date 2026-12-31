# Configuração da GitHub App — ProofLoop

## Secrets e variáveis do Cloudflare Pages

No projeto `tooldev-35l`, em **Settings → Variables and Secrets**, configure para Production (e Preview se for testar em Preview):

| Nome | Tipo | Valor |
|---|---|---|
| `GITHUB_APP_ID` | Secret/variable | ID numérico da GitHub App |
| `GITHUB_APP_SLUG` | Variable | `forgedevsworks` |
| `GITHUB_CLIENT_ID` | Variable | Client ID da GitHub App |
| `GITHUB_CLIENT_SECRET` | Secret | Client Secret da seção Credentials |
| `GITHUB_PRIVATE_KEY` | Secret | Arquivo PEM completo, incluindo BEGIN/END |

A chave privada e o Client Secret devem permanecer como Secrets. Nunca os coloque em variáveis `VITE_*`, no Firebase client ou no código do navegador.

## Configuração obrigatória na GitHub App

Em **Settings → Developer settings → GitHub Apps → forgedevsworks → General**:

1. Na seção **Identifying and authorizing users**, habilite **Request user authorization (OAuth) during installation**.
2. No campo **Callback URL**, informe exatamente:
   `https://tooldev-35l.pages.dev/api/github/callback`
3. Ao habilitar essa opção, o GitHub desativa o campo **Setup URL**. Isso é esperado; não configure Setup URL neste fluxo.
4. Deixe **Redirect on update** desativado, se a opção estiver disponível.
5. **Where can this GitHub App be installed?** deve permitir instalação em qualquer conta, para que outros usuários TemperDevWorks também possam conectar suas contas.

Em **Permissions & events → Repository permissions**:

- **Metadata:** Read-only (obrigatório).
- **Contents:** Read-only (necessário para a futura análise do código).
- Não conceda permissões de escrita.

## Fluxo implementado

1. O usuário autenticado clica em Conectar GitHub no ProofLoop.
2. O backend valida o Firebase ID token e cria um state assinado com validade de 10 minutos.
3. O usuário instala a GitHub App e escolhe os repositórios na tela do próprio GitHub.
4. Com **Request user authorization (OAuth) during installation** habilitado, o GitHub solicita a autorização do usuário e redireciona para o Callback URL com um código OAuth e o state.
5. O backend troca o código por um user access token temporário e consulta `GET /user/installations` para confirmar que a instalação pertence à conta GitHub que autorizou o app.
6. O backend confirma a instalação da própria App, emite uma credencial de conexão assinada e vinculada ao UID do usuário TemperDevWorks. O token OAuth temporário é descartado.
7. O backend gera tokens de instalação de curta duração e lista somente os repositórios e branches autorizados.

## Endpoints

- `POST /api/github/connect`
- `GET /api/github/callback`
- `GET /api/github/repositories`
- `GET /api/github/branches?repository=owner/name`

O frontend do Google AI Studio usa a API hospedada no Cloudflare Pages. O retorno do GitHub volta à URL do frontend que iniciou a conexão, inclusive quando o TemperDevWorks está aberto no preview do Google AI Studio.

## Limites atuais

A conexão, a verificação de propriedade da instalação, a listagem de repositórios e a listagem de branches estão implementadas. A execução isolada Docker/Playwright e a persistência de relatórios ainda precisam ser implantadas separadamente. Nenhum webhook ou push dispara análise automática.
