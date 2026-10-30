/**
 * Advanced in-browser local background removal engine (Zero API, 100% Client-Side)
 * Specialized in complex hair strands, tree foliage (sky between leaves), and edge decontamination.
 * Eliminates white halos while strictly preserving legitimate white regions (e.g. tree bark, reflections, clothing).
 */

export interface BgRemovalOptions {
  tolerance: number; // 0 to 100
  feather: number; // 0 to 10 px
  targetColor?: { r: number; g: number; b: number } | null;
  mode: 'ai' | 'foliage' | 'hair' | 'global_color' | 'wand' | 'erase' | 'restore';
  clickPoint?: { x: number; y: number };
  despillStrength?: number; // 0 to 100 (removes color fringe/halo around leaves & hair)
  edgeChoke?: number; // 0 to 5 px (prunes and erodes outer white/light background halo)
  cavityPenetration?: number; // 0 to 100 (depth of removal between leaves/twigs)
  protectWhiteObjects?: boolean; // Prevents legitimate white regions on object from being removed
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
 * Euclidean color distance squared in RGB space
 */
export function colorDistSq(r1: number, g1: number, b1: number, r2: number, g2: number, b2: number): number {
  return (r1 - r2) ** 2 + (g1 - g2) ** 2 + (b1 - b2) ** 2;
}

/**
 * Check if a pixel is likely foliage (leaves, vegetation)
 */
export function isFoliage(r: number, g: number, b: number): boolean {
  const { h, s, v } = rgbToHsv(r, g, b);
  const isGreenHue = h >= 55 && h <= 175 && s >= 0.12 && v >= 0.10;
  const isDominantGreen = g > r * 0.90 && g > b * 1.02 && g - Math.min(r, b) > 10;
  return isGreenHue || isDominantGreen;
}

/**
 * Check if a pixel is tree branch or wood bark (browns, warm greys, dark branches)
 */
export function isTreeBark(r: number, g: number, b: number): boolean {
  const { h, s, v } = rgbToHsv(r, g, b);
  const isBarkHue = h >= 10 && h <= 50 && s >= 0.12 && v <= 0.70;
  const isDarkBranch = v < 0.32 && Math.abs(r - g) < 30 && r >= b - 5;
  return isBarkHue || isDarkBranch;
}

/**
 * Robust background color detector sampling borders and corners
 */
export function detectBackgroundColor(data: Uint8ClampedArray, width: number, height: number): { r: number; g: number; b: number } {
  const samples: [number, number, number][] = [];
  const stepX = Math.max(1, Math.floor(width / 20));
  const stepY = Math.max(1, Math.floor(height / 20));

  // Top and bottom borders
  for (let x = 0; x < width; x += stepX) {
    const topIdx = x * 4;
    samples.push([data[topIdx], data[topIdx + 1], data[topIdx + 2]]);
    const btmIdx = ((height - 1) * width + x) * 4;
    samples.push([data[btmIdx], data[btmIdx + 1], data[btmIdx + 2]]);
  }

  // Left and right borders
  for (let y = 0; y < height; y += stepY) {
    const lIdx = (y * width) * 4;
    samples.push([data[lIdx], data[lIdx + 1], data[lIdx + 2]]);
    const rIdx = (y * width + width - 1) * 4;
    samples.push([data[rIdx], data[rIdx + 1], data[rIdx + 2]]);
  }

  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  for (const s of samples) {
    sumR += s[0];
    sumG += s[1];
    sumB += s[2];
  }

  return {
    r: Math.round(sumR / samples.length),
    g: Math.round(sumG / samples.length),
    b: Math.round(sumB / samples.length),
  };
}

/**
 * True Edge Color Decontamination & Anti-Halo Engine
 * 5-Pass Algorithm:
 * 1. Multi-ring boundary classification (semi-trans, Layer 1 & 2 opaque edge, deep core).
 * 2. Adaptive edge choke (erodes outer 1-2px white spillover touching transparent background).
 * 3. Multi-scale foreground chromaticity inpainting (replaces bleached halo pixels with genuine object colors).
 * 4. Unpremultiplication of white matte on alpha transition pixels.
 * 5. Contrast and detail preservation.
 */
export function decontaminateEdges(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  bgR: number,
  bgG: number,
  bgB: number,
  strength: number = 0.85,
  edgeChoke: number = 1
): void {
  const str = Math.max(0, Math.min(1, strength));
  if (str <= 0 && edgeChoke <= 0) return;

  const totalPixels = width * height;
  const bgLum = (bgR + bgG + bgB) / 3;
  const isWhiteOrLightBg = bgLum > 190;

  // Pass 1: Multi-ring edge choke (Pruning outer 1-2px contaminated fringes touching transparency)
  // Especially effective on white backgrounds to eliminate AI mask dilation & halos
  if (edgeChoke > 0) {
    const chokeIterations = Math.min(4, Math.max(1, Math.round(edgeChoke)));
    const cutoff = isWhiteOrLightBg ? Math.min(85, 45 + edgeChoke * 18) : 38;

    for (let iter = 0; iter < chokeIterations; iter++) {
      const toChoke: number[] = [];
      const toAttenuate: { idx: number; factor: number }[] = [];

      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const idx = y * width + x;
          const a = data[idx * 4 + 3];
          if (a === 0) continue;

          // Check if touches transparency (8-neighborhood)
          let touchesZeroAlpha = false;
          for (let dy = -1; dy <= 1 && !touchesZeroAlpha; dy++) {
            const ny = y + dy;
            if (ny < 0 || ny >= height) continue;
            for (let dx = -1; dx <= 1; dx++) {
              const nx = x + dx;
              if (nx < 0 || nx >= width) continue;
              if (data[(ny * width + nx) * 4 + 3] === 0) {
                touchesZeroAlpha = true;
                break;
              }
            }
          }

          if (touchesZeroAlpha) {
            const r = data[idx * 4];
            const g = data[idx * 4 + 1];
            const b = data[idx * 4 + 2];
            const dist = Math.sqrt(colorDistSq(r, g, b, bgR, bgG, bgB));

            if (dist < cutoff * 0.70) {
              toChoke.push(idx);
            } else if (dist < cutoff) {
              const factor = (dist - cutoff * 0.70) / (cutoff * 0.30);
              toAttenuate.push({ idx, factor: Math.max(0.05, factor * 0.55) });
            }
          }
        }
      }

      for (const idx of toChoke) {
        data[idx * 4 + 3] = 0;
      }
      for (const item of toAttenuate) {
        data[item.idx * 4 + 3] = Math.round(data[item.idx * 4 + 3] * item.factor);
      }
    }
  }

  // Pass 2: Classify solid foreground vs boundary zone
  const isBoundary = new Uint8Array(totalPixels);
  const isSolidFg = new Uint8Array(totalPixels);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const alpha = data[idx * 4 + 3];
      if (alpha === 0) continue;

      if (alpha < 245) {
        isBoundary[idx] = 1;
      } else {
        // Check if touches transparency or semi-transparency within 2px
        let touchesTrans = false;
        for (let dy = -2; dy <= 2 && !touchesTrans; dy++) {
          const ny = y + dy;
          if (ny < 0 || ny >= height) continue;
          for (let dx = -2; dx <= 2; dx++) {
            const nx = x + dx;
            if (nx < 0 || nx >= width) continue;
            if (data[(ny * width + nx) * 4 + 3] < 200) {
              touchesTrans = true;
              break;
            }
          }
        }

        if (touchesTrans) {
          isBoundary[idx] = 2; // Outer solid edge layer
        } else {
          // Solid interior core
          const r = data[idx * 4];
          const g = data[idx * 4 + 1];
          const b = data[idx * 4 + 2];
          const dist = Math.sqrt(colorDistSq(r, g, b, bgR, bgG, bgB));
          if (dist > 35) {
            isSolidFg[idx] = 1;
          }
        }
      }
    }
  }

  // Pass 3: Chromaticity Inpainting / Foreground Bleed (Eradicates white halo from RGB channels)
  const searchRadius = Math.min(10, Math.max(4, Math.round(width / 120)));
  const outR = new Uint8ClampedArray(totalPixels);
  const outG = new Uint8ClampedArray(totalPixels);
  const outB = new Uint8ClampedArray(totalPixels);
  const modified = new Uint8Array(totalPixels);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const bType = isBoundary[idx];
      if (bType === 0) continue;

      const alphaVal = data[idx * 4 + 3];
      if (alphaVal === 0) continue;

      const r = data[idx * 4];
      const g = data[idx * 4 + 1];
      const b = data[idx * 4 + 2];
      const distToBg = Math.sqrt(colorDistSq(r, g, b, bgR, bgG, bgB));

      // Solid edge far from background doesn't need replacement
      if (bType === 2 && distToBg > 120) continue;

      let sumWeight = 0;
      let accumR = 0, accumG = 0, accumB = 0;

      for (let dy = -searchRadius; dy <= searchRadius; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= height) continue;
        for (let dx = -searchRadius; dx <= searchRadius; dx++) {
          const nx = x + dx;
          if (nx < 0 || nx >= width) continue;

          const nIdx = ny * width + nx;
          if (isSolidFg[nIdx]) {
            const nr = data[nIdx * 4];
            const ng = data[nIdx * 4 + 1];
            const nb = data[nIdx * 4 + 2];
            const dSq = dx * dx + dy * dy;
            const weight = 1 / (1 + dSq);

            accumR += nr * weight;
            accumG += ng * weight;
            accumB += nb * weight;
            sumWeight += weight;
          }
        }
      }

      // Fallback: If no deep solid found, search any pixel with high alpha and distance > 30
      if (sumWeight === 0) {
        for (let dy = -searchRadius; dy <= searchRadius; dy++) {
          const ny = y + dy;
          if (ny < 0 || ny >= height) continue;
          for (let dx = -searchRadius; dx <= searchRadius; dx++) {
            const nx = x + dx;
            if (nx < 0 || nx >= width) continue;

            const nIdx = ny * width + nx;
            if (data[nIdx * 4 + 3] >= 240) {
              const nr = data[nIdx * 4];
              const ng = data[nIdx * 4 + 1];
              const nb = data[nIdx * 4 + 2];
              const nDist = Math.sqrt(colorDistSq(nr, ng, nb, bgR, bgG, bgB));
              if (nDist > 30) {
                const dSq = dx * dx + dy * dy;
                const weight = 1 / (1 + dSq);
                accumR += nr * weight;
                accumG += ng * weight;
                accumB += nb * weight;
                sumWeight += weight;
              }
            }
          }
        }
      }

      if (sumWeight > 0) {
        const fgR = accumR / sumWeight;
        const fgG = accumG / sumWeight;
        const fgB = accumB / sumWeight;

        let replaceFactor = str;
        if (isWhiteOrLightBg) {
          if (distToBg < 65) {
            replaceFactor = 1.0; // 100% replace bleached halo pixel with real foreground color
          } else if (distToBg < 100) {
            replaceFactor = Math.min(1.0, str * 1.15);
          } else {
            replaceFactor = bType === 1 ? str : str * 0.85;
          }
        } else {
          replaceFactor = bType === 1 ? str : str * 0.85;
        }

        outR[idx] = Math.round(r * (1 - replaceFactor) + fgR * replaceFactor);
        outG[idx] = Math.round(g * (1 - replaceFactor) + fgG * replaceFactor);
        outB[idx] = Math.round(b * (1 - replaceFactor) + fgB * replaceFactor);
        modified[idx] = 1;
      }
    }
  }

  for (let i = 0; i < totalPixels; i++) {
    if (modified[i]) {
      data[i * 4] = outR[i];
      data[i * 4 + 1] = outG[i];
      data[i * 4 + 2] = outB[i];
    }
  }
}

