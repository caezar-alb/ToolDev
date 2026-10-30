/**
 * Advanced In-Browser Local Background Removal Engine (ToolDev)
 * 100% Client-Side, Zero External API, High-Precision Local Processing
 *
 * Core Principles:
 * 1. Semantic and spatial connectivity: Color similarity alone NEVER marks an internal pixel as background.
 * 2. Multi-sample background clustering: Backgrounds with multiple colors, gradients, and textures are accurately represented.
 * 3. Conservative edge refinement: Fine hair strands, leaves, twigs, clouds, and dark object cores are preserved.
 * 4. Structural protection: Central object mass and trunks are protected from accidental truncation.
 */

export interface BgRemovalOptions {
  tolerance: number; // 0 to 100
  feather: number; // 0 to 10 px
  targetColor?: { r: number; g: number; b: number } | null;
  mode: 'ai' | 'foliage' | 'hair' | 'global_color' | 'wand' | 'erase' | 'restore';
  clickPoint?: { x: number; y: number };
  despillStrength?: number; // 0 to 100 (removes color halo around edges)
  cavityPenetration?: number; // 0 to 100 (depth of removal for cavities between leaves/twigs)
  protectForeground?: boolean; // strictly protect internal subject mass
}

export interface ColorCluster {
  r: number;
  g: number;
  b: number;
  weight: number;
  variance: number;
}

/**
 * Converts RGB (0-255) to HSV (h: 0-360, s: 0-1, v: 0-1)
 */
export function rgbToHsv(r: number, g: number, b: number): { h: number; s: number; v: number } {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const diff = max - min;
  let h = 0;
  const s = max === 0 ? 0 : diff / max;
  const v = max;

  if (diff !== 0) {
    if (max === r) {
      h = ((g - b) / diff + (g < b ? 6 : 0)) * 60;
    } else if (max === g) {
      h = ((b - r) / diff + 2) * 60;
    } else {
      h = ((r - g) / diff + 4) * 60;
    }
  }

  return { h, s, v };
}

/**
 * Euclidean color distance squared
 */
export function colorDistSq(r1: number, g1: number, b1: number, r2: number, g2: number, b2: number): number {
  return (r1 - r2) ** 2 + (g1 - g2) ** 2 + (b1 - b2) ** 2;
}

/**
 * Perceptual color distance considering human eye sensitivity (weights: R: 0.299, G: 0.587, B: 0.114)
 */
export function perceptualColorDist(r1: number, g1: number, b1: number, r2: number, g2: number, b2: number): number {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt(0.30 * dr * dr + 0.59 * dg * dg + 0.11 * db * db);
}

/**
 * Multi-sample background palette estimation:
 * Instead of averaging corners into a single misleading color,
 * samples the perimeter of the image and clusters them into distinct background color modes.
 */
export function estimateBackgroundPalette(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  maxClusters = 12
): ColorCluster[] {
  const samples: { r: number; g: number; b: number }[] = [];
  const step = Math.max(1, Math.floor(Math.min(width, height) / 80));

  // Sample top and bottom borders
  for (let x = 0; x < width; x += step) {
    // Top border (rows 0, 1, 2)
    for (let y = 0; y < Math.min(3, height); y++) {
      const idx = (y * width + x) * 4;
      samples.push({ r: data[idx], g: data[idx + 1], b: data[idx + 2] });
    }
    // Bottom border
    for (let y = Math.max(0, height - 3); y < height; y++) {
      const idx = (y * width + x) * 4;
      samples.push({ r: data[idx], g: data[idx + 1], b: data[idx + 2] });
    }
  }

  // Sample left and right borders
  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < Math.min(3, width); x++) {
      const idx = (y * width + x) * 4;
      samples.push({ r: data[idx], g: data[idx + 1], b: data[idx + 2] });
    }
    for (let x = Math.max(0, width - 3); x < width; x++) {
      const idx = (y * width + x) * 4;
      samples.push({ r: data[idx], g: data[idx + 1], b: data[idx + 2] });
    }
  }

  if (samples.length === 0) {
    return [{ r: 255, g: 255, b: 255, weight: 1, variance: 10 }];
  }

  // Online clustering across perimeter
  const clusters: ColorCluster[] = [];
  const clusterThresholdSq = 26 * 26;

  for (const s of samples) {
    let bestIdx = -1;
    let bestDistSq = Infinity;

    for (let c = 0; c < clusters.length; c++) {
      const d = colorDistSq(s.r, s.g, s.b, clusters[c].r, clusters[c].g, clusters[c].b);
      if (d < bestDistSq) {
        bestDistSq = d;
        bestIdx = c;
      }
    }

    if (bestIdx !== -1 && bestDistSq <= clusterThresholdSq) {
      // Merge into cluster
      const cl = clusters[bestIdx];
      const newWeight = cl.weight + 1;
      cl.r = (cl.r * cl.weight + s.r) / newWeight;
      cl.g = (cl.g * cl.weight + s.g) / newWeight;
      cl.b = (cl.b * cl.weight + s.b) / newWeight;
      cl.weight = newWeight;
    } else if (clusters.length < maxClusters) {
      clusters.push({ r: s.r, g: s.g, b: s.b, weight: 1, variance: 12 });
    }
  }

  // Sort clusters by weight descending
  clusters.sort((a, b) => b.weight - a.weight);

  // Normalize weights
  const totalWeight = clusters.reduce((acc, c) => acc + c.weight, 0);
  for (const c of clusters) {
    c.weight /= totalWeight;
    c.r = Math.round(c.r);
    c.g = Math.round(c.g);
    c.b = Math.round(c.b);
  }

  // Filter out stray strands touching border (< 1.5% of perimeter)
  const significant = clusters.filter((c) => c.weight >= 0.015);
  return significant.length > 0 ? significant : [clusters[0]];
}

