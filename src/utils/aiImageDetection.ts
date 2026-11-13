/**
 * Browser-local AI image classifier using ONNX Runtime Web.
 * The selected image is decoded and classified on-device. Only the public ONNX
 * model is downloaded from Hugging Face; the user's image is never uploaded.
 *
 * Model: jacoballessio/ai-image-detect-distilled (MIT), ONNX export by ONNX Community.
 * This is an experimental signal, not proof of provenance or authenticity.
 */
export type ImageDetectorClassification = "ai" | "real" | "inconclusive";

export interface ImageDetectorProgress {
  stage: string;
  percent: number;
}

export interface ImageDetectorResult {
  classification: ImageDetectorClassification;
  aiScore: number;
  realScore: number;
  width: number;
  height: number;
  metadataFound: boolean;
  softwareMarkers: string[];
  c2paMarkerFound: boolean;
  modelName: string;
  modelRevision: string;
  smallImageWarning: boolean;
}

interface OrtTensorLike {
  data: Float32Array | Int32Array | BigInt64Array;
}
interface OrtSessionLike {
  inputNames: string[];
  outputNames: string[];
  run(feeds: Record<string, OrtTensorLike>): Promise<Record<string, OrtTensorLike>>;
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
  Tensor: new (type: "float32", data: Float32Array, dims: number[]) => OrtTensorLike;
  InferenceSession: {
    create(
      model: Uint8Array,
      options: {
        executionProviders: string[];
        graphOptimizationLevel?: "disabled" | "basic" | "extended" | "all";
        logSeverityLevel?: 0 | 1 | 2 | 3 | 4;
      }
    ): Promise<OrtSessionLike>;
  };
}
interface RuntimeBundle {
  ort: OrtRuntimeLike;
  session: OrtSessionLike;
}

const MODEL_NAME = "AI Image Detect Distilled";
const MODEL_REVISION = "7f067e23521eeb6d6525221af82c613fb746aaff";
const MODEL_URL =
  "https://huggingface.co/onnx-community/ai-image-detect-distilled-ONNX/resolve/" +
  MODEL_REVISION +
  "/onnx/model_quantized.onnx";
const MODEL_INPUT_SIZE = 224;
const MODEL_PIXELS = MODEL_INPUT_SIZE * MODEL_INPUT_SIZE;
const CLASSIFICATION_THRESHOLD = 0.65;

let runtimePromise: Promise<RuntimeBundle> | null = null;

function report(
  callback: ((status: ImageDetectorProgress) => void) | undefined,
  stage: string,
  percent: number
): void {
  callback?.({ stage, percent: Math.max(0, Math.min(100, percent)) });
}

