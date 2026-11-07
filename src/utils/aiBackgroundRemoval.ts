interface OrtTensorLike {
  data: Float32Array;
}

interface OrtSessionLike {
  inputNames: string[];
  outputNames: string[];
  run(feeds: Record<string, OrtTensorLike>): Promise<Record<string, OrtTensorLike>>;
  release(): Promise<void>;
}

interface OrtRuntimeLike {
  env: {
    logLevel: string;
    wasm?: {
      wasmPaths?: string | { [name: string]: string };
      numThreads?: number;
      simd?: boolean;
    };
  };
  Tensor: new (type: 'float32', data: Float32Array, dims: number[]) => OrtTensorLike;
  InferenceSession: {
    create(
      model: Uint8Array,
      options: {
        executionProviders: string[];
        graphOptimizationLevel?: 'disabled' | 'basic' | 'extended' | 'all';
        logSeverityLevel?: 0 | 1 | 2 | 3 | 4;
      }
    ): Promise<OrtSessionLike>;
  };
}

export interface AIProgressStatus {
  stage: string;
  percent: number;
}

export type AIModelType = 'birefnet_lite_512';

const MODEL_REVISION = '18d56c586d2b29bb33a1a38a3a8bdaeec5c08e36';
const MODEL_FP16_URL = `https://huggingface.co/studioludens/birefnet-lite-512/resolve/${MODEL_REVISION}/onnx/model_fp16.onnx`;
const MODEL_FP32_URL = `https://huggingface.co/studioludens/birefnet-lite-512/resolve/${MODEL_REVISION}/onnx/model.onnx`;
const MODEL_SIZE = 512;
const PIXELS = MODEL_SIZE * MODEL_SIZE;

type RuntimeBundle = {
  ort: OrtRuntimeLike;
  session: OrtSessionLike;
  backend: 'webgpu' | 'wasm';
};

let webGpuRuntimePromise: Promise<RuntimeBundle> | null = null;
let wasmRuntimePromise: Promise<RuntimeBundle> | null = null;

function throwIfAborted(signal?: AbortSignal): void {
  if (!signal?.aborted) return;
  const error = new Error("Processamento cancelado.");
  error.name = "AbortError";
  throw error;
}

function report(
  callback: ((status: AIProgressStatus) => void) | undefined,
  stage: string,
  percent: number
): void {
  callback?.({ stage, percent: Math.max(0, Math.min(100, percent)) });
}

