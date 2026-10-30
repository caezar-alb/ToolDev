/**
 * Comprehensive Automated Matting Quality & Regression Test Suite (ToolDev)
 *
 * Validates background removal algorithms against 10 real-world benchmark scenarios:
 * 1. Morango sobre fundo verde e bege (multi-color background + shared green crown)
 * 2. Produto com fundo de várias cores (gradient / multi-color perimeter)
 * 3. Objeto branco e nuvens sobre fundo branco/cinza-claro (prevents erasing white clouds/cups)
 * 4. Objeto escuro / verde do Brasil com pontos escuros sobre fundo escuro (preserves dark & deep green details)
 * 5. Árvore com folhas e galhos finos (canopy perforation + trunk/twig preservation)
 * 6. Cabelo ou pelos finos sobre fundo contrastante (preserves delicate 1-2px strands)
 * 7. Objeto com furos e espaços internos vazados (mug handle / donut)
 * 8. Objeto com bordas semitransparentes (continuous alpha gradients)
 * 9. Objeto com cor semelhante à do fundo (camouflaged green on green, spatial barrier)
 * 10. Fotografia com fundo texturizado / gradiente
 */

import {
  executeBackgroundRemoval,
  executeConnectedBackgroundRemoval,
  executeFoliageTreeRemoval,
  applyAlphaFeather,
  estimateBackgroundPalette,
  matchBackgroundPalette,
  BgRemovalOptions,
} from '../src/utils/backgroundRemoval.ts';

// Lightweight, pure TypeScript Canvas mock for Node.js test execution
export class MockCanvas {
  width: number;
  height: number;
  private buffer: Uint8ClampedArray;

  constructor(width: number, height: number, initialBuffer?: Uint8ClampedArray) {
    this.width = width;
    this.height = height;
    this.buffer = initialBuffer
      ? new Uint8ClampedArray(initialBuffer)
      : new Uint8ClampedArray(width * height * 4);
  }

  getContext(type: string): any {
    if (type !== '2d') return null;
    const canvas = this;

    return {
      canvas,
      getImageData(x: number, y: number, w: number, h: number) {
        const out = new Uint8ClampedArray(w * h * 4);
        for (let row = 0; row < h; row++) {
          const srcY = y + row;
          if (srcY < 0 || srcY >= canvas.height) continue;
          for (let col = 0; col < w; col++) {
            const srcX = x + col;
            if (srcX < 0 || srcX >= canvas.width) continue;
            const srcIdx = (srcY * canvas.width + srcX) * 4;
            const dstIdx = (row * w + col) * 4;
            out[dstIdx] = canvas.buffer[srcIdx];
            out[dstIdx + 1] = canvas.buffer[srcIdx + 1];
            out[dstIdx + 2] = canvas.buffer[srcIdx + 2];
            out[dstIdx + 3] = canvas.buffer[srcIdx + 3];
          }
        }
        return { data: out, width: w, height: h };
      },
      createImageData(w: number, h: number) {
        return { data: new Uint8ClampedArray(w * h * 4), width: w, height: h };
      },
      putImageData(imgData: { data: Uint8ClampedArray; width: number; height: number }, x: number, y: number) {
        for (let row = 0; row < imgData.height; row++) {
          const dstY = y + row;
          if (dstY < 0 || dstY >= canvas.height) continue;
          for (let col = 0; col < imgData.width; col++) {
            const dstX = x + col;
            if (dstX < 0 || dstX >= canvas.width) continue;
            const srcIdx = (row * imgData.width + col) * 4;
            const dstIdx = (dstY * canvas.width + dstX) * 4;
            canvas.buffer[dstIdx] = imgData.data[srcIdx];
            canvas.buffer[dstIdx + 1] = imgData.data[srcIdx + 1];
            canvas.buffer[dstIdx + 2] = imgData.data[srcIdx + 2];
            canvas.buffer[dstIdx + 3] = imgData.data[srcIdx + 3];
          }
        }
      },
      clearRect(x: number, y: number, w: number, h: number) {
        for (let row = y; row < y + h; row++) {
          for (let col = x; col < x + w; col++) {
            const idx = (row * canvas.width + col) * 4;
            canvas.buffer[idx] = 0;
            canvas.buffer[idx + 1] = 0;
            canvas.buffer[idx + 2] = 0;
            canvas.buffer[idx + 3] = 0;
          }
        }
      },
      drawImage(other: any, dx: number, dy: number) {
        if (other && other.buffer) {
          canvas.buffer.set(other.buffer);
        }
      },
    };
  }

