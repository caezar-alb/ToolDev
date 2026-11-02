import React, { useState, useRef } from 'react';
import { UploadCloud, Download, RefreshCw, Sparkles, Check, SlidersHorizontal, Eye } from 'lucide-react';
import { processImageFile, formatBytes } from '../../utils/imageProcessor.ts';

export const ImageCompressor: React.FC = () => {
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [quality, setQuality] = useState<number>(0.75);
  const [maxWidth, setMaxWidth] = useState<number>(1920);
  const [maintainAspect, setMaintainAspect] = useState<boolean>(true);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [compressedBlob, setCompressedBlob] = useState<Blob | null>(null);
  const [compressedUrl, setCompressedUrl] = useState<string | null>(null);
  const [dims, setDims] = useState<{ origW: number; origH: number; targetW?: number; targetH?: number }>({ origW: 0, origH: 0 });
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (newFile: File) => {
    if (!newFile.type.startsWith('image/')) return;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    if (compressedUrl) URL.revokeObjectURL(compressedUrl);

    setFile(newFile);
    setPreviewUrl(URL.createObjectURL(newFile));
    setCompressedBlob(null);
    setCompressedUrl(null);

    const img = new Image();
    img.src = URL.createObjectURL(newFile);
    img.onload = () => {
      setDims({ origW: img.naturalWidth, origH: img.naturalHeight });
    };
  };

  const handleCompress = async () => {
    if (!file) return;
    setIsProcessing(true);
    try {
      const { blob, width, height } = await processImageFile(file, {
        format: 'webp',
        quality,
        maxWidth: maxWidth || undefined,
        maintainAspectRatio: maintainAspect,
      });

      if (compressedUrl) URL.revokeObjectURL(compressedUrl);
      const url = URL.createObjectURL(blob);
      setCompressedBlob(blob);
      setCompressedUrl(url);
      setDims((prev) => ({ ...prev, targetW: width, targetH: height }));
    } catch (err) {
      console.error('Erro na compressão:', err);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDownload = () => {
    if (!compressedBlob || !file) return;
    const baseName = file.name.substring(0, file.name.lastIndexOf('.')) || file.name;
    const a = document.createElement('a');
    a.href = compressedUrl!;
    a.download = `${baseName}-otimizado.webp`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const originalSize = file ? file.size : 0;
  const newSize = compressedBlob ? compressedBlob.size : 0;
  const savedBytes = Math.max(0, originalSize - newSize);
  const savedPercent = originalSize > 0 && newSize > 0 ? Math.round((savedBytes / originalSize) * 100) : 0;

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      <div>
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-400 mb-1">
          <span>Otimização Web</span>
          <span aria-hidden="true">·</span>
          <span>Redução de Bytes</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
          Compressor & Redimensionador
        </h1>
        <p className="mt-1 text-sm text-neutral-400">
          Reduza o peso de imagens para tempos de carregamento instantâneos e pontuação 100 no Google PageSpeed.
        </p>
      </div>

      {!file ? (
        <div
          onClick={() => fileInputRef.current?.click()}
          className="cursor-pointer flex flex-col items-center justify-center p-12 border-2 border-dashed border-neutral-800 rounded-xl bg-neutral-900/40 hover:border-neutral-700 hover:bg-neutral-900/60 transition-all text-center"
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => e.target.files?.[0] && handleFileChange(e.target.files[0])}
          />
          <div className="h-12 w-12 rounded-full bg-neutral-800 flex items-center justify-center text-emerald-400 mb-3">
            <UploadCloud className="h-6 w-6" />
          </div>
          <h3 className="text-sm font-semibold text-white">
            Selecione uma imagem pesada para comprimir
          </h3>
          <p className="text-xs text-neutral-400 mt-1">
            Redução inteligente sem perda perceptível de qualidade
          </p>
          <div className="mt-4">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                fileInputRef.current?.click();
              }}
              className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg shadow-sm transition-colors"
            >
              Selecionar Imagem
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Controls Bar */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-5 rounded-xl bg-neutral-900/50 border border-neutral-800">
            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="font-medium text-neutral-300">Qualidade de compressão</span>
                <span className="font-mono text-emerald-400 font-semibold tabular-nums">
                  {Math.round(quality * 100)}%
                </span>
              </div>
              <input
                type="range"
                min="0.1"
                max="0.95"
                step="0.05"
                value={quality}
                onChange={(e) => setQuality(parseFloat(e.target.value))}
                className="w-full accent-emerald-500 cursor-pointer mt-1"
              />
              <div className="flex justify-between text-[10px] text-neutral-500 mt-1">
                <span>Muito Compacto (30%)</span>
                <span>Equilibrado (75%)</span>
                <span>Alta Fidelidade (90%)</span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-300 mb-1.5">
                Largura máxima (pixels)
              </label>
              <input
                type="number"
                value={maxWidth}
                onChange={(e) => setMaxWidth(parseInt(e.target.value) || 0)}
                placeholder="Ex: 1920"
                className="w-full px-3 py-1.5 text-xs bg-neutral-950 border border-neutral-800 rounded-lg text-white font-mono focus:outline-none focus:border-emerald-500"
              />
              <div className="flex items-center gap-2 mt-1.5">
                <label className="flex items-center gap-1.5 text-[11px] text-neutral-400 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={maintainAspect}
                    onChange={(e) => setMaintainAspect(e.target.checked)}
                    className="rounded border-neutral-800 bg-neutral-950 text-emerald-500 focus:ring-0"
                  />
                  <span>Travar proporção (Aspect Ratio)</span>
                </label>
              </div>
            </div>

            <div className="flex items-end">
              <button
                onClick={handleCompress}
                disabled={isProcessing}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg shadow-sm transition-colors disabled:opacity-50"
              >
                {isProcessing ? (
                  <RefreshCw className="h-4 w-4 animate-spin" />
                ) : (
                  <SlidersHorizontal className="h-4 w-4" />
                )}
                <span>Comprimir Imagem</span>
              </button>
            </div>
          </div>

          {/* Savings Metric Highlight */}
          {compressedBlob && (
            <div className="p-4 rounded-xl bg-emerald-950/20 border border-emerald-500/30 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-400">
                  <Check className="h-5 w-5" />
                </div>
                <div>
                  <h4 className="text-sm font-semibold text-emerald-400">
                    Redução de {savedPercent}% no tamanho do arquivo!
                  </h4>
                  <p className="text-xs text-neutral-400">
                    De <span className="font-mono text-neutral-300">{formatBytes(originalSize)}</span> para{' '}
                    <span className="font-mono text-emerald-300 font-semibold">{formatBytes(newSize)}</span> (economia de {formatBytes(savedBytes)}).
                  </p>
                </div>
              </div>

              <button
                onClick={handleDownload}
                className="flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg shadow transition-colors"
              >
                <Download className="h-4 w-4" />
                <span>Baixar Otimizada</span>
              </button>
            </div>
          )}

          {/* Visual Preview */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="p-4 rounded-xl bg-neutral-900/30 border border-neutral-800 space-y-2">
              <div className="flex items-center justify-between text-xs text-neutral-300">
                <span className="font-semibold">Original</span>
                <span className="font-mono text-neutral-400">{formatBytes(file.size)}</span>
              </div>
              <div className="aspect-video w-full rounded-lg bg-neutral-950 border border-neutral-800 overflow-hidden flex items-center justify-center">
                {previewUrl && <img src={previewUrl} alt="Original" className="max-h-full max-w-full object-contain" />}
              </div>
              <div className="text-[11px] text-neutral-500 font-mono flex justify-between">
                <span>{file.name}</span>
                <span>{dims.origW}x{dims.origH} px</span>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-neutral-900/30 border border-neutral-800 space-y-2">
              <div className="flex items-center justify-between text-xs text-emerald-400">
                <span className="font-semibold">Comprimida (WebP)</span>
                {compressedBlob && <span className="font-mono font-semibold">{formatBytes(compressedBlob.size)}</span>}
              </div>
              <div className="aspect-video w-full rounded-lg bg-neutral-950 border border-neutral-800 overflow-hidden flex items-center justify-center">
                {compressedUrl ? (
                  <img src={compressedUrl} alt="Comprimida" className="max-h-full max-w-full object-contain" />
                ) : (
                  <div className="text-center p-6 text-neutral-500 text-xs">
                    Pressione &quot;Comprimir Imagem&quot; para gerar o preview
                  </div>
                )}
              </div>
              <div className="text-[11px] text-neutral-400 font-mono flex justify-between">
                <span>{dims.targetW ? `${dims.targetW}x${dims.targetH} px` : ''}</span>
                {savedPercent > 0 && <span className="text-emerald-400">Economia: {savedPercent}%</span>}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