async function downloadModel(
  url: string,
  onProgress: ((status: AIProgressStatus) => void) | undefined,
  label: string,
  startPercent: number,
  endPercent: number,
  signal?: AbortSignal
): Promise<Uint8Array> {
  throwIfAborted(signal);
  const response = await fetch(url, { mode: 'cors', cache: 'force-cache', signal });
  if (!response.ok) {
    throw new Error(`Não foi possível baixar o modelo BiRefNet (HTTP ${response.status}).`);
  }

  const contentLength = Number(response.headers.get('content-length')) || 0;
  if (!response.body) {
    report(onProgress, label, startPercent);
    return new Uint8Array(await response.arrayBuffer());
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let loaded = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    throwIfAborted(signal);
    if (!value) continue;
    chunks.push(value);
    loaded += value.byteLength;

    const ratio = contentLength > 0 ? Math.min(1, loaded / contentLength) : 0;
    report(onProgress, label, startPercent + Math.round(ratio * (endPercent - startPercent)));
  }

  if (loaded === 0) {
    throw new Error('O arquivo do modelo BiRefNet veio vazio.');
  }

  const modelBytes = new Uint8Array(loaded);
  let offset = 0;
  for (const chunk of chunks) {
    modelBytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  report(onProgress, 'Modelo baixado. Preparando a rede neural...', endPercent);
  return modelBytes;
}

async function createWasmRuntime(
  onProgress?: (status: AIProgressStatus) => void,
  signal?: AbortSignal
): Promise<RuntimeBundle> {
  // @ts-expect-error onnxruntime-web 1.21 has declarations that TypeScript 7 cannot resolve through its exports map.
  const ort = (await import('onnxruntime-web')) as unknown as OrtRuntimeLike;
  ort.env.logLevel = 'error';
  if (!ort.env.wasm) ort.env.wasm = {};
  ort.env.wasm.wasmPaths = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.21.0/dist/';
  ort.env.wasm.numThreads = typeof crossOriginIsolated !== 'undefined' && crossOriginIsolated
    ? Math.max(1, Math.min(4, navigator.hardwareConcurrency || 4))
    : 1;
  ort.env.wasm.simd = true;

  report(onProgress, 'Preparando o BiRefNet para processamento por CPU...', 12);
  const model = await downloadModel(
    MODEL_FP32_URL,
    onProgress,
    'Baixando BiRefNet (modelo compatível com CPU)...',
    14,
    66,
    signal
  );

  try {
    const session = await ort.InferenceSession.create(model, {
      executionProviders: ['wasm'],
      graphOptimizationLevel: 'all',
      logSeverityLevel: 3,
    });
    report(onProgress, 'BiRefNet carregado. Analisando a imagem...', 70);
    return { ort, session, backend: 'wasm' };
  } catch (error) {
    throw new Error(
      `O navegador não conseguiu inicializar o BiRefNet via CPU: ${error instanceof Error ? error.message : String(error)}`
    );
  }
}

async function createWebGpuRuntime(
  onProgress?: (status: AIProgressStatus) => void,
  signal?: AbortSignal
): Promise<RuntimeBundle> {
  // @ts-expect-error onnxruntime-web 1.21 has declarations that TypeScript 7 cannot resolve through its exports map.
  const ort = (await import('onnxruntime-web/webgpu')) as unknown as OrtRuntimeLike;
  ort.env.logLevel = 'error';
  if (!ort.env.wasm) ort.env.wasm = {};
  ort.env.wasm.wasmPaths = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.21.0/dist/';
  ort.env.wasm.numThreads = typeof crossOriginIsolated !== 'undefined' && crossOriginIsolated
    ? Math.max(1, Math.min(4, navigator.hardwareConcurrency || 4))
    : 1;
  ort.env.wasm.simd = true;

  report(onProgress, 'Preparando o BiRefNet para aceleração pela GPU...', 12);
  const model = await downloadModel(
    MODEL_FP16_URL,
    onProgress,
    'Baixando BiRefNet otimizado para GPU...',
    14,
    66,
    signal
  );

  try {
    const session = await ort.InferenceSession.create(model, {
      executionProviders: ['webgpu'],
      graphOptimizationLevel: 'all',
      logSeverityLevel: 3,
    });
    report(onProgress, 'BiRefNet carregado com aceleração GPU. Analisando a imagem...', 70);
    return { ort, session, backend: 'webgpu' };
  } catch (error) {
    throw new Error(
      `A GPU não conseguiu inicializar o BiRefNet: ${error instanceof Error ? error.message : String(error)}`
    );
  }
}

async function getWasmRuntime(
  onProgress?: (status: AIProgressStatus) => void,
  signal?: AbortSignal
): Promise<RuntimeBundle> {
  if (!wasmRuntimePromise) {
    wasmRuntimePromise = createWasmRuntime(onProgress, signal).catch((error) => {
      wasmRuntimePromise = null;
      throw error;
    });
  }
  const runtime = await wasmRuntimePromise;
  report(onProgress, 'BiRefNet pronto. Analisando a imagem...', 70);
  return runtime;
}

async function getRuntime(
  onProgress?: (status: AIProgressStatus) => void,
  signal?: AbortSignal
): Promise<RuntimeBundle> {
  throwIfAborted(signal);
  const browserNavigator = typeof navigator !== 'undefined' ? navigator : null;
  const gpu = browserNavigator
    ? (browserNavigator as Navigator & { gpu?: { requestAdapter: () => Promise<unknown | null> } }).gpu
    : undefined;

  if (gpu) {
    try {
      const adapter = await gpu.requestAdapter();
      throwIfAborted(signal);
      if (adapter) {
        if (!webGpuRuntimePromise) {
          webGpuRuntimePromise = createWebGpuRuntime(onProgress, signal).catch((error) => {
            webGpuRuntimePromise = null;
            throw error;
          });
        }
        const runtime = await webGpuRuntimePromise;
        report(onProgress, 'BiRefNet pronto com aceleração GPU. Analisando a imagem...', 70);
        return runtime;
      }
    } catch (error) {
      throwIfAborted(signal);
      console.warn('BiRefNet WebGPU indisponível; tentando CPU/WASM.', error);
    }
  }

  return getWasmRuntime(onProgress, signal);
}

function sigmoid(value: number): number {
  if (value >= 0) {
    return 1 / (1 + Math.exp(-value));
  }
  const exp = Math.exp(value);
  return exp / (1 + exp);
}

async function toImageSource(
  source: File | Blob | HTMLImageElement | string
): Promise<{ image: CanvasImageSource; width: number; height: number; close: () => void }> {
  if (typeof source === 'string') {
    const response = await fetch(source, { mode: 'cors' });
    if (!response.ok) {
      throw new Error(`Não foi possível carregar a imagem de origem (HTTP ${response.status}).`);
    }
    const bitmap = await createImageBitmap(await response.blob());
    return {
      image: bitmap,
      width: bitmap.width,
      height: bitmap.height,
      close: () => bitmap.close(),
    };
  }

  if (typeof HTMLImageElement !== 'undefined' && source instanceof HTMLImageElement) {
    const width = source.naturalWidth || source.width;
    const height = source.naturalHeight || source.height;
    if (!width || !height) throw new Error('A imagem de origem ainda não terminou de carregar.');
    return { image: source, width, height, close: () => undefined };
  }

  const bitmap = await createImageBitmap(source);
  return {
    image: bitmap,
    width: bitmap.width,
    height: bitmap.height,
    close: () => bitmap.close(),
  };
}

function createModelInput(
  image: CanvasImageSource,
  onProgress?: (status: AIProgressStatus) => void
): Float32Array {
  const canvas = document.createElement('canvas');
  canvas.width = MODEL_SIZE;
  canvas.height = MODEL_SIZE;

  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('Não foi possível preparar a imagem para o BiRefNet.');

  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, 0, 0, MODEL_SIZE, MODEL_SIZE);
  const pixels = context.getImageData(0, 0, MODEL_SIZE, MODEL_SIZE).data;

  const input = new Float32Array(3 * PIXELS);
  const redOffset = 0;
  const greenOffset = PIXELS;
  const blueOffset = PIXELS * 2;

  for (let pixel = 0; pixel < PIXELS; pixel++) {
    const offset = pixel * 4;
    input[redOffset + pixel] = (pixels[offset] / 255 - 0.485) / 0.229;
    input[greenOffset + pixel] = (pixels[offset + 1] / 255 - 0.456) / 0.224;
    input[blueOffset + pixel] = (pixels[offset + 2] / 255 - 0.406) / 0.225;
  }

  report(onProgress, 'Imagem preparada. Calculando a máscara de transparência...', 73);
  return input;
}