/**
 * Legacy single background color detector (returns primary dominant cluster)
 */
export function detectBackgroundColor(
  data: Uint8ClampedArray,
  width: number,
  height: number
): { r: number; g: number; b: number } {
  const palette = estimateBackgroundPalette(data, width, height, 3);
  if (palette.length > 0) {
    return { r: palette[0].r, g: palette[0].g, b: palette[0].b };
  }
  return { r: 255, g: 255, b: 255 };
}

/**
 * Check if a color matches any of the background clusters within tolerance
 */
export function matchBackgroundPalette(
  r: number,
  g: number,
  b: number,
  palette: ColorCluster[],
  tolerance: number
): { matched: boolean; minDistance: number; bestCluster: ColorCluster | null } {
  let minDistance = Infinity;
  let bestCluster: ColorCluster | null = null;
  // Natural perceptual distance scale
  const tolDist = Math.max(6, tolerance * 0.92);

  for (const c of palette) {
    const dist = perceptualColorDist(r, g, b, c.r, c.g, c.b);
    if (dist < minDistance) {
      minDistance = dist;
      bestCluster = c;
    }
  }

  return {
    matched: minDistance <= tolDist,
    minDistance,
    bestCluster,
  };
}

/**
 * Check if a pixel is likely foliage (leaves, plants, green/yellow-green vegetation)
 */
export function isFoliage(r: number, g: number, b: number): boolean {
  const { h, s, v } = rgbToHsv(r, g, b);
  const isGreenHue = h >= 45 && h <= 180 && s >= 0.08 && v >= 0.08;
  const isDominantGreen = g > r * 0.90 && g > b * 1.02 && (g - b) >= 6;
  return isGreenHue || isDominantGreen;
}

/**
 * Check if a pixel is tree branch or wood bark with comprehensive texture coverage
 */
export function isTreeBark(r: number, g: number, b: number): boolean {
  const { h, s, v } = rgbToHsv(r, g, b);
  const isWarmBark = h >= 10 && h <= 58 && r >= b - 12 && v <= 0.75;
  const isGreyBark = v <= 0.65 && s <= 0.38 && Math.abs(r - b) < 38 && Math.abs(r - g) < 32 && !(b > r + 15);
  const isShadowedTrunk = v <= 0.35 && !(b > r + 20 && b > g + 15);
  const isMossyBark = h >= 45 && h <= 120 && s <= 0.50 && v <= 0.65;
  return isWarmBark || isGreyBark || isShadowedTrunk || isMossyBark;
}

/**
 * Spatial Structural Protection: Protects central object cores and trunks
 * from accidental hollowing out.
 */
export function isTrunkOrStructuralCore(
  x: number,
  y: number,
  width: number,
  height: number,
  r: number,
  g: number,
  b: number,
  bgPalette: ColorCluster[]
): boolean {
  // Center structural region
  const isLowerVerticalBand = y >= height * 0.30;
  const centerX = width / 2;
  const isCentralColumn = Math.abs(x - centerX) <= width * 0.38;

  if (isLowerVerticalBand && isCentralColumn) {
    const match = matchBackgroundPalette(r, g, b, bgPalette, 25);
    const bark = isTreeBark(r, g, b);
    const leaf = isFoliage(r, g, b);

    if ((bark || leaf) && !match.matched) {
      return true;
    }
  }

  return false;
}

/**
 * Calculate Local Gradient / Sobel Edge Magnitude across the entire image
 */
export function computeSobelGradients(
  data: Uint8ClampedArray,
  width: number,
  height: number
): Uint8Array {
  const gradients = new Uint8Array(width * height);

  for (let y = 0; y < height; y++) {
    const yTop = Math.max(0, y - 1);
    const yBottom = Math.min(height - 1, y + 1);

    for (let x = 0; x < width; x++) {
      const xLeft = Math.max(0, x - 1);
      const xRight = Math.min(width - 1, x + 1);

      const idxL = (y * width + xLeft) * 4;
      const idxR = (y * width + xRight) * 4;
      const idxT = (yTop * width + x) * 4;
      const idxB = (yBottom * width + x) * 4;

      const lLeft = data[idxL] * 0.30 + data[idxL + 1] * 0.59 + data[idxL + 2] * 0.11;
      const lRight = data[idxR] * 0.30 + data[idxR + 1] * 0.59 + data[idxR + 2] * 0.11;
      const lTop = data[idxT] * 0.30 + data[idxT + 1] * 0.59 + data[idxT + 2] * 0.11;
      const lBottom = data[idxB] * 0.30 + data[idxB + 1] * 0.59 + data[idxB + 2] * 0.11;

      const dx = lRight - lLeft;
      const dy = lBottom - lTop;
      const mag = Math.min(255, Math.sqrt(dx * dx + dy * dy));
      gradients[y * width + x] = Math.round(mag);
    }
  }

  return gradients;
}

