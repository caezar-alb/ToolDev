import React, { useEffect, useRef, useState } from "react";
import { Download, Eraser, ImagePlus, LoaderCircle, Paintbrush, ShieldCheck, Sparkles, X } from "lucide-react";
import type { RawImage } from "@huggingface/transformers";
import { trackToolEvent } from '../../utils/analytics';

const MODEL_ID = "xrds/isnet-general-onnx-int8";
const MODEL_REVISION = "71eff2372ec9c8edbc6ca637ded591423d23b65a";
const MAX_FILE_SIZE = 40 * 1024 * 1024;
const MAX_INFERENCE_EDGE = 1024;

type ModelProgress = {
  status: string;
  file?: string;
  progress?: number;
};

type ModelProgressCallback = (progress: ModelProgress) => void;

const createBackgroundRemovalPipeline = async (onProgress: ModelProgressCallback) => {
  const { pipeline } = await import("@huggingface/transformers");
  return pipeline("background-removal", MODEL_ID, {
    device: "wasm",
    dtype: "q8",
    revision: MODEL_REVISION,
    progress_callback: onProgress,
  });
};

let backgroundRemovalPipeline: ReturnType<typeof createBackgroundRemovalPipeline> | undefined;

function getBackgroundRemovalPipeline(onProgress: ModelProgressCallback) {
  if (!backgroundRemovalPipeline) {
    backgroundRemovalPipeline = createBackgroundRemovalPipeline(onProgress);
    void backgroundRemovalPipeline.catch(() => {
      backgroundRemovalPipeline = undefined;
    });
  }
  return backgroundRemovalPipeline;
}

function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error("O navegador não conseguiu preparar a imagem."));
        return;
      }
      resolve(blob);
    }, "image/png");
  });
}

