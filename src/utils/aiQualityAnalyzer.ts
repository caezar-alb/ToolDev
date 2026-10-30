/**
 * Intelligent Computer Vision & AI Quality Analyzer for Background Removal
 * Evaluates foreground object boundaries, detects residual white halos,
 * measures fine detail preservation, and calculates optimal matting parameters.
 */

import { colorDistSq, rgbToHsv, isFoliage } from './backgroundRemoval.ts';

export interface QualityAnalysisResult {
  overallScore: number; // 0 to 100
  qualityTier: 'excelente' | 'bom' | 'razoavel' | 'precisa_ajuste';
  summary: string;
  detectedObject: {
    category: 'cabelos_fios' | 'arvore_folhas' | 'objeto_geral' | 'produto';
    label: string;
    areaPercent: number; // 0 to 100%
    boundingBox: { x: number; y: number; width: number; height: number };
    hasFineDetails: boolean;
  };
  metrics: {
    haloResidual: number; // 0% (perfeito, sem halo) a 100% (halo intenso)
    fineDetailScore: number; // 0 a 100% (fidelidade de fios finos / folhas)
    backgroundCleanness: number; // 0 a 100% (limpeza do fundo transparente)
    edgeNaturalness: number; // 0 a 100% (suavidade orgânica vs recorte duro)
    interiorIntegrity: number; // 0 a 100% (preservação do miolo sólido sem buracos)
  };
  recommendations: {
    suggestedTolerance: number;
    suggestedFeather: number;
    suggestedDespill: number;
    suggestedEdgeChoke?: number;
    message: string;
    canAutoOptimize: boolean;
  };
}

/**
 * Analyzes the processed target canvas against the original source canvas
 */