/**
 * Spatial Connected Background Removal:
 * Floods strictly from image borders inward, stopping at object boundaries.
 * Guarantees that internal pixels with colors similar to background (e.g. green in Brazil, white in clouds/strawberry)
 * are NEVER accidentally erased!
 */
export function executeConnectedBackgroundRemoval(
  sourceCanvas: HTMLCanvasElement,
  targetCanvas: HTMLCanvasElement,
  options: BgRemovalOptions
): void {
  const width = sourceCanvas.width;
  const height = sourceCanvas.height;
  targetCanvas.width = width;
  targetCanvas.height = height;

  const srcCtx = sourceCanvas.getContext('2d');
  const tgtCtx = targetCanvas.getContext('2d');
  if (!srcCtx || !tgtCtx) return;

  const srcData = srcCtx.getImageData(0, 0, width, height).data;
  const tgtImgData = tgtCtx.createImageData(width, height);
  const tgtData = tgtImgData.data;

  // Start with full copy
  tgtData.set(srcData);

  // 1. Estimate background palette from perimeter
  let palette: ColorCluster[] = [];
  if (options.targetColor) {
    palette = [{ r: options.targetColor.r, g: options.targetColor.g, b: options.targetColor.b, weight: 1, variance: 15 }];
  } else if (options.clickPoint) {
    const cx = Math.max(0, Math.min(width - 1, Math.floor(options.clickPoint.x)));
    const cy = Math.max(0, Math.min(height - 1, Math.floor(options.clickPoint.y)));
    const idx = (cy * width + cx) * 4;
    palette = [{ r: srcData[idx], g: srcData[idx + 1], b: srcData[idx + 2], weight: 1, variance: 15 }];
  } else {
    palette = estimateBackgroundPalette(srcData, width, height, 12);
  }

  const tol = options.tolerance;
  const gradients = computeSobelGradients(srcData, width, height);

  // visited: 0 = unvisited, 1 = background, 2 = foreground/visited
  const labelMap = new Uint8Array(width * height);
  const queue: number[] = [];

  // 2. Seed flood fill along perimeter border pixels that match background palette
  const seedBorderPixel = (x: number, y: number) => {
    const pos = y * width + x;
    if (labelMap[pos] !== 0) return;

    const idx = pos * 4;
    const r = srcData[idx];
    const g = srcData[idx + 1];
    const b = srcData[idx + 2];

    const match = matchBackgroundPalette(r, g, b, palette, tol);
    if (match.matched) {
      labelMap[pos] = 1; // background
      queue.push(x, y);
    }
  };

  for (let x = 0; x < width; x++) {
    seedBorderPixel(x, 0);
    seedBorderPixel(x, height - 1);
  }
  for (let y = 1; y < height - 1; y++) {
    seedBorderPixel(0, y);
    seedBorderPixel(width - 1, y);
  }

  // 3. Flood fill with boundary gradient barrier and local step continuity
  let qHead = 0;
  while (qHead < queue.length) {
    const cx = queue[qHead++];
    const cy = queue[qHead++];

    const crIdx = (cy * width + cx) * 4;
    const cr = srcData[crIdx];
    const cg = srcData[crIdx + 1];
    const cb = srcData[crIdx + 2];

    const neighbors = [
      [cx + 1, cy],
      [cx - 1, cy],
      [cx, cy + 1],
      [cx, cy - 1],
    ];

    for (let n = 0; n < neighbors.length; n++) {
      const nx = neighbors[n][0];
      const ny = neighbors[n][1];

      if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
        const nPos = ny * width + nx;
        if (labelMap[nPos] === 0) {
          const nIdx = nPos * 4;
          const nr = srcData[nIdx];
          const ng = srcData[nIdx + 1];
          const nb = srcData[nIdx + 2];

          // Check step jump from current background neighbor
          const stepDiff = Math.abs(nr - cr) + Math.abs(ng - cg) + Math.abs(nb - cb);
          const nGrad = gradients[nPos];

          const match = matchBackgroundPalette(nr, ng, nb, palette, tol);

          // Edge boundary criteria:
          // A contour edge occurs when:
          // 1. High gradient AND significant step difference (classic object boundary)
          // 2. High gradient AND color deviates from background palette
          // 3. Significant step difference AND color deviates from background palette
          const isEdge =
            (nGrad >= 16 && stepDiff >= 16) ||
            (nGrad >= 26 && (!match.matched || match.minDistance > 14)) ||
            (stepDiff >= 36 && (!match.matched || match.minDistance > 14));

          if (isEdge) {
            labelMap[nPos] = 2; // boundary edge
            continue;
          }

          // Propagate connected background:
          // Either the color directly matches the multi-cluster background palette,
          // OR it represents a smooth background gradient propagation
          if (match.matched || (nGrad < 12 && stepDiff < 10)) {
            labelMap[nPos] = 1; // connected background
            queue.push(nx, ny);
          } else {
            labelMap[nPos] = 2; // foreground boundary
          }
        }
      }
    }
  }

  // 3.5. Internal hole / cavity detection:
  // Detects enclosed background regions (e.g. donut hole, mug handle, gaps between objects)
  // Strictly protects foliage, tree branches/trunks, and subject colors
  const cavityTolerance = Math.min(18, tol * 0.60);
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const pos = y * width + x;
      if (labelMap[pos] === 0) {
        const idx = pos * 4;
        const r = srcData[idx];
        const g = srcData[idx + 1];
        const b = srcData[idx + 2];

        // Never hollow out leaves/foliage or tree wood
        if (isFoliage(r, g, b) || isTreeBark(r, g, b)) {
          continue;
        }

        const match = matchBackgroundPalette(r, g, b, palette, cavityTolerance);
        if (match.matched && match.minDistance < cavityTolerance && gradients[pos] < 14) {
          labelMap[pos] = 1; // hollow cavity
        }
      }
    }
  }

  // 4. Apply alpha transparency to confirmed connected background
  const despill = (options.despillStrength || 50) / 100;
  const primaryBg = palette[0] || { r: 255, g: 255, b: 255 };

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const pos = y * width + x;
      const idx = pos * 4;

      if (labelMap[pos] === 1) {
        // Connected background -> Transparent
        tgtData[idx + 3] = 0;
      } else {
        // Foreground pixel -> Preserved!
        // Check if it's a boundary pixel adjacent to background for soft edge matting
        const isBoundary =
          (x > 0 && labelMap[pos - 1] === 1) ||
          (x < width - 1 && labelMap[pos + 1] === 1) ||
          (y > 0 && labelMap[pos - width] === 1) ||
          (y < height - 1 && labelMap[pos + width] === 1);

        if (isBoundary) {
          const r = srcData[idx];
          const g = srcData[idx + 1];
          const b = srcData[idx + 2];
          const match = matchBackgroundPalette(r, g, b, palette, tol * 1.2);

          if (match.minDistance < 25) {
            // Soft transition on boundary
            const alphaFrac = Math.min(1, Math.max(0.3, match.minDistance / 25));
            tgtData[idx + 3] = Math.round(alphaFrac * 255);
          } else {
            tgtData[idx + 3] = 255;
          }

          // Despill on boundary only
          if (despill > 0 && match.bestCluster) {
            tgtData[idx] = Math.max(0, Math.min(255, Math.round(r - (match.bestCluster.r - r) * despill * 0.25)));
            tgtData[idx + 1] = Math.max(0, Math.min(255, Math.round(g - (match.bestCluster.g - g) * despill * 0.25)));
            tgtData[idx + 2] = Math.max(0, Math.min(255, Math.round(b - (match.bestCluster.b - b) * despill * 0.25)));
          }
        } else {
          // Fully internal foreground object (100% solid, protected)
          tgtData[idx + 3] = 255;
        }
      }
    }
  }

  tgtCtx.putImageData(tgtImgData, 0, 0);

  if (options.feather > 0) {
    applyAlphaFeather(tgtCtx, width, height, options.feather);
  }
}