async function resizeForInference(image: ImageBitmap): Promise<{ blob: Blob; width: number; height: number }> {
  const scale = Math.min(1, MAX_INFERENCE_EDGE / Math.max(image.width, image.height));
  const width = Math.max(1, Math.round(image.width * scale));
  const height = Math.max(1, Math.round(image.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;

  try {
    const context = canvas.getContext("2d");
    if (!context) {
      throw new Error("O navegador não disponibilizou o Canvas 2D.");
    }
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "high";
    context.drawImage(image, 0, 0, width, height);
    return {
      blob: await canvasToPngBlob(canvas),
      width,
      height,
    };
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

function createEditableMask(image: ImageBitmap, maskedImage: RawImage): HTMLCanvasElement {
  if (maskedImage.channels !== 4) {
    throw new Error("O modelo retornou uma máscara incompatível.");
  }

  const scaledMaskCanvas = document.createElement("canvas");
  scaledMaskCanvas.width = maskedImage.width;
  scaledMaskCanvas.height = maskedImage.height;
  const maskCanvas = document.createElement("canvas");
  maskCanvas.width = image.width;
  maskCanvas.height = image.height;

  try {
    const scaledMaskContext = scaledMaskCanvas.getContext("2d");
    const maskContext = maskCanvas.getContext("2d");
    if (!scaledMaskContext || !maskContext) {
      throw new Error("O navegador não disponibilizou o Canvas 2D.");
    }

    const maskPixels = scaledMaskContext.createImageData(maskedImage.width, maskedImage.height);
    for (let pixel = 0; pixel < maskedImage.width * maskedImage.height; pixel += 1) {
      const offset = pixel * 4;
      maskPixels.data[offset] = 255;
      maskPixels.data[offset + 1] = 255;
      maskPixels.data[offset + 2] = 255;
      maskPixels.data[offset + 3] = maskedImage.data[offset + 3];
    }
    scaledMaskContext.putImageData(maskPixels, 0, 0);
    maskContext.imageSmoothingEnabled = true;
    maskContext.imageSmoothingQuality = "high";
    maskContext.drawImage(scaledMaskCanvas, 0, 0, image.width, image.height);
    return maskCanvas;
  } catch (error) {
    maskCanvas.width = 0;
    throw error;
  } finally {
    scaledMaskCanvas.width = 0;
    scaledMaskCanvas.height = 0;
  }
}

async function applyMaskToOriginal(image: ImageBitmap, maskCanvas: HTMLCanvasElement): Promise<Blob> {
  const outputCanvas = document.createElement("canvas");
  outputCanvas.width = image.width;
  outputCanvas.height = image.height;

  try {
    const outputContext = outputCanvas.getContext("2d");
    if (!outputContext) {
      throw new Error("O navegador não disponibilizou o Canvas 2D.");
    }

    outputContext.drawImage(image, 0, 0);
    outputContext.globalCompositeOperation = "destination-in";
    outputContext.imageSmoothingEnabled = true;
    outputContext.imageSmoothingQuality = "high";
    outputContext.drawImage(maskCanvas, 0, 0);

    return await canvasToPngBlob(outputCanvas);
  } finally {
    outputCanvas.width = 0;
    outputCanvas.height = 0;
  }
}

function drawMaskedPreview(image: ImageBitmap, maskCanvas: HTMLCanvasElement, preview: HTMLCanvasElement): void {
  if (preview.width !== image.width || preview.height !== image.height) {
    preview.width = image.width;
    preview.height = image.height;
  }
  const context = preview.getContext("2d");
  if (!context) {
    throw new Error("O navegador não disponibilizou o Canvas 2D para a prévia editável.");
  }
  context.clearRect(0, 0, preview.width, preview.height);
  context.globalCompositeOperation = "source-over";
  context.drawImage(image, 0, 0);
  context.globalCompositeOperation = "destination-in";
  context.drawImage(maskCanvas, 0, 0);
  context.globalCompositeOperation = "source-over";
}

type BrushPoint = { x: number; y: number };
type BrushMode = "erase" | "restore";

export const BackgroundRemover: React.FC = () => {
  const [file, setFile] = useState<File | null>(null);
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [isEditingMask, setIsEditingMask] = useState(false);
  const [brushMode, setBrushMode] = useState<BrushMode>("erase");
  const [brushSize, setBrushSize] = useState(32);
  const [maskRevision, setMaskRevision] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const brushTrailCanvasRef = useRef<HTMLCanvasElement>(null);
  const imageBitmapRef = useRef<ImageBitmap | null>(null);
  const maskCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const paintingRef = useRef(false);
  const lastBrushPointRef = useRef<BrushPoint | null>(null);
  const renderRequestRef = useRef(0);

  useEffect(() => {
    return () => {
      if (sourceUrl) URL.revokeObjectURL(sourceUrl);
      if (resultUrl) URL.revokeObjectURL(resultUrl);
    };
  }, [sourceUrl, resultUrl]);

  useEffect(() => () => imageBitmapRef.current?.close(), []);

  useEffect(() => {
    const image = imageBitmapRef.current;
    const mask = maskCanvasRef.current;
    const preview = previewCanvasRef.current;
    if (!image || !mask || !preview || !resultUrl) return;

    try {
      drawMaskedPreview(image, mask, preview);
    } catch (previewError) {
      setError(previewError instanceof Error
        ? previewError.message
        : "Não foi possível atualizar a prévia editável.");
      return;
    }

    const trail = brushTrailCanvasRef.current;
    if (trail && (trail.width !== image.width || trail.height !== image.height)) {
      trail.width = image.width;
      trail.height = image.height;
    }
  }, [maskRevision, resultUrl]);

  const selectFile = (next?: File) => {
    if (!next) return;
    setError("");
    setResultUrl(null);
    if (!["image/png", "image/jpeg", "image/webp"].includes(next.type)) {
      setError("Escolha uma imagem PNG, JPG ou WebP.");
      return;
    }
    if (next.size > MAX_FILE_SIZE) {
      setError("A imagem precisa ter até 40 MB.");
      return;
    }
    renderRequestRef.current += 1;
    imageBitmapRef.current?.close();
    imageBitmapRef.current = null;
    maskCanvasRef.current = null;
    setIsEditingMask(false);
    setFile(next);
    setSourceUrl(URL.createObjectURL(next));
    setStatus("");
    setMaskRevision((revision) => revision + 1);
  };

  const getBrushPoint = (event: React.PointerEvent<HTMLCanvasElement>): BrushPoint | null => {
    const mask = maskCanvasRef.current;
    if (!mask) return null;
    const bounds = event.currentTarget.getBoundingClientRect();
    const scale = Math.min(bounds.width / mask.width, bounds.height / mask.height);
    const renderedWidth = mask.width * scale;
    const renderedHeight = mask.height * scale;
    const offsetX = (bounds.width - renderedWidth) / 2;
    const offsetY = (bounds.height - renderedHeight) / 2;
    const x = (event.clientX - bounds.left - offsetX) / scale;
    const y = (event.clientY - bounds.top - offsetY) / scale;
    if (x < 0 || y < 0 || x > mask.width || y > mask.height) return null;
    return { x, y };
  };

  const drawBrushPoint = (
    context: CanvasRenderingContext2D,
    point: BrushPoint,
    color: string | CanvasGradient | CanvasPattern
  ) => {
    context.beginPath();
    context.fillStyle = color;
    context.arc(point.x, point.y, brushSize / 2, 0, Math.PI * 2);
    context.fill();
  };

  const paintSegment = (from: BrushPoint, to: BrushPoint) => {
    const mask = maskCanvasRef.current;
    const trail = brushTrailCanvasRef.current;
    const maskContext = mask?.getContext("2d");
    const trailContext = trail?.getContext("2d");
    if (!mask || !maskContext || !trailContext) return;

    const restoring = brushMode === "restore";
    maskContext.globalCompositeOperation = restoring ? "source-over" : "destination-out";
    maskContext.strokeStyle = "#ffffff";
    maskContext.fillStyle = "#ffffff";
    maskContext.lineWidth = brushSize;
    maskContext.lineCap = "round";
    maskContext.lineJoin = "round";
    if (from.x === to.x && from.y === to.y) {
      maskContext.beginPath();
      maskContext.arc(from.x, from.y, brushSize / 2, 0, Math.PI * 2);
      maskContext.fill();
    } else {
      maskContext.beginPath();
      maskContext.moveTo(from.x, from.y);
      maskContext.lineTo(to.x, to.y);
      maskContext.stroke();
    }
    maskContext.globalCompositeOperation = "source-over";

    trailContext.strokeStyle = restoring ? "rgba(34, 197, 94, 0.45)" : "rgba(239, 68, 68, 0.45)";
    trailContext.fillStyle = restoring ? "rgba(34, 197, 94, 0.45)" : "rgba(239, 68, 68, 0.45)";
    trailContext.lineWidth = brushSize;
    trailContext.lineCap = "round";
    trailContext.lineJoin = "round";
    if (from.x === to.x && from.y === to.y) {
      drawBrushPoint(trailContext, from, trailContext.fillStyle);
    } else {
      trailContext.beginPath();
      trailContext.moveTo(from.x, from.y);
      trailContext.lineTo(to.x, to.y);
      trailContext.stroke();
    }
  };

  const updateEditedResult = async () => {
    const image = imageBitmapRef.current;
    const mask = maskCanvasRef.current;
    if (!image || !mask) return;
    const requestId = ++renderRequestRef.current;
    try {
      const preview = previewCanvasRef.current;
      if (preview) drawMaskedPreview(image, mask, preview);
      const blob = await applyMaskToOriginal(image, mask);
      if (requestId !== renderRequestRef.current) return;
      setResultUrl(URL.createObjectURL(blob));
      setMaskRevision((revision) => revision + 1);
      setStatus("Retoque aplicado à máscara.");
      setError("");
    } catch (failure) {
      setError(failure instanceof Error
        ? `Não foi possível atualizar a prévia: ${failure.message}`
        : "Não foi possível atualizar a prévia editada.");
    }
  };

  const startPainting = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!maskCanvasRef.current || busy) return;
    const point = getBrushPoint(event);
    if (!point) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    paintingRef.current = true;
    lastBrushPointRef.current = point;
    paintSegment(point, point);
  };

  const continuePainting = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!paintingRef.current) return;
    const point = getBrushPoint(event);
    const lastPoint = lastBrushPointRef.current;
    if (!point) {
      lastBrushPointRef.current = null;
      return;
    }
    if (!lastPoint) {
      lastBrushPointRef.current = point;
      paintSegment(point, point);
      return;
    }
    paintSegment(lastPoint, point);
    lastBrushPointRef.current = point;
  };

  const finishPainting = () => {
    if (!paintingRef.current) return;
    paintingRef.current = false;
    lastBrushPointRef.current = null;
    const trail = brushTrailCanvasRef.current;
    trail?.getContext("2d")?.clearRect(0, 0, trail.width, trail.height);
    void updateEditedResult();
  };

  const removeBackground = async () => {
    if (!file || busy) return;
    setBusy(true);
    trackToolEvent("tool_use", "background-remover", "Removedor de fundo", "remove_background");
    setIsEditingMask(false);
    setError("");
    setStatus("Preparando imagem para processamento (máximo 1024 px)...");

    let image: ImageBitmap | undefined;
    let remover: Awaited<ReturnType<typeof createBackgroundRemovalPipeline>> | undefined;
    try {
      image = await createImageBitmap(file, { imageOrientation: "from-image" });
      const inferenceImage = await resizeForInference(image);
      setStatus(`Analisando em ${inferenceImage.width} × ${inferenceImage.height} px...`);
      remover = await getBackgroundRemovalPipeline(({ status: progressStatus, file: modelFile, progress }) => {
        if (progressStatus === "progress" && modelFile?.includes("model_quantized.onnx") && progress !== undefined) {
          setStatus(`Baixando modelo quantizado INT8: ${Math.round(progress)}%`);
        }
      });
      setStatus("Executando o modelo quantizado no dispositivo...");

      const [maskedImage] = await remover(inferenceImage.blob);
      if (!maskedImage) {
        throw new Error("O modelo não retornou uma máscara para esta imagem.");
      }

      setStatus("Aplicando a máscara à imagem original...");
      const editableMask = createEditableMask(image, maskedImage);
      const resultBlob = await applyMaskToOriginal(image, editableMask);
      imageBitmapRef.current?.close();
      imageBitmapRef.current = image;
      image = undefined;
      maskCanvasRef.current = editableMask;
      const trail = brushTrailCanvasRef.current;
      if (trail) {
        trail.width = editableMask.width;
        trail.height = editableMask.height;
      }
      setResultUrl(URL.createObjectURL(resultBlob));
      setMaskRevision((revision) => revision + 1);
      setStatus("Fundo removido localmente.");
      trackToolEvent("tool_success", "background-remover", "Removedor de fundo", "remove_background");
    } catch (failure) {
      setError(failure instanceof Error
        ? `Não foi possível remover o fundo: ${failure.message}`
        : "Não foi possível remover o fundo neste navegador.");
      setStatus("");
      trackToolEvent("tool_error", "background-remover", "Removedor de fundo", "remove_background");
    } finally {
      image?.close();
      if (remover) {
        try {
          await remover.dispose();
        } catch (failure) {
          setError((previous) => previous
            ? `${previous} Também não foi possível liberar a memória do modelo.`
            : `A imagem foi processada, mas não foi possível liberar a memória do modelo: ${failure instanceof Error ? failure.message : "erro desconhecido"}`);
        } finally {
          backgroundRemovalPipeline = undefined;
        }
      }
      setBusy(false);
    }
  };

  const download = () => {
    if (!resultUrl) return;
    const link = document.createElement("a");
    link.href = resultUrl;
    link.download = `${file?.name.replace(/\.[^.]+$/, "") || "imagem"}-sem-fundo.png`;
    link.click();
  };

  const clearImage = () => {
    renderRequestRef.current += 1;
    imageBitmapRef.current?.close();
    imageBitmapRef.current = null;
    maskCanvasRef.current = null;
    setFile(null);
    setSourceUrl(null);
    setResultUrl(null);
    setIsEditingMask(false);
    setStatus("");
    setError("");
    if (fileInputRef.current) fileInputRef.current.value = "";
    setMaskRevision((revision) => revision + 1);
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-12 text-neutral-100">
      <section>
        <div className="flex items-center gap-3 text-[#00703a]">
          <Sparkles className="h-5 w-5" />
          <span className="text-xs font-bold uppercase tracking-[.16em]">Processamento local</span>
        </div>
        <h1 className="mt-3 text-3xl font-black text-white sm:text-4xl">Removedor de fundo</h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-neutral-400">
          Remova o fundo no próprio dispositivo. O modelo é baixado na primeira utilização.
        </p>
      </section>

      <section className="rounded-2xl border border-line-default bg-surface-card p-5 sm:p-7">
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          id="bg-remover-input"
          ref={fileInputRef}
          onChange={(event) => selectFile(event.target.files?.[0])}
        />
        {!sourceUrl ? (
          <label
            htmlFor="bg-remover-input"
            onDragEnter={(event) => {
              event.preventDefault();
              setIsDragging(true);
            }}
            onDragOver={(event) => {
              event.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={(event) => {
              event.preventDefault();
              setIsDragging(false);
            }}
            onDrop={(event) => {
              event.preventDefault();
              setIsDragging(false);
              selectFile(event.dataTransfer.files?.[0]);
            }}
            className={"flex min-h-64 cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed bg-surface-card text-center transition " +
              (isDragging ? "border-[#00703a] bg-[#00703a]/10" : "border-line-default hover:border-[#00703a]/60")}
          >
            <ImagePlus className="h-9 w-9 text-[#00703a]" />
            <span className="mt-4 text-sm font-bold text-white">Escolha uma imagem</span>
            <span className="mt-2 text-xs text-neutral-500">Arraste e solte ou clique para escolher · PNG, JPG ou WebP · até 40 MB</span>
          </label>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            <div className="overflow-hidden rounded-xl border border-line-default bg-surface-card">
              <div className="flex items-center justify-between border-b border-line-default px-3 py-2">
                <span className="text-xs font-bold">Original</span>
                <button
                  type="button"
                  onClick={clearImage}
                  disabled={busy}
                  aria-label="Remover imagem"
                  className="text-neutral-500 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <img src={sourceUrl} alt="Imagem original" className="h-72 w-full object-contain" />
            </div>
            <div className="overflow-hidden rounded-xl border border-line-default bg-surface-card">
              <div className="border-b border-line-default px-3 py-2 text-xs font-bold">Resultado transparente</div>
              {resultUrl ? (
                <div className="relative h-72 w-full overflow-hidden [background-image:linear-gradient(45deg,#181818_25%,transparent_25%),linear-gradient(-45deg,#181818_25%,transparent_25%),linear-gradient(45deg,transparent_75%,#181818_75%),linear-gradient(-45deg,transparent_75%,#181818_75%)] [background-position:0_0,0_8px,8px_-8px,-8px_0] [background-size:16px_16px]">
                  {isEditingMask && sourceUrl && (
                    <img
                      src={sourceUrl}
                      alt=""
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 h-full w-full object-contain opacity-[.18]"
                    />
                  )}
                  <canvas
                    ref={previewCanvasRef}
                    aria-label="Prévia da imagem com a máscara editada"
                    className="pointer-events-none absolute inset-0 h-full w-full object-contain"
                  />
                  <canvas
                    ref={brushTrailCanvasRef}
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 h-full w-full object-contain"
                  />
                  <canvas
                    aria-label={brushMode === "erase" ? "Pincel para apagar a máscara" : "Pincel para restaurar a máscara"}
                    onPointerDown={startPainting}
                    onPointerMove={continuePainting}
                    onPointerUp={finishPainting}
                    onPointerCancel={finishPainting}
                    onLostPointerCapture={finishPainting}
                    className={"absolute inset-0 h-full w-full touch-none object-contain " +
                      (isEditingMask ? "cursor-crosshair" : "pointer-events-none")}
                  />
                </div>
              ) : (
                <div className="flex h-72 items-center justify-center text-xs text-neutral-600">
                  A prévia transparente aparece aqui
                </div>
              )}
            </div>
          </div>
        )}
        {error && (
          <p role="alert" className="mt-4 rounded-lg border border-red-500/20 bg-red-500/[.06] p-3 text-xs text-red-200">
            {error}
          </p>
        )}
        {status && <p role="status" className="mt-3 text-xs text-neutral-400">{status}</p>}
        {resultUrl && (
          <div className="mt-5 space-y-3 rounded-xl border border-line-default bg-surface-card p-4">
            {!isEditingMask ? (
              <button
                type="button"
                onClick={() => setIsEditingMask(true)}
                className="inline-flex items-center gap-2 rounded-lg border border-[#00703a]/30 bg-[#00703a]/10 px-3 py-2 text-xs font-bold text-[#00703a] transition hover:bg-[#00703a]/20"
              >
                <Paintbrush className="h-4 w-4" />
                Editar máscara
              </button>
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="mr-1 text-xs font-bold text-white">Refinar máscara</span>
                  <button
                    type="button"
                    onClick={() => setBrushMode("erase")}
                    aria-pressed={brushMode === "erase"}
                    className={"inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-bold transition " +
                      (brushMode === "erase" ? "border-red-400/50 bg-red-500/10 text-red-300" : "border-line-default text-neutral-400 hover:text-white")}
                  >
                    <Eraser className="h-4 w-4" />
                    Apagar
                  </button>
                  <button
                    type="button"
                    onClick={() => setBrushMode("restore")}
                    aria-pressed={brushMode === "restore"}
                    className={"inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-bold transition " +
                      (brushMode === "restore" ? "border-green-400/50 bg-green-500/10 text-green-300" : "border-line-default text-neutral-400 hover:text-white")}
                  >
                    <Paintbrush className="h-4 w-4" />
                    Restaurar
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsEditingMask(false)}
                    className="ml-auto rounded-lg border border-line-default px-3 py-2 text-xs font-bold text-neutral-300 transition hover:text-white"
                  >
                    Concluir edição
                  </button>
                </div>
                <label className="flex items-center gap-3 text-xs text-neutral-400">
                  <span className="shrink-0">Tamanho do pincel</span>
                  <input
                    type="range"
                    min={4}
                    max={160}
                    value={brushSize}
                    onChange={(event) => setBrushSize(Number(event.target.value))}
                    className="min-w-0 flex-1 accent-[#00703a]"
                  />
                  <span className="w-12 text-right tabular-nums">{brushSize}px</span>
                </label>
                <p className="text-[11px] leading-5 text-neutral-500">
                  O original translúcido serve de guia. O traço colorido aparece somente enquanto você pinta; ao soltar, a alteração é aplicada à prévia.
                </p>
              </>
            )}
          </div>
        )}
        {sourceUrl && (
          <div className="mt-5 flex flex-wrap gap-3">
            <button
              onClick={() => void removeBackground()}
              disabled={busy}
              className="inline-flex items-center gap-2 rounded-xl bg-[#00703a] px-5 py-3 text-xs font-black text-white disabled:opacity-50"
            >
              {busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              {busy ? "Processando…" : "Remover fundo"}
            </button>
            {resultUrl && (
              <button
                onClick={download}
                className="inline-flex items-center gap-2 rounded-xl border border-[#00703a]/30 bg-[#00703a]/10 px-5 py-3 text-xs font-bold text-[#00703a]"
              >
                <Download className="h-4 w-4" />
                Baixar PNG
              </button>
            )}
          </div>
        )}
      </section>

      <div className="flex items-start gap-3 rounded-xl border border-line-default bg-surface-card p-4 text-[11px] leading-5 text-neutral-400">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#00703a]" />
        <p>
          A imagem é processada no seu dispositivo e não é enviada ao servidor. O modelo é INT8
          nos pesos, mas usa operações FP32; o uso real de memória varia conforme o navegador
          e o dispositivo. Cabelos, transparências e contornos finos podem exigir retoque manual.
        </p>
      </div>
    </div>
  );
};