async function runModel(
  runtime: RuntimeBundle,
  input: Float32Array,
  onProgress?: (status: AIProgressStatus) => void,
  signal?: AbortSignal
): Promise<Float32Array> {
  throwIfAborted(signal);
  const inputName = runtime.session.inputNames[0] || 'input_image';
  const outputName = runtime.session.outputNames[0];
  const tensor = new runtime.ort.Tensor('float32', input, [1, 3, MODEL_SIZE, MODEL_SIZE]);
  const outputs = await runtime.session.run({ [inputName]: tensor });
  throwIfAborted(signal);
  const output = outputs[outputName] || Object.values(outputs)[0];

  if (!output || output.data.length !== PIXELS) {
    throw new Error('O BiRefNet retornou uma máscara com dimensões inesperadas.');
  }

  report(onProgress, 'Refinando a máscara alfa...', 91);
  return output.data as Float32Array;
}

function createAlphaMask(logits: Float32Array): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = MODEL_SIZE;
  canvas.height = MODEL_SIZE;

  const context = canvas.getContext('2d');
  if (!context) throw new Error('Não foi possível gerar a máscara alfa.');

  const imageData = context.createImageData(MODEL_SIZE, MODEL_SIZE);
  for (let pixel = 0; pixel < PIXELS; pixel++) {
    const offset = pixel * 4;
    const alpha = Math.round(sigmoid(logits[pixel]) * 255);
    imageData.data[offset] = 255;
    imageData.data[offset + 1] = 255;
    imageData.data[offset + 2] = 255;
    imageData.data[offset + 3] = alpha;
  }

  context.putImageData(imageData, 0, 0);
  return canvas;
}

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Não foi possível gerar o PNG transparente.'));
    }, 'image/png');
  });
}