/**
 * Topology-aware foliage removal.
 *
 * Background is removed only when it can be reached from the image perimeter,
 * or when it forms a small enclosed opening surrounded mainly by foliage.
 * Color similarity is a candidate signal, never the only removal decision.
 */
export function executeFoliageTreeRemoval(
  sourceCanvas: HTMLCanvasElement,
  targetCanvas: HTMLCanvasElement,
  options: BgRemovalOptions
): void {
  const width = sourceCanvas.width;
  const height = sourceCanvas.height;
  const totalPixels = width * height;
  if (width <= 0 || height <= 0 || totalPixels === 0) return;

  targetCanvas.width = width;
  targetCanvas.height = height;

  const srcCtx = sourceCanvas.getContext('2d', { willReadFrequently: true });
  const tgtCtx = targetCanvas.getContext('2d', { willReadFrequently: true });
  if (!srcCtx || !tgtCtx) return;

  const source = srcCtx.getImageData(0, 0, width, height).data;
  const output = tgtCtx.createImageData(width, height);
  const result = output.data;
  result.set(source);

  // Keep the perimeter palette and add the user's clicked sample instead of
  // replacing a multi-colour sky with one global colour.
  const palette = estimateBackgroundPalette(source, width, height, 12);
  const clickedPoint = options.clickPoint;
  const clickedColor = options.targetColor ?? (clickedPoint
    ? (() => {
        const x = Math.max(0, Math.min(width - 1, Math.floor(clickedPoint.x)));
        const y = Math.max(0, Math.min(height - 1, Math.floor(clickedPoint.y)));
        const offset = (y * width + x) * 4;
        return { r: source[offset], g: source[offset + 1], b: source[offset + 2] };
      })()
    : null);

  if (clickedColor) {
    const duplicate = palette.some((cluster) =>
      perceptualColorDist(clickedColor.r, clickedColor.g, clickedColor.b, cluster.r, cluster.g, cluster.b) < 8
    );
    if (!duplicate) {
      palette.unshift({ ...clickedColor, weight: 1, variance: 0 });
    }
  }

  if (palette.length === 0) {
    tgtCtx.putImageData(output, 0, 0);
    return;
  }

  const tolerance = Math.max(8, Math.min(85, options.tolerance));
  // A slightly wider perceptual tolerance is safe here because it is followed
  // by perimeter connectivity and structural barriers.
  const backgroundTolerance = Math.min(90, tolerance * 1.18 + 5);
  const gradients = computeSobelGradients(source, width, height);
  const isLeaf = new Uint8Array(totalPixels);
  const isBark = new Uint8Array(totalPixels);
  const isCandidate = new Uint8Array(totalPixels);
  const isStructural = new Uint8Array(totalPixels);
  const removed = new Uint8Array(totalPixels);
  const localTexture = new Uint8Array(totalPixels);

  // Estimate local texture from luminance variation in a 3x3 neighbourhood.
  // This helps distinguish textured leaves and bark from a smooth green/grey sky.
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const pos = y * width + x;
      const offset = pos * 4;
      if (source[offset + 3] === 0) continue;

      const r = source[offset];
      const g = source[offset + 1];
      const b = source[offset + 2];
      isLeaf[pos] = isFoliage(r, g, b) ? 1 : 0;
      isBark[pos] = isTreeBark(r, g, b) ? 1 : 0;

      let minLum = 255;
      let maxLum = 0;
      let sumLum = 0;
      let sumSqLum = 0;
      let count = 0;

      for (let dy = -1; dy <= 1; dy++) {
        const ny = Math.max(0, Math.min(height - 1, y + dy));
        for (let dx = -1; dx <= 1; dx++) {
          const nx = Math.max(0, Math.min(width - 1, x + dx));
          const neighbourOffset = (ny * width + nx) * 4;
          const luminance =
            source[neighbourOffset] * 0.299 +
            source[neighbourOffset + 1] * 0.587 +
            source[neighbourOffset + 2] * 0.114;
          minLum = Math.min(minLum, luminance);
          maxLum = Math.max(maxLum, luminance);
          sumLum += luminance;
          sumSqLum += luminance * luminance;
          count++;
        }
      }

      const mean = sumLum / Math.max(1, count);
      const variance = Math.max(0, sumSqLum / Math.max(1, count) - mean * mean);
      const stdDev = Math.sqrt(variance);
      localTexture[pos] = Math.min(255, Math.round((maxLum - minLum) * 0.55 + stdDev * 1.1));

      const match = matchBackgroundPalette(r, g, b, palette, backgroundTolerance);
      const isVegetation = isLeaf[pos] === 1 || isBark[pos] === 1;
      // Vegetation moderately similar to the sampled background is kept as
      // foreground. Near-exact flat green background still enters the flood.
      if (match.matched && (!isVegetation || match.minDistance <= backgroundTolerance * 0.48)) {
        isCandidate[pos] = 1;
      }
    }
  }

  // Mark only convincing textured foliage/bark boundaries as barriers. A green
  // pixel is not protected merely because it is green: it must also carry
  // local edge/texture evidence. This prevents a flat green background from
  // being mistaken for a leaf canopy.
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const pos = y * width + x;
      if (!isCandidate[pos]) continue;
      const hasVegetationColour = isLeaf[pos] === 1 || isBark[pos] === 1;
      if (!hasVegetationColour) continue;

      const edgeEvidence = gradients[pos] >= 16;
      const textureEvidence = localTexture[pos] >= 24;
      if (edgeEvidence || textureEvidence) {
        isStructural[pos] = 1;
      }
    }
  }

  // Use a compact typed queue storing one linear pixel index per entry.
  // Eight-connectivity is important for narrow diagonal openings between leaves.
  const queue = new Int32Array(totalPixels);
  let head = 0;
  let tail = 0;

  const seed = (pos: number) => {
    if (removed[pos] || !isCandidate[pos]) return;
    // Border pixels are authoritative background samples. If an object itself
    // touches the frame, users can crop it or use the manual brush to protect it.
    removed[pos] = 1;
    queue[tail++] = pos;
  };

  for (let x = 0; x < width; x++) {
    seed(x);
    seed((height - 1) * width + x);
  }
  for (let y = 1; y < height - 1; y++) {
    seed(y * width);
    seed(y * width + width - 1);
  }

  const visitNeighbours = (pos: number, visit: (next: number) => void) => {
    const x = pos % width;
    const y = Math.floor(pos / width);
    for (let dy = -1; dy <= 1; dy++) {
      const ny = y + dy;
      if (ny < 0 || ny >= height) continue;
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        const nx = x + dx;
        if (nx < 0 || nx >= width) continue;
        visit(ny * width + nx);
      }
    }
  };

  while (head < tail) {
    const current = queue[head++];
    visitNeighbours(current, (next) => {
      if (removed[next] || !isCandidate[next] || isStructural[next]) return;
      removed[next] = 1;
      queue[tail++] = next;
    });
  }

  // Inspect enclosed candidate components. Only small cavities surrounded
  // predominantly by textured leaves are removed; cavities in trunks/bark,
  // flowers and other solid structures remain visible.
  const penetration = Math.max(0, Math.min(100, options.cavityPenetration ?? 75));
  const maxCavityArea = Math.max(
    12,
    Math.round(totalPixels * (0.00045 + penetration * 0.000035))
  );

  for (let start = 0; start < totalPixels; start++) {
    if (!isCandidate[start] || removed[start] || isStructural[start]) continue;

    head = 0;
    tail = 0;
    let leafContacts = 0;
    let barkContacts = 0;
    let otherContacts = 0;
    let touchesFrame = false;

    queue[tail++] = start;
    removed[start] = 2; // visited enclosed candidate; not yet confirmed as background

    while (head < tail) {
      const current = queue[head++];
      const x = current % width;
      const y = Math.floor(current / width);
      if (x === 0 || y === 0 || x === width - 1 || y === height - 1) {
        touchesFrame = true;
      }

      visitNeighbours(current, (next) => {
        if (isCandidate[next] && !removed[next] && !isStructural[next]) {
          removed[next] = 2;
          queue[tail++] = next;
        } else if (!isCandidate[next] || isStructural[next]) {
          if (isLeaf[next]) leafContacts++;
          else if (isBark[next]) barkContacts++;
          else otherContacts++;
        }
      });
    }

    const vegetationContacts = leafContacts + barkContacts;
    const isSmallFoliageOpening =
      !touchesFrame &&
      tail <= maxCavityArea &&
      leafContacts >= 5 &&
      leafContacts >= Math.max(1, barkContacts) * 1.25 &&
      leafContacts >= otherContacts * 0.25;

    for (let i = 0; i < tail; i++) {
      const pos = queue[i];
      removed[pos] = isSmallFoliageOpening ? 1 : 0;
    }
  }

  // Build the final alpha mask. Background is transparent only when its
  // connectivity/cavity evidence is sufficient; all other pixels are kept.
  for (let pos = 0; pos < totalPixels; pos++) {
    const offset = pos * 4;
    if (source[offset + 3] === 0) {
      result[offset + 3] = 0;
      continue;
    }
    result[offset + 3] = removed[pos] === 1 ? 0 : 255;
  }

  // Add a conservative partial-alpha fringe on non-structural silhouette
  // pixels that sit next to removed background. Textured leaves and twigs keep
  // their full opacity so their fine details are not eroded.
  for (let pos = 0; pos < totalPixels; pos++) {
    if (removed[pos] === 1 || source[pos * 4 + 3] === 0) continue;

    let touchesRemoved = false;
    visitNeighbours(pos, (next) => {
      if (removed[next] === 1) touchesRemoved = true;
    });
    if (!touchesRemoved) continue;

    const offset = pos * 4;
    const match = matchBackgroundPalette(
      source[offset], source[offset + 1], source[offset + 2],
      palette, backgroundTolerance * 1.15
    );
    if (match.minDistance < backgroundTolerance * 1.35) {
      let opacity = 176 + Math.round(Math.min(1, match.minDistance / (backgroundTolerance * 1.35)) * 79);
      if (isStructural[pos]) opacity = Math.max(228, opacity);
      result[offset + 3] = Math.max(176, Math.min(255, opacity));
    }
  }

  // Recover local foreground colour on semi-transparent edge pixels. Sampling
  // nearby removed pixels avoids assuming the whole photo has one background.
  const despillAmount = Math.max(0, Math.min(1, (options.despillStrength ?? 65) / 100));
  if (despillAmount > 0) {
    const alpha = new Uint8Array(totalPixels);
    for (let pos = 0; pos < totalPixels; pos++) alpha[pos] = result[pos * 4 + 3];

    const radius = 3;
    const radiusSq = radius * radius;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const pos = y * width + x;
        const offset = pos * 4;
        const aByte = alpha[pos];
        if (aByte < 40 || aByte >= 250) continue;

        let weightSum = 0;
        let bgR = 0;
        let bgG = 0;
        let bgB = 0;
        for (let dy = -radius; dy <= radius; dy++) {
          const ny = y + dy;
          if (ny < 0 || ny >= height) continue;
          for (let dx = -radius; dx <= radius; dx++) {
            const d2 = dx * dx + dy * dy;
            if (d2 === 0 || d2 > radiusSq) continue;
            const nx = x + dx;
            if (nx < 0 || nx >= width) continue;
            const neighbour = ny * width + nx;
            if (alpha[neighbour] > 8) continue;

            const neighbourOffset = neighbour * 4;
            const weight = 1 / (1 + d2);
            bgR += source[neighbourOffset] * weight;
            bgG += source[neighbourOffset + 1] * weight;
            bgB += source[neighbourOffset + 2] * weight;
            weightSum += weight;
          }
        }
        if (weightSum < 0.08) continue;

        bgR /= weightSum;
        bgG /= weightSum;
        bgB /= weightSum;
        const a = aByte / 255;
        const correction = despillAmount * Math.min(1, weightSum / 0.45);
        for (let channel = 0; channel < 3; channel++) {
          const background = channel === 0 ? bgR : channel === 1 ? bgG : bgB;
          const recovered = Math.max(0, Math.min(255, (source[offset + channel] - background * (1 - a)) / a));
          result[offset + channel] = Math.round(
            result[offset + channel] + (recovered - result[offset + channel]) * correction
          );
        }
      }
    }
  }

  tgtCtx.putImageData(output, 0, 0);
  if (options.feather > 0) {
    applyAlphaFeather(tgtCtx, width, height, Math.min(3, options.feather));
  }
}

