# TemperDevWorks — Relatório consolidado de segurança (SAST)

**Data:** 2026-11-05  
**Repositório:** `cezar0810/ToolDev`  
**Branch:** `main`  
**Método:** revisão estática manual dos arquivos-fonte e regras de segurança disponíveis.

## Resumo executivo

Foram confirmados **2 problemas** na revisão:

- **1 alto — exposição de quadros Kanban compartilhados (controle de acesso / IDOR / quebra de confidencialidade).**
- **1 médio — SSRF no proxy de imagens do servidor Vite de desenvolvimento.**

Também foi identificado **1 risco de robustez/negação de serviço**: as APIs fazem parse de JSON antes de impor um limite efetivo ao tamanho total do corpo. Não foi possível confirmar exploração em produção, mas é recomendável corrigir.

Não foi encontrada evidência estática suficiente para afirmar SQL injection, RCE no backend, XXE, SSTI ou bypass de autenticação nas rotas de IA. Isso não equivale a provar ausência dessas classes.

---

## F-01 — Leitura de quadros Kanban compartilhados sem convite
**Severidade:** ALTA  
**Categoria:** IDOR / Broken Access Control / exposição de dados  
**Arquivo:** `firestore.rules`  
**Trecho:** regra `match /kanbanBoards/{boardId}`, condição `allow get` (aprox. linhas 149–154).

### Evidência

A leitura é permitida quando qualquer usuário autenticado encontra um quadro cujo campo `share.active` seja `true`:

```javascript
allow get: if isSignedIn() && (
  resource.data.ownerUid == request.auth.uid
  || request.auth.uid in resource.data.memberUids
  || (resource.data.share is map && resource.data.share.active == true)
);
```

A condição não exige o token do convite, não verifica se o usuário é membro e não limita a leitura aos campos públicos. Um quadro inteiro é retornado, incluindo tarefas, descrições e dados dos membros.

### Impacto

Qualquer conta TemperDevWorks autenticada que conheça ou consiga enumerar um ID de quadro compartilhado pode tentar ler o documento enquanto o link estiver ativo, mesmo sem receber o convite. O token é necessário para entrar como membro, mas não para ler o documento pela regra acima. Isso quebra a confidencialidade esperada dos quadros.

### Correção recomendada

- Remover a condição `share.active` da regra `allow get` de `kanbanBoards`.
- Permitir leitura somente ao proprietário e aos UIDs presentes em `memberUids`.
- Para pré-visualização pública por convite, criar uma função backend que valide o token e devolva apenas os campos estritamente necessários, ou separar metadados públicos de conteúdo privado em documentos distintos.
- Manter a entrada no quadro pela transação de convite e validar token ativo, boardId, ownerUid e role no servidor/regras.
- Criar testes de regras: usuário autenticado aleatório não lê quadro com convite ativo; membro lê; proprietário lê; convite válido permite apenas a operação de ingresso prevista.

**Prioridade:** corrigir antes de manter compartilhamento de quadros habilitado em produção.

---

## F-02 — SSRF no proxy de imagens do Vite
**Severidade:** MÉDIA (pode aumentar se o servidor de desenvolvimento estiver exposto a redes não confiáveis)  
**Categoria:** SSRF  
**Arquivo:** `vite.config.ts`  
**Trecho:** middleware `/api/proxy-image`.

### Evidência

O middleware recebe `url` da query string e passa o valor diretamente para `fetch(targetUrl)`, sem allowlist de host/protocolo, sem bloquear endereços privados/loopback/link-local e sem validar o destino após resolução/redirecionamento. Em seguida, retorna o corpo da resposta e configura `Access-Control-Allow-Origin: *`.

O script `dev` usa `vite --host=0.0.0.0`, aumentando a possibilidade de outros dispositivos da rede alcançarem o middleware durante desenvolvimento.

### Impacto

Se um atacante conseguir acessar o servidor Vite de desenvolvimento, poderá induzi-lo a fazer requisições para serviços internos, endpoints locais ou metadados de infraestrutura e ler a resposta pelo proxy. O middleware é de desenvolvimento e não foi localizado como rota de produção Cloudflare; portanto, a evidência não demonstra SSRF no deployment público atual.

