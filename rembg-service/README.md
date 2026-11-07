# Serviço de remoção de fundo do ToolDev

Este serviço executa o projeto [rembg](https://github.com/danielgatis/rembg) em Python e expõe uma API HTTP privada consumida pela Cloudflare Pages Function do ToolDev.

## Arquitetura

1. O navegador envia a imagem ao endpoint same-origin /api/remove-background do ToolDev.
2. A função Cloudflare valida o tipo, tamanho, origem e limite de uso (15 processamentos por dispositivo a cada 24 horas).
3. A função encaminha o arquivo ao serviço Python usando REMBG_SERVICE_TOKEN. O segredo nunca é enviado ao navegador.
4. O rembg processa a imagem com birefnet-general e devolve um PNG RGBA.
5. O serviço não grava a imagem em disco; ela é mantida em memória durante a requisição.

O modelo principal é BiRefNet General. O processamento usa a máscara alpha suave e a descontaminação de borda. A opção de recuperação de detalhes finos ativa o ViTMatte do rembg; é mais lenta e baixa um checkpoint adicional no primeiro uso.

## Executar localmente com Docker

Na raiz do repositório:

~~~bash
docker build -t tooldev-rembg ./rembg-service
docker volume create tooldev-rembg-models
export REMBG_SERVICE_TOKEN="$(openssl rand -hex 32)"
docker run --detach --name tooldev-rembg \
  --publish 8080:8080 \
  --env REMBG_SERVICE_TOKEN="$REMBG_SERVICE_TOKEN" \
  --volume tooldev-rembg-models:/home/rembg/.rembg \
  tooldev-rembg
~~~

Verifique a inicialização:

~~~bash
curl http://localhost:8080/health
~~~

O container pré-carrega o BiRefNet no startup. A primeira inicialização baixa o modelo e pode demorar; mantenha o volume tooldev-rembg-models entre atualizações para não repetir o download. Por padrão, o serviço usa ONNX Runtime em CPU e apenas um worker para evitar carregar várias cópias do modelo.

## Ligar ao ToolDev publicado

Hospede o container em um servidor acessível pela internet com HTTPS. O endereço deve apontar para a raiz do serviço (não inclua /remove-background).

Na configuração do projeto Cloudflare Pages do ToolDev, defina:

| Nome | Tipo | Valor |
| --- | --- | --- |
| REMBG_SERVICE_URL | Variable | URL HTTPS pública do container, por exemplo https://rembg.seudominio.com |
| REMBG_SERVICE_TOKEN | Secret | O mesmo token aleatório criado para o container |
| FORGE_USAGE_DB | D1 binding | Binding D1 existente usado pelos limites das ferramentas |

Configure REMBG_SERVICE_TOKEN como variável de ambiente no host do container também. Gere um segredo forte (pelo menos 32 caracteres) e mantenha o mesmo valor nos dois ambientes. Não adicione o segredo ao Git, ao frontend ou a arquivos .env versionados.

Depois de definir as variáveis e o binding, faça um novo deploy do Cloudflare Pages. O Node bridge do projeto já encaminha uploads binários para a função Cloudflare.

## Executar testes

~~~bash
python -m venv .venv
. .venv/bin/activate
pip install -r rembg-service/requirements-dev.txt
pytest rembg-service/test_main.py -q
~~~

Os testes substituem a inferência por um mock: não baixam os pesos do modelo nem exigem GPU.

## Limites e privacidade

- Formatos aceitos: PNG, JPEG e WebP estáticos.
- Tamanho máximo: 12 MB.
- Resolução máxima: 20 megapixels.
- Limite do produto: 15 processamentos por dispositivo em 24 horas, armazenado no D1 existente.
- O endpoint Python exige token interno. Não o exponha por proxy público nem remova a validação de origem e o limite do endpoint Cloudflare.
- O arquivo recebido é processado em memória. O serviço não cria arquivos de entrada/saída; os pesos ONNX e os checkpoints do ViTMatte são persistidos no volume de modelos.

## Modelo e licenças

O código do rembg é MIT. O modelo principal selecionado é birefnet-general, não o modelo padrão bria-rmbg; a licença dos pesos é independente da licença do rembg. Verifique o aviso de terceiros e a licença do modelo antes de distribuir uma implantação comercial. Não troque silenciosamente para bria-rmbg, pois os termos desse modelo são diferentes.


## Testar somente pela prévia do Google AI Studio

O site não precisa ser publicado no Cloudflare para testar o removedor. A prévia do ToolDev pode chamar diretamente este serviço Python pelo backend Node.js do AI Studio.

1. Hospede **somente o container Python** desta pasta em um serviço HTTPS de teste (por exemplo, um serviço dedicado no Cloud Run). O site continua privado na prévia do AI Studio.
2. Gere um token aleatório com pelo menos 32 caracteres. O mesmo token deve existir no container Python e nos Secrets do AI Studio.
3. Em Google AI Studio > Settings > Secrets, adicione:
   - `REMBG_SERVICE_URL`: URL HTTPS base do container (sem `/remove-background`).
   - `REMBG_SERVICE_TOKEN`: o mesmo token configurado no container.
   - `TOOLDEV_REMBG_MODE`: `direct` (opcional quando a prévia está em desenvolvimento; recomendado para deixar o modo explícito).
4. Reinicie a prévia do app. A rota `GET /api/remove-background` deve indicar `environment: google-ai-studio` e `ready: true`.
5. Teste o upload. Nesse modo, o servidor Node encaminha a imagem diretamente para o FastAPI, sem passar pelo Cloudflare Pages e sem consumir o limite persistente do D1.

O modo direto é selecionado explicitamente por `TOOLDEV_REMBG_MODE=direct`; sem essa variável, ambientes de desenvolvimento usam o serviço direto e o ambiente Node em produção mantém o fluxo Cloudflare. Para forçar o fluxo antigo durante desenvolvimento, use `TOOLDEV_REMBG_MODE=cloudflare`.

**Importante:** o AI Studio executa o backend do app em Node.js; o serviço Python/ONNX continua sendo um processo separado. Não coloque o token em código React, em variáveis `VITE_*` ou no Git. Não é necessário configurar `REMBG_SERVICE_URL` nem `REMBG_SERVICE_TOKEN` no Cloudflare Pages enquanto estiver testando apenas pela prévia.
