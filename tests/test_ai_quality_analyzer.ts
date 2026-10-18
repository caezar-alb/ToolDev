import { analyzeImageQuality } from '../src/utils/aiQualityAnalyzer.ts';

function assert(cond: boolean, msg: string) {
  if (!cond) {
    console.error(`❌ FALHA: ${msg}`);
    process.exit(1);
  } else {
    console.log(`✅ SUCESSO: ${msg}`);
  }
}

// Mock Canvas for Node test environment
function createMockCanvas(width: number, height: number, fillBg: [number, number, number, number], fillObj?: {
  x: number; y: number; w: number; h: number; color: [number, number, number, number];
}) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    data[i * 4] = fillBg[0];
    data[i * 4 + 1] = fillBg[1];
    data[i * 4 + 2] = fillBg[2];
    data[i * 4 + 3] = fillBg[3];
  }

  if (fillObj) {
    for (let y = fillObj.y; y < fillObj.y + fillObj.h; y++) {
      for (let x = fillObj.x; x < fillObj.x + fillObj.w; x++) {
        const idx = (y * width + x) * 4;
        data[idx] = fillObj.color[0];
        data[idx + 1] = fillObj.color[1];
        data[idx + 2] = fillObj.color[2];
        data[idx + 3] = fillObj.color[3];
      }
    }
  }

  return {
    width,
    height,
    getContext: (type: string) => {
      if (type !== '2d') return null;
      return {
        getImageData: () => ({ data, width, height }),
      };
    },
  } as unknown as HTMLCanvasElement;
}

console.log('\n======================================================');
console.log('TESTES DO ANALISADOR IA DE QUALIDADE DE RECORTE');
console.log('======================================================\n');

// 1. Test clean background and solid object
const srcCanvas = createMockCanvas(100, 100, [255, 255, 255, 255], {
  x: 25, y: 25, w: 50, h: 50, color: [40, 40, 40, 255]
});
// Target canvas: background transparent (alpha = 0), object solid (alpha = 255)
const tgtCanvas = createMockCanvas(100, 100, [255, 255, 255, 0], {
  x: 25, y: 25, w: 50, h: 50, color: [40, 40, 40, 255]
});

const analysis = analyzeImageQuality(srcCanvas, tgtCanvas, {
  tolerance: 30,
  feather: 3.0,
  despillStrength: 85,
});

console.log('Resultado da Análise:', {
  overallScore: analysis.overallScore,
  detectedObject: analysis.detectedObject.label,
  haloResidual: analysis.metrics.haloResidual,
  backgroundCleanness: analysis.metrics.backgroundCleanness,
});

assert(analysis.overallScore >= 85, `Score geral alto para recorte limpo (${analysis.overallScore}%)`);
assert(analysis.metrics.haloResidual <= 5, `Halo residual baixo/nulo (${analysis.metrics.haloResidual}%)`);
assert(analysis.metrics.backgroundCleanness === 100, `Limpeza de fundo perfeita (${analysis.metrics.backgroundCleanness}%)`);
assert(analysis.detectedObject.areaPercent > 0, `Objeto detectado com área proporcional (${analysis.detectedObject.areaPercent}%)`);

console.log('\n🎉 TODOS OS TESTES DO ANALISADOR DE IA PASSARAM COM SUCESSO!\n');