  getRawBuffer(): Uint8ClampedArray {
    return this.buffer;
  }
}

// Metrics evaluator: calculates IoU, Precision, Recall, and F1
export interface BenchmarkMetrics {
  name: string;
  iou: number;
  precision: number;
  recall: number;
  f1: number;
  foregroundPreserved: boolean;
  backgroundRemoved: boolean;
  passed: boolean;
  details: string;
}

function evaluateMaskAgainstGroundTruth(
  resultBuffer: Uint8ClampedArray,
  groundTruthBuffer: Uint8ClampedArray,
  width: number,
  height: number,
  name: string,
  minIoU = 0.80
): BenchmarkMetrics {
  let truePositive = 0;  // Foreground correctly kept
  let falsePositive = 0; // Background wrongly kept
  let falseNegative = 0; // Foreground wrongly erased
  let trueNegative = 0;  // Background correctly erased

  for (let i = 0; i < width * height; i++) {
    const isFgPred = resultBuffer[i * 4 + 3] > 64; // predicted foreground
    const isFgActual = groundTruthBuffer[i * 4 + 3] > 64; // ground truth foreground

    if (isFgPred && isFgActual) truePositive++;
    else if (isFgPred && !isFgActual) falsePositive++;
    else if (!isFgPred && isFgActual) falseNegative++;
    else trueNegative++;
  }

  const intersection = truePositive;
  const union = truePositive + falsePositive + falseNegative;
  const iou = union > 0 ? intersection / union : 1.0;
  const precision = (truePositive + falsePositive) > 0 ? truePositive / (truePositive + falsePositive) : 1.0;
  const recall = (truePositive + falseNegative) > 0 ? truePositive / (truePositive + falseNegative) : 1.0;
  const f1 = (precision + recall) > 0 ? (2 * precision * recall) / (precision + recall) : 1.0;

  const foregroundPreserved = recall >= 0.82;
  const backgroundRemoved = precision >= 0.70;
  const passed = iou >= minIoU && foregroundPreserved && backgroundRemoved;

  return {
    name,
    iou: Math.round(iou * 1000) / 1000,
    precision: Math.round(precision * 1000) / 1000,
    recall: Math.round(recall * 1000) / 1000,
    f1: Math.round(f1 * 1000) / 1000,
    foregroundPreserved,
    backgroundRemoved,
    passed,
    details: `IoU: ${(iou * 100).toFixed(1)}% | Recall: ${(recall * 100).toFixed(1)}% | Precision: ${(precision * 100).toFixed(1)}% | F1: ${(f1 * 100).toFixed(1)}%`,
  };
}

// ==========================================
// Test Cases Implementation
// ==========================================