### Correção recomendada

- Preferencialmente remover o proxy ou substituí-lo por uma lista estrita de domínios públicos necessários.
- Aceitar somente HTTPS e hosts explicitamente permitidos.
- Bloquear IPs privados, loopback, link-local, multicast e endereços reservados IPv4/IPv6; validar o destino após DNS e redirecionamentos.
- Desabilitar redirecionamentos ou revalidar cada destino.
- Definir timeout e limite de bytes da resposta; aceitar apenas tipos de imagem esperados.
- Não expor o servidor de desenvolvimento em interfaces públicas. Manter autenticação se o proxy precisar existir.

---

## F-03 — Limite de tamanho do corpo aplicado depois do parse JSON
**Severidade:** MÉDIA / risco de disponibilidade  
**Categoria:** DoS por consumo de memória/CPU e processamento excessivo  
**Arquivos:** `functions/api/ai.ts` e `functions/api/ui-builder.ts`.

### Evidência

- `ai.ts` executa `await request.json()` antes de validar o tamanho de `error` e `context`. Não há limite explícito do tamanho total do corpo antes do parse.
- `ui-builder.ts` consulta `Content-Length`, mas a checagem é ignorada quando o header não está presente ou não é confiável; depois executa `request.json()`. A validação do base64 ocorre somente após a desserialização.

### Impacto

Requisições autenticadas podem forçar alocação e parse de corpos muito maiores que o conteúdo útil aceito, consumindo memória/CPU da função. As cotas D1 limitam chamadas à Groq, mas não protegem completamente a etapa anterior de leitura e parse do corpo.

### Correção recomendada

- Impor limite de bytes lendo o stream do request com contador e interrompendo assim que exceder o máximo; não confiar apenas em `Content-Length`.
- Aplicar limites específicos e coerentes: corpo total, imagem em bytes decodificados, prompt e código.
- Rejeitar base64 cujo tamanho decodificado exceda o limite real de arquivo.
- Adicionar limites de concorrência/rate limiting por IP e UID, com respostas 413/429 e logs sem conteúdo sensível.

---

## Verificações por categoria

| Categoria | Resultado da revisão |
|---|---|
| IDOR / autorização | **F-01 confirmado** nas regras de leitura do Kanban |
| SQL injection | Não observada nas queries D1 revisadas; uso de placeholders `?` |
| SSRF | **F-02 confirmado** no proxy Vite de desenvolvimento |
| XSS | Nenhum sink de DOM inseguro foi confirmado na aplicação revisada. O preview do UI Builder usa iframe com `sandbox="allow-scripts"` sem `allow-same-origin`, uma mitigação importante. |
| RCE backend | Não observada execução de comandos de sistema no backend revisado |
| XXE | Não observado parser XML ou fluxo XML relevante |
| Upload de arquivos | Uploads examinados são majoritariamente processados no browser; o UI Builder aceita PNG/JPEG/WebP por data URL. F-03 cobre o limite de corpo. Não foi confirmada gravação/execução de arquivo no servidor. |
| Path traversal | Não observado acesso backend a caminhos controlados pelo usuário nos handlers examinados |
| SSTI | Não observado motor de templates de servidor com templates controlados pelo usuário |
| JWT / sessão | Rotas de IA validam o Firebase ID token por Identity Toolkit antes de consumir cota e chamar Groq. Não foi confirmado bypass; recomenda-se timeout e tratamento explícito de falha na validação. |
| Missing auth | Não observado bypass direto nas rotas de IA; Firestore Kanban possui a falha F-01 |
| Business logic | Não foi confirmado bypass da cota D1: a atualização usa operação SQL condicional. Revisar testes de concorrência e consistência entre a cota antiga do Firestore e a cota D1. |
| GraphQL injection | Não há endpoint GraphQL identificado no repositório. |

## Controles positivos observados

- Firestore usa regra padrão de negação para caminhos não declarados.
- Perfis e tarefas pessoais são vinculados ao UID autenticado.
- Operações de IA exigem validação de token Firebase no servidor.
- Cotas de IA são consumidas no backend em D1, e não apenas no cliente.
- Queries D1 revisadas usam parâmetros vinculados.
- O preview do código gerado usa iframe sandbox sem `allow-same-origin`.
- A chave Groq é obtida de variável de ambiente Cloudflare; não apareceu no código versionado examinado.
- O código gerado é tratado como conteúdo de preview isolado, não executado no contexto DOM principal.

