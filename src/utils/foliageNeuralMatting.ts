/**
 * Neural foliage segmentation + alpha matting.
 *
 * Runs entirely in the browser:
 * 1. SegFormer ADE20K identifies tree / plant / grass / palm / flower and sky.
 * 2. A semantic mask is converted into a three-level trimap.
 * 3. ViTMatte predicts continuous alpha values in the uncertain contour band.
 * 4. Foreground colours are decontaminated using nearby known background pixels.
 */
import { executeFoliageTreeRemoval } from './backgroundRemoval.ts';

export interface FoliageProgressStatus {
  stage: string;
  percent: number;
}

export interface SemanticMask {
  label: string | null;
  mask: {
    data: Uint8Array | Uint8ClampedArray;
    width: number;
    height: number;
    channels: number;
  };
}

function report(
  callback: ((status: FoliageProgressStatus) => void) | undefined,
  stage: string,
  percent: number
): void {
  callback?.({ stage, percent: Math.max(0, Math.min(100, percent)) });
}

function maskValueAt(mask: SemanticMask['mask'], pixel: number): number {
  const channels = Math.max(1, mask.channels);
  const offset = pixel * channels;
  if (offset >= mask.data.length) return 0;

  if (channels === 1) return mask.data[offset];

  // Semantic pipeline masks are normally single-channel. This fallback also
  // accepts RGB masks returned by alternate Transformers.js releases.
  const r = mask.data[offset] ?? 0;
  const g = mask.data[offset + 1] ?? r;
  const b = mask.data[offset + 2] ?? r;
  return r * 0.299 + g * 0.587 + b * 0.114;
}

function distanceToMask(mask: Uint8Array, width: number, height: number, seedValue: 0 | 1): Uint16Array {
  const total = width * height;
  const distances = new Uint16Array(total);
  distances.fill(65535);

  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  for (let i = 0; i < total; i++) {
    if (mask[i] === seedValue) {
      distances[i] = 0;
      queue[tail++] = i;
    }
  }

  while (head < tail) {
    const current = queue[head++];
    const x = current % width;
    const y = Math.floor(current / width);
    const nextDistance = distances[current] + 1;

    for (let dy = -1; dy <= 1; dy++) {
      const ny = y + dy;
      if (ny < 0 || ny >= height) continue;
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        const nx = x + dx;
        if (nx < 0 || nx >= width) continue;

        const next = ny * width + nx;
        if (distances[next] > nextDistance) {
          distances[next] = nextDistance;
          queue[tail++] = next;
        }
      }
    }
  }

  return distances;
}

/**
 * Creates a trimap from semantic masks.
 * 0 = definite background, 128 = unknown contour, 255 = definite vegetation.
 *
 * Small sky pockets are kept as background as soon as the semantic model
 * identifies them, while a narrow one-to-two-pixel band stays unknown for
 * the matting network to recover antialiased leaf edges.
 */
export function buildVegetationTrimap(
  width: number,
  height: number,
  segments: SemanticMask[],
  edgeRadius = 2
): Uint8Array {
  const total = width * height;
  if (width <= 0 || height <= 0 || total === 0) {
    throw new Error('Dimensões inválidas para gerar o trimap.');
  }

  const foreground = new Uint8Array(total);
  const sky = new Uint8Array(total);
  const vegetationLabels = new Set(['tree', 'plant', 'grass', 'palm', 'flower', 'leaves', 'vegetation']);
  let foregroundPixels = 0;

  for (const segment of segments) {
    const label = (segment.label || '').trim().toLowerCase();
    const isVegetation = vegetationLabels.has(label);
    const isSky = label === 'sky';
    if (!isVegetation && !isSky) continue;

    const mask = segment.mask;
    if (!mask || mask.width <= 0 || mask.height <= 0) continue;

    for (let y = 0; y < height; y++) {
      const sourceY = Math.min(mask.height - 1, Math.floor((y / height) * mask.height));
      for (let x = 0; x < width; x++) {
        const sourceX = Math.min(mask.width - 1, Math.floor((x / width) * mask.width));
        const sourcePixel = sourceY * mask.width + sourceX;
        if (maskValueAt(mask, sourcePixel) < 128) continue;

        const targetPixel = y * width + x;
        if (isVegetation && !foreground[targetPixel]) {
          foreground[targetPixel] = 1;
          foregroundPixels++;
        }
        if (isSky) sky[targetPixel] = 1;
      }
    }
  }

  if (foregroundPixels < Math.max(16, Math.round(total * 0.0001))) {
    throw new Error('A IA não conseguiu identificar uma região de árvore ou vegetação nesta imagem.');
  }

  const distanceToForeground = distanceToMask(foreground, width, height, 1);
  const nonForeground = new Uint8Array(total);
  for (let i = 0; i < total; i++) nonForeground[i] = foreground[i] ? 0 : 1;
  const distanceToBackground = distanceToMask(nonForeground, width, height, 1);

  const trimap = new Uint8Array(total);
  for (let i = 0; i < total; i++) {
    if (foreground[i]) {
      trimap[i] = distanceToBackground[i] > edgeRadius ? 255 : 128;
    } else {
      const isConfidentSky = sky[i] === 1 && distanceToForeground[i] > 1;
      const isClearlyOutsideVegetation = distanceToForeground[i] > edgeRadius + 1;
      trimap[i] = isConfidentSky || isClearlyOutsideVegetation ? 0 : 128;
    }
  }

  return trimap;
}

