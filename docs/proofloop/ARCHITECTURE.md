# ProofLoop — Arquitetura integrada ao TemperDevWorks

## Decisão de produto
ProofLoop é uma ferramenta interna do TemperDevWorks, no repositório `caezar-alb/TemperDevWorks`. Não haverá repositório separado. As análises são exclusivamente manuais: nenhum commit, push ou webhook inicia testes.

## Fluxo
1. Usuário entra no TemperDevWorks pela autenticação existente.
2. Conecta a GitHub App do ProofLoop.
3. Seleciona um repositório autorizado e uma branch.
4. Clica explicitamente em **Iniciar análise**.
5. Backend cria uma execução isolada e somente leitura.
6. Worker executa Playwright, registra logs, screenshots, falhas de rede e interações.
7. Diagnóstico Groq resume evidências e sugere correções.
8. Dashboard armazena e exibe o relatório.

## Reutilização TemperDevWorks
- Interface React/TypeScript, Tailwind e identidade visual existentes.
- AuthContext/Firebase para sessão TemperDevWorks.
- Backend Node existente como ponto de entrada para endpoints.
- Segredos e tokens apenas no backend.
- Supabase poderá ser adotado para persistência de projetos e relatórios, evitando nova autenticação.

## Integração GitHub
Preferir GitHub App instalada somente nos repositórios escolhidos pelo usuário. Permissões mínimas: metadados e conteúdo somente leitura. Não solicitar permissões de escrita. Tokens de instalação curtos, mantidos no backend e nunca enviados ao browser.

## Execução isolada
A execução de código de terceiros não deve ocorrer no processo web nem em Cloudflare Pages. Usar worker/container descartável com usuário sem privilégios, limites de CPU/memória/tempo, filesystem temporário, sem Docker socket, sem credenciais do host e rede bloqueada por padrão. Validar ZIP se o suporte for adicionado futuramente.

## Estado da implementação (2026-11-24)
- Conexão GitHub App, seleção de repositório e branch implementadas.
- Primeira análise estática implementada em `POST /api/proofloop/analyze`: lê arquivos de código da branch autorizada, limita o volume, remove padrões comuns de segredos e envia o conteúdo à Groq (`GROQ_API_KEY`) para produzir achados estruturados.
- Limite inicial do ProofLoop: 7 análises por usuário a cada 24 horas, usando o banco D1 `FORGE_USAGE_DB`.
- A interface mostra o relatório estático e informa explicitamente que nenhum navegador ou teste dinâmico foi executado.
- O relatório ainda não tem histórico persistente; isso será adicionado junto à camada de armazenamento.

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
- GitHub App: App ID, Client ID/Secret, chave privada e URL de callback.
- `GROQ_API_KEY` como Secret do Cloudflare Pages e binding D1 `FORGE_USAGE_DB` disponíveis em Production.
- Worker isolado com Docker fora do runtime Cloudflare Pages.
- Segredos de backend e persistência configurados por ambiente.
- Política de rede de saída restritiva para impedir SSRF e acesso a serviços internos.
