import { executeFoliageTreeRemoval } from '../src/utils/backgroundRemoval.ts';

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(`TEST FAILED: ${message}`);
  console.log(`PASS: ${message}`);
}

function makeCanvas(width: number, height: number, initial: Uint8ClampedArray) {
  let pixels = new Uint8ClampedArray(initial);
  const context = {
    getImageData: () => ({
      data: new Uint8ClampedArray(pixels),
      width,
      height,
    }),
    createImageData: (w: number, h: number) => ({
      data: new Uint8ClampedArray(w * h * 4),
      width: w,
      height: h,
    }),
    putImageData: (imageData: { data: Uint8ClampedArray }) => {
      pixels = new Uint8ClampedArray(imageData.data);
    },
  };

  const canvas = {
    width,
    height,
    getContext: (type: string) => type === '2d' ? context : null,
  } as unknown as HTMLCanvasElement;

  return {
    canvas,
    getPixels: () => pixels,
  };
}

function fillRect(
  pixels: Uint8ClampedArray,
  width: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: [number, number, number]
): void {
  for (let y = y1; y <= y2; y++) {
    for (let x = x1; x <= x2; x++) {
      const offset = (y * width + x) * 4;
      pixels[offset] = color[0];
      pixels[offset + 1] = color[1];
      pixels[offset + 2] = color[2];
      pixels[offset + 3] = 255;
    }
  }
}

function alphaAt(pixels: Uint8ClampedArray, width: number, x: number, y: number): number {
  return pixels[(y * width + x) * 4 + 3];
}

function runFoliageTests(): void {
  console.log('\n=== FOLIAGE / CANOPY GAP TESTS ===');

  // Case 1: The perimeter contains two distinct background colors.
  // A small background-colored pocket is enclosed by green leaves.
  const width = 48;
  const height = 36;
  const sourcePixels = new Uint8ClampedArray(width * height * 4);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const offset = (y * width + x) * 4;
      const background = x < width / 2
        ? [220, 190, 140]
        : [30, 145, 60];
      sourcePixels[offset] = background[0];
      sourcePixels[offset + 1] = background[1];
      sourcePixels[offset + 2] = background[2];
      sourcePixels[offset + 3] = 255;
    }
  }

  const leaf = [20, 90, 30] as [number, number, number];
  fillRect(sourcePixels, width, 9, 8, 20, 20, leaf);
  // Simulate a tiny sky/beige opening trapped between leaves.
  fillRect(sourcePixels, width, 14, 13, 15, 14, [220, 190, 140]);

  const source = makeCanvas(width, height, sourcePixels);
  const target = makeCanvas(width, height, sourcePixels);
  executeFoliageTreeRemoval(source.canvas, target.canvas, {
    mode: 'foliage',
    tolerance: 12,
    feather: 0,
    despillStrength: 0,
    edgeChoke: 0,
    cavityPenetration: 90,
    protectWhiteObjects: true,
  });

  const result = target.getPixels();
  assert(alphaAt(result, width, 2, 2) === 0, 'removes the beige perimeter background');
  assert(alphaAt(result, width, 45, 2) === 0, 'removes the green perimeter background even though it resembles foliage');
  assert(alphaAt(result, width, 11, 11) === 255, 'preserves the actual green leaf cluster');
  assert(alphaAt(result, width, 14, 13) === 0, 'removes a small enclosed gap between leaves');

  // Case 2: A white detail inside a bark/trunk shape must not be treated as sky.
  const trunkWidth = 32;
  const trunkHeight = 32;
  const trunkPixels = new Uint8ClampedArray(trunkWidth * trunkHeight * 4);
  for (let i = 0; i < trunkWidth * trunkHeight; i++) {
    trunkPixels[i * 4] = 245;
    trunkPixels[i * 4 + 1] = 245;
    trunkPixels[i * 4 + 2] = 245;
    trunkPixels[i * 4 + 3] = 255;
  }

  const bark: [number, number, number] = [95, 60, 30];
  fillRect(trunkPixels, trunkWidth, 11, 3, 20, 28, bark);
  // White lichen/bark detail enclosed by brown bark.
  fillRect(trunkPixels, trunkWidth, 14, 12, 17, 17, [245, 245, 245]);

  const trunkSource = makeCanvas(trunkWidth, trunkHeight, trunkPixels);
  const trunkTarget = makeCanvas(trunkWidth, trunkHeight, trunkPixels);
  executeFoliageTreeRemoval(trunkSource.canvas, trunkTarget.canvas, {
    mode: 'foliage',
    tolerance: 12,
    feather: 0,
    despillStrength: 0,
    edgeChoke: 0,
    cavityPenetration: 90,
    protectWhiteObjects: true,
  });

  const trunkResult = trunkTarget.getPixels();
  assert(alphaAt(trunkResult, trunkWidth, 1, 1) === 0, 'removes the external white sky');
  assert(alphaAt(trunkResult, trunkWidth, 12, 10) === 255, 'preserves the brown trunk');
  assert(alphaAt(trunkResult, trunkWidth, 15, 14) === 255, 'preserves white lichen inside the trunk');

  console.log('All foliage gap tests passed.');
}

runFoliageTests();