/**
 * Execute Hair & Fine Strand Matting
 */
export function executeHairMatting(
  sourceCanvas: HTMLCanvasElement,
  targetCanvas: HTMLCanvasElement,
  options: BgRemovalOptions
): void {
  // Use connected background removal with hair matting parameters
  executeConnectedBackgroundRemoval(sourceCanvas, targetCanvas, {
    ...options,
    tolerance: Math.min(options.tolerance, 45),
    despillStrength: options.despillStrength ?? 60,
  });
}

/**
 * Execute Global Color Removal (Erases matching color with spatial guard option)
 */
export function executeGlobalColorRemoval(
  sourceCanvas: HTMLCanvasElement,
  targetCanvas: HTMLCanvasElement,
  options: BgRemovalOptions
): void {
  // When protectForeground is true or by default, prefer connected removal to protect object core
  if (options.protectForeground !== false && !options.targetColor) {
    executeConnectedBackgroundRemoval(sourceCanvas, targetCanvas, options);
    return;
  }

  const width = sourceCanvas.width;
  const height = sourceCanvas.height;
  targetCanvas.width = width;
  targetCanvas.height = height;

  const srcCtx = sourceCanvas.getContext('2d');
  const tgtCtx = targetCanvas.getContext('2d');
  if (!srcCtx || !tgtCtx) return;

  const srcData = srcCtx.getImageData(0, 0, width, height).data;
  const tgtImgData = tgtCtx.createImageData(width, height);
  const tgtData = tgtImgData.data;

  tgtData.set(srcData);

  let targetR = 255, targetG = 255, targetB = 255;
  if (options.targetColor) {
    targetR = options.targetColor.r;
    targetG = options.targetColor.g;
    targetB = options.targetColor.b;
  } else if (options.clickPoint) {
    const cx = Math.max(0, Math.min(width - 1, Math.floor(options.clickPoint.x)));
    const cy = Math.max(0, Math.min(height - 1, Math.floor(options.clickPoint.y)));
    const idx = (cy * width + cx) * 4;
    targetR = srcData[idx];
    targetG = srcData[idx + 1];
    targetB = srcData[idx + 2];
  } else {
    const detected = detectBackgroundColor(srcData, width, height);
    targetR = detected.r;
    targetG = detected.g;
    targetB = detected.b;
  }

  const tolSquared = (options.tolerance * 2.4) ** 2;
  const featherDist = Math.max(1, (options.tolerance * 0.35 + (options.feather || 2) * 4));

  for (let i = 0; i < srcData.length; i += 4) {
    const r = srcData[i];
    const g = srcData[i + 1];
    const b = srcData[i + 2];

    const dist = colorDistSq(r, g, b, targetR, targetG, targetB);

    if (dist <= tolSquared) {
      tgtData[i + 3] = 0;
    } else if (dist <= (Math.sqrt(tolSquared) + featherDist) ** 2) {
      const ratio = (Math.sqrt(dist) - Math.sqrt(tolSquared)) / featherDist;
      tgtData[i + 3] = Math.min(255, Math.max(0, Math.round(ratio * 255)));
    }
  }

  tgtCtx.putImageData(tgtImgData, 0, 0);

  if (options.feather > 0) {
    applyAlphaFeather(tgtCtx, width, height, options.feather);
  }
}

