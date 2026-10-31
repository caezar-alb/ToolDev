import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  UploadCloud,
  Download,
  Eraser,
  Paintbrush,
  RotateCcw,
  Eye,
  Layers,
  ArrowRight,
  ZoomIn,
  ZoomOut,
  Brain,
  RefreshCw,
  AlertCircle,
  Trees,
  Scissors,
  Crosshair,
  Undo2,
  Redo2,
  Sparkles,
} from 'lucide-react';
import {
  executeBackgroundRemoval,
  applyBrushAction,
  applyAlphaFeather,
  BgRemovalOptions,
} from '../../utils/backgroundRemoval.ts';
import {
  removeBackgroundWithAI,
  AIProgressStatus,
} from '../../utils/aiBackgroundRemoval.ts';
import { generateTreeSample, generateHairSample } from '../../utils/sampleImages.ts';
import { executeFoliageNeuralMatting, FoliageProgressStatus } from '../../utils/foliageNeuralMatting.ts';

interface BackgroundRemoverProps {
  onSendToOrganizer?: (file: File) => void;
  initialFile?: File | null;
}

export const BackgroundRemover: React.FC<BackgroundRemoverProps> = ({ onSendToOrganizer, initialFile }) => {
  const [file, setFile] = useState<File | null>(initialFile || null);
  const [filePreviewUrl, setFilePreviewUrl] = useState<string | null>(null);
  const [mode, setMode] = useState<'ai' | 'foliage' | 'hair' | 'brush'>('ai');
  const [brushSubMode, setBrushSubMode] = useState<'erase' | 'restore'>('erase');
  const [brushSize, setBrushSize] = useState<number>(28);
  const [tolerance, setTolerance] = useState<number>(36);
  // Default edge softness enabled by default (2px)
  const [feather, setFeather] = useState<number>(2);
  const [despillStrength, setDespillStrength] = useState<number>(65);
  const [targetColor, setTargetColor] = useState<{ r: number; g: number; b: number } | null>(null);
  const [bgPreviewType, setBgPreviewType] = useState<'checker' | 'dark' | 'white' | 'green'>('checker');
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [hasFirstResult, setHasFirstResult] = useState<boolean>(false);
  const [aiStatus, setAiStatus] = useState<AIProgressStatus | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [zoom, setZoom] = useState<number>(1);
  const [sentSuccess, setSentSuccess] = useState<boolean>(false);
  const [isDragging, setIsDragging] = useState<boolean>(false);

  // Undo / Redo history tracking
  const [undoCount, setUndoCount] = useState<number>(0);
  const [redoCount, setRedoCount] = useState<number>(0);
  const undoStackRef = useRef<ImageData[]>([]);
  const redoStackRef = useRef<ImageData[]>([]);

  // Base unfeathered cutout snapshot for instant dynamic feather adjustment on ready images
  const baseUnfeatheredImageDataRef = useRef<ImageData | null>(null);

  // Canvas refs
  const sourceCanvasRef = useRef<HTMLCanvasElement>(null);
  const targetCanvasRef = useRef<HTMLCanvasElement>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const activeProcessingIdRef = useRef<number>(0);

  // Brush drag tracking
  const isPaintingRef = useRef<boolean>(false);
  const lastCoordsRef = useRef<{ x: number; y: number } | null>(null);
  const [cursorPos, setCursorPos] = useState<{ x: number; y: number; visible: boolean }>({ x: 0, y: 0, visible: false });


  useEffect(() => {
    return () => {
      if (filePreviewUrl) URL.revokeObjectURL(filePreviewUrl);
    };
  }, [filePreviewUrl]);


  // Save current targetCanvas state into undo history
  const saveUndoSnapshot = useCallback(() => {
    const tgtCanvas = targetCanvasRef.current;
    if (!tgtCanvas) return;
    const tgtCtx = tgtCanvas.getContext('2d');
    if (!tgtCtx) return;

    try {
      const snapshot = tgtCtx.getImageData(0, 0, tgtCanvas.width, tgtCanvas.height);
      undoStackRef.current.push(snapshot);
      if (undoStackRef.current.length > 6) {
        undoStackRef.current.shift();
      }
      redoStackRef.current = [];
      setUndoCount(undoStackRef.current.length);
      setRedoCount(0);
    } catch (e) {
      console.warn('Erro ao salvar snapshot de desfazer:', e);
    }
  }, []);

  const handleUndo = useCallback(() => {
    const tgtCanvas = targetCanvasRef.current;
    if (!tgtCanvas || undoStackRef.current.length === 0) return;
    const tgtCtx = tgtCanvas.getContext('2d');
    if (!tgtCtx) return;

    const current = tgtCtx.getImageData(0, 0, tgtCanvas.width, tgtCanvas.height);
    redoStackRef.current.push(current);

    const prev = undoStackRef.current.pop()!;
    tgtCtx.putImageData(prev, 0, 0);

    setUndoCount(undoStackRef.current.length);
    setRedoCount(redoStackRef.current.length);
  }, []);

  const handleRedo = useCallback(() => {
    const tgtCanvas = targetCanvasRef.current;
    if (!tgtCanvas || redoStackRef.current.length === 0) return;
    const tgtCtx = tgtCanvas.getContext('2d');
    if (!tgtCtx) return;

    const current = tgtCtx.getImageData(0, 0, tgtCanvas.width, tgtCanvas.height);
    undoStackRef.current.push(current);

    const next = redoStackRef.current.pop()!;
    tgtCtx.putImageData(next, 0, 0);

    setUndoCount(undoStackRef.current.length);
    setRedoCount(redoStackRef.current.length);
  }, []);

  // Keyboard shortcut listener for Ctrl+Z and Ctrl+Y
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleUndo, handleRedo]);

  // Fast bitmap rendering helper
  const drawBlobToCanvas = async (blob: Blob, canvas: HTMLCanvasElement): Promise<void> => {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (typeof createImageBitmap === 'function') {
      try {
        const bitmap = await createImageBitmap(blob);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        bitmap.close();
        return;
      } catch (e) {
        console.warn('createImageBitmap falhou, usando Image fallback:', e);
      }
    }

    await new Promise<void>((resolve, reject) => {
      const img = new Image();
      const url = URL.createObjectURL(blob);
      let done = false;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const finish = (error?: Error) => {
        if (done) return;
        done = true;
        if (timer !== undefined) clearTimeout(timer);
        URL.revokeObjectURL(url);
        if (error) reject(error);
        else resolve();
      };
      img.onload = () => {
        try {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          finish();
        } catch (error) {
          finish(error instanceof Error ? error : new Error('Falha ao desenhar o resultado da IA.'));
        }
      };
      img.onerror = () => finish(new Error('Não foi possível decodificar a imagem retornada pela IA.'));
      timer = setTimeout(() => finish(new Error('Tempo limite ao abrir o resultado da IA.')), 15000);
      img.src = url;
    });
  };

  // Algorithmic background removal runner with default feather applied
  const runRemoval = useCallback(
    (
      currentMode = mode,
      clickPoint?: { x: number; y: number },
      activeFeather = feather,
      overrides: Partial<BgRemovalOptions> = {}
    ) => {
      const srcCanvas = sourceCanvasRef.current;
      const tgtCanvas = targetCanvasRef.current;
      if (!srcCanvas || !tgtCanvas) return;

      const requestId = ++activeProcessingIdRef.current;
      const options: BgRemovalOptions = {
        tolerance,
        feather: activeFeather,
        targetColor,
        mode: currentMode === 'brush' ? 'ai' : currentMode,
        clickPoint,
        despillStrength,
        ...overrides,
      };

      saveUndoSnapshot();
      setIsProcessing(true);
      setAiError(null);

      window.setTimeout(() => {
        if (requestId !== activeProcessingIdRef.current) return;
        try {
          executeBackgroundRemoval(srcCanvas, tgtCanvas, options);

          const tgtCtx = tgtCanvas.getContext('2d');
          if (tgtCtx) {
            baseUnfeatheredImageDataRef.current = tgtCtx.getImageData(0, 0, tgtCanvas.width, tgtCanvas.height);
            if (activeFeather > 0 && options.mode !== 'foliage') {
              applyAlphaFeather(tgtCtx, tgtCanvas.width, tgtCanvas.height, activeFeather);
            }
          }

          setHasFirstResult(true);
        } catch (error) {
          console.error('Falha no recorte local:', error);
          setAiError(error instanceof Error ? error.message : 'Não foi possível concluir o recorte local.');
        } finally {
          setAiStatus(null);
          setIsProcessing(false);
        }
      }, 15);
    },
    [mode, tolerance, feather, targetColor, despillStrength, saveUndoSnapshot]
  );

  // Dynamic feather adjustment handler: allows increasing/decreasing edge softness in real time on ready image
  const handleFeatherChange = (newFeather: number) => {
    setFeather(newFeather);
    const tgtCanvas = targetCanvasRef.current;
    if (!tgtCanvas) return;
    const tgtCtx = tgtCanvas.getContext('2d');
    if (!tgtCtx) return;

    if (mode === 'foliage') {
      runRemoval('foliage', undefined, newFeather, { tolerance, despillStrength, feather: newFeather });
    } else if (baseUnfeatheredImageDataRef.current) {
      // Instant update: restore base unfeathered cutout and re-apply newly chosen feather radius
      tgtCtx.putImageData(baseUnfeatheredImageDataRef.current, 0, 0);
      if (newFeather > 0) {
        applyAlphaFeather(tgtCtx, tgtCanvas.width, tgtCanvas.height, newFeather);
      }
    } else if (mode !== 'ai' && mode !== 'brush') {
      runRemoval(mode, undefined, newFeather);
    }
  };

  // Neural network removal runner with default feather applied
  const handleExecuteAI = async (imgFile = file) => {
    if (!imgFile) return;
    const requestId = ++activeProcessingIdRef.current;
    saveUndoSnapshot();
    setIsProcessing(true);
    setAiError(null);
    setAiStatus({ stage: 'Iniciando rede neural local...', percent: 8 });

    try {
      const resultBlob = await removeBackgroundWithAI(imgFile, (status) => {
        if (requestId === activeProcessingIdRef.current) setAiStatus(status);
      });

      if (requestId !== activeProcessingIdRef.current) return;

      const tgtCanvas = targetCanvasRef.current;
      if (tgtCanvas) {
        await drawBlobToCanvas(resultBlob, tgtCanvas);
        if (requestId !== activeProcessingIdRef.current) return;

        const tgtCtx = tgtCanvas.getContext('2d');
        if (tgtCtx) {
          baseUnfeatheredImageDataRef.current = tgtCtx.getImageData(0, 0, tgtCanvas.width, tgtCanvas.height);
          if (feather > 0) {
            applyAlphaFeather(tgtCtx, tgtCanvas.width, tgtCanvas.height, feather);
          }
        }
      }

      if (requestId !== activeProcessingIdRef.current) return;
      setAiStatus({ stage: 'Recorte concluído com sucesso!', percent: 100 });
      window.setTimeout(() => {
        if (requestId !== activeProcessingIdRef.current) return;
        setHasFirstResult(true);
        setAiStatus(null);
        setIsProcessing(false);
      }, 300);
    } catch (err) {
      if (requestId !== activeProcessingIdRef.current) return;
      console.warn('Fallback para recorte local:', err);
      const message = err instanceof Error ? err.message : 'Falha desconhecida na IA neural.';
      setAiError(`A IA neural não ficou disponível (${message}). Foi aplicado um recorte local por conectividade de cores; revise o resultado antes de exportar.`);
      setAiStatus(null);
      runRemoval('ai', undefined, feather);
    }
  };


  // High-speed specialized foliage piercing & alpha-matting runner.
  const handleExecuteFoliageAI = async (
    imgFile = file,
    activeFeather = feather,
    activeTolerance = tolerance,
    activeDespill = despillStrength
  ) => {
    if (!imgFile) return;
    const srcCanvas = sourceCanvasRef.current;
    const tgtCanvas = targetCanvasRef.current;
    if (!srcCanvas || !tgtCanvas) return;

    const requestId = ++activeProcessingIdRef.current;
    saveUndoSnapshot();
    setIsProcessing(true);
    setHasFirstResult(false);
    setAiError(null);
    setAiStatus({ stage: 'Iniciando vazamento de folhas e galhos...', percent: 10 });

    try {
      await executeFoliageNeuralMatting(
        srcCanvas,
        tgtCanvas,
        (status: FoliageProgressStatus) => {
          if (requestId === activeProcessingIdRef.current) setAiStatus(status);
        },
        activeDespill,
        activeTolerance,
        activeFeather
      );

      if (requestId !== activeProcessingIdRef.current) return;
      const targetContext = tgtCanvas.getContext('2d');
      if (targetContext) {
        baseUnfeatheredImageDataRef.current = targetContext.getImageData(
          0, 0, tgtCanvas.width, tgtCanvas.height
        );
      }

      setHasFirstResult(true);
      setAiStatus({ stage: 'Vazamento de folhas concluído com sucesso!', percent: 100 });
      window.setTimeout(() => {
        if (requestId !== activeProcessingIdRef.current) return;
        setAiStatus(null);
        setIsProcessing(false);
      }, 200);
    } catch (error) {
      if (requestId !== activeProcessingIdRef.current) return;
      console.error('Falha no recorte de folhagens:', error);
      const message = error instanceof Error ? error.message : 'Falha desconhecida.';
      setAiError(
        `Não foi possível concluir o vazamento de folhas: ${message}`
      );
      setHasFirstResult(false);
    } finally {
      if (requestId === activeProcessingIdRef.current) {
        window.setTimeout(() => {
          if (requestId === activeProcessingIdRef.current && !isProcessing) {
            setAiStatus(null);
          }
        }, 300);
      }
    }
  };

  // Helper to extract File from drag & drop (handles local files and images dragged from Google Images)
  const extractFileFromDrop = async (e: React.DragEvent): Promise<File | null> => {
    // 1. Native file dropped from OS
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const f = e.dataTransfer.files[0];
      if (f.type.startsWith('image/')) return f;
    }

    // 2. Dragged directly from Google Images or external website (URL or HTML)
    const html = e.dataTransfer.getData('text/html');
    let imageUrl = e.dataTransfer.getData('text/uri-list') || e.dataTransfer.getData('URL');

    if (!imageUrl && html) {
      const srcMatch = html.match(/src=["'](https?:\/\/[^"']+|data:image\/[^"']+)["']/i);
      if (srcMatch) imageUrl = srcMatch[1];
    }

    if (imageUrl) {
      try {
        const response = await fetch(imageUrl);
        const blob = await response.blob();
        return new File([blob], 'imagem-google.png', { type: blob.type || 'image/png' });
      } catch {
        return new Promise((resolve) => {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => {
            const cvs = document.createElement('canvas');
            cvs.width = img.naturalWidth || img.width;
            cvs.height = img.naturalHeight || img.height;
            const ctx = cvs.getContext('2d');
            if (!ctx) return resolve(null);
            ctx.drawImage(img, 0, 0);
            cvs.toBlob((b) => {
              if (b) {
                resolve(new File([b], 'imagem-google.png', { type: 'image/png' }));
              } else {
                resolve(null);
              }
            }, 'image/png');
          };
          img.onerror = () => resolve(null);
          img.src = imageUrl;
        });
      }
    }

    return null;
  };

  // Start background removal with chosen mode
  const handleStartMode = (selectedMode: 'ai' | 'foliage' | 'hair' | 'brush', targetFile = file) => {
    setMode(selectedMode);
    setAiError(null);
    if (!targetFile) return;

    if (selectedMode === 'ai') {
      handleExecuteAI(targetFile);
    } else if (selectedMode === 'foliage') {
      setTolerance(52);
      setFeather(2);
      setDespillStrength(92);
      handleExecuteFoliageAI(targetFile, 2, 52, 92);
    } else if (selectedMode === 'hair') {
      setTolerance(36);
      setFeather(2);
      setDespillStrength(65);
      setAiStatus({ stage: 'Cabelos Finos: Calculando matting suave para fios e pelos...', percent: 45 });
      setIsProcessing(true);
      runRemoval('hair', undefined, 2, { tolerance: 36, despillStrength: 65 });
    } else if (selectedMode === 'brush') {
      activeProcessingIdRef.current += 1;
      setIsProcessing(false);
      setAiStatus(null);
      setHasFirstResult(true);
    }
  };

  // Image initialization: renders image to canvas without automated guessing
  const loadImageToCanvas = useCallback(
    (imgFile: File, preferredMode?: 'ai' | 'foliage' | 'hair' | 'brush') => {
      setAiError(null);
      setAiStatus(null);

      // Create preview URL for backdrop
      const previewUrl = URL.createObjectURL(imgFile);
      setFilePreviewUrl(previewUrl);

      const img = new Image();
      img.onload = () => {
        const srcCanvas = sourceCanvasRef.current;
        const tgtCanvas = targetCanvasRef.current;
        const ovCanvas = overlayCanvasRef.current;
        if (!srcCanvas || !tgtCanvas) {
          console.warn('Canvas ref ainda indisponível no DOM');
          return;
        }

        srcCanvas.width = img.naturalWidth;
        srcCanvas.height = img.naturalHeight;
        tgtCanvas.width = img.naturalWidth;
        tgtCanvas.height = img.naturalHeight;
        if (ovCanvas) {
          ovCanvas.width = img.naturalWidth;
          ovCanvas.height = img.naturalHeight;
        }

        const srcCtx = srcCanvas.getContext('2d');
        const tgtCtx = tgtCanvas.getContext('2d');
        if (srcCtx && tgtCtx) {
          srcCtx.clearRect(0, 0, img.naturalWidth, img.naturalHeight);
          srcCtx.drawImage(img, 0, 0);

          // Initially show the original image on target canvas
          tgtCtx.clearRect(0, 0, img.naturalWidth, img.naturalHeight);
          tgtCtx.drawImage(img, 0, 0);
          baseUnfeatheredImageDataRef.current = tgtCtx.getImageData(0, 0, tgtCanvas.width, tgtCanvas.height);
        }

        if (preferredMode) {
          handleStartMode(preferredMode, imgFile);
        } else {
          setIsProcessing(false);
          setHasFirstResult(false);
        }
      };
      img.src = previewUrl;
    },
    [runRemoval, handleExecuteFoliageAI]
  );

  // File selection entry point
  const handleFileSelected = (newFile: File, preferredMode?: 'ai' | 'foliage' | 'hair' | 'brush') => {
    if (!newFile.type.startsWith('image/')) return;
    activeProcessingIdRef.current += 1;
    setHasFirstResult(false);
    setFile(newFile);
    setTargetColor(null);
    setAiError(null);
    setZoom(1);
    undoStackRef.current = [];
    redoStackRef.current = [];
    baseUnfeatheredImageDataRef.current = null;
    setUndoCount(0);
    setRedoCount(0);
    loadImageToCanvas(newFile, preferredMode);
  };

  useEffect(() => {
    if (initialFile) {
      handleFileSelected(initialFile);
    }
  }, [initialFile]);

  // Re-run the matching processing path when user adjusts a mode setting.
  useEffect(() => {
    if (!file || !hasFirstResult || isProcessing) return;
    if (mode === 'foliage') {
      handleExecuteFoliageAI(file);
    } else if (mode !== 'ai' && mode !== 'brush') {
      runRemoval(mode);
    }
  }, [tolerance, despillStrength, targetColor, mode]);

  const handleLoadTreeDemo = () => {
    const treeFile = generateTreeSample();
    handleFileSelected(treeFile, 'foliage');
  };

  const handleLoadHairDemo = () => {
    const hairFile = generateHairSample();
    handleFileSelected(hairFile, 'hair');
  };

  // Coordinate mapper from event to target canvas coordinates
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

  // Brush drawing helpers with continuous interpolation
  const drawBrushPoint = (x: number, y: number, modeType: 'erase' | 'restore') => {
    const tgtCanvas = targetCanvasRef.current;
    const srcCanvas = sourceCanvasRef.current;
    const ovCanvas = overlayCanvasRef.current;
    if (!tgtCanvas || !srcCanvas) return;

    applyBrushAction(tgtCanvas, srcCanvas, x, y, brushSize, modeType);

    if (ovCanvas) {
      const ovCtx = ovCanvas.getContext('2d');
      if (ovCtx) {
        ovCtx.fillStyle = modeType === 'erase' ? 'rgba(239, 68, 68, 0.45)' : 'rgba(34, 197, 94, 0.45)';
        ovCtx.beginPath();
        ovCtx.arc(x, y, brushSize / 2, 0, Math.PI * 2);
        ovCtx.fill();
      }
    }
  };

  const drawBrushLine = (x0: number, y0: number, x1: number, y1: number, modeType: 'erase' | 'restore') => {
    const dist = Math.hypot(x1 - x0, y1 - y0);
    const step = Math.max(1, brushSize / 4);
    const steps = Math.ceil(dist / step);
    for (let i = 0; i <= steps; i++) {
      const t = steps === 0 ? 0 : i / steps;
      drawBrushPoint(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, modeType);
    }
  };

  const handleCanvasMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const coords = getCanvasCoords(e);

    if (mode === 'brush') {
      saveUndoSnapshot();
      isPaintingRef.current = true;
      lastCoordsRef.current = coords;
      drawBrushPoint(coords.x, coords.y, brushSubMode);
      return;
    }

    if (mode === 'foliage') {
      return;
    }

    if (mode === 'hair') {
      saveUndoSnapshot();
      const srcCanvas = sourceCanvasRef.current;
      const srcCtx = srcCanvas?.getContext('2d');
      if (srcCtx) {
        const pixel = srcCtx.getImageData(Math.floor(coords.x), Math.floor(coords.y), 1, 1).data;
        const clickedColor = { r: pixel[0], g: pixel[1], b: pixel[2] };
        setTargetColor(clickedColor);
        runRemoval(mode, coords, feather, { targetColor: clickedColor });
      }
      return;
    }
  };

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const coords = getCanvasCoords(e);
    setCursorPos({ x: coords.x, y: coords.y, visible: true });

    if (mode === 'brush' && isPaintingRef.current && lastCoordsRef.current) {
      drawBrushLine(lastCoordsRef.current.x, lastCoordsRef.current.y, coords.x, coords.y, brushSubMode);
      lastCoordsRef.current = coords;
    }
  };

  const handleCanvasMouseUp = () => {
    if (isPaintingRef.current) {
      isPaintingRef.current = false;
      lastCoordsRef.current = null;
      // Update baseUnfeatheredImageDataRef with the new brush state
      const tgtCanvas = targetCanvasRef.current;
      if (tgtCanvas) {
        const tgtCtx = tgtCanvas.getContext('2d');
        if (tgtCtx) {
          baseUnfeatheredImageDataRef.current = tgtCtx.getImageData(0, 0, tgtCanvas.width, tgtCanvas.height);
        }
      }
      setTimeout(() => {
        const ovCanvas = overlayCanvasRef.current;
        if (ovCanvas) {
          const ovCtx = ovCanvas.getContext('2d');
          ovCtx?.clearRect(0, 0, ovCanvas.width, ovCanvas.height);
        }
      }, 120);
    }
  };

  const handleCanvasMouseLeave = () => {
    handleCanvasMouseUp();
    setCursorPos((prev) => ({ ...prev, visible: false }));
  };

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

      {/* Header matching Dashboard charcoal/gray design */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#2a2a2a] pb-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight flex items-center gap-2">
            <span>Removedor de Fundo de Alta Precisão</span>
            <span className="text-[10px] font-mono uppercase bg-[#00e676]/15 text-[#00e676] px-2.5 py-0.5 rounded-full border border-[#00e676]/30">
              Multimodo IA & Especialista
            </span>
          </h1>
          <p className="text-xs sm:text-sm text-neutral-400 mt-0.5">
            Arraste ou selecione qualquer imagem: escolha entre IA Neural, Vazar Folhas de árvores, Cabelos Finos ou Pincel Manual.
          </p>
        </div>

        {/* Quick Test Demo Buttons */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={handleLoadTreeDemo}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-neutral-300 bg-[#1e1e1e] border border-[#2e2e2e] hover:border-[#00e676]/60 hover:text-white rounded-lg transition-colors shadow-sm"
            title="Carregar árvore com céu entre folhas para testar o recorte"
          >
            <Trees className="h-3.5 w-3.5 text-[#00e676]" />
            <span>Testar Árvore (Entre Folhas)</span>
          </button>

          <button
            type="button"
            onClick={handleLoadHairDemo}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-neutral-300 bg-[#1e1e1e] border border-[#2e2e2e] hover:border-[#00e676]/60 hover:text-white rounded-lg transition-colors shadow-sm"
            title="Carregar retrato com fios finos de cabelo para testar matting"
          >
            <Scissors className="h-3.5 w-3.5 text-amber-400" />
            <span>Testar Cabelo</span>
          </button>
        </div>
      </div>

      {/* Empty State / Initial Dropzone with full Drag & Drop support */}
      {!file ? (
        <div
          onClick={() => fileInputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setIsDragging(true);
          }}
          onDragEnter={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setIsDragging(true);
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setIsDragging(false);
          }}
          onDrop={async (e) => {
            e.preventDefault();
            e.stopPropagation();
            setIsDragging(false);
            const dropped = await extractFileFromDrop(e);
            if (dropped) {
              handleFileSelected(dropped);
            }
          }}
          className={`cursor-pointer flex flex-col items-center justify-center p-12 border-2 border-dashed rounded-2xl transition-all text-center min-h-[460px] ${
            isDragging
              ? 'border-[#00e676] bg-[#222222] ring-2 ring-[#00e676]/30 shadow-[0_0_30px_rgba(0,230,118,0.15)] scale-[1.005]'
              : 'border-[#2a2a2a] bg-[#1a1a1a] hover:border-[#00e676]/60 hover:bg-[#202020] shadow-lg shadow-black/40'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => e.target.files?.[0] && handleFileSelected(e.target.files[0])}
          />
          <div className="h-16 w-16 rounded-2xl bg-[#00e676]/10 text-[#00e676] flex items-center justify-center mb-3.5 border border-[#00e676]/30 shadow-[0_0_25px_rgba(0,230,118,0.2)]">
            <UploadCloud className="h-8 w-8" />
          </div>
          <h3 className="text-base sm:text-lg font-bold text-white tracking-tight">
            Arraste ou solte sua foto aqui para remover o fundo
          </h3>
          <p className="text-xs text-neutral-400 mt-1.5 max-w-md">
            Solte qualquer imagem para escolher o modo ideal: IA Neural para fotos diversas, Vazar Folhas para árvores, Cabelos Finos ou Edição Manual.
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                fileInputRef.current?.click();
              }}
              className="px-4 py-2 text-xs font-semibold text-black bg-[#00e676] hover:bg-[#00c853] rounded-lg shadow-md transition-colors"
            >
              Selecionar Foto do Computador
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleLoadTreeDemo();
              }}
              className="px-4 py-2 text-xs font-medium text-neutral-300 bg-[#262626] hover:bg-[#303030] border border-[#333333] rounded-lg transition-colors"
            >
              Exemplo: Árvore & Céu
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleLoadHairDemo();
              }}
              className="px-4 py-2 text-xs font-medium text-neutral-300 bg-[#262626] hover:bg-[#303030] border border-[#333333] rounded-lg transition-colors"
            >
              Exemplo: Cabelo Fino
            </button>
          </div>
        </div>
      ) : (
        /* Main Active Workspace with Dashboard Charcoal/Gray Cards */
        <div
          className="space-y-4 relative"
          onDragOver={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setIsDragging(true);
          }}
          onDragEnter={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setIsDragging(true);
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node)) {
              setIsDragging(false);
            }
          }}
          onDrop={async (e) => {
            e.preventDefault();
            e.stopPropagation();
            setIsDragging(false);
            const dropped = await extractFileFromDrop(e);
            if (dropped) {
              handleFileSelected(dropped);
            }
          }}
        >
          {/* Global Drag-and-Drop overlay when dragging a new file into the workspace */}
          {isDragging && (
            <div className="absolute inset-0 z-50 rounded-2xl bg-[#121212]/92 border-2 border-dashed border-[#00e676] flex flex-col items-center justify-center p-8 text-center backdrop-blur-sm pointer-events-none">
              <div className="h-16 w-16 rounded-2xl bg-[#00e676]/10 text-[#00e676] flex items-center justify-center mb-3.5 border border-[#00e676]/30 shadow-[0_0_25px_rgba(0,230,118,0.25)] animate-bounce">
                <UploadCloud className="h-8 w-8" />
              </div>
              <h3 className="text-lg font-bold text-white tracking-tight">Solte a nova imagem para remover o fundo</h3>
              <p className="text-xs text-neutral-400 mt-1 max-w-sm">Você poderá escolher o modo de processamento desejado</p>
            </div>
          )}

          {/* Main Controls Card in Charcoal Gray (#1a1a1a / #2a2a2a) */}
          <div className="p-4 rounded-xl bg-[#1a1a1a] border border-[#2a2a2a] space-y-4 shadow-lg shadow-black/30">
            {/* Mode Selector - 4 distinct modes with clear descriptions */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-semibold text-neutral-300">
                  Modo de Processamento:
                </label>
                <span className="text-[11px] text-[#00e676] font-mono">
                  {mode === 'ai' && 'IA Neural ativa'}
                  {mode === 'foliage' && 'Vazar Folhas ativo (furos vazados e tronco protegido)'}
                  {mode === 'hair' && 'Cabelos Finos ativo'}
                  {mode === 'brush' && 'Edição Manual ativa'}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-1 rounded-xl bg-[#141414] border border-[#262626]">
                {/* Mode 1: IA Neural */}
                <button
                  type="button"
                  onClick={() => handleStartMode('ai')}
                  className={`flex flex-col items-start p-2.5 rounded-lg text-left transition-all ${
                    mode === 'ai'
                      ? 'bg-[#262626] text-white border border-[#3e3e3e] shadow-sm ring-1 ring-[#00e676]/50'
                      : 'text-neutral-400 hover:text-white hover:bg-[#1e1e1e]'
                  }`}
                  title="Segmentação neural profunda automática"
                >
                  <div className="flex items-center gap-1.5 mb-1">
                    <Brain className="h-4 w-4 text-purple-400 shrink-0" />
                    <span className="text-xs font-bold text-white">IA Neural</span>
                  </div>
                  <span className="text-[10px] text-neutral-400 leading-tight">
                    Imagens diversas, produtos e objetos
                  </span>
                </button>

                {/* Mode 2: Vazar Folhas (Árvores) */}
                <button
                  type="button"
                  onClick={() => handleStartMode('foliage')}
                  className={`flex flex-col items-start p-2.5 rounded-lg text-left transition-all ${
                    mode === 'foliage'
                      ? 'bg-[#262626] text-white border border-[#3e3e3e] shadow-sm ring-1 ring-[#00e676]/50'
                      : 'text-neutral-400 hover:text-white hover:bg-[#1e1e1e]'
                  }`}
                  title="Remove céu e luz entre folhas e galhos preservando o tronco"
                >
                  <div className="flex items-center gap-1.5 mb-1">
                    <Trees className="h-4 w-4 text-[#00e676] shrink-0" />
                    <span className="text-xs font-bold text-white">Vazar Folhas</span>
                  </div>
                  <span className="text-[10px] text-neutral-400 leading-tight">
                    Vaza aberturas entre folhas e protege tronco
                  </span>
                </button>

                {/* Mode 3: Cabelos Finos */}
                <button
                  type="button"
                  onClick={() => handleStartMode('hair')}
                  className={`flex flex-col items-start p-2.5 rounded-lg text-left transition-all ${
                    mode === 'hair'
                      ? 'bg-[#262626] text-white border border-[#3e3e3e] shadow-sm ring-1 ring-[#00e676]/50'
                      : 'text-neutral-400 hover:text-white hover:bg-[#1e1e1e]'
                  }`}
                  title="Matting suave para cabelos e pelos finos"
                >
                  <div className="flex items-center gap-1.5 mb-1">
                    <Scissors className="h-4 w-4 text-amber-400 shrink-0" />
                    <span className="text-xs font-bold text-white">Cabelos Finos</span>
                  </div>
                  <span className="text-[10px] text-neutral-400 leading-tight">
                    Retratos, fios soltos e pelos finos
                  </span>
                </button>

                {/* Mode 4: Unified Apagar / Restaurar */}
                <button
                  type="button"
                  onClick={() => handleStartMode('brush')}
                  className={`flex flex-col items-start p-2.5 rounded-lg text-left transition-all ${
                    mode === 'brush'
                      ? 'bg-[#262626] text-white border border-[#3e3e3e] shadow-sm ring-1 ring-[#00e676]/50'
                      : 'text-neutral-400 hover:text-white hover:bg-[#1e1e1e]'
                  }`}
                  title="Ferramenta de refinamento manual com pincel e borracha"
                >
                  <div className="flex items-center gap-1.5 mb-1">
                    <Eraser className="h-3.5 w-3.5 text-rose-400 shrink-0" />
                    <Paintbrush className="h-3.5 w-3.5 text-[#00e676] shrink-0" />
                    <span className="text-xs font-bold text-white">Apagar / Restaurar</span>
                  </div>
                  <span className="text-[10px] text-neutral-400 leading-tight">
                    Refinamento e retoque manual livre
                  </span>
                </button>
              </div>
            </div>

            {/* Manual Refinement Sub-Toolbar in Charcoal Gray */}
            {mode === 'brush' && (
              <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-[#141414] border border-[#262626] rounded-xl text-xs">
                {/* Sub-mode Toggle: Apagar vs Restaurar */}
                <div className="flex items-center gap-1.5 p-1 bg-[#1a1a1a] rounded-lg border border-[#2a2a2a]">
                  <button
                    type="button"
                    onClick={() => setBrushSubMode('erase')}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md font-medium transition-all ${
                      brushSubMode === 'erase'
                        ? 'bg-[#2a1b1b] text-rose-300 border border-rose-500/40 font-semibold shadow-sm'
                        : 'text-neutral-400 hover:text-white'
                    }`}
                  >
                    <Eraser className="h-3.5 w-3.5" />
                    <span>Apagar (Borracha)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setBrushSubMode('restore')}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md font-medium transition-all ${
                      brushSubMode === 'restore'
                        ? 'bg-[#18261c] text-[#00e676] border border-[#00e676]/40 font-semibold shadow-sm'
                        : 'text-neutral-400 hover:text-white'
                    }`}
                  >
                    <Paintbrush className="h-3.5 w-3.5" />
                    <span>Restaurar</span>
                  </button>
                </div>

                {/* Brush Size Slider */}
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1.5">
                    <span className="text-neutral-400">Diâmetro:</span>
                    <span className="font-mono text-white font-bold w-8 text-right">{brushSize}px</span>
                  </div>
                  <input
                    type="range"
                    min="6"
                    max="100"
                    value={brushSize}
                    onChange={(e) => setBrushSize(parseInt(e.target.value))}
                    className="w-24 sm:w-32 accent-[#00e676] cursor-pointer"
                  />
                  <div
                    className="rounded-full border border-neutral-500 shrink-0 shadow-sm"
                    style={{
                      width: Math.min(22, Math.max(8, brushSize / 3.5)),
                      height: Math.min(22, Math.max(8, brushSize / 3.5)),
                      backgroundColor: brushSubMode === 'erase' ? 'rgba(239, 68, 68, 0.45)' : 'rgba(0, 230, 118, 0.45)',
                    }}
                  />
                </div>

                {/* Undo / Redo Actions */}
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleUndo}
                    disabled={undoCount === 0}
                    className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                      undoCount > 0
                        ? 'bg-[#222222] border-[#303030] text-neutral-200 hover:bg-[#2c2c2c] hover:text-white'
                        : 'bg-[#181818] border-[#242424] text-neutral-600 cursor-not-allowed'
                    }`}
                    title="Desfazer última pincelada (Ctrl+Z)"
                  >
                    <Undo2 className="h-3.5 w-3.5" />
                    <span>Desfazer</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleRedo}
                    disabled={redoCount === 0}
                    className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                      redoCount > 0
                        ? 'bg-[#222222] border-[#303030] text-neutral-200 hover:bg-[#2c2c2c] hover:text-white'
                        : 'bg-[#181818] border-[#242424] text-neutral-600 cursor-not-allowed'
                    }`}
                    title="Refazer pincelada (Ctrl+Y)"
                  >
                    <Redo2 className="h-3.5 w-3.5" />
                    <span>Refazer</span>
                  </button>
                </div>
              </div>
            )}

            {/* CONDITIONAL CONTROLS: Sliders appear AFTER first cutout result in gray card styling */}
            {hasFirstResult && !isProcessing && mode !== 'brush' && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 border-t border-[#262626]">
                {/* Tolerance */}
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-neutral-300">Tolerância / Alcance</span>
                    <span className="font-mono text-[#00e676] font-semibold">{tolerance}%</span>
                  </div>
                  <input
                    type="range"
                    min="5"
                    max="85"
                    value={tolerance}
                    onChange={(e) => {
                      const val = parseInt(e.target.value);
                      setTolerance(val);
                      if (mode === 'foliage') {
                        runRemoval('foliage', undefined, feather, { tolerance: val, despillStrength });
                      } else if (mode === 'hair') {
                        runRemoval('hair', undefined, feather, { tolerance: val, despillStrength });
                      }
                    }}
                    className="w-full accent-[#00e676] cursor-pointer"
                  />
                </div>

                {/* Suavidade da Borda (Feather) - Transparência gradual subpixel anti-serrilhado */}
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-neutral-300 font-medium">Bordas Semitransparentes (Feather)</span>
                    <span className="font-mono text-[#00e676] font-bold">{feather}px</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="8"
                    value={feather}
                    onChange={(e) => handleFeatherChange(parseInt(e.target.value))}
                    className="w-full accent-[#00e676] cursor-pointer"
                    title="Suaviza as bordas com transparência subpixel, eliminando a linha de contorno rígida"
                  />
                </div>

                {/* Descontaminação de Cores / Despill */}
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-neutral-300">Descontaminação de Cores</span>
                    <span className="font-mono text-[#00e676] font-semibold">{despillStrength}%</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={despillStrength}
                    onChange={(e) => {
                      const val = parseInt(e.target.value);
                      setDespillStrength(val);
                      if (mode === 'foliage') {
                        runRemoval('foliage', undefined, feather, { tolerance, despillStrength: val });
                      } else if (mode === 'hair') {
                        runRemoval('hair', undefined, feather, { tolerance, despillStrength: val });
                      }
                    }}
                    className="w-full accent-[#00e676] cursor-pointer"
                    title="Substitui luz ou cor do céu nas bordas semitransparentes pelas cores reais do interior das folhas (estilo Photoshop)"
                  />
                </div>
              </div>
            )}

            {/* Secondary bar: Background test preview & Downloads */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#262626] text-xs">
              <div className="flex items-center gap-2">
                <span className="text-neutral-400 font-medium">Fundo de Teste:</span>
                <div className="flex gap-1 bg-[#141414] p-1 rounded-lg border border-[#262626]">
                  <button
                    onClick={() => setBgPreviewType('checker')}
                    className={`px-2 py-0.5 rounded text-[11px] transition-colors ${
                      bgPreviewType === 'checker' ? 'bg-[#262626] text-white font-medium shadow-sm' : 'text-neutral-400 hover:text-white'
                    }`}
                  >
                    Xadrez
                  </button>
                  <button
                    onClick={() => setBgPreviewType('dark')}
                    className={`px-2 py-0.5 rounded text-[11px] transition-colors ${
                      bgPreviewType === 'dark' ? 'bg-[#262626] text-white font-medium shadow-sm' : 'text-neutral-400 hover:text-white'
                    }`}
                  >
                    Preto
                  </button>
                  <button
                    onClick={() => setBgPreviewType('white')}
                    className={`px-2 py-0.5 rounded text-[11px] transition-colors ${
                      bgPreviewType === 'white' ? 'bg-[#262626] text-white font-medium shadow-sm' : 'text-neutral-400 hover:text-white'
                    }`}
                  >
                    Branco
                  </button>
                  <button
                    onClick={() => setBgPreviewType('green')}
                    className={`px-2 py-0.5 rounded text-[11px] transition-colors ${
                      bgPreviewType === 'green' ? 'bg-[#262626] text-white font-medium shadow-sm' : 'text-neutral-400 hover:text-white'
                    }`}
                  >
                    Verde Croma
                  </button>
                </div>
              </div>

              {/* Export actions */}
              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleDownload('png')}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-black bg-[#00e676] hover:bg-[#00c853] rounded-lg shadow-md transition-colors"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Baixar PNG Transparente</span>
                </button>

                <button
                  onClick={() => handleDownload('webp')}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-neutral-200 bg-[#262626] hover:bg-[#303030] border border-[#333333] rounded-lg transition-colors"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>WebP</span>
                </button>

                {onSendToOrganizer && (
                  <button
                    onClick={handleSendToAppOrganizer}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#00e676] bg-[#00e676]/10 border border-[#00e676]/30 hover:bg-[#00e676]/20 rounded-lg transition-colors"
                  >
                    <ArrowRight className="h-3.5 w-3.5" />
                    <span>{sentSuccess ? 'Enviado!' : 'Mandar para Organizer'}</span>
                  </button>
                )}

                <button
                  onClick={() => {
                    setFile(null);
                    setTargetColor(null);
                    setHasFirstResult(false);
                    setFilePreviewUrl(null);
                    baseUnfeatheredImageDataRef.current = null;
                    undoStackRef.current = [];
                    redoStackRef.current = [];
                  }}
                  className="p-1.5 text-neutral-400 hover:text-white"
                  title="Trocar imagem"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          {/* AI Status Progress Banner (when re-processing after initial result) */}
          {aiStatus && hasFirstResult && (
            <div className="p-3.5 bg-[#1a1a1a] border border-[#00e676]/40 rounded-xl space-y-2 text-xs shadow-lg">
              <div className="flex items-center justify-between text-[#00e676]">
                <div className="flex items-center gap-2">
                  <RefreshCw className="h-4 w-4 animate-spin text-[#00e676]" />
                  <span className="font-medium">{aiStatus.stage}</span>
                </div>
                <span className="font-mono font-bold text-[#00e676]">{aiStatus.percent}%</span>
              </div>
              <div className="w-full h-1.5 bg-[#222222] rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#00e676] to-[#69f0ae] transition-all duration-300 ease-out"
                  style={{ width: `${Math.min(100, Math.max(5, aiStatus.percent))}%` }}
                />
              </div>
            </div>
          )}

          {/* AI Error Notification */}
          {aiError && (
            <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-xl flex items-center justify-between text-xs text-amber-300">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 text-amber-400 shrink-0" />
                <span>{aiError}</span>
              </div>
              <button
                type="button"
                onClick={() => setAiError(null)}
                className="text-amber-400 hover:text-amber-200 ml-2 text-xs"
              >
                ✕
              </button>
            </div>
          )}

          {/* Canvas Viewport in Charcoal Gray (#141414 / #2a2a2a) */}
          <div
            ref={containerRef}
            className={`relative rounded-2xl border border-[#2a2a2a] overflow-hidden flex items-center justify-center min-h-[460px] max-h-[640px] select-none shadow-xl shadow-black/50 ${
              bgPreviewType === 'dark'
                ? 'bg-[#0e0e0e]'
                : bgPreviewType === 'white'
                ? 'bg-white'
                : bgPreviewType === 'green'
                ? 'bg-[#00b140]'
                : 'bg-[radial-gradient(#404040_1px,transparent_1px)] [background-size:16px_16px] bg-[#141414]'
            }`}
          >
            {/* Target Cutout Canvas */}
            <canvas
              ref={targetCanvasRef}
              onMouseDown={handleCanvasMouseDown}
              onMouseMove={handleCanvasMouseMove}
              onMouseUp={handleCanvasMouseUp}
              onMouseLeave={handleCanvasMouseLeave}
              className={`max-w-full max-h-[580px] object-contain shadow-2xl transition-transform ${
                isProcessing && !hasFirstResult ? 'opacity-0 pointer-events-none' : 'opacity-100'
              } ${
                mode === 'foliage' || mode === 'hair'
                  ? 'cursor-crosshair'
                  : mode === 'brush'
                  ? 'cursor-crosshair'
                  : 'cursor-default'
              }`}
              style={{ transform: `scale(${zoom})` }}
            />

            {/* Brush Overlay Canvas (renders transparent red or green brush trail) */}
            <canvas
              ref={overlayCanvasRef}
              className={`absolute inset-0 pointer-events-none max-w-full max-h-[580px] m-auto object-contain transition-transform ${
                isProcessing && !hasFirstResult ? 'hidden' : 'block'
              }`}
              style={{ transform: `scale(${zoom})` }}
            />

            {/* Immediate Mode Selection Modal upon image placement */}
            {!hasFirstResult && !isProcessing && file && (
              <div className="absolute inset-0 z-30 flex flex-col items-center justify-center p-4 sm:p-8 bg-[#121212]/92 backdrop-blur-md text-center overflow-y-auto">
                <div className="max-w-xl w-full space-y-4 my-auto">
                  <div className="space-y-1">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-[#00e676] bg-[#00e676]/10 px-2.5 py-0.5 rounded-full border border-[#00e676]/25">
                      Configuração do Recorte
                    </span>
                    <h3 className="text-lg sm:text-xl font-bold text-white tracking-tight">
                      Qual o tipo da imagem a ser recortada?
                    </h3>
                    <p className="text-xs text-neutral-400">
                      Escolha o algoritmo especializado para obter o melhor acabamento:
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-left pt-1">
                    {/* Card 1: IA Neural */}
                    <button
                      type="button"
                      onClick={() => handleStartMode('ai')}
                      className="group p-3.5 rounded-xl bg-[#1c1c1c] border border-[#2e2e2e] hover:border-[#00e676] hover:bg-[#242424] transition-all flex items-start gap-3 shadow-md hover:shadow-[#00e676]/15 cursor-pointer text-left"
                    >
                      <div className="h-10 w-10 rounded-xl bg-purple-500/10 border border-purple-500/30 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform text-purple-400">
                        <Brain className="h-5 w-5" />
                      </div>
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold text-white group-hover:text-[#00e676] transition-colors">
                            IA Neural
                          </span>
                          <span className="text-[9px] bg-[#2a2a2a] text-neutral-300 px-1.5 py-0.2 rounded font-mono">
                            Automático
                          </span>
                        </div>
                        <p className="text-[11px] text-neutral-400 leading-snug">
                          Imagens diversas, produtos, objetos, animais e pessoas em geral.
                        </p>
                      </div>
                    </button>

                    {/* Card 2: Vazar Folhas */}
                    <button
                      type="button"
                      onClick={() => handleStartMode('foliage')}
                      className="group p-3.5 rounded-xl bg-[#1c1c1c] border border-[#2e2e2e] hover:border-[#00e676] hover:bg-[#242424] transition-all flex items-start gap-3 shadow-md hover:shadow-[#00e676]/15 cursor-pointer text-left"
                    >
                      <div className="h-10 w-10 rounded-xl bg-[#00e676]/10 border border-[#00e676]/30 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform text-[#00e676]">
                        <Trees className="h-5 w-5" />
                      </div>
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold text-white group-hover:text-[#00e676] transition-colors">
                            Vazar Folhas
                          </span>
                          <span className="text-[9px] bg-[#1a2e20] text-[#00e676] px-1.5 py-0.2 rounded font-mono border border-[#00e676]/25">
                            Árvores & Plantas
                          </span>
                        </div>
                        <p className="text-[11px] text-neutral-400 leading-snug">
                          IA semântica para árvores e plantas, com trimap, transparência das folhas e descontaminação das bordas.
                        </p>
                      </div>
                    </button>

                    {/* Card 3: Cabelos Finos */}
                    <button
                      type="button"
                      onClick={() => handleStartMode('hair')}
                      className="group p-3.5 rounded-xl bg-[#1c1c1c] border border-[#2e2e2e] hover:border-[#00e676] hover:bg-[#242424] transition-all flex items-start gap-3 shadow-md hover:shadow-[#00e676]/15 cursor-pointer text-left"
                    >
                      <div className="h-10 w-10 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform text-amber-400">
                        <Scissors className="h-5 w-5" />
                      </div>
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold text-white group-hover:text-[#00e676] transition-colors">
                            Cabelos Finos
                          </span>
                          <span className="text-[9px] bg-[#2a2318] text-amber-400 px-1.5 py-0.2 rounded font-mono border border-amber-400/25">
                            Retratos
                          </span>
                        </div>
                        <p className="text-[11px] text-neutral-400 leading-snug">
                          Retratos com fios de cabelo finos, pelos e contornos translúcidos.
                        </p>
                      </div>
                    </button>

                    {/* Card 4: Apagar / Restaurar */}
                    <button
                      type="button"
                      onClick={() => handleStartMode('brush')}
                      className="group p-3.5 rounded-xl bg-[#1c1c1c] border border-[#2e2e2e] hover:border-[#00e676] hover:bg-[#242424] transition-all flex items-start gap-3 shadow-md hover:shadow-[#00e676]/15 cursor-pointer text-left"
                    >
                      <div className="h-10 w-10 rounded-xl bg-[#262626] border border-[#383838] flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                        <Eraser className="h-4 w-4 text-rose-400 mr-0.5" />
                        <Paintbrush className="h-4 w-4 text-[#00e676]" />
                      </div>
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold text-white group-hover:text-[#00e676] transition-colors">
                            Apagar / Restaurar
                          </span>
                          <span className="text-[9px] bg-[#2a2a2a] text-neutral-300 px-1.5 py-0.2 rounded font-mono">
                            Manual
                          </span>
                        </div>
                        <p className="text-[11px] text-neutral-400 leading-snug">
                          Edição manual com borracha, pincel verde/vermelho e Desfazer/Refazer.
                        </p>
                      </div>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* 100% Full-Dropzone Loading Screen during AI / Algorithm Processing */}
            {isProcessing && !hasFirstResult && (
              <div className="absolute inset-0 z-30 flex flex-col items-center justify-center p-8 sm:p-12 bg-[#121212] text-center shadow-2xl overflow-hidden">
                {/* Blurred original image backdrop */}
                {filePreviewUrl && (
                  <div
                    className="absolute inset-0 bg-cover bg-center filter blur-xl opacity-25 scale-105 pointer-events-none transition-all duration-700"
                    style={{ backgroundImage: `url(${filePreviewUrl})` }}
                  />
                )}
                {/* Subtle gradient overlay */}
                <div className="absolute inset-0 bg-gradient-to-b from-[#121212]/85 via-[#121212]/92 to-[#121212] pointer-events-none" />

                {/* Animated laser scanning bar across the dropzone */}
                <div className="absolute inset-x-0 h-1 bg-gradient-to-r from-transparent via-[#00e676] to-transparent opacity-85 shadow-[0_0_20px_#00e676] animate-pulse pointer-events-none top-1/3" />

                {/* Center Card */}
                <div className="relative z-10 max-w-md w-full flex flex-col items-center space-y-5">
                  <div className="relative">
                    <div className="h-20 w-20 rounded-2xl bg-[#00e676]/10 border border-[#00e676]/40 flex items-center justify-center shadow-[0_0_35px_rgba(0,230,118,0.25)]">
                      {mode === 'foliage' ? (
                        <Trees className="h-10 w-10 text-[#00e676] animate-pulse" />
                      ) : mode === 'hair' ? (
                        <Scissors className="h-10 w-10 text-amber-400 animate-pulse" />
                      ) : (
                        <Brain className="h-10 w-10 text-purple-400 animate-pulse" />
                      )}
                    </div>
                    <div className="absolute -bottom-1 -right-1 h-6 w-6 rounded-full bg-[#181818] border border-[#00e676]/60 flex items-center justify-center">
                      <RefreshCw className="h-3.5 w-3.5 text-[#00e676] animate-spin" />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-[11px] font-mono uppercase tracking-wider text-[#00e676] bg-[#00e676]/10 px-2.5 py-0.5 rounded-full border border-[#00e676]/25">
                      {mode === 'ai' ? 'Modo IA Neural' : mode === 'foliage' ? 'Modo Vazar Folhas' : mode === 'hair' ? 'Modo Cabelos Finos' : 'Modo Manual'}
                    </span>
                    <h3 className="text-lg font-bold text-white tracking-tight">
                      {mode === 'ai'
                        ? 'Processando com IA Neural...'
                        : mode === 'foliage'
                        ? 'Reconhecendo árvore, céu e transparência das folhas...'
                        : mode === 'hair'
                        ? 'Calculando matting de cabelos finos...'
                        : 'Preparando tela de edição...'}
                    </h3>
                    <p className="text-xs text-neutral-400">
                      {aiStatus?.stage || 'Separando primeiro plano e aplicando suavidade de borda padrão (2px)...'}
                    </p>
                  </div>

                  {/* Glowing Progress Bar */}
                  <div className="w-full space-y-1.5 pt-2">
                    <div className="flex justify-between text-xs font-mono">
                      <span className="text-neutral-400">Progresso</span>
                      <span className="text-[#00e676] font-bold">
                        {aiStatus ? Math.min(100, Math.max(15, aiStatus.percent)) : 25}%
                      </span>
                    </div>
                    <div className="w-full h-2 bg-[#222222] rounded-full overflow-hidden p-0.5 border border-[#2e2e2e]">
                      <div
                        className="h-full bg-gradient-to-r from-[#00e676] to-[#69f0ae] rounded-full transition-all duration-300 ease-out"
                        style={{ width: `${Math.min(100, Math.max(15, aiStatus ? aiStatus.percent : 25))}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Click instruction floating badge */}
            {hasFirstResult && !isProcessing && (
              <div className="absolute bottom-3 left-3 bg-[#141414]/90 backdrop-blur-md border border-[#2a2a2a] px-3 py-1.5 rounded-lg text-[11px] text-neutral-300 flex items-center gap-2 pointer-events-none">
                <Crosshair className="h-3 w-3 text-[#00e676]" />
                <span>
                  {mode === 'ai' && 'Modo IA Neural. Contornos calculados por rede neural.'}
                  {mode === 'foliage' && 'Vazar Folhas: IA identifica vegetação e céu, calcula transparência das bordas e remove a contaminação de cor.'}
                  {mode === 'hair' && 'Modo Cabelos: clique no fundo perto dos fios para calibrar o matting.'}
                  {mode === 'brush' && (brushSubMode === 'erase' ? 'Borracha: arraste com o mouse para apagar (rastro vermelho).' : 'Restaurar: arraste com o mouse para recuperar (rastro verde).')}
                </span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