async function downloadModel(
  callback?: (status: ImageDetectorProgress) => void
): Promise<Uint8Array> {
  report(callback, "Baixando o modelo local de análise (aprox. 15 MB)...", 6);
  const response = await fetch(MODEL_URL, {
    mode: "cors",
    cache: "force-cache",
  });
  if (!response.ok) {
    throw new Error(
      "Não foi possível baixar o modelo de análise (HTTP " + response.status + "). Verifique sua conexão e tente novamente."
    );
  }

  const contentLength = Number(response.headers.get("content-length")) || 0;
  if (!response.body) {
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (!bytes.length) throw new Error("O arquivo do modelo veio vazio.");
    report(callback, "Modelo baixado. Preparando o mecanismo...", 62);
    return bytes;
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let loaded = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    chunks.push(value);
    loaded += value.byteLength;
    const ratio = contentLength > 0 ? Math.min(1, loaded / contentLength) : 0;
    report(
      callback,
      "Baixando o modelo local de análise...",
      6 + Math.round(ratio * 54)
    );
  }

  if (!loaded) throw new Error("O arquivo do modelo veio vazio.");
  const modelBytes = new Uint8Array(loaded);
  let offset = 0;
  for (const chunk of chunks) {
    modelBytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  report(callback, "Modelo baixado. Preparando o mecanismo...", 62);
  return modelBytes;
}

async function createRuntime(
  callback?: (status: ImageDetectorProgress) => void
): Promise<RuntimeBundle> {
  // @ts-expect-error onnxruntime-web 1.21 exports map is not resolved by TypeScript 7.
  const ort = (await import("onnxruntime-web")) as unknown as OrtRuntimeLike;
  ort.env.logLevel = "error";
  if (!ort.env.wasm) ort.env.wasm = {};
  ort.env.wasm.wasmPaths = "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.21.0/dist/";
  ort.env.wasm.numThreads =
    typeof crossOriginIsolated !== "undefined" && crossOriginIsolated
      ? Math.max(1, Math.min(4, navigator.hardwareConcurrency || 4))
      : 1;
  ort.env.wasm.simd = true;

  const modelBytes = await downloadModel(callback);
  report(callback, "Inicializando a rede neural no navegador...", 68);
  const session = await ort.InferenceSession.create(modelBytes, {
    executionProviders: ["wasm"],
    graphOptimizationLevel: "all",
    logSeverityLevel: 3,
  });
  report(callback, "Modelo pronto. Preparando a imagem...", 78);
  return { ort, session };
}

async function getRuntime(
  callback?: (status: ImageDetectorProgress) => void
): Promise<RuntimeBundle> {
  if (!runtimePromise) {
    runtimePromise = createRuntime(callback).catch((error) => {
      runtimePromise = null;
      throw error;
    });
  } else {
    report(callback, "Reutilizando o modelo já carregado...", 72);
  }
  return runtimePromise;
}

function decodeMetadataChunks(bytes: Uint8Array): string[] {
  const decoder = new TextDecoder("latin1");
  const chunks: string[] = [];
  const push = (start: number, end: number) => {
    if (end > start && end - start <= 2 * 1024 * 1024) {
      chunks.push(decoder.decode(bytes.subarray(start, end)));
    }
  };

  // JPEG: inspect APP1/APP11/APP13 and comment segments (EXIF/XMP/JUMBF).
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    let offset = 2;
    while (offset + 4 <= bytes.length) {
      if (bytes[offset] !== 0xff) {
        offset++;
        continue;
      }
      while (offset < bytes.length && bytes[offset] === 0xff) offset++;
      if (offset >= bytes.length) break;
      const marker = bytes[offset++];
      if (marker === 0xd9 || marker === 0xda) break;
      if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
      if (offset + 2 > bytes.length) break;
      const length = (bytes[offset] << 8) | bytes[offset + 1];
      if (length < 2 || offset + length > bytes.length) break;
      const payloadStart = offset + 2;
      const payloadEnd = offset + length;
      if ([0xe1, 0xeb, 0xed, 0xfe].includes(marker)) push(payloadStart, payloadEnd);
      offset += length;
    }
    return chunks;
  }

  // PNG: read textual, EXIF and JUMBF-related chunks only.
  const isPng =
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47;
  if (isPng) {
    let offset = 8;
    while (offset + 12 <= bytes.length) {
      const length =
        bytes[offset] * 0x1000000 +
        bytes[offset + 1] * 0x10000 +
        bytes[offset + 2] * 0x100 +
        bytes[offset + 3];
      if (length < 0 || offset + 12 + length > bytes.length) break;
      const type = decoder.decode(bytes.subarray(offset + 4, offset + 8));
      if (["tEXt", "iTXt", "eXIf", "caBX"].includes(type)) {
        push(offset + 8, offset + 8 + length);
      }
      offset += 12 + length;
      if (type === "IEND") break;
    }
    return chunks;
  }

  // WebP: inspect EXIF and XMP chunks.
  if (
    bytes.length >= 12 &&
    decoder.decode(bytes.subarray(0, 4)) === "RIFF" &&
    decoder.decode(bytes.subarray(8, 12)) === "WEBP"
  ) {
    let offset = 12;
    while (offset + 8 <= bytes.length) {
      const type = decoder.decode(bytes.subarray(offset, offset + 4));
      const length =
        bytes[offset + 4] |
        (bytes[offset + 5] << 8) |
        (bytes[offset + 6] << 16) |
        (bytes[offset + 7] << 24);
      if (length < 0 || offset + 8 + length > bytes.length) break;
      if (["EXIF", "XMP ", "ICCP"].includes(type)) {
        push(offset + 8, offset + 8 + length);
      }
      offset += 8 + length + (length % 2);
    }
  }
  return chunks;
}

