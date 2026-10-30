import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  UploadCloud,
  Download,
  Sparkles,
  RotateCcw,
  Check,
  Eye,
  Layers,
  ZoomIn,
  ZoomOut,
  Eraser,
  Paintbrush,
  Sliders,
  Scissors,
  Wand2,
  TreePine,
  Cpu,
  Palette,
  Pipette,
  Undo2,
  Redo2,
  Bot,
  CheckCircle2,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Activity,
  Maximize2,
  ShieldCheck,
} from 'lucide-react';
import {
  executeBackgroundRemoval,
  applyBrushAction,
  BgRemovalOptions,
  detectBackgroundColor,
} from '../../utils/backgroundRemoval.ts';
import { removeBackgroundWithAI } from '../../utils/aiBackgroundRemoval.ts';
import {
  analyzeImageQuality,
  QualityAnalysisResult,
} from '../../utils/aiQualityAnalyzer.ts';

interface BackgroundRemoverProps {
  onSendToOrganizer?: (file: File) => void;
}

export type RemovalMode = 'hair' | 'foliage' | 'global_color' | 'wand' | 'ai';

export const BackgroundRemover: React.FC<BackgroundRemoverProps> = ({ onSendToOrganizer }) => {
  const [file, setFile] = useState<File | null>(null);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [progressStatus, setProgressStatus] = useState<{ stage: string; percent: number } | null>(null);
  const [bgPreviewType, setBgPreviewType] = useState<'checker' | 'dark' | 'white' | 'green'>('checker');
  const [showComparison, setShowComparison] = useState<boolean>(false);
  const [splitPos, setSplitPos] = useState<number>(50);
  const [zoom, setZoom] = useState<number>(1);
  const [sentSuccess, setSentSuccess] = useState<boolean>(false);
  const [hasProcessed, setHasProcessed] = useState<boolean>(false);
  const [processingError, setProcessingError] = useState<string | null>(null);

  // Neural segmentation is the default; color-based modes remain available for manual fine-tuning.
  const [mode, setMode] = useState<RemovalMode>('ai');
  const [tolerance, setTolerance] = useState<number>(30);
  const [feather, setFeather] = useState<number>(3.0);
  const [despillStrength, setDespillStrength] = useState<number>(90);
  const [edgeChoke, setEdgeChoke] = useState<number>(1.5);
  const [protectWhiteObjects, setProtectWhiteObjects] = useState<boolean>(true);
  const [cavityPenetration, setCavityPenetration] = useState<number>(75);
  const [targetColor, setTargetColor] = useState<{ r: number; g: number; b: number } | null>(null);
  const [clickPoint, setClickPoint] = useState<{ x: number; y: number } | undefined>(undefined);
  const [pickColorActive, setPickColorActive] = useState<boolean>(false);

  // AI Quality Inspection State
  const [analysisResult, setAnalysisResult] = useState<QualityAnalysisResult | null>(null);
  const [showAiAnalysisDetails, setShowAiAnalysisDetails] = useState<boolean>(false);

  // Touch-up brush and Undo/Redo
  const [retouchActive, setRetouchActive] = useState<boolean>(false);
  const [retouchMode, setRetouchMode] = useState<'erase' | 'restore'>('erase');
  const [brushSize, setBrushSize] = useState<number>(24);
  const [canUndo, setCanUndo] = useState<boolean>(false);
  const [canRedo, setCanRedo] = useState<boolean>(false);

  const sourceCanvasRef = useRef<HTMLCanvasElement>(null);
  const targetCanvasRef = useRef<HTMLCanvasElement>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const isPaintingRef = useRef<boolean>(false);
  const undoStackRef = useRef<ImageData[]>([]);
  const redoStackRef = useRef<ImageData[]>([]);
  const lastMousePosRef = useRef<{ x: number; y: number } | null>(null);

  // Undo action
  const handleUndo = useCallback(() => {
    const tgtCanvas = targetCanvasRef.current;
    if (!tgtCanvas || undoStackRef.current.length === 0) return;
    const tgtCtx = tgtCanvas.getContext('2d');
    if (!tgtCtx) return;

    const currentSnap = tgtCtx.getImageData(0, 0, tgtCanvas.width, tgtCanvas.height);
    redoStackRef.current.push(currentSnap);

    const prevSnap = undoStackRef.current.pop()!;
    tgtCtx.putImageData(prevSnap, 0, 0);

    setCanUndo(undoStackRef.current.length > 0);
    setCanRedo(true);

    // Re-evaluate quality after undo
    const srcCanvas = sourceCanvasRef.current;
    if (srcCanvas) {
      const q = analyzeImageQuality(srcCanvas, tgtCanvas, { tolerance, feather, despillStrength });
      setAnalysisResult(q);
    }
  }, [tolerance, feather, despillStrength]);

  // Redo action
  const handleRedo = useCallback(() => {
    const tgtCanvas = targetCanvasRef.current;
    if (!tgtCanvas || redoStackRef.current.length === 0) return;
    const tgtCtx = tgtCanvas.getContext('2d');
    if (!tgtCtx) return;

    const currentSnap = tgtCtx.getImageData(0, 0, tgtCanvas.width, tgtCanvas.height);
    undoStackRef.current.push(currentSnap);

    const nextSnap = redoStackRef.current.pop()!;
    tgtCtx.putImageData(nextSnap, 0, 0);

    setCanUndo(true);
    setCanRedo(redoStackRef.current.length > 0);

    // Re-evaluate quality after redo
    const srcCanvas = sourceCanvasRef.current;
    if (srcCanvas) {
      const q = analyzeImageQuality(srcCanvas, tgtCanvas, { tolerance, feather, despillStrength });
      setAnalysisResult(q);
    }
  }, [tolerance, feather, despillStrength]);

  // Global keyboard shortcuts for Ctrl+Z and Ctrl+Y / Ctrl+Shift+Z
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!retouchActive) return;
      if ((e.ctrlKey || e.metaKey) && (e.key === 'z' || e.key === 'Z')) {
        e.preventDefault();
        if (e.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
      } else if ((e.ctrlKey || e.metaKey) && (e.key === 'y' || e.key === 'Y')) {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [retouchActive, handleUndo, handleRedo]);

  // Synchronize overlay canvas dimensions with target canvas
  const syncOverlayDimensions = useCallback(() => {
    const tgtCanvas = targetCanvasRef.current;
    const ovCanvas = overlayCanvasRef.current;
    if (tgtCanvas && ovCanvas) {
      if (ovCanvas.width !== tgtCanvas.width || ovCanvas.height !== tgtCanvas.height) {
        ovCanvas.width = tgtCanvas.width;
        ovCanvas.height = tgtCanvas.height;
      }
    }
  }, []);

  // Process image using client-side background removal algorithms
  const processImage = useCallback(
    async (
      overrideOptions?: Partial<BgRemovalOptions & { mode: RemovalMode }>,
      sourceFile?: File
    ) => {
      const srcCanvas = sourceCanvasRef.current;
      const tgtCanvas = targetCanvasRef.current;
      const activeFile = sourceFile ?? file;
      if (!srcCanvas || !tgtCanvas || !activeFile) return;

      const currentMode = overrideOptions?.mode ?? mode;
      const currentTol = overrideOptions?.tolerance ?? tolerance;
      const currentFeather = overrideOptions?.feather ?? feather;
      const currentDespill = overrideOptions?.despillStrength ?? despillStrength;
      const currentChoke = overrideOptions?.edgeChoke ?? edgeChoke;
      const currentProtectWhite = overrideOptions?.protectWhiteObjects !== undefined ? overrideOptions.protectWhiteObjects : protectWhiteObjects;
      const currentCavity = overrideOptions?.cavityPenetration ?? cavityPenetration;
      const currentTargetColor = overrideOptions?.targetColor !== undefined ? overrideOptions.targetColor : targetColor;
      const currentClickPoint = overrideOptions?.clickPoint !== undefined ? overrideOptions.clickPoint : clickPoint;

      setIsProcessing(true);
      setProcessingError(null);
      setHasProcessed(false);

      try {
        if (currentMode === 'ai') {
          setProgressStatus({ stage: 'Iniciando IA local...', percent: 5 });
          const resultBlob = await removeBackgroundWithAI(
            activeFile,
            (status) => setProgressStatus(status),
            currentDespill / 100,
            currentChoke,
            currentTargetColor || undefined
          );

          const resImg = new Image();
          const resUrl = URL.createObjectURL(resultBlob);
          await new Promise<void>((resolve, reject) => {
            resImg.onload = () => resolve();
            resImg.onerror = reject;
            resImg.src = resUrl;
          });
          URL.revokeObjectURL(resUrl);

          tgtCanvas.width = resImg.naturalWidth;
          tgtCanvas.height = resImg.naturalHeight;
          const tCtx = tgtCanvas.getContext('2d');
          if (tCtx) {
            tCtx.clearRect(0, 0, tgtCanvas.width, tgtCanvas.height);
            tCtx.drawImage(resImg, 0, 0);
          }
        } else {
          setProgressStatus({ stage: 'Processando modo fio de cabelo com matting contínuo...', percent: 40 });
          tgtCanvas.width = srcCanvas.width;
          tgtCanvas.height = srcCanvas.height;

          const options: BgRemovalOptions = {
            mode: currentMode,
            tolerance: currentTol,
            feather: currentFeather,
            despillStrength: currentDespill,
            edgeChoke: currentChoke,
            cavityPenetration: currentCavity,
            protectWhiteObjects: currentProtectWhite,
            targetColor: currentTargetColor,
            clickPoint: currentClickPoint,
          };

          executeBackgroundRemoval(srcCanvas, tgtCanvas, options);
        }

        syncOverlayDimensions();
        undoStackRef.current = [];
        redoStackRef.current = [];
        setCanUndo(false);
        setCanRedo(false);
        setHasProcessed(true);

        // Run AI Quality Analysis automatically
        const analysis = analyzeImageQuality(srcCanvas, tgtCanvas, {
          tolerance: currentTol,
          feather: currentFeather,
          despillStrength: currentDespill,
        });
        setAnalysisResult(analysis);
      } catch (err) {
        console.error('Falha no processamento:', err);
        setProcessingError(
          err instanceof Error
            ? err.message
            : 'Não foi possível remover o fundo. Tente novamente ou escolha outro modo.'
        );
      } finally {
        setIsProcessing(false);
        setProgressStatus(null);
      }
    },
    [file, mode, tolerance, feather, despillStrength, edgeChoke, protectWhiteObjects, cavityPenetration, targetColor, clickPoint, syncOverlayDimensions]
  );

  // When a file is loaded
  const handleFileSelected = (newFile: File) => {
    if (!newFile.type.startsWith('image/')) return;
    setFile(newFile);
    setMode('ai');
    setProcessingError(null);
    setZoom(1);
    setRetouchActive(false);
    setPickColorActive(false);
    setClickPoint(undefined);
    setTargetColor(null);
    undoStackRef.current = [];
    redoStackRef.current = [];
    setCanUndo(false);
    setCanRedo(false);

    const img = new Image();
    const url = URL.createObjectURL(newFile);
    img.onload = () => {
      const srcCanvas = sourceCanvasRef.current;
      const tgtCanvas = targetCanvasRef.current;
      if (srcCanvas && tgtCanvas) {
        srcCanvas.width = img.naturalWidth;
        srcCanvas.height = img.naturalHeight;
        tgtCanvas.width = img.naturalWidth;
        tgtCanvas.height = img.naturalHeight;

        const sCtx = srcCanvas.getContext('2d');
        if (sCtx) {
          sCtx.clearRect(0, 0, img.naturalWidth, img.naturalHeight);
          sCtx.drawImage(img, 0, 0);

          // Detect primary background color automatically
          const srcData = sCtx.getImageData(0, 0, img.naturalWidth, img.naturalHeight).data;
          const detected = detectBackgroundColor(srcData, img.naturalWidth, img.naturalHeight);
          setTargetColor(detected);

          // Run neural segmentation automatically for every new image.
          // Pass the File explicitly because React state updates asynchronously.
          setTimeout(() => {
            void processImage({ mode: 'ai' }, newFile);
          }, 50);
        }
      }
      URL.revokeObjectURL(url);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      setProcessingError('Não foi possível abrir esta imagem. Tente outro arquivo.');
    };
    img.src = url;
  };

  // Canvas coordinates
  const getCanvasCoords = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const tgtCanvas = targetCanvasRef.current;
    if (!tgtCanvas) return { x: 0, y: 0 };
    const rect = tgtCanvas.getBoundingClientRect();
    const scaleX = tgtCanvas.width / rect.width;
    const scaleY = tgtCanvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  // Render brush visual indicator (semi-transparent green for restore, red for erase)
  const drawBrushFeedback = (coords: { x: number; y: number }, isPainting: boolean) => {
    const ovCanvas = overlayCanvasRef.current;
    if (!ovCanvas || !retouchActive) return;
    const ovCtx = ovCanvas.getContext('2d');
    if (!ovCtx) return;

    const r = Math.round(brushSize / 2);
    const fillColor = retouchMode === 'restore'
      ? (isPainting ? 'rgba(34, 197, 94, 0.40)' : 'rgba(34, 197, 94, 0.25)')
      : (isPainting ? 'rgba(239, 68, 68, 0.40)' : 'rgba(239, 68, 68, 0.25)');
    const strokeColor = retouchMode === 'restore' ? 'rgba(34, 197, 94, 0.95)' : 'rgba(239, 68, 68, 0.95)';

    if (!isPainting) {
      // Just hovering: clear previous circle and draw single hover cursor circle
      ovCtx.clearRect(0, 0, ovCanvas.width, ovCanvas.height);
      ovCtx.beginPath();
      ovCtx.arc(coords.x, coords.y, r, 0, Math.PI * 2);
      ovCtx.fillStyle = fillColor;
      ovCtx.fill();
      ovCtx.lineWidth = 1.5;
      ovCtx.strokeStyle = strokeColor;
      ovCtx.stroke();
    } else {
      // While dragging: draw continuous stroke trail + brush head
      if (lastMousePosRef.current) {
        ovCtx.beginPath();
        ovCtx.moveTo(lastMousePosRef.current.x, lastMousePosRef.current.y);
        ovCtx.lineTo(coords.x, coords.y);
        ovCtx.lineCap = 'round';
        ovCtx.lineJoin = 'round';
        ovCtx.lineWidth = brushSize;
        ovCtx.strokeStyle = fillColor;
        ovCtx.stroke();
      }

      ovCtx.beginPath();
      ovCtx.arc(coords.x, coords.y, r, 0, Math.PI * 2);
      ovCtx.fillStyle = fillColor;
      ovCtx.fill();
      ovCtx.lineWidth = 1.5;
      ovCtx.strokeStyle = strokeColor;
      ovCtx.stroke();
    }

    lastMousePosRef.current = coords;
  };

  // Canvas interactions (wand click, pipette, or retouch with history)
  const handleCanvasMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const coords = getCanvasCoords(e);

    // Color picker
    if (pickColorActive) {
      const srcCanvas = sourceCanvasRef.current;
      if (srcCanvas) {
        const sCtx = srcCanvas.getContext('2d');
        if (sCtx) {
          const pixel = sCtx.getImageData(Math.floor(coords.x), Math.floor(coords.y), 1, 1).data;
          const chosen = { r: pixel[0], g: pixel[1], b: pixel[2] };
          setTargetColor(chosen);
          setPickColorActive(false);
          processImage({ targetColor: chosen });
          return;
        }
      }
    }

    // Wand mode click
    if (mode === 'wand') {
      setClickPoint(coords);
      processImage({ clickPoint: coords });
      return;
    }

    // Retouch brush with undo snapshot
    if (retouchActive) {
      const tgtCanvas = targetCanvasRef.current;
      const srcCanvas = sourceCanvasRef.current;
      if (tgtCanvas && srcCanvas) {
        const tgtCtx = tgtCanvas.getContext('2d');
        if (tgtCtx) {
          // Push current state to undo history before brush stroke starts
          const snapshot = tgtCtx.getImageData(0, 0, tgtCanvas.width, tgtCanvas.height);
          if (undoStackRef.current.length >= 25) {
            undoStackRef.current.shift(); // keep max 25 history steps
          }
          undoStackRef.current.push(snapshot);
          redoStackRef.current = [];
          setCanUndo(true);
          setCanRedo(false);
        }

        isPaintingRef.current = true;
        lastMousePosRef.current = coords;
        applyBrushAction(tgtCanvas, srcCanvas, coords.x, coords.y, brushSize, retouchMode);
        drawBrushFeedback(coords, true);
      }
    }
  };

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const coords = getCanvasCoords(e);

    if (retouchActive) {
      if (isPaintingRef.current) {
        const srcCanvas = sourceCanvasRef.current;
        const tgtCanvas = targetCanvasRef.current;
        if (srcCanvas && tgtCanvas) {
          applyBrushAction(tgtCanvas, srcCanvas, coords.x, coords.y, brushSize, retouchMode);
        }
        drawBrushFeedback(coords, true);
      } else {
        drawBrushFeedback(coords, false);
      }
    }
  };

  const handleCanvasMouseUp = () => {
    if (isPaintingRef.current) {
      isPaintingRef.current = false;
      const ovCanvas = overlayCanvasRef.current;
      if (ovCanvas) {
        const ovCtx = ovCanvas.getContext('2d');
        if (ovCtx) {
          ovCtx.clearRect(0, 0, ovCanvas.width, ovCanvas.height);
        }
      }

      // Re-run AI analysis after brush edit
      const srcCanvas = sourceCanvasRef.current;
      const tgtCanvas = targetCanvasRef.current;
      if (srcCanvas && tgtCanvas) {
        const q = analyzeImageQuality(srcCanvas, tgtCanvas, { tolerance, feather, despillStrength });
        setAnalysisResult(q);
      }
    }
    lastMousePosRef.current = null;
  };

  const handleCanvasMouseLeave = () => {
    if (isPaintingRef.current) {
      handleCanvasMouseUp();
    }
    const ovCanvas = overlayCanvasRef.current;
    if (ovCanvas) {
      const ovCtx = ovCanvas.getContext('2d');
      ovCtx?.clearRect(0, 0, ovCanvas.width, ovCanvas.height);
    }
    lastMousePosRef.current = null;
  };

  // 1-Click AI Auto-Optimization
  const handleApplyAiOptimization = () => {
    if (!analysisResult) return;
    const { suggestedTolerance, suggestedFeather, suggestedDespill, suggestedEdgeChoke } = analysisResult.recommendations;

    // The neural model owns the alpha mask; only edge color refinement is adjustable here.
    if (mode === 'ai') {
      setDespillStrength(suggestedDespill);
      processImage({ mode: 'ai', despillStrength: suggestedDespill });
      return;
    }

    setTolerance(suggestedTolerance);
    setFeather(suggestedFeather);
    setDespillStrength(suggestedDespill);
    if (suggestedEdgeChoke !== undefined) {
      setEdgeChoke(suggestedEdgeChoke);
    }
    processImage({
      tolerance: suggestedTolerance,
      feather: suggestedFeather,
      despillStrength: suggestedDespill,
      edgeChoke: suggestedEdgeChoke ?? edgeChoke,
    });
  };

  // Download export
  const handleDownload = (format: 'png' | 'webp') => {
    const tgtCanvas = targetCanvasRef.current;
    if (!tgtCanvas || !file) return;

    const mime = format === 'webp' ? 'image/webp' : 'image/png';
    const ext = format === 'webp' ? 'webp' : 'png';
    const baseName = file.name.substring(0, file.name.lastIndexOf('.')) || file.name;

    tgtCanvas.toBlob(
      (blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${baseName}-sem-fundo.${ext}`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 2000);
      },
      mime,
      1.0
    );
  };

  const handleSendToAppOrganizer = () => {
    const tgtCanvas = targetCanvasRef.current;
    if (!tgtCanvas || !file || !onSendToOrganizer) return;

    tgtCanvas.toBlob(
      (blob) => {
        if (!blob) return;
        const baseName = file.name.substring(0, file.name.lastIndexOf('.')) || file.name;
        const newFile = new File([blob], `${baseName}-transparente.png`, { type: 'image/png' });
        onSendToOrganizer(newFile);
        setSentSuccess(true);
        setTimeout(() => setSentSuccess(false), 2500);
      },
      'image/png'
    );
  };

  return (
    <div className="space-y-6">
      <canvas ref={sourceCanvasRef} className="hidden" />

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800/60 pb-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight flex items-center gap-2">
            <span>Removedor de Fundo</span>
            <span className="text-[10px] font-mono uppercase bg-emerald-500/20 text-emerald-300 px-2 py-0.5 rounded-full font-semibold flex items-center gap-1">
              <Sparkles className="h-3 w-3" />
              IA Neural Local (Padrão)
            </span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
            Segmentação neural local para objetos, pessoas e produtos, com refinamento de cores nas bordas e preservação do alfa.
          </p>
        </div>

        {file && (
          <div className="flex items-center gap-2">
            <button
              onClick={() => fileInputRef.current?.click()}
              className="px-3 py-1.5 text-xs font-medium text-slate-300 bg-slate-900 border border-slate-800 hover:bg-slate-800 rounded-lg transition-colors"
            >
              Trocar Imagem
            </button>
            <button
              onClick={() => processImage()}
              disabled={isProcessing}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 hover:bg-emerald-500/20 rounded-lg transition-colors"
            >
              <RotateCcw className={`h-3.5 w-3.5 ${isProcessing ? 'animate-spin' : ''}`} />
              <span>Reprocessar</span>
            </button>
          </div>
        )}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => e.target.files?.[0] && handleFileSelected(e.target.files[0])}
      />

      {/* Dropzone */}
      {!file ? (
        <div
          onClick={() => fileInputRef.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            if (e.dataTransfer.files?.[0]) {
              handleFileSelected(e.dataTransfer.files[0]);
            }
          }}
          className="cursor-pointer flex flex-col items-center justify-center p-14 border-2 border-dashed border-slate-800/80 rounded-2xl bg-slate-900/30 hover:border-slate-700 hover:bg-slate-900/50 transition-all text-center"
        >
          <div className="h-14 w-14 rounded-2xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center mb-4 border border-emerald-500/30">
            <Scissors className="h-7 w-7" />
          </div>
          <h3 className="text-base font-semibold text-white">
            Selecione uma imagem para remover o fundo com IA Neural Local
          </h3>
          <p className="text-xs text-slate-400 mt-1.5 max-w-md">
            Ativo por padrão: modelo neural executado no navegador, com refinamento local de bordas e sem apagar pixels por comparação global de cores.
          </p>

          <div className="mt-6">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                fileInputRef.current?.click();
              }}
              className="px-5 py-2.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-xl shadow-sm transition-colors"
            >
              Selecionar Imagem do Computador
            </button>
          </div>

          <div className="mt-6 flex items-center gap-4 text-[11px] text-slate-500">
            <span>PNG, JPG, WebP, AVIF</span>
            <span>•</span>
            <span>100% no navegador (privado)</span>
            <span>•</span>
            <span>Sem perda de resolução</span>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Mode Selector Tabs (Permanent 'hair' as default recommendation) */}
          <div className="bg-slate-900/70 p-2 rounded-xl border border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-medium text-slate-400 px-2">Modo:</span>

              {/* Fio de Cabelo (Hair matting) - DEFAULT */}
              <button
                type="button"
                onClick={() => {
                  setMode('hair');
                  processImage({ mode: 'hair' });
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                  mode === 'hair'
                    ? 'bg-emerald-600 text-white shadow-sm ring-1 ring-emerald-400/40'
                    : 'bg-slate-950 text-slate-300 hover:bg-slate-800 hover:text-white border border-slate-800'
                }`}
                title="Padrão recomendado: cabelos, pelos, galhos finos e bordas com alfa suave"
              >
                <Scissors className="h-3.5 w-3.5" />
                <span>Fio de Cabelo</span>
                <span className="text-[10px] px-1 py-0.2 rounded bg-emerald-400/20 text-emerald-200 font-mono">
                  Padrão
                </span>
              </button>

              {/* Folhagens e Árvores */}
              <button
                type="button"
                onClick={() => {
                  setMode('foliage');
                  processImage({ mode: 'foliage' });
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                  mode === 'foliage'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'bg-slate-950 text-slate-300 hover:bg-slate-800 hover:text-white border border-slate-800'
                }`}
                title="Especial para árvores: vazamento entre folhas e galhos finos"
              >
                <TreePine className="h-3.5 w-3.5" />
                <span>Folhagens & Copas</span>
              </button>

              {/* Cor Global */}
              <button
                type="button"
                onClick={() => {
                  setMode('global_color');
                  processImage({ mode: 'global_color' });
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                  mode === 'global_color'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'bg-slate-950 text-slate-300 hover:bg-slate-800 hover:text-white border border-slate-800'
                }`}
                title="Para fotos de estúdio com fundo uniforme"
              >
                <Palette className="h-3.5 w-3.5" />
                <span>Cor Global</span>
              </button>

              {/* Varinha Mágica */}
              <button
                type="button"
                onClick={() => {
                  setMode('wand');
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                  mode === 'wand'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'bg-slate-950 text-slate-300 hover:bg-slate-800 hover:text-white border border-slate-800'
                }`}
                title="Clique na imagem para apagar a área conectada"
              >
                <Wand2 className="h-3.5 w-3.5" />
                <span>Varinha Mágica</span>
              </button>

              {/* IA Neural */}
              <button
                type="button"
                onClick={() => {
                  setMode('ai');
                  processImage({ mode: 'ai' });
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                  mode === 'ai'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'bg-slate-950 text-slate-300 hover:bg-slate-800 hover:text-white border border-slate-800'
                }`}
                title="Segmentação por rede neural profunda"
              >
                <Cpu className="h-3.5 w-3.5" />
                <span>IA Neural</span>
                <span className="text-[10px] px-1 py-0.2 rounded bg-emerald-400/20 text-emerald-200 font-mono">
                  Padrão
                </span>
              </button>
            </div>

            {/* Quick target color indicator */}
            {targetColor && (
              <div className="flex items-center gap-2 px-2 py-1 bg-slate-950 rounded-lg border border-slate-800 text-xs">
                <span className="text-slate-400">Fundo:</span>
                <span
                  className="w-4 h-4 rounded-full border border-slate-700 shadow-sm"
                  style={{ backgroundColor: `rgb(${targetColor.r}, ${targetColor.g}, ${targetColor.b})` }}
                  title={`RGB(${targetColor.r}, ${targetColor.g}, ${targetColor.b})`}
                />
                <button
                  type="button"
                  onClick={() => setPickColorActive(!pickColorActive)}
                  className={`p-1 rounded text-xs transition-colors ${
                    pickColorActive ? 'bg-amber-500/20 text-amber-300' : 'text-slate-400 hover:text-white'
                  }`}
                  title="Pipeta: clique na imagem para escolher a cor exata do fundo"
                >
                  <Pipette className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* Mode-specific guidance banner */}
          {mode === 'wand' && (
            <div className="p-2.5 px-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300 flex items-center justify-between">
              <span>🪄 Clique em qualquer ponto do fundo na imagem abaixo para remover aquela região contígua.</span>
              {clickPoint && (
                <span className="font-mono text-[11px] text-emerald-400">
                  Ponto: ({Math.round(clickPoint.x)}, {Math.round(clickPoint.y)})
                </span>
              )}
            </div>
          )}

          {pickColorActive && (
            <div className="p-2.5 px-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-300 flex items-center justify-between animate-pulse">
              <span>🎯 Modo Pipeta ativo: clique no fundo da imagem para capturar a cor de amostragem.</span>
              <button
                type="button"
                onClick={() => setPickColorActive(false)}
                className="text-amber-200 underline text-[11px]"
              >
                Cancelar
              </button>
            </div>
          )}

          {/* AI Quality & Boundary Inspector Card */}
          {analysisResult && (
            <div className="p-3.5 sm:p-4 rounded-xl bg-slate-900/90 border border-emerald-500/30 shadow-lg text-xs space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
                <div className="flex items-center gap-2">
                  <div className="p-1.5 rounded-lg bg-emerald-500/20 text-emerald-400">
                    <Bot className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-white text-sm">Assistente IA de Qualidade de Recorte</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                          analysisResult.overallScore >= 88
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                            : analysisResult.overallScore >= 75
                            ? 'bg-blue-500/20 text-blue-300 border border-blue-500/30'
                            : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                        }`}
                      >
                        {analysisResult.overallScore}% Qualidade de Bordas
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5">{analysisResult.summary}</p>
                  </div>
                </div>

                <div className="flex items-center gap-2 self-end sm:self-auto">
                  {analysisResult.recommendations.canAutoOptimize && (
                    <button
                      type="button"
                      onClick={handleApplyAiOptimization}
                      className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-sm hover:from-emerald-500 hover:to-teal-500 transition-all"
                      title="Aplicar calibração ótima calculada pela IA"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>Auto-Calibrar por IA</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setShowAiAnalysisDetails(!showAiAnalysisDetails)}
                    className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:text-white transition-colors"
                    title={showAiAnalysisDetails ? 'Recolher detalhes' : 'Ver métricas e objeto'}
                  >
                    {showAiAnalysisDetails ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {/* Compact Metrics Bar */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-0.5">
                <div className="p-2 rounded-lg bg-slate-950/70 border border-slate-800/80">
                  <span className="text-[10px] text-slate-400 block">Objeto Reconhecido:</span>
                  <span className="font-semibold text-slate-200 truncate block mt-0.5">
                    {analysisResult.detectedObject.label}
                  </span>
                  <span className="text-[9px] text-slate-500 block">
                    {analysisResult.detectedObject.areaPercent}% da cena • {analysisResult.detectedObject.hasFineDetails ? 'Fios finos detectados' : 'Forma sólida'}
                  </span>
                </div>

                <div className="p-2 rounded-lg bg-slate-950/70 border border-slate-800/80">
                  <span className="text-[10px] text-slate-400 block">Halo Branco Residual:</span>
                  <span className={`font-mono font-bold text-xs mt-0.5 block ${
                    analysisResult.metrics.haloResidual <= 6 ? 'text-emerald-400' : 'text-amber-400'
                  }`}>
                    {analysisResult.metrics.haloResidual}% {analysisResult.metrics.haloResidual <= 6 ? '(Quase Nulo)' : '(Leve)'}
                  </span>
                  <span className="text-[9px] text-slate-500 block">Bordas sem contaminação</span>
                </div>

                <div className="p-2 rounded-lg bg-slate-950/70 border border-slate-800/80">
                  <span className="text-[10px] text-slate-400 block">Fios Finos & Transparência:</span>
                  <span className="font-mono font-bold text-emerald-400 text-xs mt-0.5 block">
                    {analysisResult.metrics.fineDetailScore}%
                  </span>
                  <span className="text-[9px] text-slate-500 block">Matting contínuo</span>
                </div>

                <div className="p-2 rounded-lg bg-slate-950/70 border border-slate-800/80">
                  <span className="text-[10px] text-slate-400 block">Limpeza do Fundo:</span>
                  <span className="font-mono font-bold text-emerald-400 text-xs mt-0.5 block">
                    {analysisResult.metrics.backgroundCleanness}%
                  </span>
                  <span className="text-[9px] text-slate-500 block">Fundo 100% transparente</span>
                </div>
              </div>

              {/* Extended Details Drawer */}
              {showAiAnalysisDetails && (
                <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 text-[11px] space-y-2 mt-2">
                  <div className="flex items-start gap-2">
                    <Activity className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <span className="font-semibold text-slate-200">Diagnóstico da IA:</span>
                      <p className="text-slate-400 leading-relaxed">
                        {analysisResult.recommendations.message}
                      </p>
                      {analysisResult.recommendations.canAutoOptimize && (
                        <p className="text-emerald-400 font-mono text-[10px] pt-1">
                          Sugestão: Tolerância {analysisResult.recommendations.suggestedTolerance} • Suavização {analysisResult.recommendations.suggestedFeather}px • Descontaminação {analysisResult.recommendations.suggestedDespill}%
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Detailed Parameter Sliders */}
          <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 space-y-4 text-xs">
            <div className={`grid grid-cols-1 sm:grid-cols-2 gap-4 ${mode === 'ai' ? 'lg:grid-cols-1 max-w-sm' : 'lg:grid-cols-4'}`}>
              {mode !== 'ai' && (
                <>
              {/* Tolerance */}
              <div className="space-y-1.5">
                <div className="flex justify-between text-slate-300">
                  <span className="font-medium">Tolerância:</span>
                  <span className="font-mono text-emerald-400 font-semibold">{tolerance}</span>
                </div>
                <input
                  type="range"
                  min="5"
                  max="70"
                  value={tolerance}
                  onChange={(e) => {
                    const val = parseInt(e.target.value);
                    setTolerance(val);
                    processImage({ tolerance: val });
                  }}
                  className="w-full accent-emerald-500"
                />
                <p className="text-[10px] text-slate-500">Sensibilidade de distinção entre objeto e fundo.</p>
              </div>

              {/* Feather / Hair Smoothing */}
              <div className="space-y-1.5">
                <div className="flex justify-between text-slate-300">
                  <span className="font-medium">Suavização Fio a Fio:</span>
                  <span className="font-mono text-emerald-400 font-semibold">{feather.toFixed(1)}px</span>
                </div>
                <input
                  type="range"
                  min="0.5"
                  max="6.0"
                  step="0.1"
                  value={feather}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    setFeather(val);
                    processImage({ feather: val });
                  }}
                  className="w-full accent-emerald-500"
                />
                <p className="text-[10px] text-slate-500">Transição gradual contínua para mechas finas e contornos.</p>
              </div>

                </>
              )}
              {/* Despill / Anti-Halo */}
              <div className="space-y-1.5">
                <div className="flex justify-between text-slate-300">
                  <span className="font-medium">Anti-Halo (Descontaminação):</span>
                  <span className="font-mono text-emerald-400 font-semibold">{despillStrength}%</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={despillStrength}
                  onChange={(e) => {
                    const val = parseInt(e.target.value);
                    setDespillStrength(val);
                    processImage({ despillStrength: val });
                  }}
                  className="w-full accent-emerald-500"
                />
                <p className="text-[10px] text-slate-500">Corrige a contaminação de cor nas bordas sem alterar a transparência do objeto.</p>
              </div>

              {mode !== 'ai' && (
                <>
              {/* Edge Choke (Anti-White Border) */}
              <div className="space-y-1.5">
                <div className="flex justify-between text-slate-300">
                  <span className="font-medium">Recorte de Borda (Choke):</span>
                  <span className="font-mono text-emerald-400 font-semibold">{edgeChoke.toFixed(1)}px</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="4.0"
                  step="0.1"
                  value={edgeChoke}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    setEdgeChoke(val);
                    processImage({ edgeChoke: val });
                  }}
                  className="w-full accent-emerald-500"
                />
                <p className="text-[10px] text-slate-500">Retrai a máscara externa e anula qualquer borda branca restante.</p>
              </div>
                </>
              )}
            </div>

            {mode === 'ai' && (
              <p className="text-[10px] text-slate-500">
                No modo IA, a transparência vem do modelo neural. Tolerância, suavização, recorte de borda e proteção de áreas claras ficam disponíveis nos modos manuais.
              </p>
            )}

            {mode !== 'ai' && (
              <>
            {/* Protect White Objects Toggle & Quick Preset Bar */}
            <div className="pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    const next = !protectWhiteObjects;
                    setProtectWhiteObjects(next);
                    processImage({ protectWhiteObjects: next });
                  }}
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
                    protectWhiteObjects
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50 shadow-sm'
                      : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-white'
                  }`}
                  title="Conectividade de borda: impede que camisas brancas, dentes e olhos sofram apagamento acidental"
                >
                  <ShieldCheck className="h-4 w-4" />
                  <span>Proteger Partes Claras / Brancas</span>
                  <span className={`text-[10px] px-1.5 py-0.5 rounded font-mono font-bold ${
                    protectWhiteObjects ? 'bg-emerald-500/40 text-emerald-200' : 'bg-slate-800 text-slate-400'
                  }`}>
                    {protectWhiteObjects ? 'ATIVO' : 'DESATIVADO'}
                  </span>
                </button>
                <span className="text-[11px] text-slate-400 hidden sm:inline">
                  Preserva camisas, sorrisos e elementos claros internos através de conectividade perimetral.
                </span>
              </div>

              {/* 1-Click Zero Borda Branca Preset */}
              <button
                type="button"
                onClick={() => {
                  setTolerance(32);
                  setFeather(2.8);
                  setDespillStrength(95);
                  setEdgeChoke(2.0);
                  setProtectWhiteObjects(true);
                  processImage({
                    tolerance: 32,
                    feather: 2.8,
                    despillStrength: 95,
                    edgeChoke: 2.0,
                    protectWhiteObjects: true,
                  });
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-gradient-to-r from-teal-600 to-emerald-600 text-white shadow-sm hover:from-teal-500 hover:to-emerald-500 transition-all"
                title="Calibração anti-halo que zera completamente contornos brancos"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Zero Borda Branca</span>
              </button>
            </div>
              </>
            )}

            {mode === 'foliage' && (
              <div className="pt-2 border-t border-slate-800">
                <div className="space-y-1.5 max-w-sm">
                  <div className="flex justify-between text-slate-300">
                    <span className="font-medium">Vãos entre Folhas:</span>
                    <span className="font-mono text-emerald-400 font-semibold">{cavityPenetration}%</span>
                  </div>
                  <input
                    type="range"
                    min="10"
                    max="100"
                    value={cavityPenetration}
                    onChange={(e) => {
                      const val = parseInt(e.target.value);
                      setCavityPenetration(val);
                      processImage({ cavityPenetration: val });
                    }}
                    className="w-full accent-emerald-500"
                  />
                  <p className="text-[10px] text-slate-500">Controla a remoção de pequenos vãos entre folhas e galhos, preservando detalhes do tronco.</p>
                </div>
              </div>
            )}
          </div>

          {/* Canvas Workspace Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-slate-900/60 border border-slate-800">
            {/* View background switcher */}
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-400 font-medium hidden sm:inline">Visualização:</span>
              <div className="flex items-center gap-1 p-1 bg-slate-950 rounded-lg border border-slate-800">
                <button
                  type="button"
                  onClick={() => setBgPreviewType('checker')}
                  className={`px-2 py-1 text-xs rounded transition-all ${
                    bgPreviewType === 'checker' ? 'bg-slate-800 text-white font-medium' : 'text-slate-400 hover:text-white'
                  }`}
                  title="Fundo transparente quadriculado"
                >
                  Xadrez
                </button>
                <button
                  type="button"
                  onClick={() => setBgPreviewType('dark')}
                  className={`px-2 py-1 text-xs rounded transition-all ${
                    bgPreviewType === 'dark' ? 'bg-slate-800 text-white font-medium' : 'text-slate-400 hover:text-white'
                  }`}
                  title="Fundo escuro (ideal para verificar halos brancos)"
                >
                  Escuro
                </button>
                <button
                  type="button"
                  onClick={() => setBgPreviewType('white')}
                  className={`px-2 py-1 text-xs rounded transition-all ${
                    bgPreviewType === 'white' ? 'bg-slate-800 text-white font-medium' : 'text-slate-400 hover:text-white'
                  }`}
                  title="Fundo branco"
                >
                  Branco
                </button>
                <button
                  type="button"
                  onClick={() => setBgPreviewType('green')}
                  className={`px-2 py-1 text-xs rounded transition-all ${
                    bgPreviewType === 'green' ? 'bg-slate-800 text-white font-medium' : 'text-slate-400 hover:text-white'
                  }`}
                  title="Fundo verde de alto contraste"
                >
                  Verde
                </button>
              </div>

              {/* Compare toggle */}
              <button
                type="button"
                onClick={() => setShowComparison(!showComparison)}
                className={`flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-lg border transition-all ${
                  showComparison
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                    : 'text-slate-400 hover:text-white bg-slate-950 border-slate-800'
                }`}
              >
                <Eye className="h-3.5 w-3.5" />
                <span>Antes / Depois</span>
              </button>
            </div>

            {/* Zoom and Retouch Controls */}
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-lg border border-slate-800">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))}
                  className="p-1 text-slate-400 hover:text-white rounded"
                  title="Reduzir zoom"
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </button>
                <span className="text-[11px] font-mono text-slate-300 px-1 min-w-[42px] text-center">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(3, z + 0.25))}
                  className="p-1 text-slate-400 hover:text-white rounded"
                  title="Aumentar zoom"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoom(1)}
                  className="px-1.5 py-0.5 text-[10px] text-slate-400 hover:text-white rounded"
                  title="Redefinir zoom 100%"
                >
                  100%
                </button>
              </div>

              {/* Manual Retouch Brush */}
              <button
                type="button"
                onClick={() => {
                  const nextState = !retouchActive;
                  setRetouchActive(nextState);
                  if (nextState) {
                    syncOverlayDimensions();
                  }
                }}
                className={`flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-lg border transition-colors ${
                  retouchActive
                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                    : 'text-slate-400 hover:text-white bg-slate-950 border-slate-800'
                }`}
                title="Pincel para retoque manual fino (apagar ou restaurar)"
              >
                <Paintbrush className="h-3.5 w-3.5" />
                <span>Pincel Manual</span>
              </button>
            </div>
          </div>

          {/* Retouch Tool Options with Undo / Redo buttons & feedback indicator */}
          {retouchActive && (
            <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-amber-500/5 border border-amber-500/20 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-amber-300 font-medium">Modo do Pincel:</span>
                <button
                  type="button"
                  onClick={() => setRetouchMode('erase')}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded-lg transition-colors ${
                    retouchMode === 'erase'
                      ? 'bg-rose-600 text-white font-medium ring-1 ring-rose-400/50'
                      : 'bg-slate-900 text-slate-300'
                  }`}
                  title="Apaga partes indesejadas (cor vermelha semitransparente)"
                >
                  <Eraser className="h-3.5 w-3.5" />
                  <span>Apagar (Vermelho)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRetouchMode('restore')}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded-lg transition-colors ${
                    retouchMode === 'restore'
                      ? 'bg-emerald-600 text-white font-medium ring-1 ring-emerald-400/50'
                      : 'bg-slate-900 text-slate-300'
                  }`}
                  title="Restaura detalhes originais (cor verde semitransparente)"
                >
                  <Paintbrush className="h-3.5 w-3.5" />
                  <span>Restaurar (Verde)</span>
                </button>

                {/* Undo / Redo Arrows */}
                <div className="flex items-center gap-1 ml-2 pl-2 border-l border-slate-800">
                  <button
                    type="button"
                    onClick={handleUndo}
                    disabled={!canUndo}
                    className="flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 hover:text-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                    title="Desfazer pincelada (Ctrl+Z)"
                  >
                    <Undo2 className="h-3.5 w-3.5" />
                    <span className="text-[11px]">Desfazer</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleRedo}
                    disabled={!canRedo}
                    className="flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 hover:text-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                    title="Refazer pincelada (Ctrl+Y ou Ctrl+Shift+Z)"
                  >
                    <Redo2 className="h-3.5 w-3.5" />
                    <span className="text-[11px]">Refazer</span>
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-slate-400">Tamanho do pincel:</span>
                <input
                  type="range"
                  min="4"
                  max="90"
                  value={brushSize}
                  onChange={(e) => setBrushSize(parseInt(e.target.value))}
                  className="w-28 accent-amber-500"
                />
                <span className="font-mono text-slate-300 w-8">{brushSize}px</span>
              </div>
            </div>
          )}

          {processingError && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
              <strong className="block mb-1">Não foi possível processar a imagem</strong>
              {processingError}
            </div>
          )}

          {/* Main Canvas Viewport with Semi-Transparent Retouch Feedback Overlay */}
          <div
            ref={containerRef}
            className={`relative w-full rounded-2xl border border-slate-800 overflow-hidden min-h-[440px] flex items-center justify-center select-none ${
              bgPreviewType === 'dark'
                ? 'bg-[#09090b]'
                : bgPreviewType === 'white'
                ? 'bg-white'
                : bgPreviewType === 'green'
                ? 'bg-emerald-700'
                : 'bg-[radial-gradient(#334155_1px,transparent_1px)] [background-size:16px_16px] bg-slate-950'
            }`}
          >
            {/* Processing Overlay */}
            {isProcessing && (
              <div className="absolute inset-0 z-30 bg-slate-950/80 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center">
                <div className="h-12 w-12 rounded-full border-3 border-emerald-500 border-t-transparent animate-spin mb-4" />
                <h4 className="text-sm font-semibold text-white">
                  {progressStatus?.stage || 'Processando imagem...'}
                </h4>
                <div className="w-64 bg-slate-800 h-1.5 rounded-full mt-3 overflow-hidden">
                  <div
                    className="bg-emerald-500 h-full transition-all duration-300 rounded-full"
                    style={{ width: `${progressStatus?.percent || 50}%` }}
                  />
                </div>
                <span className="text-[11px] font-mono text-slate-400 mt-2">
                  {progressStatus?.percent ? `${progressStatus.percent}%` : 'Calculando matting'}
                </span>
              </div>
            )}

            {/* Main Result Canvas Container */}
            <div
              style={{
                transform: `scale(${zoom})`,
                transition: 'transform 0.15s ease-out',
                cursor: pickColorActive
                  ? 'crosshair'
                  : retouchActive
                  ? 'crosshair'
                  : mode === 'wand'
                  ? 'crosshair'
                  : 'default',
              }}
              className="relative max-w-full max-h-[640px] flex items-center justify-center"
            >
              {/* Target Canvas (the actual processed transparent PNG) */}
              <canvas
                ref={targetCanvasRef}
                onMouseDown={handleCanvasMouseDown}
                onMouseMove={handleCanvasMouseMove}
                onMouseUp={handleCanvasMouseUp}
                onMouseLeave={handleCanvasMouseLeave}
                className="max-w-full max-h-[640px] object-contain shadow-2xl rounded-lg"
              />

              {/* Dynamic Semi-Transparent Brush Feedback Overlay Canvas */}
              <canvas
                ref={overlayCanvasRef}
                className="absolute inset-0 pointer-events-none rounded-lg"
                style={{
                  width: targetCanvasRef.current?.clientWidth,
                  height: targetCanvasRef.current?.clientHeight,
                }}
              />

              {/* Before / After Slider */}
              {showComparison && sourceCanvasRef.current && (
                <div
                  className="absolute inset-0 pointer-events-none overflow-hidden rounded-lg"
                  style={{ width: `${splitPos}%`, borderRight: '2px solid #10b981' }}
                >
                  <img
                    src={sourceCanvasRef.current.toDataURL()}
                    alt="Original"
                    className="max-w-none h-full object-contain"
                    style={{ width: targetCanvasRef.current?.clientWidth }}
                  />
                </div>
              )}
            </div>

            {/* Split Slider Handle */}
            {showComparison && (
              <div
                className="absolute top-0 bottom-0 z-20 flex items-center"
                style={{ left: `${splitPos}%`, transform: 'translateX(-50%)' }}
              >
                <div className="w-1 bg-emerald-500 h-full relative cursor-ew-resize flex items-center justify-center">
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={splitPos}
                    onChange={(e) => setSplitPos(Number(e.target.value))}
                    className="absolute opacity-0 w-16 h-full cursor-ew-resize"
                  />
                  <div className="w-6 h-6 rounded-full bg-emerald-500 text-slate-950 flex items-center justify-center shadow-lg font-bold text-[9px] pointer-events-none">
                    ⇄
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Action Bar */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-4 rounded-xl bg-slate-900/60 border border-slate-800">
            <div className="text-xs text-slate-400">
              {file && (
                <div className="flex items-center gap-2">
                  <span className="font-medium text-slate-200">{file.name}</span>
                  <span>•</span>
                  <span>Modo ativo: <strong className="text-emerald-400 capitalize">{mode === 'hair' ? 'Fio de Cabelo (Padrão)' : mode === 'foliage' ? 'Folhagens e Copas' : mode === 'global_color' ? 'Cor Global' : mode === 'wand' ? 'Varinha Mágica' : 'IA'}</strong></span>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleDownload('png')}
                disabled={!hasProcessed || isProcessing}
                className="flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 rounded-lg shadow-sm transition-colors"
              >
                <Download className="h-4 w-4" />
                <span>Baixar PNG Transparente</span>
              </button>

              <button
                type="button"
                onClick={() => handleDownload('webp')}
                disabled={!hasProcessed || isProcessing}
                className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-300 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 rounded-lg transition-colors"
              >
                <span>Baixar WebP</span>
              </button>

              {onSendToOrganizer && (
                <button
                  type="button"
                  onClick={handleSendToAppOrganizer}
                  disabled={!hasProcessed || isProcessing}
                  className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 hover:bg-emerald-500/20 disabled:opacity-50 rounded-lg transition-colors"
                >
                  {sentSuccess ? <Check className="h-4 w-4 text-emerald-400" /> : <Layers className="h-4 w-4" />}
                  <span>{sentSuccess ? 'Enviado!' : 'Enviar para Organizador'}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
