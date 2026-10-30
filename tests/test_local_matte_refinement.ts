import { decontaminateLocalMatteEdges } from '../src/utils/matteRefinement.ts';

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(`TEST FAILED: ${message}`);
  console.log(`PASS: ${message}`);
}

function idx(x: number, y: number, width: number): number {
  return (y * width + x) * 4;
}

// Two distant background colors. The local edge must use beige rather than
// an average of the full image, which would also include the green region.
const width = 17;
const height = 9;
const source = new Uint8ClampedArray(width * height * 4);
const result = new Uint8ClampedArray(width * height * 4);

const beige: [number, number, number] = [220, 190, 140];
const green: [number, number, number] = [30, 150, 55];
const foreground: [number, number, number] = [200, 40, 30];

for (let y = 0; y < height; y++) {
  for (let x = 0; x < width; x++) {
    const p = idx(x, y, width);
    const bg = x < 8 ? beige : green;
    source[p] = bg[0];
    source[p + 1] = bg[1];
    source[p + 2] = bg[2];
    source[p + 3] = 255;
    result[p] = bg[0];
    result[p + 1] = bg[1];
    result[p + 2] = bg[2];
    result[p + 3] = 0;
  }
}

const solid = idx(3, 4, width);
source[solid] = foreground[0];
source[solid + 1] = foreground[1];
source[solid + 2] = foreground[2];
result[solid] = foreground[0];
result[solid + 1] = foreground[1];
result[solid + 2] = foreground[2];
result[solid + 3] = 255;

// Simulate a 50% edge pixel composited against the local beige background.
const edge = idx(3, 3, width);
for (let channel = 0; channel < 3; channel++) {
  source[edge + channel] = Math.round(
    foreground[channel] * 0.5 + beige[channel] * 0.5
  );
  result[edge + channel] = source[edge + channel];
}
source[edge + 3] = 255;
result[edge + 3] = 128;

const alphaBefore = result[edge + 3];
decontaminateLocalMatteEdges(source, result, width, height, 1);

assert(result[edge] < 205, 'reduces local beige color contamination on the edge');
assert(Math.abs(result[edge] - foreground[0]) <= 8, 'recovers the foreground red channel');
assert(Math.abs(result[edge + 1] - foreground[1]) <= 8, 'recovers the foreground green channel');
assert(Math.abs(result[edge + 2] - foreground[2]) <= 8, 'recovers the foreground blue channel');
assert(result[edge + 3] === alphaBefore, 'keeps the AI alpha value unchanged');
assert(result[solid + 3] === 255, 'does not erode an opaque subject pixel');

const distantGreen = idx(15, 7, width);
assert(result[distantGreen + 3] === 0, 'keeps distant transparent background transparent');

console.log('All local matte refinement tests passed.');