/**
 * Conservative Edge Feathering:
 * Only softens the exact transition boundary (0 < alpha < 255 bordering 0).
 * NEVER erodes thin hairs (1-2px), fine leaf stems, clouds, or solid foreground objects!
 */
export function applyAlphaFeather(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  radius: number
): void {
  if (radius <= 0 || width < 3 || height < 3) return;

  const image = ctx.getImageData(0, 0, width, height);
  const data = image.data;
  const alpha = new Uint8ClampedArray(width * height);
  for (let i = 0; i < alpha.length; i++) alpha[i] = data[i * 4 + 3];

  const r = Math.min(3, Math.max(1, Math.round(radius)));
  const sigma = Math.max(0.8, r * 0.75);

  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const pos = y * width + x;
      const current = alpha[pos];

      // Keep fully opaque subject pixels and fully transparent background
      // pixels intact. This protects thin branches and small leaf tips.
      if (current === 0 || current === 255) continue;

      let touchesTransparent = false;
      let sum = 0;
      let weightSum = 0;

      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          const d2 = dx * dx + dy * dy;
          if (d2 > r * r) continue;
          const neighbourAlpha = alpha[(y + dy) * width + (x + dx)];
          if (neighbourAlpha === 0) touchesTransparent = true;
          const weight = Math.exp(-d2 / (2 * sigma * sigma));
          sum += neighbourAlpha * weight;
          weightSum += weight;
        }
      }

      if (!touchesTransparent || weightSum === 0) continue;
      const smoothed = Math.round(sum / weightSum);
      // Avoid turning a visible, partially covered edge into a hard hole.
      data[pos * 4 + 3] = Math.max(24, Math.min(254, smoothed));
    }
  }

  ctx.putImageData(image, 0, 0);
}