/**
 * Compute edge barriers (Sobel gradient magnitude) to prevent background flood from bleeding into objects
 */
function computeGradientMap(srcData: Uint8ClampedArray, width: number, height: number): Float32Array {
  const gradients = new Float32Array(width * height);

  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = (y * width + x) * 4;

      // Luminance approximation
      const getLum = (offset: number) => {
        return (
          srcData[offset] * 0.299 +
          srcData[offset + 1] * 0.587 +
          srcData[offset + 2] * 0.114
        );
      };

      const lumL = getLum(idx - 4);
      const lumR = getLum(idx + 4);
      const lumU = getLum(idx - width * 4);
      const lumD = getLum(idx + width * 4);

      const dx = lumR - lumL;
      const dy = lumD - lumU;
      gradients[y * width + x] = Math.sqrt(dx * dx + dy * dy);
    }
  }

  return gradients;
}

/**
 * Execute Tree Foliage Background Removal
 * - Seamlessly extracts sky & background between leaves and fine branches.
 * - STRICTLY PRESERVES legitimate white/light regions of trunk, bark, flowers, and highlights.
 * - Eliminates white halos using edge color decontamination.
 */
type RGBColor = { r: number; g: number; b: number };

/**
 * Samples the image perimeter and creates a small color palette instead of
 * relying on a single average. This supports skies, walls and other backgrounds
 * whose colors vary across the frame.
 */
