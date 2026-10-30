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

run();
