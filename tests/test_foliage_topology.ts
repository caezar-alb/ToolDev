import { executeFoliageTreeRemoval } from '../src/utils/backgroundRemoval.ts';

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(`TEST FAILED: ${message}`);
  console.log(`PASS: ${message}`);
}

function createCanvas(width: number, height: number, pixels: Uint8ClampedArray) {
  let buffer = new Uint8ClampedArray(pixels);
  const context = {
    getImageData: () => ({ data: new Uint8ClampedArray(buffer), width, height }),
    createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
    putImageData: (image: { data: Uint8ClampedArray }) => { buffer = new Uint8ClampedArray(image.data); },
  };
  return {
    canvas: {
      width,
      height,
      getContext: (kind: string) => kind === '2d' ? context : null,
    } as unknown as HTMLCanvasElement,
    pixels: () => buffer,
  };
}

function paintRect(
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
      const i = (y * width + x) * 4;
      pixels[i] = color[0];
      pixels[i + 1] = color[1];
      pixels[i + 2] = color[2];
      pixels[i + 3] = 255;
    }
  }
}

function alphaAt(pixels: Uint8ClampedArray, width: number, x: number, y: number): number {
  return pixels[(y * width + x) * 4 + 3];
}

function run(): void {
  // Multi-colour perimeter: beige on the left and green on the right.
  const width = 64;
  const height = 48;
  const source = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const background = x < width / 2 ? [220, 190, 145] : [48, 145, 66];
      source[i] = background[0];
      source[i + 1] = background[1];
      source[i + 2] = background[2];
      source[i + 3] = 255;
    }
  }

  // A green canopy whose leaves have visible local texture and edge contrast.
  paintRect(source, width, 17, 9, 47, 30, [27, 105, 42]);
  for (let y = 11; y <= 28; y += 4) {
    for (let x = 19; x <= 45; x += 5) {
      const i = (y * width + x) * 4;
      source[i] = 55;
      source[i + 1] = 165;
      source[i + 2] = 58;
    }
  }

  // A tiny sky opening enclosed by foliage should be removed.
  paintRect(source, width, 30, 18, 31, 19, [220, 190, 145]);

  const input = createCanvas(width, height, source);
  const output = createCanvas(width, height, source);
  executeFoliageTreeRemoval(input.canvas, output.canvas, {
    mode: 'foliage',
    tolerance: 52,
    feather: 1,
    despillStrength: 65,
    cavityPenetration: 75,
  });

  const result = output.pixels();
  assert(alphaAt(result, width, 2, 2) === 0, 'removes beige perimeter background');
  assert(alphaAt(result, width, 61, 2) === 0, 'removes green perimeter background');
  assert(alphaAt(result, width, 24, 14) > 0, 'preserves textured green foliage against a similar green background');
  assert(alphaAt(result, width, 30, 18) === 0, 'removes a small enclosed opening surrounded by foliage');

  // A large enclosed opening between dense leaves must be removed too.
  const gapWidth = 80;
  const gapHeight = 80;
  const gapPixels = new Uint8ClampedArray(gapWidth * gapHeight * 4);
  for (let i = 0; i < gapWidth * gapHeight; i++) {
    gapPixels[i * 4] = 94;
    gapPixels[i * 4 + 1] = 168;
    gapPixels[i * 4 + 2] = 245;
    gapPixels[i * 4 + 3] = 255;
  }
  // A dense green canopy ring around a 24x24 sky opening.
  paintRect(gapPixels, gapWidth, 16, 16, 63, 63, [25, 105, 45]);
  // Leave a large sky opening in the center.
  paintRect(gapPixels, gapWidth, 28, 28, 51, 51, [94, 168, 245]);
  // Add leaf-like texture around the opening, providing a reliable vegetation boundary.
  for (let y = 18; y <= 61; y += 4) {
    for (let x = 18; x <= 61; x += 4) {
      if (x < 27 || x > 52 || y < 27 || y > 52) {
        const i = (y * gapWidth + x) * 4;
        gapPixels[i] = 65;
        gapPixels[i + 1] = 175;
        gapPixels[i + 2] = 75;
      }
    }
  }

  const gapInput = createCanvas(gapWidth, gapHeight, gapPixels);
  const gapOutput = createCanvas(gapWidth, gapHeight, gapPixels);
  executeFoliageTreeRemoval(gapInput.canvas, gapOutput.canvas, {
    mode: 'foliage',
    tolerance: 62,
    feather: 0,
    despillStrength: 0,
    cavityPenetration: 100,
  });
  const gapResult = gapOutput.pixels();
  assert(alphaAt(gapResult, gapWidth, 40, 40) === 0, 'removes a large enclosed sky opening between leaves');
  assert(alphaAt(gapResult, gapWidth, 21, 21) === 255, 'preserves the textured leaves around a large opening');

  // The old central-column rule could mistakenly preserve background or
  // destroy a real trunk. A distinct trunk and white bark detail must survive.
  const trunkWidth = 48;
  const trunkHeight = 48;
  const trunk = new Uint8ClampedArray(trunkWidth * trunkHeight * 4);
  for (let i = 0; i < trunkWidth * trunkHeight; i++) {
    trunk[i * 4] = 225;
    trunk[i * 4 + 1] = 235;
    trunk[i * 4 + 2] = 248;
    trunk[i * 4 + 3] = 255;
  }
  paintRect(trunk, trunkWidth, 19, 12, 28, 45, [100, 67, 42]);
  paintRect(trunk, trunkWidth, 21, 24, 23, 26, [225, 235, 248]);

  const trunkInput = createCanvas(trunkWidth, trunkHeight, trunk);
  const trunkOutput = createCanvas(trunkWidth, trunkHeight, trunk);
  executeFoliageTreeRemoval(trunkInput.canvas, trunkOutput.canvas, {
    mode: 'foliage',
    tolerance: 52,
    feather: 0,
    despillStrength: 0,
    cavityPenetration: 75,
  });

  const trunkResult = trunkOutput.pixels();
  assert(alphaAt(trunkResult, trunkWidth, 23, 35) === 255, 'preserves the central trunk');
  assert(alphaAt(trunkResult, trunkWidth, 22, 25) === 255, 'preserves a white detail enclosed by bark');
  assert(alphaAt(trunkResult, trunkWidth, 2, 2) === 0, 'removes the external sky around the trunk');
}


  // A clicked sky pocket whose colour is absent from the image perimeter.
  // The click must seed a flood fill instead of merely changing the palette.
  const clickedWidth = 64;
  const clickedHeight = 64;
  const clickedPixels = new Uint8ClampedArray(clickedWidth * clickedHeight * 4);
  for (let i = 0; i < clickedWidth * clickedHeight; i++) {
    clickedPixels[i * 4] = 220;
    clickedPixels[i * 4 + 1] = 190;
    clickedPixels[i * 4 + 2] = 145;
    clickedPixels[i * 4 + 3] = 255;
  }
  paintRect(clickedPixels, clickedWidth, 16, 16, 47, 47, [24, 95, 40]);
  for (let y = 18; y <= 45; y += 3) {
    for (let x = 18; x <= 45; x += 3) {
      const i = (y * clickedWidth + x) * 4;
      clickedPixels[i] = 58;
      clickedPixels[i + 1] = 165;
      clickedPixels[i + 2] = 68;
    }
  }
  paintRect(clickedPixels, clickedWidth, 28, 28, 35, 35, [45, 115, 205]);
  const clickedInput = createCanvas(clickedWidth, clickedHeight, clickedPixels);
  const clickedOutput = createCanvas(clickedWidth, clickedHeight, clickedPixels);
  executeFoliageTreeRemoval(clickedInput.canvas, clickedOutput.canvas, {
    mode: 'foliage',
    tolerance: 48,
    feather: 0,
    despillStrength: 0,
    cavityPenetration: 100,
    clickPoint: { x: 31, y: 31 },
    targetColor: { r: 45, g: 115, b: 205 },
  });
  const clickedResult = clickedOutput.pixels();
  assert(alphaAt(clickedResult, clickedWidth, 31, 31) === 0, 'clicked internal sky sample starts removal even when absent from perimeter colours');
  assert(alphaAt(clickedResult, clickedWidth, 20, 20) === 255, 'clicked sky flood stops at textured foliage');

  // Edge pixels should be decontaminated and receive a narrow alpha transition.
  const edgeWidth = 32;
  const edgeHeight = 32;
  const edgePixels = new Uint8ClampedArray(edgeWidth * edgeHeight * 4);
  for (let y = 0; y < edgeHeight; y++) {
    for (let x = 0; x < edgeWidth; x++) {
      const i = (y * edgeWidth + x) * 4;
      const foreground = x >= 12 && x <= 19 && y >= 10 && y <= 21;
      const colour = foreground ? [70, 135, 100] : [120, 165, 220];
      edgePixels[i] = colour[0];
      edgePixels[i + 1] = colour[1];
      edgePixels[i + 2] = colour[2];
      edgePixels[i + 3] = 255;
    }
  }
  const edgeInput = createCanvas(edgeWidth, edgeHeight, edgePixels);
  const edgeOutput = createCanvas(edgeWidth, edgeHeight, edgePixels);
  executeFoliageTreeRemoval(edgeInput.canvas, edgeOutput.canvas, {
    mode: 'foliage',
    tolerance: 52,
    feather: 0,
    despillStrength: 80,
  });
  const edgeResult = edgeOutput.pixels();
  const edgeIndex = (15 * edgeWidth + 12) * 4;
  assert(edgeResult[edgeIndex] < 70 && edgeResult[edgeIndex + 2] < 100, 'reduces sampled sky colour spill on a foliage edge');
  assert(edgeResult[edgeIndex + 3] > 0 && edgeResult[edgeIndex + 3] < 255, 'creates a partial-alpha contour transition');

run();
