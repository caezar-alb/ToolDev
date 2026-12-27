# Removedor de fundo: processamento local

O removedor do ToolDev executa a inferência no navegador do visitante. O conteúdo da imagem não é enviado a uma API, ao Cloudflare, ao servidor Node ou ao serviço Python.

## Tecnologias

- **`@bg0/browser` 0.1.1** para seleção do backend, inferência, tratamento da máscara e exportação PNG.
- **BiRefNet Lite 512 ONNX** para prever a máscara de primeiro plano.
- **WebGPU + pesos FP16** quando há suporte; **WebAssembly + pesos FP32** como alternativa.
- Fallback para WASM quando WebGPU falha ao carregar ou retorna uma máscara inválida.

## Fluxo

1. O usuário seleciona uma imagem PNG, JPG ou WebP de até 40 MB.
2. O navegador carrega os pesos fixados do BiRefNet Lite 512 sob demanda e os guarda no cache local.
3. O modelo prevê uma máscara alpha em 512 × 512; o pacote interpola essa máscara para a resolução original.
4. O Canvas compõe e exporta o PNG transparente. A imagem permanece no dispositivo.

O modelo é baixado da revisão imutável `4a3c40c36c94093cc1e724d9ea428b8fa4b57dc7`. O primeiro uso exige conexão para baixar os pesos; o navegador pode reutilizá-los pelo cache nas execuções seguintes.

## Limites e compatibilidade

- A interface e o pacote aceitam PNG, JPG e WebP de até 40 MB.
- WebGPU é preferido quando disponível; caso contrário, o motor usa WASM.
- O modelo recebe uma imagem 512 × 512. O PNG final mantém a dimensão original, mas detalhes menores que a resolução de entrada podem sofrer perda.
- O modo WASM pode ser significativamente mais lento, especialmente em dispositivos móveis ou computadores modestos.

## Operação

Não configure `REMBG_SERVICE_URL`, `REMBG_SERVICE_TOKEN`, serviço Docker/Python, endpoint Cloudflare ou binding D1 para o removedor. A inferência é feita no cliente. O servidor Node e as Pages Functions continuam existindo para as outras ferramentas que realmente precisam de backend.

## Licença

O pacote BG0 usa Apache-2.0. Os pesos BiRefNet Lite 512 são publicados sob MIT. Consulte `THIRD_PARTY_NOTICES.md`; o pacote e os pesos mantêm suas licenças de terceiros.