function inspectMetadata(bytes: Uint8Array): {
  metadataFound: boolean;
  softwareMarkers: string[];
  c2paMarkerFound: boolean;
} {
  const metadataParts = decodeMetadataChunks(bytes);
  const text = metadataParts.join("\n").toLowerCase();
  const knownMarkers: Array<{ label: string; tokens: string[] }> = [
    { label: "Midjourney", tokens: ["midjourney"] },
    { label: "Stable Diffusion", tokens: ["stable diffusion", "stable-diffusion", "stabilityai"] },
    { label: "ComfyUI", tokens: ["comfyui"] },
    { label: "DALL·E / OpenAI", tokens: ["dall-e", "dall·e", "dalle"] },
    { label: "Adobe Firefly", tokens: ["adobe firefly", "firefly"] },
    { label: "FLUX", tokens: ["black forest labs", "flux.1", "flux-dev", "flux-schnell"] },
    { label: "Ideogram", tokens: ["ideogram"] },
    { label: "Leonardo AI", tokens: ["leonardo.ai", "leonardo ai"] },
    { label: "NovelAI", tokens: ["novelai"] },
    { label: "Automatic1111", tokens: ["automatic1111", "automatic111"] },
    { label: "InvokeAI", tokens: ["invokeai"] },
  ];
  const softwareMarkers = knownMarkers
    .filter((marker) => marker.tokens.some((token) => text.includes(token)))
    .map((marker) => marker.label);

  return {
    metadataFound: metadataParts.length > 0,
    softwareMarkers,
    c2paMarkerFound: /c2pa|content credentials|jumbf/.test(text),
  };
}

function softmaxPair(logitA: number, logitB: number): [number, number] {
  const max = Math.max(logitA, logitB);
  const a = Math.exp(logitA - max);
  const b = Math.exp(logitB - max);
  const total = a + b;
  if (!Number.isFinite(total) || total <= 0) {
    throw new Error("O modelo retornou uma pontuação inválida.");
  }
  return [a / total, b / total];
}

export interface ImageDiagnosticVariant {
  label: string;
  file: File;
}

/**
 * Creates controlled, browser-local variants to measure how sensitive the
 * classifier is to common image transformations. These variants are diagnostic
 * probes only; they do not improve or validate the classifier's accuracy.
 */
export async function createImageDiagnosticVariants(
  source: File
): Promise<ImageDiagnosticVariant[]> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(source);
  } catch {
    throw new Error("O navegador não conseguiu preparar as versões de teste.");
  }

  try {
    if (!bitmap.width || !bitmap.height || bitmap.width > 16000 || bitmap.height > 16000) {
      throw new Error("As dimensões da imagem são inválidas ou grandes demais.");
    }

    // Limit temporary canvas memory. The classifier later scales each variant to 224 × 224.
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));

    const render = (filter: string): HTMLCanvasElement => {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Não foi possível criar as versões de teste.");
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = "high";
      context.filter = filter;
      context.drawImage(bitmap, 0, 0, width, height);
      context.filter = "none";
      return canvas;
    };

    const toFile = (canvas: HTMLCanvasElement, label: string, quality: number) =>
      new Promise<File>((resolve, reject) => {
        canvas.toBlob(
          (blob) => {
            if (!blob) {
              reject(new Error("Não foi possível gerar a versão: " + label));
              return;
            }
            resolve(new File([blob], "diagnostico-" + label + ".jpg", {
              type: "image/jpeg",
              lastModified: Date.now(),
            }));
          },
          "image/jpeg",
          quality
        );
      });

    const variants: ImageDiagnosticVariant[] = [];
    const definitions = [
      { label: "JPEG 90% (compressão leve)", filter: "none", quality: 0.9 },
      { label: "JPEG 65% (compressão forte)", filter: "none", quality: 0.65 },
      { label: "Brilho +8%", filter: "brightness(1.08)", quality: 0.92 },
      { label: "Brilho -8%", filter: "brightness(0.92)", quality: 0.92 },
      { label: "Contraste +12%", filter: "contrast(1.12)", quality: 0.92 },
      { label: "Contraste -12%", filter: "contrast(0.88)", quality: 0.92 },
    ];

    for (const definition of definitions) {
      variants.push({
        label: definition.label,
        file: await toFile(
          render(definition.filter),
          definition.label.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
          definition.quality
        ),
      });
    }

    // A lower-resolution copy checks whether downscaling changes the prediction.
    const reducedCanvas = document.createElement("canvas");
    reducedCanvas.width = Math.max(1, Math.round(width * 0.5));
    reducedCanvas.height = Math.max(1, Math.round(height * 0.5));
    const reducedContext = reducedCanvas.getContext("2d");
    if (!reducedContext) throw new Error("Não foi possível criar a versão redimensionada.");
    reducedContext.imageSmoothingEnabled = true;
    reducedContext.imageSmoothingQuality = "high";
    reducedContext.drawImage(bitmap, 0, 0, reducedCanvas.width, reducedCanvas.height);
    variants.push({
      label: "Redimensionada para 50%",
      file: await toFile(reducedCanvas, "redimensionada-50", 0.9),
    });

    return variants;
  } finally {
    bitmap.close();
  }
}

