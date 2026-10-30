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
  let currentPercent = 10;
  let currentStage = 'Iniciando rede neural local...';
  let isDone = false;

  const emitProgress = (stage: string, percent: number) => {
    currentStage = stage;
    currentPercent = Math.max(currentPercent, percent);
    onProgress?.({ stage: currentStage, percent: currentPercent });
  };

  emitProgress('Carregando modelo de inteligência artificial de alta precisão...', 12);

  // Active smooth ticker that advances the percentage during WASM compilation and inference
  const ticker = setInterval(() => {
    if (isDone) return;

    if (currentPercent < 38) {
      currentPercent += 2;
      emitProgress('Carregando tensores e pesos neurais...', currentPercent);
    } else if (currentPercent < 62) {
      currentPercent += 2;
      emitProgress('Inicializando acelerador e preparando camadas...', currentPercent);
    } else if (currentPercent < 80) {
      currentPercent += 1;
      emitProgress('Segmentando primeiro plano e preservando detalhes...', currentPercent);
    } else if (currentPercent < 92) {
      currentPercent += 1;
      emitProgress('Calculando mapa de transparência contínua...', currentPercent);
    } else if (currentPercent < 97) {
      currentPercent += 1;
      emitProgress('Finalizando máscara de alta resolução...', currentPercent);
    }
  }, 220);

  const makeConfig = (modelName: AIModelType): Config => ({
    // CDN synchronized with installed @imgly/background-removal@1.7.0
    publicPath: 'https://staticimgly.com/@imgly/background-removal-data/1.7.0/dist/',
    model: modelName,
    output: {
      format: 'image/png',
      quality: 1.0,
    },
    rescale: true,
    progress: (key: string, current: number, total: number) => {
      if (isDone) return;
      const subPct = total > 0 ? Math.min(1, Math.max(0, current / total)) : 0;
      const lowerKey = key.toLowerCase();

      if (lowerKey.includes('fetch') || lowerKey.includes('download')) {
        const pct = Math.round(15 + subPct * 35); // 15% to 50%
        emitProgress(
          subPct >= 0.99
            ? 'Pesos carregados. Compilando aceleração WebAssembly...'
            : `Baixando modelo neural (${Math.round(subPct * 100)}%)...`,
          pct
        );
      } else if (lowerKey.includes('inference') || lowerKey.includes('compute')) {
        const pct = Math.round(52 + subPct * 35); // 52% to 87%
        emitProgress('Processando segmentação semântica e contornos...', pct);
      }
    },
  });

  const runWithTimeout = async (model: AIModelType, timeoutMs = 55000): Promise<Blob> => {
    let timeoutHandle: any;
    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutHandle = setTimeout(() => {
        reject(new Error(`Tempo limite excedido (${timeoutMs / 1000}s) no modelo ${model}.`));
      }, timeoutMs);
    });

    try {
      const config = makeConfig(model);
      const removalPromise = removeBackground(imageSource, config);
      const res = await Promise.race([removalPromise, timeoutPromise]);
      clearTimeout(timeoutHandle);
      return res;
    } catch (e) {
      clearTimeout(timeoutHandle);
      throw e;
    }
  };

  try {
    // 1. Try high-precision isnet_fp16 first
    const blob = await runWithTimeout(preferredModel, 55000);
    isDone = true;
    clearInterval(ticker);
    emitProgress('Recorte concluído com sucesso!', 100);
    return blob;
  } catch (primaryErr: any) {
    console.warn(`Tentativa com ${preferredModel} falhou:`, primaryErr?.message || primaryErr);

    // 2. If isnet_fp16 failed and it wasn't already quint8, try isnet_quint8 as fallback
    if (preferredModel !== 'isnet_quint8') {
      try {
        emitProgress('Reconfigurando para modelo quantizado leve (isnet_quint8)...', 45);
        const fallbackBlob = await runWithTimeout('isnet_quint8', 45000);
        isDone = true;
        clearInterval(ticker);
        emitProgress('Recorte concluído com sucesso!', 100);
        return fallbackBlob;
      } catch (secondaryErr) {
        console.warn('Fallback quint8 também falhou:', secondaryErr);
      }
    }

    isDone = true;
    clearInterval(ticker);
    throw primaryErr;
  }
}