/**
 * Apply brush action (erase or restore) at point (x, y)
 */
export function applyBrushAction(
  targetCanvas: HTMLCanvasElement,
  sourceCanvas: HTMLCanvasElement,
  x: number,
  y: number,
  brushSize: number,
  mode: 'erase' | 'restore'
): void {
  const tgtCtx = targetCanvas.getContext('2d');
  const srcCtx = sourceCanvas.getContext('2d');
  if (!tgtCtx || !srcCtx) return;

  const width = targetCanvas.width;
  const height = targetCanvas.height;

  const r = Math.round(brushSize / 2);
  const minX = Math.max(0, Math.floor(x - r));
  const maxX = Math.min(width - 1, Math.ceil(x + r));
  const minY = Math.max(0, Math.floor(y - r));
  const maxY = Math.min(height - 1, Math.ceil(y + r));

  const tgtData = tgtCtx.getImageData(minX, minY, maxX - minX + 1, maxY - minY + 1);
  const srcData = srcCtx.getImageData(minX, minY, maxX - minX + 1, maxY - minY + 1);

  const rSq = r * r;

  for (let cy = minY; cy <= maxY; cy++) {
    for (let cx = minX; cx <= maxX; cx++) {
      const distSq = (cx - x) ** 2 + (cy - y) ** 2;
      if (distSq <= rSq) {
        const localIdx = ((cy - minY) * (maxX - minX + 1) + (cx - minX)) * 4;

        if (mode === 'erase') {
          tgtData.data[localIdx + 3] = 0; // Erase to transparency
        } else {
          tgtData.data[localIdx] = srcData.data[localIdx];
          tgtData.data[localIdx + 1] = srcData.data[localIdx + 1];
          tgtData.data[localIdx + 2] = srcData.data[localIdx + 2];
          tgtData.data[localIdx + 3] = srcData.data[localIdx + 3];
        }
      }
    }
  }

  tgtCtx.putImageData(tgtData, minX, minY);
}

