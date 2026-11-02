import React, { useState, useRef } from 'react';
import {
  UploadCloud,
  ArrowRight,
  Download,
  RefreshCw,
  Sparkles,
  Check,
  FileImage,
  Sliders,
  Maximize2,
  Trash2,
  Layers,
} from 'lucide-react';
import { formatBytes } from '../../utils/fileRenamer.ts';
import { ExportFormat } from '../../types/index.ts';

interface ConvertedItem {
  id: string;
  file: File;
  originalName: string;
  originalSize: number;
  previewUrl: string;
  targetFormat: ExportFormat;
  convertedBlob?: Blob;
  convertedUrl?: string;
  convertedSize?: number;
  isProcessing?: boolean;
}

export const ImageConverter: React.FC = () => {
  const [items, setItems] = useState<ConvertedItem[]>([]);
  const [targetFormat, setTargetFormat] = useState<ExportFormat>('webp');
  const [quality, setQuality] = useState<number>(0.85);
  const [colorFilter, setColorFilter] = useState<'none' | 'grayscale' | 'invert' | 'sepia'>('none');
  const [dimensionPreset, setDimensionPreset] = useState<'original' | 'favicon' | 'avatar' | 'appicon' | 'og' | 'fhd'>('original');
  const [isConvertingAll, setIsConvertingAll] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const availableFormats: { id: ExportFormat; name: string; desc: string }[] = [
    { id: 'webp', name: 'WebP', desc: 'Padrão moderno do Google, alta compressão' },
    { id: 'png', name: 'PNG', desc: 'Sem perdas e com transparência' },
    { id: 'jpeg', name: 'JPEG', desc: 'Universal para fotos e compatibilidade' },
    { id: 'avif', name: 'AVIF', desc: 'Próxima geração de eficiência web' },
    { id: 'ico', name: 'ICO', desc: 'Ícone favicon multi-resolução' },
    { id: 'bmp', name: 'BMP', desc: 'Bitmap sem compressão' },
  ];

  const handleFilesSelected = (files: FileList | File[]) => {
    const valid = Array.from(files).filter((f) => f.type.startsWith('image/'));
    if (valid.length === 0) return;

    const newItems: ConvertedItem[] = valid.map((f) => ({
      id: `${f.name}-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
      file: f,
      originalName: f.name,
      originalSize: f.size,
      previewUrl: URL.createObjectURL(f),
      targetFormat,
    }));

    setItems((prev) => [...prev, ...newItems]);
  };

  const processSingleItem = async (item: ConvertedItem): Promise<ConvertedItem> => {
    const img = new Image();
    const url = URL.createObjectURL(item.file);

    return new Promise((resolve) => {
      img.onload = () => {
        URL.revokeObjectURL(url);
        let targetW = img.naturalWidth || img.width;
        let targetH = img.naturalHeight || img.height;

        // Apply dimension preset
        if (dimensionPreset === 'favicon') {
          targetW = 32;
          targetH = 32;
        } else if (dimensionPreset === 'avatar') {
          targetW = 256;
          targetH = 256;
        } else if (dimensionPreset === 'appicon') {
          targetW = 512;
          targetH = 512;
        } else if (dimensionPreset === 'og') {
          targetW = 1200;
          targetH = 630;
        } else if (dimensionPreset === 'fhd') {
          targetW = 1920;
          targetH = 1080;
        }

        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');

        if (!ctx) {
          resolve(item);
          return;
        }

        // Apply color filter
        if (colorFilter === 'grayscale') {
          ctx.filter = 'grayscale(100%)';
        } else if (colorFilter === 'invert') {
          ctx.filter = 'invert(100%)';
        } else if (colorFilter === 'sepia') {
          ctx.filter = 'sepia(85%)';
        }

        ctx.drawImage(img, 0, 0, targetW, targetH);

        // MIME selection
        let mime = 'image/webp';
        if (item.targetFormat === 'png' || item.targetFormat === 'ico') mime = 'image/png';
        else if (item.targetFormat === 'jpeg') mime = 'image/jpeg';
        else if (item.targetFormat === 'avif') mime = 'image/avif';
        else if (item.targetFormat === 'bmp') mime = 'image/bmp';

        canvas.toBlob(
          (blob) => {
            if (!blob) {
              resolve(item);
              return;
            }
            const convertedUrl = URL.createObjectURL(blob);
            resolve({
              ...item,
              convertedBlob: blob,
              convertedUrl,
              convertedSize: blob.size,
              isProcessing: false,
            });
          },
          mime,
          quality
        );
      };

      img.onerror = () => {
        URL.revokeObjectURL(url);
        resolve(item);
      };

      img.src = url;
    });
  };

  const handleConvertAll = async () => {
    if (items.length === 0) return;
    setIsConvertingAll(true);

    const updated: ConvertedItem[] = [];
    for (const item of items) {
      const res = await processSingleItem({ ...item, targetFormat });
      updated.push(res);
    }

    setItems(updated);
    setIsConvertingAll(false);
  };

  const handleDownloadItem = (item: ConvertedItem) => {
    if (!item.convertedUrl) return;
    const baseName = item.originalName.substring(0, item.originalName.lastIndexOf('.')) || item.originalName;
    const ext = item.targetFormat;
    const a = document.createElement('a');
    a.href = item.convertedUrl;
    a.download = `${baseName}.${ext}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-neutral-800/60 pb-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
            Conversor de Imagens
          </h1>
          <p className="text-xs sm:text-sm text-neutral-400 mt-0.5">
            Converta para WebP, PNG, JPEG, AVIF ou gere ícones ICO com preservação de qualidade.
          </p>
        </div>
      </div>

      {/* Main Upload or Management */}
      {items.length === 0 ? (
        <div
          onClick={() => fileInputRef.current?.click()}
          className="cursor-pointer flex flex-col items-center justify-center p-10 border-2 border-dashed border-neutral-800/80 rounded-2xl bg-neutral-900/30 hover:border-neutral-700 hover:bg-neutral-900/50 transition-all text-center"
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/*"
            className="hidden"
            onChange={(e) => e.target.files && handleFilesSelected(e.target.files)}
          />
          <div className="h-12 w-12 rounded-full bg-neutral-800 text-emerald-400 flex items-center justify-center mb-3 border border-neutral-700/60">
            <UploadCloud className="h-6 w-6" />
          </div>
          <h3 className="text-base font-semibold text-white">
            Arraste suas imagens ou clique para selecionar
          </h3>
          <p className="text-xs text-neutral-400 mt-1 max-w-sm">
            Suporta PNG, JPG, WebP, AVIF, BMP e SVG.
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
              Selecionar Imagens
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Advanced Options Bar */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 p-5 rounded-xl bg-neutral-900/60 border border-neutral-800">
            {/* Format Selector */}
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-neutral-300">
                Formato de Destino
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {availableFormats.map((f) => (
                  <button
                    key={f.id}
                    onClick={() => setTargetFormat(f.id)}
                    className={`py-1.5 text-xs font-semibold rounded-lg uppercase transition-colors ${
                      targetFormat === f.id
                        ? 'bg-emerald-600 text-white'
                        : 'bg-neutral-950 text-neutral-400 border border-neutral-800 hover:text-white'
                    }`}
                  >
                    {f.name}
                  </button>
                ))}
              </div>
            </div>

            {/* Dimension Presets */}
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-neutral-300">
                Preset de Resolução
              </label>
              <select
                value={dimensionPreset}
                onChange={(e) => setDimensionPreset(e.target.value as any)}
                className="w-full px-3 py-2 text-xs bg-neutral-950 border border-neutral-800 rounded-lg text-white focus:outline-none focus:border-emerald-500"
              >
                <option value="original">Original (Preservar)</option>
                <option value="favicon">Favicon (32x32 px)</option>
                <option value="avatar">Avatar (256x256 px)</option>
                <option value="appicon">App Icon (512x512 px)</option>
                <option value="og">OpenGraph (1200x630 px)</option>
                <option value="fhd">Full HD (1920x1080 px)</option>
              </select>
            </div>

            {/* Color Filter */}
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-neutral-300">
                Filtro de Cor
              </label>
              <select
                value={colorFilter}
                onChange={(e) => setColorFilter(e.target.value as any)}
                className="w-full px-3 py-2 text-xs bg-neutral-950 border border-neutral-800 rounded-lg text-white focus:outline-none focus:border-emerald-500"
              >
                <option value="none">Normal (Sem Filtro)</option>
                <option value="grayscale">Preto e Branco (Grayscale)</option>
                <option value="invert">Inverter Cores (Negativo)</option>
                <option value="sepia">Sépia Vintage</option>
              </select>
            </div>

            {/* Quality Slider */}
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="font-medium text-neutral-300">Qualidade</span>
                <span className="font-mono text-emerald-400 font-semibold">
                  {Math.round(quality * 100)}%
                </span>
              </div>
              <input
                type="range"
                min="0.1"
                max="1.0"
                step="0.05"
                value={quality}
                onChange={(e) => setQuality(parseFloat(e.target.value))}
                className="w-full accent-emerald-500 cursor-pointer mt-1"
              />
              <button
                onClick={handleConvertAll}
                disabled={isConvertingAll}
                className="w-full mt-2 flex items-center justify-center gap-2 py-1.5 px-3 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg shadow-sm transition-colors"
              >
                {isConvertingAll ? (
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ArrowRight className="h-3.5 w-3.5" />
                )}
                <span>Converter Todos ({items.length})</span>
              </button>
            </div>
          </div>

          {/* List of Files */}
          <div className="rounded-xl border border-neutral-800 bg-neutral-900/30 overflow-hidden divide-y divide-neutral-800/60">
            {items.map((item) => (
              <div
                key={item.id}
                className="p-4 flex flex-col sm:flex-row items-center justify-between gap-4 hover:bg-neutral-900/50 transition-colors"
              >
                <div className="flex items-center gap-3 w-full sm:w-auto">
                  <div className="h-12 w-14 rounded bg-neutral-950 border border-neutral-800 overflow-hidden flex items-center justify-center shrink-0">
                    <img
                      src={item.convertedUrl || item.previewUrl}
                      alt={item.originalName}
                      className="max-h-full max-w-full object-contain"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-mono text-white truncate max-w-xs">
                      {item.originalName}
                    </div>
                    <div className="text-[11px] text-neutral-400 font-sans">
                      Original: {formatBytes(item.originalSize)}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-4 w-full sm:w-auto justify-between sm:justify-end">
                  {item.convertedBlob ? (
                    <div className="text-right">
                      <div className="text-xs font-semibold text-emerald-400 font-mono">
                        {formatBytes(item.convertedBlob.size)} ({item.targetFormat.toUpperCase()})
                      </div>
                      <div className="text-[10px] text-neutral-500">
                        Pronto para baixar
                      </div>
                    </div>
                  ) : (
                    <span className="text-xs text-neutral-500">Pendente de conversão</span>
                  )}

                  <div className="flex items-center gap-2">
                    {item.convertedBlob && (
                      <button
                        onClick={() => handleDownloadItem(item)}
                        className="flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg transition-colors"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>Baixar</span>
                      </button>
                    )}
                    <button
                      onClick={() => {
                        URL.revokeObjectURL(item.previewUrl);
                        if (item.convertedUrl) URL.revokeObjectURL(item.convertedUrl);
                        setItems((prev) => prev.filter((i) => i.id !== item.id));
                      }}
                      className="p-1.5 text-neutral-500 hover:text-rose-400 rounded transition-colors"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
