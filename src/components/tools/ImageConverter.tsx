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
import { trackToolEvent } from '../../utils/analytics';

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
  error?: string;
}

function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('O navegador não conseguiu exportar esta imagem.'));
        return;
      }
      if (blob.type !== mime) {
        reject(new Error('Este navegador não oferece suporte à exportação ' + mime + '. Escolha outro formato.'));
        return;
      }
      resolve(blob);
    }, mime, quality);
  });
}

async function canvasToIco(canvas: HTMLCanvasElement): Promise<Blob> {
  const png = await canvasToBlob(canvas, 'image/png', 1);
  const pngBytes = new Uint8Array(await png.arrayBuffer());
  const header = new ArrayBuffer(22);
  const view = new DataView(header);
  view.setUint16(0, 0, true);
  view.setUint16(2, 1, true);
  view.setUint16(4, 1, true);
  view.setUint8(6, canvas.width >= 256 ? 0 : canvas.width);
  view.setUint8(7, canvas.height >= 256 ? 0 : canvas.height);
  view.setUint8(8, 0);
  view.setUint8(9, 0);
  view.setUint16(10, 1, true);
  view.setUint16(12, 32, true);
  view.setUint32(14, pngBytes.byteLength, true);
  view.setUint32(18, 22, true);
  return new Blob([header, pngBytes], { type: 'image/x-icon' });
}

