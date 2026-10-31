/**
 * Neural foliage segmentation + alpha matting.
 *
 * Runs entirely in the browser:
 * 1. SegFormer ADE20K identifies tree / plant / grass / palm / flower and sky.
 * 2. A semantic mask is converted into a three-level trimap.
 * 3. ViTMatte predicts continuous alpha values in the uncertain contour band.
 * 4. Foreground colours are decontaminated using nearby known background pixels.
 *
 * Models are loaded lazily from the Hugging Face Hub through Transformers.js.
 */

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

interface RawImageLike {
  data: Uint8Array | Uint8ClampedArray;
  width: number;
  height: number;
  channels: number;
  rgb(): RawImageLike;
}

interface ModelTensor {
  data: Float32Array | Uint8Array | Uint16Array;
  dims: number[];
}

interface TransformersRuntime {
  pipeline(
    task: string,
    modelId: string,
    options?: Record<string, unknown>
  ): Promise<(image: RawImageLike, options?: Record<string, unknown>) => Promise<SemanticMask[]>>;

  AutoProcessor: {
    from_pretrained(modelId: string): Promise<(image: RawImageLike, trimap: RawImageLike) => Promise<Record<string, unknown>>>;
  };

  VitMatteForImageMatting: {
    from_pretrained(modelId: string): Promise<(inputs: Record<string, unknown>) => Promise<{ alphas: ModelTensor }>>;
  };

  RawImage: {
    new(data: Uint8Array | Uint8ClampedArray, width: number, height: number, channels: number): RawImageLike;
    fromCanvas(canvas: HTMLCanvasElement): RawImageLike;
  };

  env?: {
    allowLocalModels?: boolean;
    backends?: {
      onnx?: {
        wasm?: {
          numThreads?: number;
          wasmPaths?: string | Record<string, string>;
        };
      };
    };
  };
}

interface FoliageModels {
  runtime: TransformersRuntime;
  segmenter: (image: RawImageLike, options?: Record<string, unknown>) => Promise<SemanticMask[]>;
  processor: (image: RawImageLike, trimap: RawImageLike) => Promise<Record<string, unknown>>;
  matteModel: (inputs: Record<string, unknown>) => Promise<{ alphas: ModelTensor }>;
}

const TRANSFORMERS_CDN = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1';
const SEGMENTATION_MODEL = 'Xenova/segformer-b0-finetuned-ade-512-512';
const MATTING_MODEL = 'Xenova/vitmatte-small-distinctions-646';
// Keep the ONNX WebAssembly loader and binary on the exact build used by Transformers.js 3.8.1.
const ONNX_RUNTIME_VERSION = '1.22.0-dev.20250409-89f8206ba4';
const MAX_PROCESSING_SIDE = 1024;
const TRIMAP_EDGE_RADIUS = 2;

let modelsPromise: Promise<FoliageModels> | null = null;

function report(
  callback: ((status: FoliageProgressStatus) => void) | undefined,
  stage: string,
  percent: number
): void {
  callback?.({ stage, percent: Math.max(0, Math.min(99, percent)) });
}