export async function detectAiImage(
  file: File,
  callback?: (status: ImageDetectorProgress) => void
): Promise<ImageDetectorResult> {
  if (file.size <= 0) throw new Error("O arquivo selecionado está vazio.");
  if (file.size > 12 * 1024 * 1024) throw new Error("A imagem ultrapassa o limite de 12 MB.");

  report(callback, "Lendo metadados e preparando a imagem...", 3);
  const fileBytes = new Uint8Array(await file.arrayBuffer());
  const metadata = inspectMetadata(fileBytes);

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("O navegador não conseguiu abrir esta imagem. Tente um JPG, PNG ou WebP válido.");
  }

  const width = bitmap.width;
  const height = bitmap.height;
  if (!width || !height || width > 16000 || height > 16000) {
    bitmap.close();
    throw new Error("As dimensões da imagem são inválidas ou grandes demais.");
  }

  const canvas = document.createElement("canvas");
  canvas.width = MODEL_INPUT_SIZE;
  canvas.height = MODEL_INPUT_SIZE;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) {
    bitmap.close();
    throw new Error("Não foi possível preparar a imagem neste navegador.");
  }

  context.drawImage(bitmap, 0, 0, MODEL_INPUT_SIZE, MODEL_INPUT_SIZE);
  bitmap.close();
  const pixels = context.getImageData(0, 0, MODEL_INPUT_SIZE, MODEL_INPUT_SIZE).data;
  const input = new Float32Array(3 * MODEL_PIXELS);

  // ViT preprocessor: RGB 224x224, rescale to [0,1], normalize with mean/std 0.5.
  for (let pixel = 0; pixel < MODEL_PIXELS; pixel++) {
    const source = pixel * 4;
    input[pixel] = (pixels[source] / 255 - 0.5) / 0.5;
    input[MODEL_PIXELS + pixel] = (pixels[source + 1] / 255 - 0.5) / 0.5;
    input[2 * MODEL_PIXELS + pixel] = (pixels[source + 2] / 255 - 0.5) / 0.5;
  }

  report(callback, "Executando o classificador local...", 82);
  const runtime = await getRuntime(callback);
  const inputName = runtime.session.inputNames[0];
  const outputName = runtime.session.outputNames[0];
  if (!inputName || !outputName) {
    throw new Error("O modelo carregado não possui entradas e saídas compatíveis.");
  }

  const tensor = new runtime.ort.Tensor(
    "float32",
    input,
    [1, 3, MODEL_INPUT_SIZE, MODEL_INPUT_SIZE]
  );
  const output = await runtime.session.run({ [inputName]: tensor });
  const logits = output[outputName]?.data;
  if (!logits || logits.length < 2) {
    throw new Error("O modelo retornou uma resposta inesperada.");
  }

  // Model card: class 0 = fake/AI, class 1 = real.
  const [aiProbability, realProbability] = softmaxPair(
    Number(logits[0]),
    Number(logits[1])
  );
  const classification: ImageDetectorClassification =
    aiProbability >= CLASSIFICATION_THRESHOLD
      ? "ai"
      : realProbability >= CLASSIFICATION_THRESHOLD
        ? "real"
        : "inconclusive";

  report(callback, "Análise concluída.", 100);
  return {
    classification,
    aiScore: Math.round(aiProbability * 100),
    realScore: Math.round(realProbability * 100),
    width,
    height,
    metadataFound: metadata.metadataFound,
    softwareMarkers: metadata.softwareMarkers,
    c2paMarkerFound: metadata.c2paMarkerFound,
    modelName: MODEL_NAME,
    modelRevision: MODEL_REVISION,
    smallImageWarning: width < MODEL_INPUT_SIZE || height < MODEL_INPUT_SIZE,
  };
}
