import { removeBackground, type Config } from '@imgly/background-removal';
import { decontaminateEdges, detectBackgroundColor } from './backgroundRemoval.ts';

export interface AIProgressStatus {
  stage: string;
  percent: number;
}

/**
 * Remove background using local Deep Learning / U-Net neural network (100% Client-Side)
 * Enhanced with post-inference edge color decontamination to eliminate halos.
 */
export async function removeBackgroundWithAI(
  imageSource: File | Blob | HTMLImageElement | string,
  onProgress?: (status: AIProgressStatus) => void,
  decontaminateStrength: number = 0.95,
  edgeChoke: number = 1.5,
  targetBgColor?: { r: number; g: number; b: number }
): Promise<Blob> {
  const config: Config = {
    model: 'isnet_fp16',
    output: {
      format: 'image/png',
      quality: 1.0,
    },
    progress: (key: string, current: number, total: number) => {
      const pct = total > 0 ? Math.round((current / total) * 100) : 0;
      let stage = 'Processando com Inteligência Artificial...';

      if (key.includes('fetch:model') || key.includes('download')) {
        stage = `Carregando pesos do modelo de IA (${pct}%)...`;
      } else if (key.includes('compute:inference') || key.includes('inference')) {
        stage = `Segmentando primeiro plano e contornos (${pct}%)...`;
      } else if (key.includes('post-process')) {
        stage = `Refinando alfa e suavizando bordas (${pct}%)...`;
      }

      onProgress?.({ stage, percent: Math.min(90, pct) });
    },
  };

  try {
    onProgress?.({ stage: 'Iniciando rede neural local...', percent: 5 });
    const rawBlob = await removeBackground(imageSource, config);

    // Apply color decontamination and edge choke on the AI output to eliminate any remaining white halo
    if (decontaminateStrength > 0 || edgeChoke > 0) {
      onProgress?.({ stage: 'Descontaminando bordas e eliminando halo branco...', percent: 95 });

      let bgR = targetBgColor?.r;
      let bgG = targetBgColor?.g;
      let bgB = targetBgColor?.b;

      // If background color wasn't provided, detect it from the original image corners
      if (bgR === undefined || bgG === undefined || bgB === undefined) {
        try {
          const origImg = new Image();
          const origUrl = typeof imageSource === 'string' ? imageSource : URL.createObjectURL(imageSource as Blob);
          await new Promise((res, rej) => {
            origImg.onload = res;
            origImg.onerror = rej;
            origImg.src = origUrl;
          });
          if (typeof imageSource !== 'string') {
            URL.revokeObjectURL(origUrl);
          }

          const sampleCanvas = document.createElement('canvas');
          sampleCanvas.width = origImg.naturalWidth;
          sampleCanvas.height = origImg.naturalHeight;
          const sCtx = sampleCanvas.getContext('2d');
          if (sCtx) {
            sCtx.drawImage(origImg, 0, 0);
            const sData = sCtx.getImageData(0, 0, sampleCanvas.width, sampleCanvas.height).data;
            const detected = detectBackgroundColor(sData, sampleCanvas.width, sampleCanvas.height);
            bgR = detected.r;
            bgG = detected.g;
            bgB = detected.b;
          }
        } catch {
          bgR = 255;
          bgG = 255;
          bgB = 255;
        }
      }

      const img = new Image();
      const url = URL.createObjectURL(rawBlob);
      await new Promise((res, rej) => {
        img.onload = res;
        img.onerror = rej;
        img.src = url;
      });
      URL.revokeObjectURL(url);

      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0);
        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        decontaminateEdges(
          imgData.data,
          canvas.width,
          canvas.height,
          bgR ?? 255,
          bgG ?? 255,
          bgB ?? 255,
          decontaminateStrength,
          edgeChoke
        );
        ctx.putImageData(imgData, 0, 0);

        const decontaminatedBlob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'));
        if (decontaminatedBlob) {
          onProgress?.({ stage: 'Concluído com sucesso (Zero Halo Branco)!', percent: 100 });
          return decontaminatedBlob;
        }
      }
    }

    onProgress?.({ stage: 'Concluído com sucesso!', percent: 100 });
    return rawBlob;
  } catch (error) {
    console.error('Falha no modelo neural local imgly:', error);
    throw error;
  }
}