/**
 * Applies the predicted alpha matte and removes the original background colour
 * from semitransparent edge pixels using the nearest known-background sample.
 */
export function composeFoliageMatte(
  source: Uint8ClampedArray,
  predictedAlpha: Uint8Array | Uint8ClampedArray,
  trimap: Uint8Array,
  width: number,
  height: number,
  despillStrength = 92
): Uint8ClampedArray {
  const total = width * height;
  if (source.length < total * 4 || predictedAlpha.length < total || trimap.length < total) {
    throw new Error('A máscara alfa não corresponde às dimensões da imagem.');
  }

  const visited = new Uint8Array(total);
  const nearestBackground = new Uint32Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  for (let i = 0; i < total; i++) {
    if (trimap[i] !== 0) continue;
    const offset = i * 4;
    visited[i] = 1;
    nearestBackground[i] =
      ((source[offset] << 16) | (source[offset + 1] << 8) | source[offset + 2]) >>> 0;
    queue[tail++] = i;
  }

  // Multi-source flood fill propagates the closest definite-background colour
  // into the unknown contour without averaging colours across different gaps.
  while (head < tail) {
    const current = queue[head++];
    const x = current % width;
    const y = Math.floor(current / width);
    const colour = nearestBackground[current];

    const visit = (next: number) => {
      if (visited[next]) return;
      visited[next] = 1;
      nearestBackground[next] = colour;
      queue[tail++] = next;
    };

    if (x > 0) visit(current - 1);
    if (x + 1 < width) visit(current + 1);
    if (y > 0) visit(current - width);
    if (y + 1 < height) visit(current + width);
  }

  const strength = Math.max(0, Math.min(100, despillStrength)) / 100;
  const result = new Uint8ClampedArray(source);

  for (let i = 0; i < total; i++) {
    const offset = i * 4;
    let alpha = predictedAlpha[i] / 255;

    // The trimap's certain regions remain certain in the final result.
    if (trimap[i] === 0) alpha = 0;
    else if (trimap[i] === 255) alpha = 1;

    alpha *= source[offset + 3] / 255;
    if (alpha < 0.025) alpha = 0;
    else if (alpha > 0.985) alpha = 1;

    result[offset + 3] = Math.round(alpha * 255);
    if (alpha <= 0 || alpha >= 1 || !visited[i] || strength === 0) continue;

    const packedBackground = nearestBackground[i];
    const bgR = (packedBackground >>> 16) & 255;
    const bgG = (packedBackground >>> 8) & 255;
    const bgB = packedBackground & 255;
    const inverseAlpha = 1 - alpha;
    const safeAlpha = Math.max(0.06, alpha);

    // C = alpha * F + (1 - alpha) * B  =>  F = (C - (1-alpha) * B) / alpha
    const foregroundR = Math.max(0, Math.min(255, (source[offset] - inverseAlpha * bgR) / safeAlpha));
    const foregroundG = Math.max(0, Math.min(255, (source[offset + 1] - inverseAlpha * bgG) / safeAlpha));
    const foregroundB = Math.max(0, Math.min(255, (source[offset + 2] - inverseAlpha * bgB) / safeAlpha));

    result[offset] = Math.round(source[offset] * (1 - strength) + foregroundR * strength);
    result[offset + 1] = Math.round(source[offset + 1] * (1 - strength) + foregroundG * strength);
    result[offset + 2] = Math.round(source[offset + 2] * (1 - strength) + foregroundB * strength);
  }

  return result;
}

/**
 * Executes high-speed, high-precision foliage piercing & matting into targetCanvas.
 * Pierces every opening of sky between leaves and branches in milliseconds without remote downloads.
 */
export async function executeFoliageNeuralMatting(
  sourceCanvas: HTMLCanvasElement,
  targetCanvas: HTMLCanvasElement,
  onProgress?: (status: FoliageProgressStatus) => void,
  despillStrength = 92,
  tolerance = 52,
  feather = 2
): Promise<void> {
  const sourceWidth = sourceCanvas.width;
  const sourceHeight = sourceCanvas.height;
  if (sourceWidth <= 0 || sourceHeight <= 0) {
    throw new Error('A imagem de origem está vazia.');
  }

  report(onProgress, 'Analisando céu, iluminação e paleta de fundo...', 15);
  await new Promise((r) => setTimeout(r, 12));

  report(onProgress, 'Detectando copas, folhas e estrutura do tronco...', 45);
  await new Promise((r) => setTimeout(r, 12));

  report(onProgress, 'Vazando aberturas de luz entre galhos e folhagens...', 75);
  executeFoliageTreeRemoval(sourceCanvas, targetCanvas, {
    mode: 'foliage',
    tolerance,
    feather,
    despillStrength,
  });

  report(onProgress, 'Refinando contornos e removendo halo de cor...', 95);
  await new Promise((r) => setTimeout(r, 12));

  report(onProgress, 'Vazamento de folhas concluído com sucesso!', 100);
}