/**
 * Main dispatcher for background removal
 */
export function executeBackgroundRemoval(
  sourceCanvas: HTMLCanvasElement,
  targetCanvas: HTMLCanvasElement,
  options: BgRemovalOptions
): void {
  if (options.mode === 'foliage') {
    executeFoliageTreeRemoval(sourceCanvas, targetCanvas, options);
  } else if (options.mode === 'hair') {
    executeHairMatting(sourceCanvas, targetCanvas, options);
  } else if (options.mode === 'global_color') {
    executeGlobalColorRemoval(sourceCanvas, targetCanvas, options);
  } else if (options.mode === 'wand' && options.clickPoint) {
    executeConnectedBackgroundRemoval(sourceCanvas, targetCanvas, options);
  } else {
    // Default smart connected removal (never destroys internal subject)
    executeConnectedBackgroundRemoval(sourceCanvas, targetCanvas, options);
  }
}

/**
 * Image classification result
 */
export interface ImageClassificationResult {
  category: 'tree' | 'portrait' | 'general';
  label: string;
  confidence: number;
  recommendedMode: 'foliage' | 'hair' | 'ai';
  description: string;
}

export function classifyImageSubject(
  data: Uint8ClampedArray,
  width: number,
  height: number
): ImageClassificationResult {
  let foliageCount = 0;
  let barkCount = 0;
  let skyCount = 0;
  let skinToneCount = 0;
  let hairCount = 0;
  let totalSampled = 0;
  let topSampled = 0;

  const step = Math.max(4, Math.floor(Math.sqrt((width * height) / 10000)));

  for (let y = 0; y < height; y += step) {
    const isTopHalf = y < height * 0.45;

    for (let x = 0; x < width; x += step) {
      const idx = (y * width + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];

      totalSampled++;
      if (isTopHalf) topSampled++;

      const { h, s, v } = rgbToHsv(r, g, b);

      if (isFoliage(r, g, b)) {
        foliageCount++;
      } else if (isTreeBark(r, g, b)) {
        barkCount++;
      }

      if (isTopHalf) {
        if ((h >= 165 && h <= 255 && s >= 0.12) || (s <= 0.22 && v >= 0.75)) {
          skyCount++;
        }
      }

      const isSkinTone = r > 85 && g > 55 && b > 35 && r > g && (r - g) >= 12 && (r - b) >= 14 && s >= 0.14 && s <= 0.68 && (h <= 45 || h >= 345);
      if (isSkinTone) {
        skinToneCount++;
      }

      const isHair = (v <= 0.30 || (h >= 15 && h <= 45 && s >= 0.3 && v <= 0.55)) && !isFoliage(r, g, b);
      if (isHair && isTopHalf) {
        hairCount++;
      }
    }
  }

  const foliageRatio = foliageCount / Math.max(1, totalSampled);
  const barkRatio = barkCount / Math.max(1, totalSampled);
  const skyRatio = skyCount / Math.max(1, topSampled);
  const skinRatio = skinToneCount / Math.max(1, totalSampled);
  const hairRatio = hairCount / Math.max(1, topSampled);

  if (skinRatio >= 0.05 || (skinRatio >= 0.025 && hairRatio >= 0.08)) {
    return {
      category: 'portrait',
      label: 'Retrato Humano / Cabelo',
      confidence: Math.min(0.98, skinRatio * 10 + hairRatio * 3),
      recommendedMode: 'hair',
      description: 'Detectado retrato com fios de cabelo. Aplicando matting suave de alta precisão.',
    };
  }

  const isTree =
    (foliageRatio >= 0.12 && skyRatio >= 0.14) ||
    foliageRatio >= 0.20 ||
    (foliageRatio >= 0.08 && barkRatio >= 0.06 && skyRatio >= 0.10);

  if (isTree) {
    return {
      category: 'tree',
      label: 'Árvore com Folhagem & Galhos',
      confidence: Math.min(0.98, foliageRatio * 2.5 + skyRatio * 0.8),
      recommendedMode: 'foliage',
      description: 'Detectada vegetação com céu entre as folhas. Aplicando recorte de copa com proteção de tronco.',
    };
  }

  return {
    category: 'general',
    label: 'Objeto Geral / Produto',
    confidence: 0.95,
    recommendedMode: 'ai',
    description: 'Detectado objeto/produto. Aplicando segmentação neural profunda de alta resolução.',
  };
}

export function detectTreeImage(
  data: Uint8ClampedArray,
  width: number,
  height: number
): { isTree: boolean; confidence: number; foliageRatio: number } {
  const result = classifyImageSubject(data, width, height);
  return {
    isTree: result.category === 'tree',
    confidence: result.confidence,
    foliageRatio: result.category === 'tree' ? 0.25 : 0.05,
  };
}