/**
 * Removes the background with BiRefNet Lite 512 ONNX directly in the browser.
 * WebGPU uses the 94 MB FP16 weights; unsupported devices fall back to the
 * 183 MB FP32 WASM model. Original image resolution is retained when applying
 * the predicted 512x512 alpha matte.
 */
export async function removeBackgroundWithAI(
  imageSource: File | Blob | HTMLImageElement | string,
  onProgress?: (status: AIProgressStatus) => void,
  _preferredModel: AIModelType = 'birefnet_lite_512',
  signal?: AbortSignal
): Promise<Blob> {
  let imageSourceInfo: Awaited<ReturnType<typeof toImageSource>> | null = null;

  try {
    throwIfAborted(signal);
    report(onProgress, 'Carregando a imagem...', 4);
    imageSourceInfo = await toImageSource(imageSource);
    throwIfAborted(signal);

    if (imageSourceInfo.width * imageSourceInfo.height > 20_000_000) {
      throw new Error('A imagem excede o limite de 20 megapixels para processamento seguro no navegador.');
    }

    const input = createModelInput(imageSourceInfo.image, onProgress);
    let runtime = await getRuntime(onProgress, signal);
    let logits: Float32Array;

    try {
      logits = await runModel(runtime, input, onProgress, signal);
    } catch (webGpuError) {
      throwIfAborted(signal);
      if (runtime.backend !== 'webgpu') throw webGpuError;

      console.warn('Falha na inferência WebGPU; repetindo com BiRefNet FP32 via WASM.', webGpuError);
      try {
        await runtime.session.release();
      } catch {
        // Continue to the CPU fallback even if GPU memory cleanup fails.
      }
      webGpuRuntimePromise = null;
      report(onProgress, 'A GPU não concluiu o processamento. Alternando para o modo compatível...', 18);
      runtime = await getWasmRuntime(onProgress, signal);
      throwIfAborted(signal);
      logits = await runModel(runtime, input, onProgress, signal);
    }

    throwIfAborted(signal);
    const mask = createAlphaMask(logits);
    const width = imageSourceInfo.width;
    const height = imageSourceInfo.height;
    const outputCanvas = document.createElement('canvas');
    outputCanvas.width = width;
    outputCanvas.height = height;

    const outputContext = outputCanvas.getContext('2d');
    if (!outputContext) {
      throw new Error('Não foi possível compor a imagem transparente.');
    }

    outputContext.drawImage(imageSourceInfo.image, 0, 0, width, height);
    outputContext.globalCompositeOperation = 'destination-in';
    outputContext.imageSmoothingEnabled = true;
    outputContext.imageSmoothingQuality = 'high';
    outputContext.drawImage(mask, 0, 0, width, height);
    outputContext.globalCompositeOperation = 'source-over';

    throwIfAborted(signal);
    report(onProgress, 'Recorte BiRefNet concluído!', 98);
    const result = await canvasToBlob(outputCanvas);
    throwIfAborted(signal);
    report(onProgress, 'Recorte concluído com sucesso!', 100);
    return result;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`BiRefNet não conseguiu processar esta imagem: ${message}`);
  } finally {
    imageSourceInfo?.close();
  }
}