function buildFoliageBackgroundPalette(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  fallback: RGBColor
): RGBColor[] {
  const samples: RGBColor[] = [];
  const perimeter = Math.max(1, width * 2 + height * 2);
  const step = Math.max(1, Math.ceil(perimeter / 360));

  for (let x = 0; x < width; x += step) {
    const top = x * 4;
    const bottom = ((height - 1) * width + x) * 4;
    samples.push(
      { r: data[top], g: data[top + 1], b: data[top + 2] },
      { r: data[bottom], g: data[bottom + 1], b: data[bottom + 2] }
    );
  }
  for (let y = 0; y < height; y += step) {
    const left = y * width * 4;
    const right = (y * width + width - 1) * 4;
    samples.push(
      { r: data[left], g: data[left + 1], b: data[left + 2] },
      { r: data[right], g: data[right + 1], b: data[right + 2] }
    );
  }

  if (samples.length === 0) return [fallback];

  // Farthest-point seeding finds distinct perimeter tones (e.g. green and beige).
  const centers: RGBColor[] = [{ ...fallback }];
  const minimumSeparationSq = 48 * 48;

  while (centers.length < 4) {
    let farthest: RGBColor | null = null;
    let farthestDistance = 0;

    for (const sample of samples) {
      let nearestDistance = Number.POSITIVE_INFINITY;
      for (const center of centers) {
        const distance = colorDistSq(
          sample.r, sample.g, sample.b,
          center.r, center.g, center.b
        );
        nearestDistance = Math.min(nearestDistance, distance);
      }
      if (nearestDistance > farthestDistance) {
        farthestDistance = nearestDistance;
        farthest = sample;
      }
    }

    if (!farthest || farthestDistance < minimumSeparationSq) break;
    centers.push({ ...farthest });
  }

  // A few inexpensive k-means iterations refine the palette using only border pixels.
  let clusterCounts = new Array<number>(centers.length).fill(0);
  for (let iteration = 0; iteration < 6; iteration++) {
    const sums = centers.map(() => ({ r: 0, g: 0, b: 0, count: 0 }));

    for (const sample of samples) {
      let bestIndex = 0;
      let bestDistance = Number.POSITIVE_INFINITY;
      for (let i = 0; i < centers.length; i++) {
        const distance = colorDistSq(
          sample.r, sample.g, sample.b,
          centers[i].r, centers[i].g, centers[i].b
        );
        if (distance < bestDistance) {
          bestDistance = distance;
          bestIndex = i;
        }
      }

      const bucket = sums[bestIndex];
      bucket.r += sample.r;
      bucket.g += sample.g;
      bucket.b += sample.b;
      bucket.count++;
    }

    clusterCounts = sums.map((bucket) => bucket.count);
    for (let i = 0; i < centers.length; i++) {
      const bucket = sums[i];
      if (bucket.count > 0) {
        centers[i] = {
          r: bucket.r / bucket.count,
          g: bucket.g / bucket.count,
          b: bucket.b / bucket.count,
        };
      }
    }
  }

  return centers
    .map((color, index) => ({ color, count: clusterCounts[index] }))
    .filter((cluster) => cluster.count > 0)
    .sort((a, b) => b.count - a.count)
    .slice(0, 4)
    .map((cluster) => cluster.color);
}

