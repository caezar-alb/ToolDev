import { removeBackground, type Config } from '@imgly/background-removal';

export interface AIProgressStatus {
  stage: string;
  percent: number;
}

export type AIModelType = 'isnet_fp16' | 'isnet_quint8' | 'isnet';

/**
 * Remove background using local Deep Learning neural network (100% Client-Side)
 * - Uses high-precision `isnet_fp16` by default to preserve delicate transparency, clouds, and dark regions.
 * - Automatically falls back to `isnet_quint8` if FP16 is unsupported on the user device.
 * - Configured with verified publicPath CDN matching @imgly/background-removal@1.7.0.
 */
export async function removeBackgroundWithAI(
  imageSource: File | Blob | HTMLImageElement | string,
  onProgress?: (status: AIProgressStatus) => void,
  preferredModel: AIModelType = 'isnet_fp16'
): Promise<Blob> {
  let currentPercent = 8;
  const emitProgress = (stage: string, percent: number) => {
    currentPercent = Math.max(currentPercent, Math.min(99, percent));
    onProgress?.({ stage, percent: currentPercent });
  };

  const makeConfig = (modelName: AIModelType): Config => ({
    publicPath: 'https://staticimgly.com/@imgly/background-removal-data/1.7.0/dist/',
    model: modelName,
    output: { format: 'image/png', quality: 1.0 },
    rescale: true,
    progress: (key: string, current: number, total: number) => {
      const progress = total > 0 ? Math.min(1, Math.max(0, current / total)) : 0;
      const lowerKey = key.toLowerCase();

      if (lowerKey.includes('fetch') || lowerKey.includes('download')) {
        emitProgress(
          progress >= 0.99 ? 'Modelo carregado. Preparando inferência...' : 'Baixando os componentes do modelo neural...',
          10 + Math.round(progress * 48)
        );
      } else if (lowerKey.includes('inference') || lowerKey.includes('compute')) {
        emitProgress('Segmentando o objeto e calculando a transparência...', 60 + Math.round(progress * 36));
      } else if (lowerKey.includes('post')) {
        emitProgress('Finalizando o recorte e a máscara alfa...', 96);
      }
    },
  });

  const runWithTimeout = async (model: AIModelType, timeoutMs: number): Promise<Blob> => {
    let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
    const operation = removeBackground(imageSource, makeConfig(model));
    try {
      return await Promise.race([
        operation,
        new Promise<never>((_, reject) => {
          timeoutHandle = setTimeout(
            () => reject(new Error('MODEL_TIMEOUT: O processamento neural excedeu o tempo limite.')),
            timeoutMs
          );
        }),
      ]);
    } finally {
      if (timeoutHandle !== undefined) clearTimeout(timeoutHandle);
    }
  };

  emitProgress('Carregando o modelo neural de alta precisão...', 8);

  try {
    const result = await runWithTimeout(preferredModel, 120000);
    onProgress?.({ stage: 'Recorte concluído com sucesso!', percent: 100 });
    return result;
  } catch (primaryError) {
    const message = primaryError instanceof Error ? primaryError.message : String(primaryError);
    console.warn(`Falha ao executar o modelo ${preferredModel}:`, message);

    // removeBackground does not expose cancellation for an in-flight inference.
    // Do not start a second model after a timeout: it could run concurrently and
    // double the memory/CPU load on the user's browser.
    if (message.startsWith('MODEL_TIMEOUT:')) {
      throw new Error('A IA demorou mais de 120 segundos. Tente uma imagem menor ou execute novamente.');
    }

    if (preferredModel !== 'isnet_quint8') {
      emitProgress('O modelo principal falhou. Tentando uma variante mais leve...', Math.max(12, currentPercent));
      try {
        const fallback = await runWithTimeout('isnet_quint8', 120000);
        onProgress?.({ stage: 'Recorte concluído com o modelo leve!', percent: 100 });
        return fallback;
      } catch (fallbackError) {
        const fallbackMessage = fallbackError instanceof Error ? fallbackError.message : String(fallbackError);
        throw new Error(`Não foi possível executar a IA. Modelo principal: ${message}. Modelo leve: ${fallbackMessage}.`);
      }
    }

    throw primaryError;
  }
}
