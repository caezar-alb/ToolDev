import {
  buildVegetationTrimap,
  composeFoliageMatte,
  type SemanticMask,
} from '../src/utils/foliageNeuralMatting.ts';

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(\`TEST FAILED: \${message}\`);
  console.log(\`PASS: \${message}\`);
}

function createMask(
  label: string,
  width: number,
  height: number,
  predicate: (x: number, y: number) => boolean
): SemanticMask {
  const data = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (predicate(x, y)) data[y * width + x] = 255;
    }
  }
  return { label, mask: { data, width, height, channels: 1 } };
}

function run(): void {
  const width = 17;
  const height = 17;

  // A semantic tree canopy ring with a clearly classified sky pocket inside.
  const tree = createMask('tree', width, height, (x, y) =>
    x >= 2 && x <= 14 && y >= 2 && y <= 14 &&
    !(x >= 7 && x <= 9 && y >= 7 && y <= 9)
  );
  const sky = createMask('sky', width, height, (x, y) =>
    !(
      x >= 2 && x <= 14 && y >= 2 && y <= 14 &&
      !(x >= 7 && x <= 9 && y >= 7 && y <= 9)
    )
  );

  const trimap = buildVegetationTrimap(width, height, [tree, sky], 2);
  assert(trimap[4 * width + 4] === 255, 'marks the solid inner canopy as definite foreground');
  assert(trimap[8 * width + 8] === 0, 'marks a semantic sky opening inside the canopy as definite background');
  assert(trimap[2 * width + 8] === 128, 'keeps the vegetation contour as an unknown matting band');
  assert(trimap[0] === 0, 'marks distant sky as definite background');

  const noTree = createMask('sky', width, height, () => true);
  let rejected = false;
  try {
    buildVegetationTrimap(width, height, [noTree]);
  } catch {
    rejected = true;
  }
  assert(rejected, 'rejects an image when no vegetation class was identified');

  // An edge pixel is 50% green foreground + 50% blue sky. The compositing
  // equation must recover green rather than leave a blue fringe.
  const imageWidth = 5;
  const imageHeight = 3;
  const source = new Uint8ClampedArray(imageWidth * imageHeight * 4);
  const alpha = new Uint8Array(imageWidth * imageHeight);
  const edgeTrimap = new Uint8Array(imageWidth * imageHeight);

  for (let y = 0; y < imageHeight; y++) {
    for (let x = 0; x < imageWidth; x++) {
      const p = y * imageWidth + x;
      const i = p * 4;
      source[i] = 0;
      source[i + 1] = 0;
      source[i + 2] = 255;
      source[i + 3] = 255;
      alpha[p] = 0;
      edgeTrimap[p] = 0;
    }

    // Solid green core.
    const core = (y * imageWidth + 2) * 4;
    source[core] = 0;
    source[core + 1] = 255;
    source[core + 2] = 0;
    alpha[y * imageWidth + 2] = 255;
    edgeTrimap[y * imageWidth + 2] = 255;

    // A half-covered green edge pixel over blue background.
    const edge = (y * imageWidth + 1) * 4;
    source[edge] = 0;
    source[edge + 1] = 128;
    source[edge + 2] = 127;
    alpha[y * imageWidth + 1] = 128;
    edgeTrimap[y * imageWidth + 1] = 128;
  }

  const result = composeFoliageMatte(
    source,
    alpha,
    edgeTrimap,
    imageWidth,
    imageHeight,
    100
  );

  const edgeOffset = (1 * imageWidth + 1) * 4;
  assert(result[edgeOffset + 1] >= 245, 'decontaminates a blue sky fringe and recovers the green edge colour');
  assert(result[edgeOffset + 2] <= 10, 'removes the blue contribution from a semitransparent edge');
  assert(result[edgeOffset + 3] >= 126 && result[edgeOffset + 3] <= 129, 'preserves the matting network alpha value');
  assert(result[0 * 4 + 3] === 0, 'keeps definite background fully transparent');
  assert(result[(1 * imageWidth + 2) * 4 + 3] === 255, 'keeps definite foreground fully opaque');
}

run();
