# AI Image Detector — MVP

## O que está implementado

- Ferramenta acessível em /detector-de-imagens-ia.
- Classificação visual executada no navegador com ONNX Runtime Web (WASM).
- Modelo ONNX baixado sob demanda e mantido no cache do navegador.
- Leitura local de metadados EXIF/XMP/JPEG APP, PNG text/eXIf e WebP EXIF/XMP para procurar marcadores de softwares de geração.
- Detecção de texto C2PA/JUMBF nos blocos de metadados. O MVP não valida assinaturas C2PA.
- Relatório TXT para download.
- Limite de 12 MB e formatos JPG, PNG e WebP.
- O arquivo de imagem não é enviado ao ForgeDev nem a um endpoint de inferência.

## Modelo

- Modelo: jacoballessio/ai-image-detect-distilled.
- Export ONNX: onnx-community/ai-image-detect-distilled-ONNX.
- Revisão fixada: 7f067e23521eeb6d6525221af82c613fb746aaff.
- Arquivo: onnx/model_quantized.onnx (aprox. 15,3 MB).
- Licença declarada no model card: MIT.
- Entrada: RGB 224×224, normalização por média/desvio padrão 0,5.
- Saídas: índice 0 = fake/IA; índice 1 = real.
- Inferência local usando o pacote onnxruntime-web já existente no projeto.

Referências:
- Modelo ONNX: https://huggingface.co/onnx-community/ai-image-detect-distilled-ONNX
- Modelo original: https://huggingface.co/jacoballessio/ai-image-detect-distilled

O cartão do modelo original reporta 74% de acurácia na validação e 72% em um conjunto próprio de imagens reais. Esses números são informados pelo autor do modelo, não são uma garantia de desempenho do ForgeDev. O modelo foi treinado com exemplos de Midjourney e Stable Diffusion; sua generalização para geradores atuais é limitada.

## Interpretação e limitações

- As pontuações exibidas são scores do classificador, não probabilidades calibradas.
- O limiar beta é 65/100 para uma indicação de uma das classes; abaixo disso, o resultado é inconclusivo.
- Uma indicação de real não prova que a imagem seja uma fotografia autêntica.
- A ausência de metadados, C2PA ou marcadores de software não prova origem humana.
- Metadados podem ser removidos ou alterados.
- Marcadores C2PA/JUMBF são apenas detectados como texto nesta versão; não há validação criptográfica, cadeia de confiança ou verificação de revogação.
- O detector não reconhece SynthID invisível e não deve afirmar que uma marca d'água não existe.
- Não usar o resultado como evidência única em decisões importantes.

## Próximas melhorias

1. Adicionar @contentauth/c2pa-web para ler e validar manifests C2PA no browser.
2. Comparar o primeiro classificador com modelos mais recentes e datasets independentes.
3. Criar uma avaliação própria para fotografias, ilustrações, imagens editadas e geradores atuais.
4. Calibrar limiares com um conjunto de validação representativo.
5. Opcionalmente adicionar uma segunda rede de análise forense, mantendo o processamento local.