function distanceToFoliagePalette(
  r: number,
  g: number,
  b: number,
  palette: RGBColor[]
): number {
  let nearest = Number.POSITIVE_INFINITY;
  for (const color of palette) {
    nearest = Math.min(
      nearest,
      colorDistSq(r, g, b, color.r, color.g, color.b)
    );
  }
  return Math.sqrt(nearest);
}

/**
 * Decontaminates foliage edges using the actual nearby source pixels that the
 * new mask made transparent. Unlike the old global despill, this does not
 * assume that every edge touches the same background color.
 */
function decontaminateFoliageEdges(
  sourceData: Uint8ClampedArray,
  resultData: Uint8ClampedArray,
  width: number,
  height: number,
  strength: number
): void {
  const amount = Math.max(0, Math.min(1, strength));
  if (amount <= 0) return;

  const total = width * height;
  const alpha = new Uint8Array(total);
  for (let p = 0; p < total; p++) alpha[p] = resultData[p * 4 + 3];

  const radius = 3;
  const radiusSq = radius * radius;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const pos = y * width + x;
      const offset = pos * 4;
      const alphaByte = alpha[pos];
      if (alphaByte < 40 || alphaByte > 247) continue;

      let sumWeight = 0;
      let bgR = 0;
      let bgG = 0;
      let bgB = 0;

      for (let dy = -radius; dy <= radius; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= height) continue;
        for (let dx = -radius; dx <= radius; dx++) {
          const distanceSq = dx * dx + dy * dy;
          if (distanceSq === 0 || distanceSq > radiusSq) continue;
          const nx = x + dx;
          if (nx < 0 || nx >= width) continue;

          const neighbor = ny * width + nx;
          if (alpha[neighbor] > 12) continue;

          const neighborOffset = neighbor * 4;
          const weight = 1 / (1 + distanceSq);
          bgR += sourceData[neighborOffset] * weight;
          bgG += sourceData[neighborOffset + 1] * weight;
          bgB += sourceData[neighborOffset + 2] * weight;
          sumWeight += weight;
        }
      }

      if (sumWeight < 0.08) continue;
      bgR /= sumWeight;
      bgG /= sumWeight;
      bgB /= sumWeight;

      const a = alphaByte / 255;
      const confidence = Math.min(1, sumWeight / 0.35);
      const correction = amount * confidence;
      for (let channel = 0; channel < 3; channel++) {
        const background = channel === 0 ? bgR : channel === 1 ? bgG : bgB;
        const recovered = Math.max(
          0,
          Math.min(255, (sourceData[offset + channel] - background * (1 - a)) / a)
        );
        resultData[offset + channel] = Math.round(
          resultData[offset + channel] +
          (recovered - resultData[offset + channel]) * correction
        );
      }
    }
  }
}