async function loadModels(
  onProgress?: (status: FoliageProgressStatus) => void
): Promise<FoliageModels> {
  if (!modelsPromise) {
    modelsPromise = (async () => {
      report(onProgress, 'Carregando o motor de IA para segmentação semântica...', 8);

      // Use the published browser ESM build. Keeping this as a runtime import
      // avoids adding ~20 MB to the initial ToolDev application bundle.
      const runtimeUrl: string = TRANSFORMERS_CDN;
      const runtime = await import(/* @vite-ignore */ runtimeUrl) as TransformersRuntime;

      if (runtime.env) {
        runtime.env.allowLocalModels = false;
        if (runtime.env.backends?.onnx?.wasm) {
          // A single WASM thread avoids cross-origin-isolation requirements.
          runtime.env.backends.onnx.wasm.numThreads = 1;

          // The runtime code is loaded from a CDN, so explicitly pin the .mjs
          // loader and .wasm binary to the same ONNX Runtime build. A mismatch
          // between these two files causes low-level errors such as
          // "f is not a function" inside ort-wasm-simd-threaded.mjs.
          runtime.env.backends.onnx.wasm.wasmPaths =
            `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ONNX_RUNTIME_VERSION}/dist/`;
        }
      }

      report(onProgress, 'Carregando a rede que reconhece árvores, plantas e céu...', 18);
      const segmenter = await runtime.pipeline('image-segmentation', SEGMENTATION_MODEL);

      report(onProgress, 'Carregando a rede de alpha matting para folhas e galhos...', 38);
      const processor = await runtime.AutoProcessor.from_pretrained(MATTING_MODEL);
      const matteModel = await runtime.VitMatteForImageMatting.from_pretrained(MATTING_MODEL);

      return { runtime, segmenter, processor, matteModel };
    })().catch((error) => {
      modelsPromise = null;
      throw error;
    });
  }

  return modelsPromise;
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
  edgeRadius = TRIMAP_EDGE_RADIUS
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

    const mask = segment.mask;    if (!mask || mask.width <= 0 || mask.height <= 0) continue;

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
 * Executes the complete neural workflow into targetCanvas.
 */
export async function executeFoliageNeuralMatting(
  sourceCanvas: HTMLCanvasElement,
  targetCanvas: HTMLCanvasElement,
  onProgress?: (status: FoliageProgressStatus) => void,
  despillStrength = 92
): Promise<void> {
  const sourceWidth = sourceCanvas.width;
  const sourceHeight = sourceCanvas.height;
  if (sourceWidth <= 0 || sourceHeight <= 0) {
    throw new Error('A imagem de origem está vazia.');
  }

  const sourceContext = sourceCanvas.getContext('2d', { willReadFrequently: true });
  const targetContext = targetCanvas.getContext('2d', { willReadFrequently: true });
  if (!sourceContext || !targetContext) {
    throw new Error('Não foi possível acessar os pixels da imagem.');
  }

  report(onProgress, 'Preparando a imagem para a segmentação...', 5);

  const scale = Math.min(1, MAX_PROCESSING_SIDE / Math.max(sourceWidth, sourceHeight));
  const processingWidth = Math.max(1, Math.round(sourceWidth * scale));
  const processingHeight = Math.max(1, Math.round(sourceHeight * scale));

  const processingCanvas = document.createElement('canvas');
  processingCanvas.width = processingWidth;
  processingCanvas.height = processingHeight;
  const processingContext = processingCanvas.getContext('2d', { willReadFrequently: true });
  if (!processingContext) throw new Error('Não foi possível preparar a imagem para a IA.');

  processingContext.imageSmoothingEnabled = true;
  processingContext.imageSmoothingQuality = 'high';
  processingContext.drawImage(sourceCanvas, 0, 0, processingWidth, processingHeight);

  let activeStage = 'Carregando os modelos de segmentação e alpha matting';
  try {
    const models = await loadModels(onProgress);
    const image = models.runtime.RawImage.fromCanvas(processingCanvas).rgb();

    activeStage = 'Executando a segmentação semântica da árvore e do céu';
    report(onProgress, 'Reconhecendo semanticamente árvore, folhas, galhos e céu...', 48);
    const segments = await models.segmenter(image, { subtask: 'semantic' });
    const trimapData = buildVegetationTrimap(processingWidth, processingHeight, segments);

    activeStage = 'Preparando o trimap para o ViTMatte';
    report(onProgress, 'Gerando o trimap: fundo, primeiro plano e bordas desconhecidas...', 62);
    const trimapImage = new models.runtime.RawImage(trimapData, processingWidth, processingHeight, 1);
    const inputs = await models.processor(image, trimapImage);

    activeStage = 'Calculando a transparência das folhas e dos galhos com ViTMatte';
    report(onProgress, 'Calculando a transparência individual das folhas e dos galhos...', 74);
    const { alphas } = await models.matteModel(inputs);
  const outputHeight = alphas.dims[2];
  const outputWidth = alphas.dims[3];
  if (!outputWidth || !outputHeight || alphas.data.length < outputWidth * outputHeight) {
    throw new Error('A rede de alpha matting retornou uma máscara inválida.');
  }

  // ViTMatte pads dimensions to multiples of 32. Crop that padding before
  // scaling the alpha channel back to the original photo resolution.
  const smallAlpha = new Uint8ClampedArray(processingWidth * processingHeight * 4);
  for (let y = 0; y < processingHeight; y++) {
    for (let x = 0; x < processingWidth; x++) {
      const modelIndex = y * outputWidth + x;
      const alphaValue = Math.max(0, Math.min(1, Number(alphas.data[modelIndex]) || 0));
      const pixel = (y * processingWidth + x) * 4;
      smallAlpha[pixel] = 255;
      smallAlpha[pixel + 1] = 255;
      smallAlpha[pixel + 2] = 255;
      smallAlpha[pixel + 3] = Math.round(alphaValue * 255);
    }
  }

  const alphaCanvas = document.createElement('canvas');
  alphaCanvas.width = processingWidth;
  alphaCanvas.height = processingHeight;
  const alphaContext = alphaCanvas.getContext('2d');
  if (!alphaContext) throw new Error('Não foi possível preparar a máscara alfa.');
  const smallAlphaImage = alphaContext.createImageData(processingWidth, processingHeight);
  smallAlphaImage.data.set(smallAlpha);
  alphaContext.putImageData(smallAlphaImage, 0, 0);

  const fullAlphaCanvas = document.createElement('canvas');
  fullAlphaCanvas.width = sourceWidth;
  fullAlphaCanvas.height = sourceHeight;
  const fullAlphaContext = fullAlphaCanvas.getContext('2d', { willReadFrequently: true });
  if (!fullAlphaContext) throw new Error('Não foi possível ampliar a máscara alfa.');

  fullAlphaContext.imageSmoothingEnabled = true;
  fullAlphaContext.imageSmoothingQuality = 'high';
  fullAlphaContext.drawImage(alphaCanvas, 0, 0, sourceWidth, sourceHeight);
  const resizedAlpha = fullAlphaContext.getImageData(0, 0, sourceWidth, sourceHeight).data;

  // Upscale the semantic trimap with nearest-neighbour sampling so known
  // background pockets remain transparent and the matte controls only edges.
  const fullTrimap = new Uint8Array(sourceWidth * sourceHeight);
  const predictedAlpha = new Uint8ClampedArray(sourceWidth * sourceHeight);
  for (let y = 0; y < sourceHeight; y++) {
    const sourceY = Math.min(processingHeight - 1, Math.floor((y / sourceHeight) * processingHeight));
    for (let x = 0; x < sourceWidth; x++) {
      const sourceX = Math.min(processingWidth - 1, Math.floor((x / sourceWidth) * processingWidth));
      const destination = y * sourceWidth + x;
      const sourcePixel = sourceY * processingWidth + sourceX;
      fullTrimap[destination] = trimapData[sourcePixel];
      predictedAlpha[destination] = resizedAlpha[destination * 4 + 3];
    }
  }

  report(onProgress, 'Removendo contaminação de cor azul/verde das bordas...', 91);
  const sourcePixels = sourceContext.getImageData(0, 0, sourceWidth, sourceHeight);
  const resultPixels = composeFoliageMatte(
    sourcePixels.data,
    predictedAlpha,
    fullTrimap,
    sourceWidth,
    sourceHeight,
    despillStrength
  );

  targetCanvas.width = sourceWidth;
  targetCanvas.height = sourceHeight;
  const finalContext = targetCanvas.getContext('2d');
  if (!finalContext) throw new Error('Não foi possível escrever o resultado no canvas.');
  const finalImage = finalContext.createImageData(sourceWidth, sourceHeight);
  finalImage.data.set(resultPixels);
  finalContext.putImageData(finalImage, 0, 0);

    report(onProgress, 'Recorte neural concluído.', 100);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    console.error(`[Vazar Folhas] Falha na etapa: ${activeStage}`, error);
    throw new Error(`${activeStage}: ${detail}`);
  }
}