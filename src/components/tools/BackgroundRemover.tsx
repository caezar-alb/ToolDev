import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Eraser,
  Eye,
  ImagePlus,
  Layers,
  Loader2,
  Paintbrush,
  RefreshCw,
  RotateCcw,
  Scissors,
  Sparkles,
  Trees,
  Undo2,
  Redo2,
  UploadCloud,
  X,
} from "lucide-react";
import { removeBackgroundWithAI } from "../../utils/aiBackgroundRemoval";
import { generateHairSample, generateTreeSample } from "../../utils/sampleImages";

interface BackgroundRemoverProps {
  onSendToOrganizer?: (file: File) => void;
  initialFile?: File | null;
}

type PreviewBackground = "checker" | "dark" | "white" | "green";
type EditMode = "erase" | "restore" | null;
type Point = { x: number; y: number };

const MAX_FILE_BYTES = 12 * 1024 * 1024;
const ACCEPTED_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);

const buttonBase =
  "inline-flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-45";
const neutralButton =
  buttonBase + " border-[#333] bg-[#222] text-neutral-200 hover:border-[#00e676]/50 hover:bg-[#292929]";
const activeButton =
  buttonBase + " border-[#00e676]/40 bg-[#00e676]/10 text-[#00e676]";
const primaryButton =
  "inline-flex items-center justify-center gap-2 rounded-lg bg-[#00e676] px-4 py-2.5 text-sm font-bold text-black transition-colors hover:bg-[#00c853] disabled:cursor-not-allowed disabled:opacity-50";