function canvasToBmp(canvas: HTMLCanvasElement): Blob {
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('Não foi possível acessar os pixels da imagem.');
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
  const rowBytes = canvas.width * 3;
  const rowStride = Math.ceil(rowBytes / 4) * 4;
  const pixelBytes = rowStride * canvas.height;
  const buffer = new ArrayBuffer(54 + pixelBytes);
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);

  view.setUint8(0, 0x42);
  view.setUint8(1, 0x4d);
  view.setUint32(2, 54 + pixelBytes, true);
  view.setUint32(10, 54, true);
  view.setUint32(14, 40, true);
  view.setInt32(18, canvas.width, true);
  view.setInt32(22, canvas.height, true);
  view.setUint16(26, 1, true);
  view.setUint16(28, 24, true);
  view.setUint32(34, pixelBytes, true);

  for (let y = 0; y < canvas.height; y += 1) {
    const sourceY = canvas.height - 1 - y;
    const rowStart = 54 + y * rowStride;
    for (let x = 0; x < canvas.width; x += 1) {
      const source = (sourceY * canvas.width + x) * 4;
      const target = rowStart + x * 3;
      const alpha = data[source + 3] / 255;
      const red = data[source] * alpha + 255 * (1 - alpha);
      const green = data[source + 1] * alpha + 255 * (1 - alpha);
      const blue = data[source + 2] * alpha + 255 * (1 - alpha);
      bytes[target] = Math.round(blue);
      bytes[target + 1] = Math.round(green);
      bytes[target + 2] = Math.round(red);
    }
  }
  return new Blob([buffer], { type: 'image/bmp' });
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
    { id: 'ico', name: 'ICO', desc: 'Ícone com imagem PNG incorporada' },
    { id: 'bmp', name: 'BMP', desc: 'Bitmap de 24 bits, sem compressão' },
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
    const url = URL.createObjectURL(item.file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error('Não foi possível abrir este arquivo de imagem.'));
        image.src = url;
      });

      const sourceWidth = img.naturalWidth || img.width;
      const sourceHeight = img.naturalHeight || img.height;
      if (!sourceWidth || !sourceHeight || sourceWidth > 8192 || sourceHeight > 8192 || sourceWidth * sourceHeight > 40000000) {
        throw new Error('Imagem inválida ou maior que o limite de 40 megapixels.');
      }

      const iconMode = item.targetFormat === 'ico';
      let targetW = sourceWidth;
      let targetH = sourceHeight;
      if (iconMode) {
        const iconSize = dimensionPreset === 'favicon' ? 32 : 256;
        targetW = iconSize;
        targetH = iconSize;
      } else if (dimensionPreset === 'favicon') {
        targetW = 32; targetH = 32;
      } else if (dimensionPreset === 'avatar') {
        targetW = 256; targetH = 256;
      } else if (dimensionPreset === 'appicon') {
        targetW = 512; targetH = 512;
      } else if (dimensionPreset === 'og') {
        targetW = 1200; targetH = 630;
      } else if (dimensionPreset === 'fhd') {
        targetW = 1920; targetH = 1080;
      }

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d', { willReadFrequently: item.targetFormat === 'bmp' });
      if (!ctx) throw new Error('Não foi possível preparar a imagem para conversão.');

      if (item.targetFormat === 'jpeg' || item.targetFormat === 'bmp') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, targetW, targetH);
      }
      if (colorFilter === 'grayscale') ctx.filter = 'grayscale(100%)';
      else if (colorFilter === 'invert') ctx.filter = 'invert(100%)';
      else if (colorFilter === 'sepia') ctx.filter = 'sepia(85%)';

      // Contain keeps the original proportions and centers the image in presets.
      const scale = Math.min(targetW / sourceWidth, targetH / sourceHeight);
      const drawW = sourceWidth * scale;
      const drawH = sourceHeight * scale;
      const drawX = (targetW - drawW) / 2;
      const drawY = (targetH - drawH) / 2;
      ctx.drawImage(img, drawX, drawY, drawW, drawH);

      let blob: Blob;
      if (item.targetFormat === 'ico') {
        blob = await canvasToIco(canvas);
      } else if (item.targetFormat === 'bmp') {
        blob = canvasToBmp(canvas);
      } else {
        const mime = item.targetFormat === 'png'
          ? 'image/png'
          : item.targetFormat === 'jpeg'
            ? 'image/jpeg'
            : item.targetFormat === 'avif'
              ? 'image/avif'
              : 'image/webp';
        blob = await canvasToBlob(canvas, mime, quality);
      }

      const convertedUrl = URL.createObjectURL(blob);
      return {
        ...item,
        convertedBlob: blob,
        convertedUrl,
        convertedSize: blob.size,
        isProcessing: false,
        error: undefined,
      };
    } catch (error) {
      return {
        ...item,
        convertedBlob: undefined,
        convertedUrl: undefined,
        convertedSize: undefined,
        isProcessing: false,
        error: error instanceof Error ? error.message : 'Falha ao converter esta imagem.',
      };
    } finally {
      URL.revokeObjectURL(url);
    }
  };

  const handleConvertAll = async () => {
    if (items.length === 0) return;
    trackToolEvent('tool_use', 'converter', 'Conversor de imagens', 'convert_images', { items_requested: items.length, output_format: targetFormat });
    setIsConvertingAll(true);

    const updated: ConvertedItem[] = [];
    for (const item of items) {
      const res = await processSingleItem({ ...item, targetFormat });
      updated.push(res);
    }

    setItems(updated);
    setIsConvertingAll(false);
    const succeeded = updated.filter((item) => Boolean(item.convertedBlob)).length;
    const failed = updated.length - succeeded;
    if (succeeded > 0) {
      trackToolEvent('tool_success', 'converter', 'Conversor de imagens', 'convert_images', { items_succeeded: succeeded, items_failed: failed, output_format: targetFormat });
    } else {
      trackToolEvent('tool_error', 'converter', 'Conversor de imagens', 'convert_images', { items_failed: failed, output_format: targetFormat });
    }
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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-line-default pb-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
            Conversor de Imagens
          </h1>
          <p className="text-xs sm:text-sm text-neutral-400 mt-0.5">
            Saídas: WebP, PNG, JPEG, AVIF (quando compatível), ICO e BMP. SVG pode ser usado como entrada e é convertido em imagem raster.
          </p>
        </div>
      </div>

      {/* Main Upload or Management */}
      {items.length === 0 ? (
        <div
          onClick={() => fileInputRef.current?.click()}
          className="cursor-pointer flex flex-col items-center justify-center p-10 border-2 border-dashed border-line-default rounded-2xl bg-surface-card hover:border-line-strong hover:bg-surface-card transition-all text-center"
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/*"
            className="hidden"
            onChange={(e) => e.target.files && handleFilesSelected(e.target.files)}
          />
          <div className="h-12 w-12 rounded-full bg-surface-raised text-[#00703a] flex items-center justify-center mb-3 border border-line-strong">
            <UploadCloud className="h-6 w-6" />
          </div>
          <h3 className="text-base font-semibold text-white">
            Arraste suas imagens ou clique para selecionar
          </h3>
          <p className="text-xs text-neutral-400 mt-1 max-w-sm">
            Entrada: PNG, JPG, WebP, AVIF, BMP e SVG.
          </p>
          <div className="mt-4">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                fileInputRef.current?.click();
              }}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#00703a] hover:bg-[#00703a] rounded-lg shadow-sm transition-colors"
            >
              Selecionar Imagens
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Advanced Options Bar */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 p-5 rounded-xl bg-surface-card border border-line-default">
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
                        ? 'bg-[#00703a] text-white'
                        : 'bg-surface-low text-neutral-400 border border-line-default hover:text-white'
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
                className="w-full px-3 py-2 text-xs bg-surface-low border border-line-default rounded-lg text-white focus:outline-none focus:border-[#00703a]"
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
                className="w-full px-3 py-2 text-xs bg-surface-low border border-line-default rounded-lg text-white focus:outline-none focus:border-[#00703a]"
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
                <span className="font-mono text-[#00703a] font-semibold">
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
                className="w-full accent-[#00703a] cursor-pointer mt-1"
              />
              <button
                onClick={handleConvertAll}
                disabled={isConvertingAll}
                className="w-full mt-2 flex items-center justify-center gap-2 py-1.5 px-3 text-xs font-semibold text-white bg-[#00703a] hover:bg-[#00703a] rounded-lg shadow-sm transition-colors"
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
          <div className="rounded-xl border border-line-default bg-surface-card overflow-hidden divide-y divide-neutral-800/60">
            {items.map((item) => (
              <div
                key={item.id}
                className="p-4 flex flex-col sm:flex-row items-center justify-between gap-4 hover:bg-surface-card transition-colors"
              >
                <div className="flex items-center gap-3 w-full sm:w-auto">
                  <div className="h-12 w-14 rounded bg-surface-low border border-line-default overflow-hidden flex items-center justify-center shrink-0">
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
                      <div className="text-xs font-semibold text-[#00703a] font-mono">
                        {formatBytes(item.convertedBlob.size)} ({item.targetFormat.toUpperCase()})
                      </div>
                      <div className="text-[10px] text-neutral-500">
                        Pronto para baixar
                      </div>
                    </div>
                  ) : (
                    <span className={'text-xs ' + (item.error ? 'text-rose-300' : 'text-neutral-500')}>{item.error || 'Pendente de conversão'}</span>
                  )}

                  <div className="flex items-center gap-2">
                    {item.convertedBlob && (
                      <button
                        onClick={() => handleDownloadItem(item)}
                        className="flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#00703a] hover:bg-[#00703a] rounded-lg transition-colors"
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
