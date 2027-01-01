# Removedor de fundo: processamento local

O removedor do TemperDevWorks executa a inferência no navegador do visitante. O conteúdo da imagem não é enviado a uma API, ao Cloudflare, ao servidor Node ou ao serviço Python.

## Tecnologias

- **Transformers.js 3.8.1** com o pipeline `background-removal`.
- **ISNet General Use INT8 (weight-only QDQ)** em ONNX Runtime Web/WASM. Os pesos quantizados ocupam cerca de 42 MiB; as ativações continuam em FP32.
- Revisão fixa do modelo `xrds/isnet-general-onnx-int8`: `71eff2372ec9c8edbc6ca637ded591423d23b65a`.

## Fluxo

1. O usuário seleciona ou arrasta uma imagem PNG, JPG ou WebP de até 40 MB.
2. O navegador decodifica a imagem e usa Canvas para reduzi-la proporcionalmente, sem ultrapassar 1024 px no maior lado.
3. O modelo quantizado gera a máscara alpha localmente. O Transformers.js redimensiona a entrada para 1024 × 1024 conforme o pré-processador do modelo.
4. O Canvas amplia a máscara e aplica seu canal alpha à imagem original, preservando as dimensões e os pixels originais do resultado.
5. No modo de edição, o original aparece sob a prévia com baixa opacidade como guia. Os pincéis de apagar e restaurar têm tamanho ajustável e mostram o traço colorido apenas durante o movimento; ao soltar o ponteiro, a máscara é aplicada à prévia.
6. O pipeline ONNX é liberado após cada execução; os arquivos do modelo podem ser reutilizados pelo cache do navegador.

O primeiro uso exige conexão para baixar o modelo (cerca de 42 MiB). O navegador pode reutilizar os arquivos pelo cache nas execuções seguintes. A quantização reduz o tamanho dos pesos, mas não garante um limite fixo de RAM: o consumo depende do navegador, do dispositivo e das dimensões da imagem original.

## Limites e compatibilidade

- A interface e o pacote aceitam PNG, JPG e WebP de até 40 MB.
- A inferência usa ONNX Runtime Web com WASM para manter compatibilidade entre navegadores.
- O modelo recebe no máximo 1024 px por lado; detalhes menores que a resolução de inferência podem sofrer perda na máscara.
- A imagem final mantém a resolução original, mas a máscara interpolada não recupera detalhes que o modelo não identificou.
- O modo WASM pode ser significativamente mais lento, especialmente em dispositivos móveis ou computadores modestos.

## Operação

Não configure `REMBG_SERVICE_URL`, `REMBG_SERVICE_TOKEN`, serviço Docker/Python, endpoint Cloudflare ou binding D1 para o removedor. A inferência é feita no cliente. O servidor Node e as Pages Functions continuam existindo para as outras ferramentas que realmente precisam de backend.

## Licença

O modelo ISNet quantizado é publicado sob MIT; o Transformers.js usa Apache-2.0. Consulte `THIRD_PARTY_NOTICES.md` e os arquivos de licença em `licenses/`.