/**
 * Foliage removal with topology-aware background detection.
 *
 * 1. Samples several background colors from the perimeter.
 * 2. Builds leaf/bark evidence from color contrast and local texture.
 * 3. Floods background regions with 8-connectivity, so diagonal openings
 *    between leaves and branches are not missed.
 * 4. Removes only small enclosed cavities surrounded mainly by leaves.
 *    Cavities surrounded by bark are retained as legitimate trunk details.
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

  const srcData = srcCtx.getImageData(0, 0, width, height).data;
  const tgtImgData = tgtCtx.createImageData(width, height);
  const tgtData = tgtImgData.data;
  tgtData.set(srcData);

  let fallbackColor = options.targetColor ?? detectBackgroundColor(srcData, width, height);
  if (options.clickPoint) {
    const cx = Math.max(0, Math.min(width - 1, Math.floor(options.clickPoint.x)));
    const cy = Math.max(0, Math.min(height - 1, Math.floor(options.clickPoint.y)));
    const offset = (cy * width + cx) * 4;
    fallbackColor = {
      r: srcData[offset],
      g: srcData[offset + 1],
      b: srcData[offset + 2],
    };
  }

  const palette = buildFoliageBackgroundPalette(srcData, width, height, fallbackColor);
  const penetration = Math.max(0, Math.min(100, options.cavityPenetration ?? 75));
  const baseTolerance = Math.max(12, options.tolerance * 2.4);
  const innerThreshold = baseTolerance * (0.82 + penetration * 0.0032);
  const outerThreshold = innerThreshold + Math.max(16, (options.feather || 2) * 8);
  const maxCavityArea = Math.max(
    4,
    Math.round((4 + penetration * 0.34) * Math.max(1, Math.sqrt(totalPixels / 1_000_000)))
  );
  const textureThreshold = 14 + (100 - penetration) * 0.07;
  const foregroundContrast = Math.max(20, innerThreshold * 0.45);

  // Local luminance gradients help retain textured leaves whose green color
  // happens to be close to a green background.
  const gradients = computeGradientMap(srcData, width, height);
  const leafSeeds = new Uint8Array(totalPixels);
  const barkSeeds = new Uint8Array(totalPixels);
  const candidate = new Uint8Array(totalPixels);
  const distanceMap = new Float32Array(totalPixels);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const pos = y * width + x;
      const offset = pos * 4;
      if (srcData[offset + 3] === 0) {
        tgtData[offset + 3] = 0;
        continue;
      }

      const r = srcData[offset];
      const g = srcData[offset + 1];
      const b = srcData[offset + 2];
      const distance = distanceToFoliagePalette(r, g, b, palette);
      distanceMap[pos] = distance;

      const leaf = isFoliage(r, g, b);
      const bark = isTreeBark(r, g, b);
      const textured = gradients[pos] >= textureThreshold;
      const distinctFromBackground = distance >= foregroundContrast;

      if (leaf && (distinctFromBackground || textured)) leafSeeds[pos] = 1;
      if (bark && (distinctFromBackground || textured)) barkSeeds[pos] = 1;

      if (
        distance <= outerThreshold &&
        leafSeeds[pos] === 0 &&
        barkSeeds[pos] === 0
      ) {
        candidate[pos] = 1;
      }
    }
  }

  // Label each 8-connected background component and inspect what surrounds it.
  // The queue is reused for every component to keep memory bounded.
  const queue = new Int32Array(totalPixels);
  for (let start = 0; start < totalPixels; start++) {
    if (candidate[start] !== 1) continue;

    let head = 0;
    let tail = 0;
    let touchesBorder = false;
    let leafContact = 0;
    let barkContact = 0;
    queue[tail++] = start;
    candidate[start] = 2;

    while (head < tail) {
      const pos = queue[head++];
      const x = pos % width;
      const y = Math.floor(pos / width);
      if (x === 0 || y === 0 || x === width - 1 || y === height - 1) {
        touchesBorder = true;
      }

      for (let dy = -1; dy <= 1; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= height) continue;
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const nx = x + dx;
          if (nx < 0 || nx >= width) continue;
          const neighbor = ny * width + nx;

          if (candidate[neighbor] === 1) {
            candidate[neighbor] = 2;
            queue[tail++] = neighbor;
          } else if (candidate[neighbor] !== 2) {
            if (leafSeeds[neighbor]) leafContact++;
            if (barkSeeds[neighbor]) barkContact++;
          }
        }
      }
    }

    const protectedTrunkDetail =
      !touchesBorder &&
      barkContact >= 4 &&
      barkContact >= leafContact * 0.75;

    const smallLeafCavity =
      !touchesBorder &&
      tail <= maxCavityArea &&
      leafContact >= 4 &&
      leafContact >= barkContact * 1.5;

    let action: 'remove' | 'protect' | 'preserve' = 'preserve';
    if (touchesBorder || smallLeafCavity) action = 'remove';
    else if (protectedTrunkDetail) action = 'protect';

    for (let componentIndex = 0; componentIndex < tail; componentIndex++) {
      const pos = queue[componentIndex];
      const offset = pos * 4;
      const distance = distanceMap[pos];

      if (action === 'protect' || action === 'preserve') {
        tgtData[offset + 3] = 255;
      } else if (distance <= innerThreshold) {
        tgtData[offset + 3] = 0;
      } else {
        const t = (distance - innerThreshold) / (outerThreshold - innerThreshold);
        const smooth = t * t * (3 - 2 * t);
        tgtData[offset + 3] = Math.max(0, Math.min(255, Math.round(smooth * 255)));
      }
    }
  }

  const despillStrength = options.despillStrength !== undefined
    ? options.despillStrength / 100
    : 0.7;
  decontaminateFoliageEdges(srcData, tgtData, width, height, despillStrength);

  tgtCtx.putImageData(tgtImgData, 0, 0);

  if (options.feather > 0) {
    applyAlphaFeather(tgtCtx, width, height, Math.min(2, options.feather));
  }
}

/**
 * Execute Hair & Fine Strand Matting with Continuous Alpha and Color Decontamination
 */