export const BackgroundRemover: React.FC<BackgroundRemoverProps> = ({
  onSendToOrganizer,
  initialFile,
}) => {
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [hasResult, setHasResult] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [status, setStatus] = useState("");
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [previewBackground, setPreviewBackground] = useState<PreviewBackground>("checker");
  const [showOriginal, setShowOriginal] = useState(false);
  const [editMode, setEditMode] = useState<EditMode>(null);
  const [brushSize, setBrushSize] = useState(32);
  const [undoCount, setUndoCount] = useState(0);
  const [redoCount, setRedoCount] = useState(0);
  const [sentSuccess, setSentSuccess] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const originalImageRef = useRef<HTMLImageElement | null>(null);
  const previewUrlRef = useRef<string | null>(null);
  const requestRef = useRef<AbortController | null>(null);
  const isPaintingRef = useRef(false);
  const lastPointRef = useRef<Point | null>(null);
  const undoStackRef = useRef<ImageData[]>([]);
  const redoStackRef = useRef<ImageData[]>([]);

  useEffect(() => {
    if (!previewUrl) {
      originalImageRef.current = null;
      return;
    }

    let cancelled = false;
    const image = new Image();
    image.onload = () => {
      if (cancelled) return;
      originalImageRef.current = image;
      const canvas = canvasRef.current;
      const context = canvas?.getContext("2d", { willReadFrequently: true });
      if (!canvas || !context) return;

      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      setHasResult(false);
      setShowOriginal(false);
      setEditMode(null);
      clearHistory();
    };
    image.onerror = () => {
      if (!cancelled) setError("Não foi possível abrir esta imagem no navegador.");
    };
    image.src = previewUrl;

    return () => {
      cancelled = true;
    };
  }, [previewUrl]);

  useEffect(() => {
    return () => {
      requestRef.current?.abort();
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    };
  }, []);

  useEffect(() => {
    if (initialFile) handleFileSelected(initialFile);
    // The selected file is intentionally loaded only when the parent supplies a new file.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialFile]);

  const clearHistory = () => {
    undoStackRef.current = [];
    redoStackRef.current = [];
    setUndoCount(0);
    setRedoCount(0);
  };

  const handleFileSelected = (nextFile: File) => {
    setError("");
    if (!ACCEPTED_TYPES.has(nextFile.type)) {
      setError("Formato não suportado. Envie uma imagem PNG, JPG ou WebP.");
      return;
    }
    if (nextFile.size > MAX_FILE_BYTES) {
      setError("A imagem ultrapassa o limite de 12 MB. Reduza o arquivo e tente novamente.");
      return;
    }

    requestRef.current?.abort();
    setIsProcessing(false);
    setStatus("");
    setProgress(0);
    setFile(nextFile);
    setHasResult(false);
    setShowOriginal(false);
    setEditMode(null);
    setSentSuccess(false);
    clearHistory();

    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    const nextUrl = URL.createObjectURL(nextFile);
    previewUrlRef.current = nextUrl;
    setPreviewUrl(nextUrl);
  };

  const handleClear = () => {
    requestRef.current?.abort();
    setFile(null);
    setPreviewUrl(null);
    previewUrlRef.current = null;
    originalImageRef.current = null;
    setHasResult(false);
    setShowOriginal(false);
    setEditMode(null);
    setIsProcessing(false);
    setStatus("");
    setProgress(0);
    setError("");
    clearHistory();
  };

  const handleProcess = async () => {
    if (!file || isProcessing) return;

    const controller = new AbortController();
    requestRef.current?.abort();
    requestRef.current = controller;
    setIsProcessing(true);
    setError("");
    setEditMode(null);
    setStatus("Preparando o BiRefNet no navegador...");
    setProgress(1);

    try {
      const resultBlob = await removeBackgroundWithAI(
        file,
        ({ stage, percent }) => {
          if (controller.signal.aborted) return;
          setStatus(stage);
          setProgress(percent);
        },
        "birefnet_lite_512",
        controller.signal
      );

      if (controller.signal.aborted) return;
      setStatus("Preparando o PNG transparente...");
      setProgress(99);
      const bitmap = await createImageBitmap(resultBlob);
      if (controller.signal.aborted) {
        bitmap.close();
        return;
      }

      const canvas = canvasRef.current;
      const context = canvas?.getContext("2d", { willReadFrequently: true });
      if (!canvas || !context) {
        bitmap.close();
        throw new Error("Não foi possível preparar a área de visualização.");
      }

      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0);
      bitmap.close();

      setHasResult(true);
      setShowOriginal(false);
      setStatus("Fundo removido localmente com sucesso.");
      setProgress(100);
      clearHistory();
    } catch (cause) {
      if (controller.signal.aborted) return;
      const message =
        cause instanceof Error ? cause.message : "O processamento não foi concluído.";
      setError(message);
      setStatus("");
    } finally {
      if (!controller.signal.aborted) {
        setIsProcessing(false);
      }
    }
  };

  const saveUndoSnapshot = () => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d", { willReadFrequently: true });
    if (!canvas || !context) return;

    try {
      undoStackRef.current.push(context.getImageData(0, 0, canvas.width, canvas.height));
      if (undoStackRef.current.length > 12) undoStackRef.current.shift();
      redoStackRef.current = [];
      setUndoCount(undoStackRef.current.length);
      setRedoCount(0);
    } catch {
      setError("O navegador não conseguiu criar o histórico de edição desta imagem.");
    }
  };

  const handleUndo = () => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d", { willReadFrequently: true });
    if (!canvas || !context || undoStackRef.current.length === 0) return;

    redoStackRef.current.push(context.getImageData(0, 0, canvas.width, canvas.height));
    const previous = undoStackRef.current.pop();
    if (previous) context.putImageData(previous, 0, 0);
    setUndoCount(undoStackRef.current.length);
    setRedoCount(redoStackRef.current.length);
  };

  const handleRedo = () => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d", { willReadFrequently: true });
    if (!canvas || !context || redoStackRef.current.length === 0) return;

    undoStackRef.current.push(context.getImageData(0, 0, canvas.width, canvas.height));
    const next = redoStackRef.current.pop();
    if (next) context.putImageData(next, 0, 0);
    setUndoCount(undoStackRef.current.length);
    setRedoCount(redoStackRef.current.length);
  };

  const drawBrushPoint = (point: Point, mode: Exclude<EditMode, null>) => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;

    context.save();
    context.beginPath();
    context.arc(point.x, point.y, brushSize / 2, 0, Math.PI * 2);
    context.clip();

    if (mode === "erase") {
      context.clearRect(0, 0, canvas.width, canvas.height);
    } else if (originalImageRef.current) {
      context.globalCompositeOperation = "source-over";
      context.drawImage(originalImageRef.current, 0, 0, canvas.width, canvas.height);
    }

    context.restore();
  };

  const getCanvasPoint = (event: React.PointerEvent<HTMLCanvasElement>): Point => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!editMode || !hasResult || showOriginal || isProcessing) return;
    event.preventDefault();
    saveUndoSnapshot();
    isPaintingRef.current = true;
    lastPointRef.current = getCanvasPoint(event);
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Pointer capture is unavailable in a few embedded browsers.
    }
    if (lastPointRef.current) drawBrushPoint(lastPointRef.current, editMode);
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isPaintingRef.current || !editMode || !lastPointRef.current) return;
    event.preventDefault();

    const nextPoint = getCanvasPoint(event);
    const previous = lastPointRef.current;
    const distance = Math.hypot(nextPoint.x - previous.x, nextPoint.y - previous.y);
    const step = Math.max(1, brushSize / 5);
    const steps = Math.max(1, Math.ceil(distance / step));

    for (let index = 1; index <= steps; index += 1) {
      const ratio = index / steps;
      drawBrushPoint(
        {
          x: previous.x + (nextPoint.x - previous.x) * ratio,
          y: previous.y + (nextPoint.y - previous.y) * ratio,
        },
        editMode
      );
    }
    lastPointRef.current = nextPoint;
  };

  const finishPainting = () => {
    isPaintingRef.current = false;
    lastPointRef.current = null;
  };

  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas || !file || !hasResult) return;

    canvas.toBlob((blob) => {
      if (!blob) {
        setError("Não foi possível gerar o arquivo PNG.");
        return;
      }
      const name = file.name.replace(/\.[^.]+$/, "") || "imagem";
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = name + "-sem-fundo.png";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    }, "image/png");
  };

  const handleSendToOrganizer = () => {
    const canvas = canvasRef.current;
    if (!canvas || !file || !onSendToOrganizer || !hasResult) return;

    canvas.toBlob((blob) => {
      if (!blob) return;
      const name = file.name.replace(/\.[^.]+$/, "") || "imagem";
      onSendToOrganizer(new File([blob], name + "-sem-fundo.png", { type: "image/png" }));
      setSentSuccess(true);
      window.setTimeout(() => setSentSuccess(false), 2200);
    }, "image/png");
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    const droppedFile = event.dataTransfer.files?.[0];
    if (droppedFile) handleFileSelected(droppedFile);
  };

  const previewStyle: React.CSSProperties =
    previewBackground === "checker"
      ? {
          backgroundColor: "#202020",
          backgroundImage:
            "linear-gradient(45deg, #303030 25%, transparent 25%), linear-gradient(-45deg, #303030 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #303030 75%), linear-gradient(-45deg, transparent 75%, #303030 75%)",
          backgroundSize: "24px 24px",
          backgroundPosition: "0 0, 0 12px, 12px -12px, -12px 0",
        }
      : {
          backgroundColor:
            previewBackground === "dark"
              ? "#101010"
              : previewBackground === "white"
                ? "#f5f5f5"
                : "#14532d",
        };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 border-b border-[#2a2a2a] pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold tracking-tight text-white sm:text-2xl">
              Removedor de Fundo
            </h1>
            <span className="rounded-full border border-[#00e676]/30 bg-[#00e676]/10 px-2.5 py-1 text-[10px] font-mono font-semibold uppercase tracking-wide text-[#00e676]">
              BiRefNet · local
            </span>
          </div>
          <p className="mt-1 text-xs text-neutral-400 sm:text-sm">
            Remova o fundo diretamente no navegador, usando a GPU ou CPU do seu dispositivo.
          </p>
        </div>
        {file && (
          <button type="button" className={neutralButton} onClick={handleClear}>
            <RotateCcw className="h-3.5 w-3.5" />
            Trocar imagem
          </button>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(event) => {
          const selected = event.target.files?.[0];
          if (selected) handleFileSelected(selected);
          event.currentTarget.value = "";
        }}
      />

      {!file ? (
        <div
          role="button"
          tabIndex={0}
          onClick={() => inputRef.current?.click()}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") inputRef.current?.click();
          }}
          onDragOver={(event) => {
            event.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={
            "flex min-h-[400px] cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-8 text-center transition-all sm:min-h-[450px] " +
            (isDragging
              ? "border-[#00e676] bg-[#00e676]/[0.06] shadow-[0_0_30px_rgba(0,230,118,0.12)]"
              : "border-[#333] bg-[#191919] hover:border-[#00e676]/60 hover:bg-[#1d1d1d]")
          }
        >
          <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-[#00e676]/30 bg-[#00e676]/10 text-[#00e676]">
            <UploadCloud className="h-8 w-8" />
          </div>
          <h2 className="text-base font-bold text-white sm:text-lg">
            Arraste uma imagem ou clique para selecionar
          </h2>
          <p className="mt-2 max-w-lg text-xs leading-relaxed text-neutral-400">
            Suporta PNG, JPG e WebP. O arquivo pode ter até 12 MB. O resultado é entregue em PNG com canal alpha.
          </p>
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              inputRef.current?.click();
            }}
            className={primaryButton + " mt-6"}
          >
            <ImagePlus className="h-4 w-4" />
            Escolher imagem
          </button>
          <div className="mt-7 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              className={neutralButton}
              onClick={(event) => {
                event.stopPropagation();
                handleFileSelected(generateTreeSample());
              }}
            >
              <Trees className="h-3.5 w-3.5 text-[#00e676]" />
              Testar folhagem
            </button>
            <button
              type="button"
              className={neutralButton}
              onClick={(event) => {
                event.stopPropagation();
                handleFileSelected(generateHairSample());
              }}
            >
              <Scissors className="h-3.5 w-3.5 text-amber-400" />
              Testar cabelo
            </button>
          </div>
        </div>
      ) : (
        <div
          className="space-y-4"
          onDragOver={(event) => {
            event.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node)) {
              setIsDragging(false);
            }
          }}
          onDrop={handleDrop}
        >
          {isDragging && (
            <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center border-4 border-dashed border-[#00e676] bg-black/80 text-lg font-bold text-white">
              Solte para carregar a nova imagem
            </div>
          )}

          <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_310px]">
            <section className="min-w-0 overflow-hidden rounded-xl border border-[#2a2a2a] bg-[#191919]">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2a2a2a] px-3 py-3 sm:px-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-neutral-200">
                  <Layers className="h-4 w-4 text-[#00e676]" />
                  Pré-visualização
                </div>
                <div className="flex items-center gap-1 rounded-lg border border-[#303030] bg-[#131313] p-1">
                  <button
                    type="button"
                    className={showOriginal ? "rounded-md px-2.5 py-1.5 text-[11px] text-neutral-400 hover:text-white" : "rounded-md bg-[#2a2a2a] px-2.5 py-1.5 text-[11px] font-semibold text-white"}
                    onClick={() => setShowOriginal(false)}
                    disabled={!hasResult}
                  >
                    Resultado
                  </button>
                  <button
                    type="button"
                    className={showOriginal ? "rounded-md bg-[#2a2a2a] px-2.5 py-1.5 text-[11px] font-semibold text-white" : "rounded-md px-2.5 py-1.5 text-[11px] text-neutral-400 hover:text-white"}
                    onClick={() => setShowOriginal(true)}
                  >
                    Original
                  </button>
                </div>
              </div>

              <div
                className="relative flex min-h-[360px] max-h-[680px] items-center justify-center overflow-auto p-3 sm:min-h-[480px] sm:p-5"
                style={previewStyle}
              >
                <canvas
                  ref={canvasRef}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={finishPainting}
                  onPointerCancel={finishPainting}
                  onPointerLeave={finishPainting}
                  className={
                    "h-auto max-h-[640px] w-auto max-w-full touch-none object-contain " +
                    (showOriginal ? "invisible" : editMode ? "cursor-crosshair" : "cursor-default")
                  }
                  aria-label="Imagem processada com transparência"
                />
                {showOriginal && previewUrl && (
                  <img
                    src={previewUrl}
                    alt="Imagem original"
                    className="absolute max-h-[640px] max-w-full object-contain"
                  />
                )}
                {!hasResult && !isProcessing && (
                  <div className="absolute rounded-lg border border-white/10 bg-black/65 px-3 py-2 text-xs text-white backdrop-blur-sm">
                    Clique em “Remover fundo” para processar esta imagem.
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#2a2a2a] px-3 py-3 sm:px-4">
                <div className="flex items-center gap-2 text-[11px] text-neutral-400">
                  <Eye className="h-3.5 w-3.5" />
                  {file.name}
                  <span className="text-neutral-600">·</span>
                  {(file.size / (1024 * 1024)).toFixed(2)} MB
                </div>
                <div className="flex items-center gap-1.5">
                  {(["checker", "dark", "white", "green"] as PreviewBackground[]).map((background) => (
                    <button
                      key={background}
                      type="button"
                      onClick={() => setPreviewBackground(background)}
                      aria-label={"Fundo de visualização: " + background}
                      title={
                        background === "checker"
                          ? "Quadriculado"
                          : background === "dark"
                            ? "Escuro"
                            : background === "white"
                              ? "Branco"
                              : "Verde"
                      }
                      className={
                        "h-6 w-6 rounded-md border-2 transition-transform " +
                        (previewBackground === background
                          ? "scale-110 border-[#00e676]"
                          : "border-white/20 hover:border-white/60")
                      }
                      style={{
                        background:
                          background === "checker"
                            ? "repeating-conic-gradient(#777 0% 25%, #ddd 0% 50%) 50% / 12px 12px"
                            : background === "dark"
                              ? "#101010"
                              : background === "white"
                                ? "#f5f5f5"
                                : "#14532d",
                      }}
                    />
                  ))}
                </div>
              </div>
            </section>

            <aside className="space-y-3">
              <section className="rounded-xl border border-[#2a2a2a] bg-[#191919] p-4">
                <div className="flex items-center gap-2 text-sm font-bold text-white">
                  <Sparkles className="h-4 w-4 text-[#00e676]" />
                  Processamento local
                </div>
                <p className="mt-2 text-[11px] leading-relaxed text-neutral-400">
                  O BiRefNet Lite é executado neste navegador. O ForgeDevWorks não envia sua imagem para um servidor.
                </p>
                <div className="mt-3 rounded-lg border border-[#303030] bg-[#141414] p-3">
                  <p className="text-[10px] leading-relaxed text-neutral-400">
                    No primeiro uso, o navegador baixa o modelo: cerca de 94 MB com WebGPU ou 183 MB no modo CPU. Depois, ele pode ser reutilizado pelo cache do navegador.
                  </p>
                </div>

                <button
                  type="button"
                  className={primaryButton + " mt-4 w-full"}
                  onClick={handleProcess}
                  disabled={isProcessing}
                >
                  {isProcessing ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : hasResult ? (
                    <RefreshCw className="h-4 w-4" />
                  ) : (
                    <Scissors className="h-4 w-4" />
                  )}
                  {isProcessing ? "Processando no dispositivo..." : hasResult ? "Processar novamente" : "Remover fundo"}
                </button>

                {isProcessing && (
                  <div className="mt-3 space-y-2" role="status" aria-live="polite">
                    <div className="h-1.5 overflow-hidden rounded-full bg-[#303030]">
                      <div
                        className="h-full rounded-full bg-[#00e676] transition-[width] duration-300"
                        style={{ width: progress + "%" }}
                      />
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-[10px] leading-relaxed text-neutral-400">{status}</p>
                      <span className="shrink-0 text-[10px] tabular-nums text-neutral-500">{progress}%</span>
                    </div>
                  </div>
                )}
                {!isProcessing && status && !error && (
                  <p className="mt-3 flex items-center gap-1.5 text-[10px] text-[#00e676]">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {status}
                  </p>
                )}
              </section>

              {hasResult && (
                <section className="space-y-3 rounded-xl border border-[#2a2a2a] bg-[#191919] p-4">
                  <div className="flex items-center gap-2 text-sm font-bold text-white">
                    <Paintbrush className="h-4 w-4 text-[#00e676]" />
                    Refinar manualmente
                  </div>
                  <p className="text-[10px] leading-relaxed text-neutral-500">
                    Apague partes que sobraram ou restaure áreas do objeto. Use Ctrl+Z para desfazer.
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      className={editMode === "erase" ? activeButton : neutralButton}
                      onClick={() => {
                        setShowOriginal(false);
                        setEditMode(editMode === "erase" ? null : "erase");
                      }}
                    >
                      <Eraser className="h-3.5 w-3.5" />
                      Apagar
                    </button>
                    <button
                      type="button"
                      className={editMode === "restore" ? activeButton : neutralButton}
                      onClick={() => {
                        setShowOriginal(false);
                        setEditMode(editMode === "restore" ? null : "restore");
                      }}
                    >
                      <Paintbrush className="h-3.5 w-3.5" />
                      Restaurar
                    </button>
                  </div>
                  {editMode && (
                    <div>
                      <div className="mb-2 flex items-center justify-between text-[11px] text-neutral-400">
                        <span>Tamanho do pincel</span>
                        <strong className="font-mono text-white">{brushSize}px</strong>
                      </div>
                      <input
                        type="range"
                        min="6"
                        max="120"
                        value={brushSize}
                        onChange={(event) => setBrushSize(Number(event.target.value))}
                        className="w-full accent-[#00e676]"
                      />
                    </div>
                  )}
                  <div className="grid grid-cols-2 gap-2">
                    <button type="button" className={neutralButton} onClick={handleUndo} disabled={undoCount === 0}>
                      <Undo2 className="h-3.5 w-3.5" />
                      Desfazer
                    </button>
                    <button type="button" className={neutralButton} onClick={handleRedo} disabled={redoCount === 0}>
                      <Redo2 className="h-3.5 w-3.5" />
                      Refazer
                    </button>
                  </div>
                </section>
              )}

              {hasResult && (
                <section className="rounded-xl border border-[#00e676]/20 bg-[#00e676]/[0.04] p-4">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#00e676]">
                    <CheckCircle2 className="h-4 w-4" />
                    Imagem pronta
                  </div>
                  <p className="mt-1 text-[10px] leading-relaxed text-neutral-400">
                    A transparência foi preservada. Salve em PNG para manter o canal alpha.
                  </p>
                  <button type="button" className={primaryButton + " mt-3 w-full"} onClick={handleDownload}>
                    <Download className="h-4 w-4" />
                    Baixar PNG transparente
                  </button>
                  {onSendToOrganizer && (
                    <button type="button" className={neutralButton + " mt-2 w-full"} onClick={handleSendToOrganizer}>
                      <ImagePlus className="h-3.5 w-3.5" />
                      {sentSuccess ? "Enviado ao Organizer" : "Enviar ao Organizer"}
                    </button>
                  )}
                </section>
              )}

              <div className="rounded-lg border border-[#292929] bg-[#151515] p-3 text-[10px] leading-relaxed text-neutral-500">
                <p className="font-semibold text-neutral-300">Privacidade e processamento local</p>
                <p className="mt-1">
                  A imagem é processada no seu próprio dispositivo e não é enviada ao ForgeDevWorks. O desempenho depende da memória e da GPU ou CPU disponíveis.
                </p>
              </div>
            </aside>
          </div>
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs leading-relaxed text-red-200" role="alert">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span className="flex-1">{error}</span>
          <button type="button" onClick={() => setError("")} aria-label="Fechar erro" className="text-red-200/70 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
};