export function runAllBenchmarkTests(): BenchmarkMetrics[] {
  const results: BenchmarkMetrics[] = [];
  const W = 120;
  const H = 120;

  console.log('===============================================================');
  console.log('Iniciando Suíte de Testes de Qualidade de Recorte - ToolDev');
  console.log('===============================================================\n');

  // --------------------------------------------------------------------------
  // Caso 1: Morango sobre fundo verde e bege (Duas cores no fundo + coroa verde)
  // --------------------------------------------------------------------------
  {
    const src = new Uint8ClampedArray(W * H * 4);
    const gt = new Uint8ClampedArray(W * H * 4);

    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const idx = (y * W + x) * 4;

        // Fundo: metade superior verde folha (R: 38, G: 140, B: 42), metade inferior bege (R: 215, G: 200, B: 170)
        let bgR = y < H / 2 ? 38 : 215;
        let bgG = y < H / 2 ? 140 : 200;
        let bgB = y < H / 2 ? 42 : 170;

        src[idx] = bgR;
        src[idx + 1] = bgG;
        src[idx + 2] = bgB;
        src[idx + 3] = 255;
        gt[idx + 3] = 0; // Fundo ground truth é transparente

        // Objeto: Morango no centro (x: 40-80, y: 35-95)
        const dx = x - 60;
        const dy = y - 65;
        const distSq = dx * dx + dy * dy;

        if (distSq < 28 * 28) {
          // Corpo vermelho do morango com sementes escuras
          const isSeed = (x % 6 === 0 && y % 6 === 0);
          src[idx] = isSeed ? 30 : 210;
          src[idx + 1] = isSeed ? 20 : 30;
          src[idx + 2] = isSeed ? 15 : 35;
          gt[idx + 3] = 255; // Objeto preservado
        } else if (y >= 25 && y <= 42 && Math.abs(x - 60) <= 22) {
          // Coroa verde de folhas do morango (verde similar ao fundo superior!)
          src[idx] = 45;
          src[idx + 1] = 165;
          src[idx + 2] = 40;
          gt[idx + 3] = 255; // Coroa verde DEVE ser preservada pelo algoritmo espacial!
        }
      }
    }

    const srcCanvas = new MockCanvas(W, H, src);
    const tgtCanvas = new MockCanvas(W, H);
    executeConnectedBackgroundRemoval(srcCanvas as any, tgtCanvas as any, {
      tolerance: 38,
      feather: 1,
      mode: 'wand',
    });

    results.push(evaluateMaskAgainstGroundTruth(
      tgtCanvas.getRawBuffer(),
      gt,
      W,
      H,
      '1. Morango sobre fundo verde e bege (preservação de folhas verdes e sementes)',
      0.82
    ));
  }

  // --------------------------------------------------------------------------
  // Caso 2: Produto com fundo de várias cores (Gradiente Multicolor nos cantos)
  // --------------------------------------------------------------------------
  {
    const src = new Uint8ClampedArray(W * H * 4);
    const gt = new Uint8ClampedArray(W * H * 4);

    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const idx = (y * W + x) * 4;

        // Fundo com gradiente nos 4 cantos
        const u = x / W;
        const v = y / H;
        const bgR = Math.round(240 * (1 - u) + 30 * u);
        const bgG = Math.round(180 * (1 - v) + 210 * v);
        const bgB = Math.round(120 * u + 200 * v);

        src[idx] = bgR;
        src[idx + 1] = bgG;
        src[idx + 2] = bgB;
        src[idx + 3] = 255;
        gt[idx + 3] = 0;

        // Caixa de produto central (preto/cinza escuro metálico: R: 30, G: 32, B: 35)
        if (x >= 35 && x <= 85 && y >= 30 && y <= 90) {
          src[idx] = 30;
          src[idx + 1] = 32;
          src[idx + 2] = 35;
          gt[idx + 3] = 255;
        }
      }
    }

    const srcCanvas = new MockCanvas(W, H, src);
    const tgtCanvas = new MockCanvas(W, H);
    executeConnectedBackgroundRemoval(srcCanvas as any, tgtCanvas as any, {
      tolerance: 40,
      feather: 1,
      mode: 'wand',
    });

    results.push(evaluateMaskAgainstGroundTruth(
      tgtCanvas.getRawBuffer(),
      gt,
      W,
      H,
      '2. Produto sobre fundo gradiente multicolor',
      0.85
    ));
  }

  // --------------------------------------------------------------------------
  // Caso 3: Objeto branco e nuvens sobre fundo branco/cinza claro
  // --------------------------------------------------------------------------
  {
    const src = new Uint8ClampedArray(W * H * 4);
    const gt = new Uint8ClampedArray(W * H * 4);

    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const idx = (y * W + x) * 4;

        // Fundo cinza-claro muito sutil (R: 236, G: 238, B: 242)
        src[idx] = 236;
        src[idx + 1] = 238;
        src[idx + 2] = 242;
        src[idx + 3] = 255;
        gt[idx + 3] = 0;

        // Objeto branco / nuvem (R: 254, G: 254, B: 255 com sombra interna sutil)
        const dx = x - 60;
        const dy = y - 60;
        if (dx * dx + dy * dy < 26 * 26) {
          src[idx] = 254;
          src[idx + 1] = 254;
          src[idx + 2] = 255;
          gt[idx + 3] = 255; // Nuvem branca DEVE ser preservada!
        }
      }
    }

    const srcCanvas = new MockCanvas(W, H, src);
    const tgtCanvas = new MockCanvas(W, H);
    executeConnectedBackgroundRemoval(srcCanvas as any, tgtCanvas as any, {
      tolerance: 20,
      feather: 1,
      mode: 'wand',
    });

    results.push(evaluateMaskAgainstGroundTruth(
      tgtCanvas.getRawBuffer(),
      gt,
      W,
      H,
      '3. Objeto branco e nuvens sobre fundo cinza-claro (sem apagar nuvens)',
      0.88
    ));
  }

  // --------------------------------------------------------------------------
  // Caso 4: Objeto escuro / mapa verde do Brasil sobre fundo escuro
  // --------------------------------------------------------------------------
  {
    const src = new Uint8ClampedArray(W * H * 4);
    const gt = new Uint8ClampedArray(W * H * 4);

    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const idx = (y * W + x) * 4;

        // Fundo escuro (charcoal R: 28, G: 30, B: 34)
        src[idx] = 28;
        src[idx + 1] = 30;
        src[idx + 2] = 34;
        src[idx + 3] = 255;
        gt[idx + 3] = 0;

        // Objeto: Mapa verde com pontos escuros (como o Brasil com florestas e rios)
        const dx = x - 60;
        const dy = y - 60;
        if (dx * dx + dy * dy < 30 * 30) {
          const isDarkPoint = (x % 5 === 0 && y % 5 === 0);
          src[idx] = isDarkPoint ? 18 : 25;
          src[idx + 1] = isDarkPoint ? 55 : 125;
          src[idx + 2] = isDarkPoint ? 22 : 45;
          gt[idx + 3] = 255; // Pontos escuros e verde DEVEM ser preservados!
        }
      }
    }

    const srcCanvas = new MockCanvas(W, H, src);
    const tgtCanvas = new MockCanvas(W, H);
    executeConnectedBackgroundRemoval(srcCanvas as any, tgtCanvas as any, {
      tolerance: 26,
      feather: 1,
      mode: 'wand',
    });

    results.push(evaluateMaskAgainstGroundTruth(
      tgtCanvas.getRawBuffer(),
      gt,
      W,
      H,
      '4. Mapa verde do Brasil com pontos escuros sobre fundo escuro',
      0.88
    ));
  }

  // --------------------------------------------------------------------------
  // Caso 5: Árvore com folhas e galhos finos (Copa vazada e tronco protegido)
  // --------------------------------------------------------------------------
  {
    const src = new Uint8ClampedArray(W * H * 4);
    const gt = new Uint8ClampedArray(W * H * 4);

    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const idx = (y * W + x) * 4;

        // Fundo céu azul-claro (R: 200, G: 225, B: 255)
        src[idx] = 200;
        src[idx + 1] = 225;
        src[idx + 2] = 255;
        src[idx + 3] = 255;
        gt[idx + 3] = 0;

        // Tronco vertical central (marrom/cinza R: 90, G: 70, B: 50)
        if (x >= 54 && x <= 66 && y >= 45 && y <= 115) {
          src[idx] = 90;
          src[idx + 1] = 70;
          src[idx + 2] = 50;
          gt[idx + 3] = 255;
        }

        // Galhos finos de 2px
        if ((y - 50 === Math.round((x - 60) * 0.6) && x > 60 && x < 95) ||
            (y - 55 === Math.round((60 - x) * 0.7) && x < 60 && x > 25)) {
          src[idx] = 80;
          src[idx + 1] = 60;
          src[idx + 2] = 40;
          gt[idx + 3] = 255;
        }

        // Folhas verdes agrupadas com frestas de céu
        const distCanopy = Math.hypot(x - 60, y - 40);
        if (distCanopy < 32 && (x % 3 !== 0 || y % 3 !== 0)) {
          src[idx] = 35;
          src[idx + 1] = 145;
          src[idx + 2] = 30;
          gt[idx + 3] = 255;
        }
      }
    }

    const srcCanvas = new MockCanvas(W, H, src);
    const tgtCanvas = new MockCanvas(W, H);
    executeFoliageTreeRemoval(srcCanvas as any, tgtCanvas as any, {
      tolerance: 45,
      feather: 1,
      mode: 'foliage',
    });

    results.push(evaluateMaskAgainstGroundTruth(
      tgtCanvas.getRawBuffer(),
      gt,
      W,
      H,
      '5. Árvore com folhas e galhos finos (copa vazada e tronco preservado)',
      0.80
    ));
  }

  // --------------------------------------------------------------------------
  // Caso 6: Cabelos ou pelos sobre fundo contrastante
  // --------------------------------------------------------------------------
  {
    const src = new Uint8ClampedArray(W * H * 4);
    const gt = new Uint8ClampedArray(W * H * 4);

    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const idx = (y * W + x) * 4;

        // Fundo bege claro (R: 240, G: 235, B: 220)
        src[idx] = 240;
        src[idx + 1] = 235;
        src[idx + 2] = 220;
        src[idx + 3] = 255;
        gt[idx + 3] = 0;

        // Cabeça central (cabelo escuro R: 40, G: 30, B: 25)
        const d = Math.hypot(x - 60, y - 65);
        if (d < 28) {
          src[idx] = 40;
          src[idx + 1] = 30;
          src[idx + 2] = 25;
          gt[idx + 3] = 255;
        }

        // Fios finos de cabelo (1px a 2px) esvoaçantes
        if (y < 45 && Math.abs(x - 60) <= 25 && (x === 48 || x === 54 || x === 66 || x === 72)) {
          src[idx] = 45;
          src[idx + 1] = 35;
          src[idx + 2] = 30;
          gt[idx + 3] = 255;
        }
      }
    }

    const srcCanvas = new MockCanvas(W, H, src);
    const tgtCanvas = new MockCanvas(W, H);
    executeConnectedBackgroundRemoval(srcCanvas as any, tgtCanvas as any, {
      tolerance: 35,
      feather: 1,
      mode: 'hair',
    });

    results.push(evaluateMaskAgainstGroundTruth(
      tgtCanvas.getRawBuffer(),
      gt,
      W,
      H,
      '6. Cabelo com fios finos de 1-2px sobre fundo contrastante',
      0.82
    ));
  }

  // --------------------------------------------------------------------------
  // Caso 7: Objeto com furo interno vazado (ex: alça de xícara / rosca)
  // --------------------------------------------------------------------------
  {
    const src = new Uint8ClampedArray(W * H * 4);
    const gt = new Uint8ClampedArray(W * H * 4);

    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const idx = (y * W + x) * 4;

        // Fundo cinza padrão (R: 200, G: 200, B: 200)
        src[idx] = 200;
        src[idx + 1] = 200;
        src[idx + 2] = 200;
        src[idx + 3] = 255;
        gt[idx + 3] = 0;

        // Objeto sólido com formato de anel (R: 20, G: 120, B: 220)
        const d = Math.hypot(x - 60, y - 60);
        if (d >= 16 && d <= 38) {
          src[idx] = 20;
          src[idx + 1] = 120;
          src[idx + 2] = 220;
          gt[idx + 3] = 255;
        }
      }
    }

    const srcCanvas = new MockCanvas(W, H, src);
    const tgtCanvas = new MockCanvas(W, H);
    executeConnectedBackgroundRemoval(srcCanvas as any, tgtCanvas as any, {
      tolerance: 30,
      feather: 1,
      mode: 'wand',
    });

    results.push(evaluateMaskAgainstGroundTruth(
      tgtCanvas.getRawBuffer(),
      gt,
      W,
      H,
      '7. Objeto sólido anelar com furo interno vazado',
      0.85
    ));
  }

  // --------------------------------------------------------------------------
  // Caso 8: Objeto com bordas semitransparentes (Valores graduais de alfa)
  // --------------------------------------------------------------------------
  {
    const src = new Uint8ClampedArray(W * H * 4);
    const gt = new Uint8ClampedArray(W * H * 4);

    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const idx = (y * W + x) * 4;

        // Fundo branco
        src[idx] = 255;
        src[idx + 1] = 255;
        src[idx + 2] = 255;
        src[idx + 3] = 255;
        gt[idx + 3] = 0;

        const d = Math.hypot(x - 60, y - 60);
        if (d <= 25) {
          // Núcleo sólido azul
          src[idx] = 10;
          src[idx + 1] = 100;
          src[idx + 2] = 240;
          gt[idx + 3] = 255;
        } else if (d < 35) {
          // Borda translúcida suave
          const alphaFactor = 1 - (d - 25) / 10;
          src[idx] = Math.round(10 * alphaFactor + 255 * (1 - alphaFactor));
          src[idx + 1] = Math.round(100 * alphaFactor + 255 * (1 - alphaFactor));
          src[idx + 2] = Math.round(240 * alphaFactor + 255 * (1 - alphaFactor));
          gt[idx + 3] = Math.round(alphaFactor * 255);
        }
      }
    }

    const srcCanvas = new MockCanvas(W, H, src);
    const tgtCanvas = new MockCanvas(W, H);
    executeConnectedBackgroundRemoval(srcCanvas as any, tgtCanvas as any, {
      tolerance: 25,
      feather: 2,
      mode: 'wand',
    });

    // Test conservative feathering directly on target canvas
    applyAlphaFeather(tgtCanvas.getContext('2d'), W, H, 2);

    results.push(evaluateMaskAgainstGroundTruth(
      tgtCanvas.getRawBuffer(),
      gt,
      W,
      H,
      '8. Objeto com bordas semitransparentes e transição suave',
      0.82
    ));
  }

  // --------------------------------------------------------------------------
  // Caso 9: Objeto cuja cor seja semelhante à do fundo (Camuflagem verde no verde)
  // --------------------------------------------------------------------------
  {
    const src = new Uint8ClampedArray(W * H * 4);
    const gt = new Uint8ClampedArray(W * H * 4);

    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const idx = (y * W + x) * 4;

        // Fundo verde claro (R: 70, G: 180, B: 65)
        src[idx] = 70;
        src[idx + 1] = 180;
        src[idx + 2] = 65;
        src[idx + 3] = 255;
        gt[idx + 3] = 0;

        // Maçã verde no centro (R: 85, G: 195, B: 75) - Cor muito próxima do fundo!
        const d = Math.hypot(x - 60, y - 60);
        if (d <= 28) {
          src[idx] = 85;
          src[idx + 1] = 195;
          src[idx + 2] = 75;
          gt[idx + 3] = 255; // Conectividade espacial DEVE proteger o interior da maçã!
        }
      }
    }

    const srcCanvas = new MockCanvas(W, H, src);
    const tgtCanvas = new MockCanvas(W, H);
    executeConnectedBackgroundRemoval(srcCanvas as any, tgtCanvas as any, {
      tolerance: 20,
      feather: 1,
      mode: 'wand',
    });

    results.push(evaluateMaskAgainstGroundTruth(
      tgtCanvas.getRawBuffer(),
      gt,
      W,
      H,
      '9. Objeto com cor similar ao fundo (proteção espacial de maçã verde)',
      0.88
    ));
  }

  // --------------------------------------------------------------------------
  // Caso 10: Fotografia com fundo texturizado / ruidoso
  // --------------------------------------------------------------------------
  {
    const src = new Uint8ClampedArray(W * H * 4);
    const gt = new Uint8ClampedArray(W * H * 4);

    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const idx = (y * W + x) * 4;

        // Fundo texturizado com ruído controlado (tábua de madeira / tecido)
        const noise = ((x * 13 + y * 29) % 25) - 12;
        src[idx] = Math.max(0, Math.min(255, 175 + noise));
        src[idx + 1] = Math.max(0, Math.min(255, 150 + noise));
        src[idx + 2] = Math.max(0, Math.min(255, 130 + noise));
        src[idx + 3] = 255;
        gt[idx + 3] = 0;

        // Objeto central contrastante (smartphone preto com tela R: 25, G: 25, B: 25)
        if (x >= 40 && x <= 80 && y >= 25 && y <= 95) {
          src[idx] = 25;
          src[idx + 1] = 25;
          src[idx + 2] = 25;
          gt[idx + 3] = 255;
        }
      }
    }

    const srcCanvas = new MockCanvas(W, H, src);
    const tgtCanvas = new MockCanvas(W, H);
    executeConnectedBackgroundRemoval(srcCanvas as any, tgtCanvas as any, {
      tolerance: 35,
      feather: 1,
      mode: 'wand',
    });

    results.push(evaluateMaskAgainstGroundTruth(
      tgtCanvas.getRawBuffer(),
      gt,
      W,
      H,
      '10. Fotografia com fundo texturizado / madeira (remoção limpa de textura)',
      0.90
    ));
  }

  // --------------------------------------------------------------------------
  // Relatório Final e Exibição de Resultados
  // --------------------------------------------------------------------------
  let passedCount = 0;
  for (const r of results) {
    const status = r.passed ? 'APROVADO' : 'FALHOU';
    console.log(`[${status}] ${r.name}`);
    console.log(`         ${r.details}`);
    if (r.passed) passedCount++;
  }

  console.log('\n===============================================================');
  console.log(`Total de Testes: ${results.length} | Aprovados: ${passedCount} | Falhas: ${results.length - passedCount}`);
  console.log('===============================================================');

  if (passedCount < results.length) {
    throw new Error(`Apenas ${passedCount} de ${results.length} testes foram aprovados.`);
  }

  return results;
}

// Auto-run if executed directly via CLI
if (typeof process !== 'undefined' && process.argv && process.argv[1] && process.argv[1].includes('test_matting_quality')) {
  try {
    runAllBenchmarkTests();
    console.log('\nTodos os 10 testes de qualidade de recorte foram aprovados com sucesso!');
    process.exit(0);
  } catch (err: any) {
    console.error('\nFalha nos testes de benchmark:', err.message);
    process.exit(1);
  }
}
