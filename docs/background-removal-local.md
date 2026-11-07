# Removedor de fundo: processamento local

O removedor do ToolDev executa a inferência no navegador do visitante. O conteúdo da imagem não é enviado a uma API, ao Cloudflare, ao servidor Node ou ao serviço Python.

## Tecnologias

- **BiRefNet Lite 512 ONNX** para gerar a máscara de primeiro plano.
- **ONNX Runtime Web** para executar a rede neural em JavaScript no navegador.
- **WebGPU + pesos FP16** quando há um adaptador compatível.
- **WebAssembly + pesos FP32** como alternativa para navegadores sem WebGPU ou quando a inicialização da GPU falha.
- **Canvas 2D** para aplicar a máscara alpha e exportar o PNG transparente.

## Fluxo

1. O usuário seleciona uma imagem PNG, JPG ou WebP.
2. O navegador carrega o BiRefNet Lite 512 sob demanda.
3. A entrada é normalizada e redimensionada para 512 × 512 para a inferência.
4. O modelo calcula os logits da máscara; o cliente aplica sigmoid e redimensiona a máscara para a resolução original.
5. O Canvas compõe o PNG com transparência. O arquivo permanece no dispositivo.

O modelo é baixado da revisão imutável indicada em `src/utils/aiBackgroundRemoval.ts`. No primeiro uso, o download é de aproximadamente 94 MB para WebGPU (FP16) ou 183 MB para WASM/CPU (FP32). O navegador pode reutilizar os arquivos pelo cache nas próximas execuções. Os binários WASM do ONNX Runtime são servidos pelo jsDelivr.

## Limites e compatibilidade

- A interface aceita arquivos de até 12 MB.
- O motor recusa imagens decodificadas acima de 20 megapixels para reduzir risco de falta de memória.
- WebGPU é preferido quando disponível; caso contrário, o motor usa WASM. Uma falha durante a inferência WebGPU também aciona a tentativa por WASM.
- O modelo recebe uma imagem 512 × 512. O PNG final mantém a dimensão original, mas detalhes menores que a resolução de entrada podem sofrer perda.
- O modo CPU pode ser significativamente mais lento, especialmente em dispositivos móveis ou computadores modestos.

## Operação

Não configure `REMBG_SERVICE_URL`, `REMBG_SERVICE_TOKEN`, serviço Docker/Python, endpoint Cloudflare ou binding D1 para o removedor. A inferência é feita no cliente. O servidor Node e as Pages Functions continuam existindo para as outras ferramentas que realmente precisam de backend.

## Licença

Consulte `THIRD_PARTY_NOTICES.md` para os avisos MIT do BiRefNet Lite 512 e ONNX Runtime Web.
