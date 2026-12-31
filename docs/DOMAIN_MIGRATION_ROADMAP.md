# Roadmap de migração para temperdevworks.com

## Escopo desta etapa

Atualizar os endereços públicos de SEO e preparar a descoberta das páginas públicas pelo Google. Esta etapa não altera as configurações externas do Firebase, Cloudflare ou GitHub.

## Alterações já aplicadas nesta branch

- [x] Atualizar o canonical inicial em `index.html`.
- [x] Adicionar `og:url` para a página inicial.
- [x] Atualizar a origem usada por canonical, Open Graph e JSON-LD em `src/utils/seoRoutes.ts`.
- [x] Criar `public/sitemap.xml` com URLs canônicas públicas.
- [x] Criar `public/robots.txt` apontando para o sitemap.

## Decisões de inclusão no sitemap

Foram incluídas as rotas canônicas do dashboard, Gerador de UI, Salão do Júri, Gerador de QR Code, Conversor de Imagens, Removedor de Fundo, Ajuda de API de IA, Privacidade e Utilitários Dev.

Aliases foram excluídos para evitar duplicidade. A rota do Kanban foi deixada de fora nesta primeira versão porque seu conteúdo operacional depende de autenticação e não há uma landing pública independente confirmada. Rotas de API, parâmetros de convite e estados de autenticação também não entram no sitemap.

## Referências antigas preservadas intencionalmente

- `tooldev-35l.pages.dev` continua como origem de backend/Pages API no proxy de desenvolvimento e em variáveis relacionadas. Não é automaticamente um erro de migração do domínio público.
- O callback OAuth do GitHub permanece pendente, conforme combinado, para uma etapa posterior com alteração coordenada no código e no cadastro da GitHub App.
- A URL do webhook do GitHub permanece sem alteração nesta etapa; precisa ser avaliada separadamente junto com o cadastro do webhook.
- `firebaseapp.com` e demais domínios de infraestrutura Firebase permanecem como identificadores de serviço.

## Próximas etapas externas

1. Configurar o domínio customizado no Cloudflare Pages e confirmar que o deploy atende o domínio raiz e HTTPS.
2. Adicionar `temperdevworks.com` aos domínios autorizados do Firebase Authentication.
3. Revisar provedores OAuth e URLs de retorno no Firebase, sem trocar o `authDomain` do projeto sem necessidade técnica.
4. Em etapa separada, atualizar callback OAuth do GitHub no código e no painel da GitHub App. Essa etapa foi explicitamente adiada.
5. Verificar se o webhook do GitHub deve migrar para o domínio customizado e atualizar código/configuração em conjunto, se aplicável.
6. Publicar a branch após revisão e testes de build, testes automatizados e smoke tests das APIs.
7. Conferir no navegador:
   - `https://temperdevworks.com/`
   - `https://temperdevworks.com/robots.txt`
   - `https://temperdevworks.com/sitemap.xml`
   - canonicals das rotas listadas.
8. Enviar `https://temperdevworks.com/sitemap.xml` no Google Search Console e acompanhar o processamento.

## Validação da estrutura de rotas

As páginas canônicas são publicadas como arquivos HTML (`/rota.html`) para que o Cloudflare Pages as sirva nas URLs sem barra final já adotadas pelos canonicals e pelo sitemap. Os aliases e as variantes com barra final são tratados pelo arquivo `_redirects`. A validação HTTP das URLs publicadas e o reprocessamento do sitemap no Google Search Console devem ser confirmados após cada publicação relevante.
