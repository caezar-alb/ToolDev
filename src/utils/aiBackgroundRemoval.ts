import { removeBackground, type Config } from '@imgly/background-removal';
import { decontaminateLocalMatteEdges } from './matteRefinement.ts';

export interface AIProgressStatus {
  stage: string;
  percent: number;
}

type ImageSource = File | Blob | HTMLImageElement | string;

async function loadImage(source: ImageSource): Promise<HTMLImageElement> {
  if (typeof HTMLImageElement !== 'undefined' && source instanceof HTMLImageElement) {
    return source;
  }

  const objectUrl = typeof source === 'string' ? null : URL.createObjectURL(source);
  const url = objectUrl ?? (source as string);
  const image = new Image();

  try {
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error('Não foi possível carregar a imagem para refinar o recorte.'));
      image.src = url;
    });
    return image;
  } finally {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Runs the local neural segmentation model and refines only the RGB color of
 * semi-transparent edge pixels. The model's alpha mask is preserved exactly.
 *
 * edgeChoke and targetBgColor remain in the signature for compatibility with
 * existing callers; they are intentionally not applied to AI mattes because
 * a global color-based erosion can remove real object pixels in multi-color
 * scenes.
 */
export async function removeBackgroundWithAI(
  imageSource: ImageSource,
  onProgress?: (status: AIProgressStatus) => void,
  decontaminateStrength: number = 0.85,
  _edgeChoke: number = 0,
  _targetBgColor?: { r: number; g: number; b: number }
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
        stage = `Carregando modelo de IA local (${pct}%)...`;
      } else if (key.includes('compute:inference') || key.includes('inference')) {
        stage = `Identificando o objeto e seus detalhes (${pct}%)...`;
      } else if (key.includes('post-process')) {
        stage = `Refinando a máscara de transparência (${pct}%)...`;
      }

      onProgress?.({ stage, percent: Math.min(90, pct) });
    },
  };

  onProgress?.({ stage: 'Iniciando segmentação neural local...', percent: 5 });
  const rawBlob = await removeBackground(imageSource, config);

  try {
    onProgress?.({ stage: 'Preservando detalhes e corrigindo cores das bordas...', percent: 95 });

    const [sourceImage, matteImage] = await Promise.all([
      loadImage(imageSource),
      loadImage(rawBlob),
    ]);

    const width = matteImage.naturalWidth || matteImage.width;
    const height = matteImage.naturalHeight || matteImage.height;
    if (!width || !height) throw new Error('O modelo retornou uma máscara vazia.');

    const sourceCanvas = document.createElement('canvas');
    const resultCanvas = document.createElement('canvas');
    sourceCanvas.width = resultCanvas.width = width;
    sourceCanvas.height = resultCanvas.height = height;

    const sourceContext = sourceCanvas.getContext('2d', { willReadFrequently: true });
    const resultContext = resultCanvas.getContext('2d', { willReadFrequently: true });
    if (!sourceContext || !resultContext) {
      throw new Error('Não foi possível inicializar o refinamento de bordas.');
    }

    sourceContext.imageSmoothingEnabled = true;
    sourceContext.imageSmoothingQuality = 'high';
    sourceContext.drawImage(sourceImage, 0, 0, width, height);
    resultContext.drawImage(matteImage, 0, 0, width, height);

    const sourcePixels = sourceContext.getImageData(0, 0, width, height).data;
    const resultImageData = resultContext.getImageData(0, 0, width, height);

    // Restore original RGB values before local decontamination. Only the
    // alpha channel comes from the neural network's segmentation result.
    for (let i = 0; i < resultImageData.data.length; i += 4) {
      if (resultImageData.data[i + 3] > 0) {
        resultImageData.data[i] = sourcePixels[i];
        resultImageData.data[i + 1] = sourcePixels[i + 1];
        resultImageData.data[i + 2] = sourcePixels[i + 2];
      }
    }

    decontaminateLocalMatteEdges(
      sourcePixels,
      resultImageData.data,
      width,
      height,
      decontaminateStrength
    );

    resultContext.putImageData(resultImageData, 0, 0);
    const refinedBlob = await new Promise<Blob | null>((resolve) => {
      resultCanvas.toBlob(resolve, 'image/png');
    });

    if (refinedBlob) {
      onProgress?.({ stage: 'Recorte concluído com bordas refinadas!', percent: 100 });
      return refinedBlob;
    }
  } catch (error) {
    // A valid neural mask is still preferable to failing the whole operation
    // if browser canvas refinement is unavailable.
    console.warn('Refinamento local das bordas indisponível; usando máscara neural original.', error);
  }

  onProgress?.({ stage: 'Recorte concluído pela IA local.', percent: 100 });
  return rawBlob;
}
