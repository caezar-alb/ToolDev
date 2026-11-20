# ProofLoop — Arquitetura integrada ao ForgeDev

## Decisão de produto
ProofLoop é uma ferramenta interna do ForgeDev, no repositório `caezar-alb/ToolDev`. Não haverá repositório separado. As análises são exclusivamente manuais: nenhum commit, push ou webhook inicia testes.

## Fluxo
1. Usuário entra no ForgeDev pela autenticação existente.
2. Conecta a GitHub App do ProofLoop.
3. Seleciona um repositório autorizado e uma branch.
4. Clica explicitamente em **Iniciar análise**.
5. Backend cria uma execução isolada e somente leitura.
6. Worker executa Playwright, registra logs, screenshots, falhas de rede e interações.
7. Diagnóstico Groq resume evidências e sugere correções.
8. Dashboard armazena e exibe o relatório.

## Reutilização ForgeDev
- Interface React/TypeScript, Tailwind e identidade visual existentes.
- AuthContext/Firebase para sessão ForgeDev.
- Backend Node existente como ponto de entrada para endpoints.
- Segredos e tokens apenas no backend.
- Supabase poderá ser adotado para persistência de projetos e relatórios, evitando nova autenticação.

## Integração GitHub
Preferir GitHub App instalada somente nos repositórios escolhidos pelo usuário. Permissões mínimas: metadados e conteúdo somente leitura. Não solicitar permissões de escrita. Tokens de instalação curtos, mantidos no backend e nunca enviados ao browser.

## Execução isolada
A execução de código de terceiros não deve ocorrer no processo web nem em Cloudflare Pages. Usar worker/container descartável com usuário sem privilégios, limites de CPU/memória/tempo, filesystem temporário, sem Docker socket, sem credenciais do host e rede bloqueada por padrão. Validar ZIP se o suporte for adicionado futuramente.

## Escopo MVP
- GitHub App e listagem de repositórios/branches.
- Seleção manual do projeto.
- Detecção inicial de React/Vite.
- Execução isolada Docker.
- Testes Playwright: navegação, links, botões, formulários, console, rede e screenshots desktop/mobile.
- Relatório com categoria, severidade, URL, passos, evidência, causa provável e instrução de correção.
- Histórico de execuções.

## Fora do MVP
Upload ZIP, execução automática por commits, correção direta/commit automático, suporte universal a frameworks, pentest avançado e CI/CD.

## Dependências de implantação ainda necessárias
- GitHub App: App ID, Client ID/Secret, chave privada, webhook secret e URL de callback.
- Worker isolado com Docker fora do runtime Cloudflare Pages.
- Segredos de backend e persistência configurados por ambiente.
- Política de rede de saída restritiva para impedir SSRF e acesso a serviços internos.
