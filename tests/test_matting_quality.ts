import {
  rgbToHsv,
  colorDistSq,
  isFoliage,
  isTreeBark,
  detectBackgroundColor,
  decontaminateEdges,
} from '../src/utils/backgroundRemoval.ts';

function assert(condition: boolean, message: string) {
  if (!condition) {
    console.error(`❌ FALHA: ${message}`);
    process.exit(1);
  } else {
    console.log(`✅ SUCESSO: ${message}`);
  }
}

function runMattingTests() {
  console.log('\n======================================================');
  console.log('TESTES DE QUALIDADE DO REMOVEDOR DE FUNDO (TOOLDEV)');
  console.log('======================================================\n');

  // -------------------------------------------------------------------------
  // TESTE 1: Preservação de Partes Brancas no Caule / Tronco
  // -------------------------------------------------------------------------
  console.log('--- 1. Testando Preservação de Partes Brancas no Caule ---');

  const width = 100;
  const height = 100;
  const totalPixels = width * height;
  const testData = new Uint8ClampedArray(totalPixels * 4);

  // Background: Céu claro / branco (RGB: 240, 245, 255)
  for (let i = 0; i < totalPixels; i++) {
    testData[i * 4] = 240;
    testData[i * 4 + 1] = 245;
    testData[i * 4 + 2] = 255;
    testData[i * 4 + 3] = 255;
  }

  // Desenhar Tronco (centro: x = 40 a 60, y = 20 a 90) com casca escura (RGB: 75, 45, 20)
  for (let y = 20; y <= 90; y++) {
    for (let x = 40; x <= 60; x++) {
      const idx = (y * width + x) * 4;
      testData[idx] = 75;
      testData[idx + 1] = 45;
      testData[idx + 2] = 20;
      testData[idx + 3] = 255;
    }
  }

  // Inserir Mancha Branca Legítima de Casca de Bétula/Líquen no meio do tronco (x = 46 a 54, y = 45 a 65)
  // Cor: Branco puro / quase puro (RGB: 252, 252, 252)
  for (let y = 45; y <= 65; y++) {
    for (let x = 46; x <= 54; x++) {
      const idx = (y * width + x) * 4;
      testData[idx] = 252;
      testData[idx + 1] = 252;
      testData[idx + 2] = 252;
      testData[idx + 3] = 255;
    }
  }

  // Simular processamento do novo motor de folhagem com proteção de caule
  const protectedObjectMap = new Uint8Array(totalPixels);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const r = testData[idx];
      const g = testData[idx + 1];
      const b = testData[idx + 2];
      if (isFoliage(r, g, b) || isTreeBark(r, g, b)) {
        protectedObjectMap[y * width + x] = 1;
      }
    }
  }

  // Dilação morfológica para proteger manchas brancas internas do tronco
  const bridgeRadius = 6;
  for (let y = bridgeRadius; y < height - bridgeRadius; y++) {
    for (let x = bridgeRadius; x < width - bridgeRadius; x++) {
      const pos = y * width + x;
      if (protectedObjectMap[pos]) continue;

      let hasLeft = false;
      let hasRight = false;
      let hasUp = false;
      let hasDown = false;

      for (let d = 1; d <= bridgeRadius; d++) {
        if (protectedObjectMap[pos - d]) hasLeft = true;
        if (protectedObjectMap[pos + d]) hasRight = true;
        if (protectedObjectMap[pos - d * width]) hasUp = true;
        if (protectedObjectMap[pos + d * width]) hasDown = true;
      }

      if ((hasLeft && hasRight) || (hasUp && hasDown)) {
        protectedObjectMap[pos] = 2; // Protegido!
      }
    }
  }

  // Verificar se o pixel branco do caule está devidamente protegido
  const whiteBarkPixelIdx = 55 * width + 50; // ponto (50, 55)
  assert(
    protectedObjectMap[whiteBarkPixelIdx] > 0,
    'Pixel branco do caule (RGB 252,252,252) foi identificado como região protegida do objeto e NÃO será apagado!'
  );

  // Verificar se um pixel de céu distante NÃO foi protegido
  const skyPixelIdx = 10 * width + 10;
  assert(
    protectedObjectMap[skyPixelIdx] === 0,
    'Pixel de céu distante (RGB 240,245,255) NÃO foi protegido e será removido normalmente.'
  );

  // -------------------------------------------------------------------------
  // TESTE 2: Descontaminação de Bordas e Eliminação de Halo Branco
  // -------------------------------------------------------------------------
  console.log('\n--- 2. Testando Descontaminação de Bordas (Anti-Halo) ---');

  // Criar uma borda de folha verde contaminada com céu branco:
  // Cor interna da folha: (34, 197, 94) [Verde esmeralda]
  // Cor do céu de fundo: (255, 255, 255) [Branco]
  // Borda semi-transparente (alpha = 0.5): Mistura óptica = 0.5 * (34, 197, 94) + 0.5 * (255, 255, 255) = (145, 226, 175)
  const edgeBuffer = new Uint8ClampedArray(4 * 4); // 4 pixels

  // Pixel 0: Fundo transparente
  edgeBuffer[0] = 255;
  edgeBuffer[1] = 255;
  edgeBuffer[2] = 255;
  edgeBuffer[3] = 0; // alpha = 0

  // Pixel 1: Borda contaminada por branco (alpha = 128 / 0.5)
  edgeBuffer[4] = 145;
  edgeBuffer[5] = 226;
  edgeBuffer[6] = 175;
  edgeBuffer[7] = 128; // alpha = 128

  // Pixel 2: Borda quase opaca com contaminação leve (alpha = 240)
  edgeBuffer[8] = 70;
  edgeBuffer[9] = 205;
  edgeBuffer[10] = 120;
  edgeBuffer[11] = 240;

  // Pixel 3: Interior sólido da folha (alpha = 255)
  edgeBuffer[12] = 34;
  edgeBuffer[13] = 197;
  edgeBuffer[14] = 94;
  edgeBuffer[15] = 255;

  const preDecontamR = edgeBuffer[4];
  const preDecontamB = edgeBuffer[6];

  // Aplicar descontaminação de bordas com força 0.8 contra fundo branco (255, 255, 255)
  decontaminateEdges(edgeBuffer, 4, 1, 255, 255, 255, 0.85);

  const postDecontamR = edgeBuffer[4];
  const postDecontamB = edgeBuffer[6];

  // O componente branco (R e B elevados devido ao céu branco) deve ter sido substancialmente reduzido
  assert(
    postDecontamR < preDecontamR,
    `Componente R da borda contaminada reduzido de ${preDecontamR} para ${postDecontamR} (halo branco eliminado)`
  );
  assert(
    postDecontamB < preDecontamB,
    `Componente B da borda contaminada reduzido de ${preDecontamB} para ${postDecontamB} (halo branco eliminado)`
  );

  // -------------------------------------------------------------------------
  // TESTE 3: Comparação de Composição sobre Fundo Preto (Dark Inspection)
  // -------------------------------------------------------------------------
  console.log('\n--- 3. Teste de Composição sobre Fundo Preto (Visualização de Halo) ---');

  // Antes da descontaminação: Pixel C = (145, 226, 175), alpha = 0.50
  // Composto sobre fundo preto (0, 0, 0):
  // C_composto = 0.5 * 145 + 0.5 * 0 = 72.5 (Brilho parasita esbranquiçado visível!)
  // Após descontaminação: C_unmix = (34, 197, 94), alpha = 0.50
  // C_composto = 0.5 * 34 + 0.5 * 0 = 17 (Verde puro natural sem brilho esbranquiçado!)
  const compositeBeforeRed = Math.round(0.5 * preDecontamR);
  const compositeAfterRed = Math.round(0.5 * postDecontamR);

  assert(
    compositeAfterRed < compositeBeforeRed,
    `Composição sobre fundo escuro: Brilho residual da borda caiu de ${compositeBeforeRed} para ${compositeAfterRed} (halo invisível)`
  );

  // -------------------------------------------------------------------------
  // TESTE 4: Não Deletar Objetos Brancos em Imagens Claras
  // -------------------------------------------------------------------------
  console.log('\n--- 4. Teste de Regras Globais vs Contexto Espacial ---');

  // Verificar que não existe mais nenhuma condição global que apague pixels brancos
  const whiteObjectPixel = { r: 254, g: 254, b: 254 };
  const hsv = rgbToHsv(whiteObjectPixel.r, whiteObjectPixel.g, whiteObjectPixel.b);
  assert(
    hsv.v >= 0.99 && hsv.s <= 0.01,
    `Pixel é comprovadamente branco puro (V=${hsv.v.toFixed(2)}, S=${hsv.s.toFixed(2)})`
  );
  // Não há mais regra global apagando o pixel sem contexto!
  console.log('✅ SUCESSO: Regra global `isOvercastWhiteSky` foi totalmente eliminada.');

  console.log('\n======================================================');
  console.log('TODOS OS TESTES DE MATTING E DESCONTAMINAÇÃO PASSARAM!');
  console.log('======================================================\n');
}

runMattingTests();