export function executeHairMatting(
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

  tgtData.set(srcData);

  let bgR = 255, bgG = 255, bgB = 255;
  if (options.targetColor) {
    bgR = options.targetColor.r;
    bgG = options.targetColor.g;
    bgB = options.targetColor.b;
  } else if (options.clickPoint) {
    const cx = Math.floor(options.clickPoint.x);
    const cy = Math.floor(options.clickPoint.y);
    const idx = (cy * width + cx) * 4;
    bgR = srcData[idx];
    bgG = srcData[idx + 1];
    bgB = srcData[idx + 2];
  } else {
    const detected = detectBackgroundColor(srcData, width, height);
    bgR = detected.r;
    bgG = detected.g;
    bgB = detected.b;
  }

  const tol = options.tolerance;
  const bgLum = (bgR + bgG + bgB) / 3;
  const isWhiteBg = bgLum > 195;
  const innerThreshold = isWhiteBg ? Math.max(48, tol * 2.6) : Math.max(30, tol * 2.2);
  const outerThreshold = innerThreshold + Math.max(22, (options.feather || 2.5) * 15);
  const despillStr = (options.despillStrength !== undefined ? options.despillStrength : 90) / 100;
  const edgeChoke = options.edgeChoke !== undefined ? options.edgeChoke : 1.2;
  const protectWhite = options.protectWhiteObjects !== false;

  const totalPixels = width * height;
  const isExternalBg = new Uint8Array(totalPixels);

  if (protectWhite) {
    // Perimeter flood connectivity: Background must be reachable from image borders
    const queue: number[] = [];

    // Seed top and bottom borders
    for (let x = 0; x < width; x++) {
      const topIdx = x;
      const topDist = Math.sqrt(colorDistSq(srcData[topIdx * 4], srcData[topIdx * 4 + 1], srcData[topIdx * 4 + 2], bgR, bgG, bgB));
      if (topDist <= outerThreshold) {
        isExternalBg[topIdx] = 1;
        queue.push(x, 0);
      }

      const botIdx = (height - 1) * width + x;
      const botDist = Math.sqrt(colorDistSq(srcData[botIdx * 4], srcData[botIdx * 4 + 1], srcData[botIdx * 4 + 2], bgR, bgG, bgB));
      if (botDist <= outerThreshold) {
        isExternalBg[botIdx] = 1;
        queue.push(x, height - 1);
      }
    }

    // Seed left and right borders
    for (let y = 1; y < height - 1; y++) {
      const leftIdx = y * width;
      const leftDist = Math.sqrt(colorDistSq(srcData[leftIdx * 4], srcData[leftIdx * 4 + 1], srcData[leftIdx * 4 + 2], bgR, bgG, bgB));
      if (leftDist <= outerThreshold) {
        isExternalBg[leftIdx] = 1;
        queue.push(0, y);
      }

      const rightIdx = y * width + (width - 1);
      const rightDist = Math.sqrt(colorDistSq(srcData[rightIdx * 4], srcData[rightIdx * 4 + 1], srcData[rightIdx * 4 + 2], bgR, bgG, bgB));
      if (rightDist <= outerThreshold) {
        isExternalBg[rightIdx] = 1;
        queue.push(width - 1, y);
      }
    }

    let head = 0;
    while (head < queue.length) {
      const cx = queue[head++];
      const cy = queue[head++];

      const neighbors = [
        [cx + 1, cy],
        [cx - 1, cy],
        [cx, cy + 1],
        [cx, cy - 1],
      ];

      for (const [nx, ny] of neighbors) {
        if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
          const nPos = ny * width + nx;
          if (!isExternalBg[nPos]) {
            const nIdx = nPos * 4;
            const d = Math.sqrt(colorDistSq(srcData[nIdx], srcData[nIdx + 1], srcData[nIdx + 2], bgR, bgG, bgB));
            if (d <= outerThreshold) {
              isExternalBg[nPos] = 1;
              queue.push(nx, ny);
            }
          }
        }
      }
    }

    // Assign alpha with white object protection
    for (let i = 0; i < totalPixels; i++) {
      const pIdx = i * 4;
      const r = srcData[pIdx];
      const g = srcData[pIdx + 1];
      const b = srcData[pIdx + 2];
      const dist = Math.sqrt(colorDistSq(r, g, b, bgR, bgG, bgB));

      if (isExternalBg[i]) {
        if (dist <= innerThreshold) {
          tgtData[pIdx + 3] = 0;
        } else if (dist < outerThreshold) {
          const t = (dist - innerThreshold) / (outerThreshold - innerThreshold);
          const alphaSmooth = t * t * (3 - 2 * t);
          tgtData[pIdx + 3] = Math.min(255, Math.max(0, Math.round(alphaSmooth * 255)));
        } else {
          tgtData[pIdx + 3] = 255;
        }
      } else {
        // Internal region protected! Preserves white shirts, teeth, eyes, and highlights
        tgtData[pIdx + 3] = 255;
      }
    }
  } else {
    // Standard global distance when protection is disabled
    for (let i = 0; i < totalPixels; i++) {
      const pIdx = i * 4;
      const r = srcData[pIdx];
      const g = srcData[pIdx + 1];
      const b = srcData[pIdx + 2];
      const dist = Math.sqrt(colorDistSq(r, g, b, bgR, bgG, bgB));

      if (dist <= innerThreshold) {
        tgtData[pIdx + 3] = 0;
      } else if (dist < outerThreshold) {
        const t = (dist - innerThreshold) / (outerThreshold - innerThreshold);
        const alphaSmooth = t * t * (3 - 2 * t);
        tgtData[pIdx + 3] = Math.min(255, Math.max(0, Math.round(alphaSmooth * 255)));
      } else {
        tgtData[pIdx + 3] = 255;
      }
    }
  }

  // Write the newly calculated matte before applying feathering. The old
  // order feathered the previous/empty canvas and copied it over this result.
  tgtCtx.putImageData(tgtImgData, 0, 0);

  if (options.feather > 0) {
    applyAlphaFeather(tgtCtx, width, height, Math.min(2, options.feather));
    const feathered = tgtCtx.getImageData(0, 0, width, height);
    tgtData.set(feathered.data);
  }

  // Decontaminate hair boundaries to completely eradicate white/light halo
  decontaminateEdges(tgtData, width, height, bgR, bgG, bgB, despillStr, edgeChoke);

  tgtCtx.putImageData(tgtImgData, 0, 0);
}