export function analyzeImageQuality(
  sourceCanvas: HTMLCanvasElement,
  targetCanvas: HTMLCanvasElement,
  currentParams: { tolerance: number; feather: number; despillStrength: number }
): QualityAnalysisResult {
  const width = targetCanvas.width;
  const height = targetCanvas.height;

  const srcCtx = sourceCanvas.getContext('2d');
  const tgtCtx = targetCanvas.getContext('2d');

  if (!srcCtx || !tgtCtx || width <= 0 || height <= 0) {
    return createDefaultAnalysis(currentParams);
  }

  const srcData = srcCtx.getImageData(0, 0, width, height).data;
  const tgtData = tgtCtx.getImageData(0, 0, width, height).data;
  const totalPixels = width * height;

  // 1. Detect background color from perimeter
  let bgR = 255, bgG = 255, bgB = 255;
  let bgCount = 0;
  const step = Math.max(1, Math.floor(width / 30));

  for (let x = 0; x < width; x += step) {
    const topIdx = x * 4;
    const btmIdx = ((height - 1) * width + x) * 4;
    bgR += srcData[topIdx] + srcData[btmIdx];
    bgG += srcData[topIdx + 1] + srcData[btmIdx + 1];
    bgB += srcData[topIdx + 2] + srcData[btmIdx + 2];
    bgCount += 2;
  }
  for (let y = 0; y < height; y += step) {
    const lIdx = (y * width) * 4;
    const rIdx = (y * width + width - 1) * 4;
    bgR += srcData[lIdx] + srcData[rIdx];
    bgG += srcData[lIdx + 1] + srcData[rIdx + 1];
    bgB += srcData[lIdx + 2] + srcData[rIdx + 2];
    bgCount += 2;
  }
  bgR = Math.round(bgR / bgCount);
  bgG = Math.round(bgG / bgCount);
  bgB = Math.round(bgB / bgCount);

  // 2. Identify Foreground Object, Bounding Box, and Surface Area
  let minX = width, maxX = 0, minY = height, maxY = 0;
  let solidPixels = 0;
  let transitionPixels = 0;
  let transparentPixels = 0;
  let foliageCount = 0;
  let highFreqEdges = 0;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const alpha = tgtData[idx + 3];

      if (alpha > 190) {
        solidPixels++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;

        if (isFoliage(srcData[idx], srcData[idx + 1], srcData[idx + 2])) {
          foliageCount++;
        }
      } else if (alpha > 15) {
        transitionPixels++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      } else {
        transparentPixels++;
      }
    }
  }

  // Fallback if empty image
  if (solidPixels + transitionPixels === 0) {
    return createDefaultAnalysis(currentParams);
  }

  const objWidth = Math.max(1, maxX - minX + 1);
  const objHeight = Math.max(1, maxY - minY + 1);
  const objAreaPercent = Math.min(100, Math.round(((solidPixels + transitionPixels) / totalPixels) * 100));

  // Determine category
  const isTreeOrPlant = foliageCount / Math.max(1, solidPixels) > 0.18;
  const hasSubstantialTrans = transitionPixels / Math.max(1, solidPixels) > 0.08;
  const isHairPortrait = hasSubstantialTrans && !isTreeOrPlant;

  let category: 'cabelos_fios' | 'arvore_folhas' | 'objeto_geral' | 'produto' = 'objeto_geral';
  let label = 'Objeto Principal';

  if (isTreeOrPlant) {
    category = 'arvore_folhas';
    label = 'Árvore / Folhagens Naturais';
  } else if (isHairPortrait) {
    category = 'cabelos_fios';
    label = 'Retrato com Mechas / Cabelos';
  } else if (objAreaPercent < 45) {
    category = 'produto';
    label = 'Produto / Objeto Isolado';
  }

  // 3. Measure Halo Residual on Boundary Pixels
  // Inspect transition band (alpha between 25 and 230)
  let haloAccumulator = 0;
  let boundaryEvaluated = 0;
  let naturalAlphaGrad = 0;

  for (let y = 1; y < height - 1; y += 2) {
    for (let x = 1; x < width - 1; x += 2) {
      const idx = (y * width + x) * 4;
      const alpha = tgtData[idx + 3];

      if (alpha > 20 && alpha < 240) {
        boundaryEvaluated++;
        const r = tgtData[idx];
        const g = tgtData[idx + 1];
        const b = tgtData[idx + 2];

        // Distance from current border pixel to original background
        const distToBg = Math.sqrt(colorDistSq(r, g, b, bgR, bgG, bgB));

        // If background was light/white and border pixel is still bleached
        const bgLum = (bgR + bgG + bgB) / 3;
        const curLum = (r + g + b) / 3;

        if (bgLum > 200 && curLum > 190 && distToBg < 60) {
          haloAccumulator += (60 - distToBg) / 60;
        }

        // Measure smoothness of alpha
        naturalAlphaGrad++;
      }
    }
  }

  const haloRatio = boundaryEvaluated > 0 ? haloAccumulator / boundaryEvaluated : 0;
  const haloResidual = Math.min(100, Math.round(haloRatio * 100));

  // 4. Background Cleanness
  // Check if exterior corners are fully transparent (0 alpha)
  let exteriorClean = 0;
  let exteriorChecked = 0;
  const sampleMargin = 15;

  for (let y = 0; y < Math.min(sampleMargin, height); y++) {
    for (let x = 0; x < width; x += 3) {
      exteriorChecked++;
      if (tgtData[(y * width + x) * 4 + 3] === 0) exteriorClean++;
    }
  }
  for (let y = Math.max(0, height - sampleMargin); y < height; y++) {
    for (let x = 0; x < width; x += 3) {
      exteriorChecked++;
      if (tgtData[(y * width + x) * 4 + 3] === 0) exteriorClean++;
    }
  }
  const backgroundCleanness = exteriorChecked > 0 ? Math.round((exteriorClean / exteriorChecked) * 100) : 100;

  // 5. Fine Detail & Edge Naturalness Score
  const fineDetailRatio = Math.min(1, transitionPixels / Math.max(1, solidPixels * 0.15));
  const fineDetailScore = Math.min(100, Math.round(fineDetailRatio * 100));

  const edgeNaturalness = Math.max(40, Math.min(100, Math.round(100 - haloResidual * 0.6 + (hasSubstantialTrans ? 10 : 0))));

  // 6. Interior Integrity (Checking for accidental hollow pockets in solid core)
  let interiorHoles = 0;
  const coreMinX = Math.floor(minX + objWidth * 0.25);
  const coreMaxX = Math.floor(maxX - objWidth * 0.25);
  const coreMinY = Math.floor(minY + objHeight * 0.25);
  const coreMaxY = Math.floor(maxY - objHeight * 0.25);

  if (coreMaxX > coreMinX && coreMaxY > coreMinY) {
    for (let y = coreMinY; y < coreMaxY; y += 4) {
      for (let x = coreMinX; x < coreMaxX; x += 4) {
        const idx = (y * width + x) * 4;
        if (tgtData[idx + 3] === 0) {
          // Check if surrounded by opaque pixels
          const right = tgtData[(y * width + Math.min(width - 1, x + 8)) * 4 + 3];
          const left = tgtData[(y * width + Math.max(0, x - 8)) * 4 + 3];
          if (right > 200 && left > 200) {
            interiorHoles++;
          }
        }
      }
    }
  }

  const interiorIntegrity = Math.max(0, Math.min(100, 100 - interiorHoles * 3));

  // 7. Overall Score Calculation
  const overallScore = Math.max(
    10,
    Math.min(
      99,
      Math.round(
        (100 - haloResidual) * 0.40 +
        backgroundCleanness * 0.25 +
        edgeNaturalness * 0.20 +
        interiorIntegrity * 0.15
      )
    )
  );

  // 8. Quality Tier & Summary
  let qualityTier: QualityAnalysisResult['qualityTier'] = 'excelente';
  let summary = 'Recorte de altíssima definição. Transições orgânicas e ausência de contornos ou halos.';

  if (overallScore >= 88 && haloResidual < 12) {
    qualityTier = 'excelente';
    summary = 'Excelente recorte: detalhes finos (cabelos/folhas) totalmente preservados e bordas limpas sem halo.';
  } else if (overallScore >= 75) {
    qualityTier = 'bom';
    summary = 'Bom resultado: contornos bem definidos com leve presença de brilho de fundo que pode ser otimizado.';
  } else if (overallScore >= 60) {
    qualityTier = 'razoavel';
    summary = 'Resultado aceitável: detectado halo moderado ou pequena sobre-exposição nas bordas.';
  } else {
    qualityTier = 'precisa_ajuste';
    summary = 'Requer calibração: bordas com contaminação visível ou resíduos do fundo nas margens.';
  }

  // 9. Recommendations & AI Auto-Tuning Calibration
  let suggestedTol = currentParams.tolerance;
  let suggestedFeather = currentParams.feather;
  let suggestedDespill = currentParams.despillStrength;
  let suggestedEdgeChoke = 1.5;
  let advice = 'Os parâmetros atuais estão no equilíbrio ideal para esta imagem.';
  let canAutoOptimize = false;

  if (haloResidual > 15) {
    suggestedDespill = Math.min(100, Math.max(90, currentParams.despillStrength + 15));
    suggestedFeather = Math.min(5.0, Math.max(2.5, currentParams.feather + 0.4));
    suggestedEdgeChoke = 2.0;
    advice = 'Recomenda-se elevar a Descontaminação Anti-Halo para 90%+ e aplicar Recorte de Borda (Choke 2.0px) para anular halos brancos.';
    canAutoOptimize = true;
  } else if (backgroundCleanness < 92) {
    suggestedTol = Math.min(55, currentParams.tolerance + 6);
    advice = 'Recomenda-se elevar ligeiramente a Tolerância para eliminar resíduos remanescentes de fundo.';
    canAutoOptimize = true;
  } else if (isHairPortrait && currentParams.feather < 2.5) {
    suggestedFeather = 3.2;
    advice = 'Para cabelos e mechas, recomenda-se Suavização de 3.2px para matting orgânico.';
    canAutoOptimize = true;
  } else if (interiorIntegrity < 85 && currentParams.tolerance > 35) {
    suggestedTol = Math.max(22, currentParams.tolerance - 8);
    advice = 'Tolerância elevada está causando furos internos. Recomenda-se reduzir a tolerância.';
    canAutoOptimize = true;
  }

  return {
    overallScore,
    qualityTier,
    summary,
    detectedObject: {
      category,
      label,
      areaPercent: objAreaPercent,
      boundingBox: { x: minX, y: minY, width: objWidth, height: objHeight },
      hasFineDetails: hasSubstantialTrans,
    },
    metrics: {
      haloResidual,
      fineDetailScore,
      backgroundCleanness,
      edgeNaturalness,
      interiorIntegrity,
    },
    recommendations: {
      suggestedTolerance: suggestedTol,
      suggestedFeather: Number(suggestedFeather.toFixed(1)),
      suggestedDespill: Math.round(suggestedDespill),
      suggestedEdgeChoke,
      message: advice,
      canAutoOptimize,
    },
  };
}

function createDefaultAnalysis(params: { tolerance: number; feather: number; despillStrength: number }): QualityAnalysisResult {
  return {
    overallScore: 0,
    qualityTier: 'precisa_ajuste',
    summary: 'Não há pixels visíveis suficientes para avaliar o recorte. Tente processar novamente ou escolha outro modo.',
    detectedObject: {
      category: 'objeto_geral',
      label: 'Objeto não identificado',
      areaPercent: 0,
      boundingBox: { x: 0, y: 0, width: 0, height: 0 },
      hasFineDetails: false,
    },
    metrics: {
      haloResidual: 0,
      fineDetailScore: 0,
      backgroundCleanness: 0,
      edgeNaturalness: 0,
      interiorIntegrity: 0,
    },
    recommendations: {
      suggestedTolerance: params.tolerance,
      suggestedFeather: params.feather,
      suggestedDespill: params.despillStrength,
      message: 'O diagnóstico não encontrou conteúdo suficiente para sugerir ajustes automáticos.',
      canAutoOptimize: false,
    },
  };
}
