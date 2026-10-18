import { CompressionConfig, ExportFormat, ProcessedAsset } from '../types/index.ts';
export { formatBytes } from './fileRenamer.ts';

/**
 * Load image file into an HTMLImageElement
 */
export function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}

/**
 * Get natural dimensions of a file
 */
export async function getImageDimensions(file: File): Promise<{ width: number; height: number }> {
  try {
    const img = await loadImageFromFile(file);
    return { width: img.naturalWidth || img.width, height: img.naturalHeight || img.height };
  } catch {
    return { width: 0, height: 0 };
  }
}

/**
 * Calculate target dimensions based on constraints and aspect ratio
 */
export function calculateTargetDimensions(
  originalWidth: number,
  originalHeight: number,
  maxWidth?: number,
  maxHeight?: number,
  maintainAspectRatio = true
): { width: number; height: number } {
  if (!maxWidth && !maxHeight) {
    return { width: originalWidth, height: originalHeight };
  }

  let targetWidth = originalWidth;
  let targetHeight = originalHeight;

  if (maintainAspectRatio) {
    const ratio = originalWidth / originalHeight;

    if (maxWidth && originalWidth > maxWidth) {
      targetWidth = maxWidth;
      targetHeight = Math.round(maxWidth / ratio);
    }

    if (maxHeight && targetHeight > maxHeight) {
      targetHeight = maxHeight;
      targetWidth = Math.round(maxHeight * ratio);
    }
  } else {
    if (maxWidth) targetWidth = maxWidth;
    if (maxHeight) targetHeight = maxHeight;
  }

  return {
    width: Math.max(1, Math.round(targetWidth)),
    height: Math.max(1, Math.round(targetHeight)),
  };
}

/**
 * Client-side color keying / background removal using canvas (Zero API, 100% local)
 * Detects the background color at top-left and top-right corners and removes similar pixels
 */
export function removeBackgroundCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  tolerance = 30
): void {
  const imgData = ctx.getImageData(0, 0, width, height);
  const data = imgData.data;

  // Sample top-left corner as likely background reference
  const bgR = data[0];
  const bgG = data[1];
  const bgB = data[2];

  const tolSquared = (tolerance * 2.55) ** 2;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];

    const dist = (r - bgR) ** 2 + (g - bgG) ** 2 + (b - bgB) ** 2;
    if (dist <= tolSquared) {
      data[i + 3] = 0; // Transparent
    }
  }

  ctx.putImageData(imgData, 0, 0);
}

/**
 * Convert and compress an image file using browser Canvas
 */
export async function processImageFile(
  file: File,
  config: CompressionConfig
): Promise<{ blob: Blob; width: number; height: number }> {
  const img = await loadImageFromFile(file);
  const origW = img.naturalWidth || img.width;
  const origH = img.naturalHeight || img.height;

  const { width: targetW, height: targetH } = calculateTargetDimensions(
    origW,
    origH,
    config.maxWidth,
    config.maxHeight,
    config.maintainAspectRatio
  );

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');

  if (!ctx) {
    throw new Error('Canvas 2D context is not available');
  }

  // Draw image
  ctx.drawImage(img, 0, 0, targetW, targetH);

  // Apply optional background removal if requested
  if (config.applyBackgroundRemoval) {
    removeBackgroundCanvas(ctx, targetW, targetH, config.bgTolerance || 30);
  }

  // Determine output MIME type
  let mimeType = 'image/webp';
  if (config.format === 'png' || (config.format === 'original' && file.type === 'image/png')) {
    mimeType = 'image/png';
  } else if (config.format === 'jpeg' || (config.format === 'original' && (file.type === 'image/jpeg' || file.type === 'image/jpg'))) {
    mimeType = 'image/jpeg';
  } else if (config.format === 'webp' || (config.format === 'original' && file.type === 'image/webp')) {
    mimeType = 'image/webp';
  }

  // If background removal was applied, forced to PNG or WebP to retain alpha channel
  if (config.applyBackgroundRemoval && mimeType === 'image/jpeg') {
    mimeType = 'image/webp';
  }

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Failed to encode image to blob'));
          return;
        }
        resolve({ blob, width: targetW, height: targetH });
      },
      mimeType,
      config.quality
    );
  });
}

/**
 * Get map of target extension based on format
 */
export function getFormatExtension(format: ExportFormat, origExt: string): string {
  if (format === 'webp') return 'webp';
  if (format === 'png') return 'png';
  if (format === 'jpeg') return 'jpg';
  return origExt;
}
