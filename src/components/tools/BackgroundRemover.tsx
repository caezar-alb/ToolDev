import React, { useEffect, useState } from "react";
import { Download, ImagePlus, LoaderCircle, ShieldCheck, Sparkles, X } from "lucide-react";
import type { RawImage } from "@huggingface/transformers";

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

async function applyMaskToOriginal(image: ImageBitmap, maskedImage: RawImage): Promise<Blob> {
  if (maskedImage.channels !== 4) {
    throw new Error("O modelo retornou uma máscara incompatível.");
  }

  const maskCanvas = document.createElement("canvas");
  maskCanvas.width = maskedImage.width;
  maskCanvas.height = maskedImage.height;
  const outputCanvas = document.createElement("canvas");
  outputCanvas.width = image.width;
  outputCanvas.height = image.height;

  try {
    const maskContext = maskCanvas.getContext("2d");
    const outputContext = outputCanvas.getContext("2d");
    if (!maskContext || !outputContext) {
      throw new Error("O navegador não disponibilizou o Canvas 2D.");
    }

    const maskPixels = maskContext.createImageData(maskedImage.width, maskedImage.height);
    for (let pixel = 0; pixel < maskedImage.width * maskedImage.height; pixel += 1) {
      const offset = pixel * 4;
      maskPixels.data[offset] = 255;
      maskPixels.data[offset + 1] = 255;
      maskPixels.data[offset + 2] = 255;
      maskPixels.data[offset + 3] = maskedImage.data[offset + 3];
    }
    maskContext.putImageData(maskPixels, 0, 0);

    outputContext.drawImage(image, 0, 0);
    outputContext.globalCompositeOperation = "destination-in";
    outputContext.imageSmoothingEnabled = true;
    outputContext.imageSmoothingQuality = "high";
    outputContext.drawImage(maskCanvas, 0, 0, image.width, image.height);

    return await canvasToPngBlob(outputCanvas);
  } finally {
    maskCanvas.width = 0;
    maskCanvas.height = 0;
    outputCanvas.width = 0;
    outputCanvas.height = 0;
  }
}

export const BackgroundRemover: React.FC = () => {
  const [file, setFile] = useState<File | null>(null);
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    return () => {
      if (sourceUrl) URL.revokeObjectURL(sourceUrl);
      if (resultUrl) URL.revokeObjectURL(resultUrl);
    };
  }, [sourceUrl, resultUrl]);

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
    setFile(next);
    setSourceUrl(URL.createObjectURL(next));
  };

  const removeBackground = async () => {
    if (!file || busy) return;
    setBusy(true);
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
      const resultBlob = await applyMaskToOriginal(image, maskedImage);
      setResultUrl(URL.createObjectURL(resultBlob));
      setStatus("Fundo removido localmente.");
    } catch (failure) {
      setError(failure instanceof Error
        ? `Não foi possível remover o fundo: ${failure.message}`
        : "Não foi possível remover o fundo neste navegador.");
      setStatus("");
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

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-12 text-neutral-100">
      <section className="rounded-3xl border border-[#26372d] bg-gradient-to-br from-[#14251c] to-[#111] p-7 sm:p-9">
        <div className="flex items-center gap-3 text-[#00e676]">
          <Sparkles className="h-5 w-5" />
          <span className="text-xs font-bold uppercase tracking-[.16em]">Processamento local</span>
        </div>
        <h1 className="mt-4 text-3xl font-black text-white sm:text-4xl">Removedor de fundo</h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-neutral-400">
          Remova o fundo com um modelo ISNet quantizado INT8 de aproximadamente 42 MiB.
          A imagem é reduzida para até 1024 px durante a análise, e o resultado mantém
          a resolução original. Na primeira vez, o modelo é baixado e armazenado em cache.
        </p>
      </section>

      <section className="rounded-2xl border border-[#292f2b] bg-[#181a19] p-5 sm:p-7">
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          id="bg-remover-input"
          onChange={(event) => selectFile(event.target.files?.[0])}
        />
        {!sourceUrl ? (
          <label
            htmlFor="bg-remover-input"
            className="flex min-h-64 cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-[#3b4c40] bg-[#111413] text-center hover:border-[#00e676]/60"
          >
            <ImagePlus className="h-9 w-9 text-[#00e676]" />
            <span className="mt-4 text-sm font-bold text-white">Escolha uma imagem</span>
            <span className="mt-2 text-xs text-neutral-500">PNG, JPG ou WebP · até 40 MB</span>
          </label>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            <div className="overflow-hidden rounded-xl border border-[#303833] bg-[#101311]">
              <div className="flex items-center justify-between border-b border-[#303833] px-3 py-2">
                <span className="text-xs font-bold">Original</span>
                <button
                  onClick={() => {
                    setFile(null);
                    setSourceUrl(null);
                    setResultUrl(null);
                    setStatus("");
                  }}
                  aria-label="Remover imagem"
                  className="text-neutral-500 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <img src={sourceUrl} alt="Imagem original" className="h-72 w-full object-contain" />
            </div>
            <div className="overflow-hidden rounded-xl border border-[#303833] bg-[#101311]">
              <div className="border-b border-[#303833] px-3 py-2 text-xs font-bold">Resultado transparente</div>
              {resultUrl ? (
                <img
                  src={resultUrl}
                  alt="Imagem sem fundo"
                  className="h-72 w-full object-contain [background-image:linear-gradient(45deg,#202522_25%,transparent_25%),linear-gradient(-45deg,#202522_25%,transparent_25%),linear-gradient(45deg,transparent_75%,#202522_75%),linear-gradient(-45deg,transparent_75%,#202522_75%)] [background-position:0_0,0_8px,8px_-8px,-8px_0] [background-size:16px_16px]"
                />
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
        {sourceUrl && (
          <div className="mt-5 flex flex-wrap gap-3">
            <button
              onClick={() => void removeBackground()}
              disabled={busy}
              className="inline-flex items-center gap-2 rounded-xl bg-[#00e676] px-5 py-3 text-xs font-black text-[#06130b] disabled:opacity-50"
            >
              {busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              {busy ? "Processando…" : "Remover fundo"}
            </button>
            {resultUrl && (
              <button
                onClick={download}
                className="inline-flex items-center gap-2 rounded-xl border border-[#00e676]/30 bg-[#00e676]/10 px-5 py-3 text-xs font-bold text-[#8affbf]"
              >
                <Download className="h-4 w-4" />
                Baixar PNG
              </button>
            )}
          </div>
        )}
      </section>

      <div className="flex items-start gap-3 rounded-xl border border-[#303833] bg-[#141816] p-4 text-[11px] leading-5 text-neutral-400">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#00e676]" />
        <p>
          A imagem é processada no seu dispositivo e não é enviada ao servidor. O modelo é INT8
          nos pesos, mas usa operações FP32; o uso real de memória varia conforme o navegador
          e o dispositivo. Cabelos, transparências e contornos finos podem exigir retoque manual.
        </p>
      </div>
    </div>
  );
};