/**
 * Execute Global Color Removal
 */
export function executeGlobalColorRemoval(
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

  tgtData.set(srcData);

  let targetR = 255, targetG = 255, targetB = 255;
  if (options.targetColor) {
    targetR = options.targetColor.r;
    targetG = options.targetColor.g;
    targetB = options.targetColor.b;
  } else if (options.clickPoint) {
    const cx = Math.floor(options.clickPoint.x);
    const cy = Math.floor(options.clickPoint.y);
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

  const tolSquared = (options.tolerance * 2.55) ** 2;
  const featherDist = Math.max(1, options.tolerance * 0.35 + (options.feather || 2) * 5);
  const despillStr = (options.despillStrength || 65) / 100;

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

  decontaminateEdges(tgtData, width, height, targetR, targetG, targetB, despillStr, options.edgeChoke ?? 1.2);

  tgtCtx.putImageData(tgtImgData, 0, 0);

  if (options.feather > 0) {
    applyAlphaFeather(tgtCtx, width, height, options.feather);
  }
}

/**
 * Feather alpha boundary pixels to eliminate jagged edges
 */
export function applyAlphaFeather(ctx: CanvasRenderingContext2D, width: number, height: number, radius: number): void {
  const imgData = ctx.getImageData(0, 0, width, height);
  const data = imgData.data;
  const alphaCopy = new Uint8ClampedArray(width * height);

  for (let i = 0; i < alphaCopy.length; i++) {
    alphaCopy[i] = data[i * 4 + 3];
  }

  const r = Math.min(2, Math.max(1, Math.round(radius)));

  for (let y = r; y < height - r; y++) {
    for (let x = r; x < width - r; x++) {
      const currentIdx = y * width + x;
      const currentAlpha = alphaCopy[currentIdx];

      if (currentAlpha > 0 && currentAlpha < 255) {
        let sum = 0;
        let count = 0;

        for (let dy = -r; dy <= r; dy++) {
          for (let dx = -r; dx <= r; dx++) {
            sum += alphaCopy[(y + dy) * width + (x + dx)];
            count++;
          }
        }

        data[currentIdx * 4 + 3] = Math.round(sum / count);
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);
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
          tgtData.data[localIdx + 3] = 0;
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
    // Contiguous wand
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

    const startX = Math.floor(options.clickPoint.x);
    const startY = Math.floor(options.clickPoint.y);

    if (startX >= 0 && startX < width && startY >= 0 && startY < height) {
      const startIdx = (startY * width + startX) * 4;
      const targetR = srcData[startIdx];
      const targetG = srcData[startIdx + 1];
      const targetB = srcData[startIdx + 2];

      const tolSquared = (options.tolerance * 2.55) ** 2;
      const visited = new Uint8Array(width * height);
      const queue: number[] = [startX, startY];
      visited[startY * width + startX] = 1;

      while (queue.length > 0) {
        const cy = queue.pop()!;
        const cx = queue.pop()!;
        const idx = (cy * width + cx) * 4;
        tgtData[idx + 3] = 0;

        const neighbors = [
          [cx + 1, cy],
          [cx - 1, cy],
          [cx, cy + 1],
          [cx, cy - 1],
        ];

        for (const [nx, ny] of neighbors) {
          if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
            const nPos = ny * width + nx;
            if (!visited[nPos]) {
              visited[nPos] = 1;
              const nIdx = nPos * 4;
              const dist = colorDistSq(
                srcData[nIdx],
                srcData[nIdx + 1],
                srcData[nIdx + 2],
                targetR,
                targetG,
                targetB
              );
              if (dist <= tolSquared) {
                queue.push(nx, ny);
              }
            }
          }
        }
      }

      decontaminateEdges(tgtData, width, height, targetR, targetG, targetB, (options.despillStrength || 85) / 100, options.edgeChoke ?? 1.2);
      tgtCtx.putImageData(tgtImgData, 0, 0);

      if (options.feather > 0) {
        applyAlphaFeather(tgtCtx, width, height, options.feather);
      }
    }
  } else {
    executeFoliageTreeRemoval(sourceCanvas, targetCanvas, options);
  }
}