## Limitações e próximos passos

- Não foi executado teste dinâmico com Firebase Emulator nem teste de penetração autorizado contra produção.
- Não foi possível consultar alertas Dependabot/SCA nem executar `bun audit` neste ambiente. A análise de dependências está **pendente**, não aprovada.
- Não foi possível validar a configuração real de Cloudflare (secrets, D1 bindings, regras de deployment, headers HTTP, WAF/rate limits) ou Firebase Console (provedores, quotas, App Check).
- Recomenda-se corrigir F-01 primeiro, corrigir F-02/remover o proxy de desenvolvimento e aplicar limites de stream nas APIs; depois executar testes de regras e SCA.

**Conclusão:** não considerar o projeto aprovado para produção até corrigir F-01 e revalidar as regras do Firestore. Este relatório é uma revisão estática e precisa de validação técnica humana antes de qualquer deploy.


## Remediação aplicada — 2026-11-05

As seguintes alterações foram aplicadas diretamente na branch `main` após a revisão:

- **F-01 (leitura de quadros):** a regra `allow get` em `kanbanBoards` agora permite leitura apenas ao proprietário e aos membros já cadastrados. O acesso público ao documento completo por `share.active` foi removido. **Impacto funcional conhecido:** o fluxo atual de entrada por convite ainda tenta ler o documento completo antes de adicionar o novo membro; portanto, novos convites podem falhar até que seja implementado um endpoint confiável (Cloudflare Function com credencial administrativa protegida) ou uma estrutura separada de metadados públicos. Essa limitação é intencional para não manter a exposição de tarefas e dados de membros. Convites existentes para membros já adicionados continuam sujeitos às permissões normais.
- **F-02 (proxy SSRF de desenvolvimento):** o middleware `/api/proxy-image` foi removido do `vite.config.ts`; não existe mais proxy arbitrário de URL nesse servidor Vite.
- **F-03 (corpo HTTP):** as rotas `/api/ai` e `/api/ui-builder` agora leem o corpo em streaming e interrompem a leitura ao exceder 32 KB e 12 MiB, respectivamente. O limite não depende apenas do cabeçalho `Content-Length`.
- **Exposição de dados no console:** `handleFirestoreError` em `src/lib/firebase.ts` deixou de registrar UID, e-mail, estado de verificação, tenant e provedores de autenticação. O console registra somente operação, caminho e código do erro.

### Firebase Web API key e DevTools

A chave `apiKey` em `firebase-applet-config.json` é uma chave de identificação do projeto Firebase para clientes Web e, por desenho, fica visível no bundle e nas requisições do navegador. Ela não é uma senha de conta nem substitui as regras de segurança. Deve ser restringida no Google Cloud Console às origens/domínios oficiais do ToolDev e às APIs estritamente necessárias (Firebase Authentication / Identity Toolkit e APIs Firebase utilizadas). Não foi possível aplicar essa restrição pelo repositório; é uma configuração no console do projeto.

O Firebase Web SDK mantém tokens de sessão no navegador para autenticar as chamadas do próprio usuário. O proprietário da sessão pode inspecionar seus próprios dados e tokens no DevTools/armazenamento local; isso não significa que a sessão de outro usuário esteja exposta. Remover essa visibilidade exige migrar a autenticação para uma arquitetura de sessão server-side com cookies `HttpOnly`, `Secure` e `SameSite`, não apenas ocultar variáveis no frontend. Nunca registrar, retornar ou compartilhar ID tokens/refresh tokens, senhas ou chaves privadas.

### Validação pendente

As alterações foram commitadas, mas ainda precisam passar pelo workflow de qualidade/build e por testes no Firebase/Cloudflare. A entrada por convite precisa ser redesenhada antes de considerar F-01 totalmente encerrada sem regressão funcional. A revisão continua sendo estática; não foi realizado pentest dinâmico nem auditoria das restrições configuradas no Google Cloud Console.
