import { executeFoliageTreeRemoval } from '../src/utils/backgroundRemoval.ts';

function createMockCanvas(width: number, height: number) {
  const buffer = new Uint8ClampedArray(width * height * 4);
  return {
    width,
    height,
    getContext: () => ({
      getImageData: (x: number, y: number, w: number, h: number) => ({
        data: buffer,
        width: w,
        height: h,
      }),
      createImageData: (w: number, h: number) => ({
        data: new Uint8ClampedArray(w * h * 4),
        width: w,
        height: h,
      }),
      putImageData: (imgData: { data: Uint8ClampedArray }, x: number, y: number) => {
        buffer.set(imgData.data);
      },
    }),
    _buffer: buffer,
  } as unknown as HTMLCanvasElement & { _buffer: Uint8ClampedArray };
}

function runEdgeDecontaminationTest() {
  const width = 100;
  const height = 100;
  const srcCanvas = createMockCanvas(width, height);
  const tgtCanvas = createMockCanvas(width, height);
  const data = srcCanvas._buffer;

  // Sky background: bright blue (R: 120, G: 190, B: 250)
  for (let i = 0; i < width * height; i++) {
    data[i * 4] = 120;
    data[i * 4 + 1] = 190;
    data[i * 4 + 2] = 250;
    data[i * 4 + 3] = 255;
  }

  // Pure dark green leaf canopy: (R: 25, G: 135, B: 30) from x: 20..80, y: 20..80
  for (let y = 20; y <= 80; y++) {
    for (let x = 20; x <= 80; x++) {
      const idx = (y * width + x) * 4;
      data[idx] = 25;
      data[idx + 1] = 135;
      data[idx + 2] = 30;
      data[idx + 3] = 255;
    }
  }

  // Punch an internal pierced sky opening at x: 45..55, y: 45..55
  for (let y = 45; y <= 55; y++) {
    for (let x = 45; x <= 55; x++) {
      const idx = (y * width + x) * 4;
      data[idx] = 120;
      data[idx + 1] = 190;
      data[idx + 2] = 250;
      data[idx + 3] = 255;
    }
  }

  // Simulate camera anti-aliasing / mixed edge pixels at y=20 (outer border) and around the hole
  // An edge pixel that is 50% sky blue and 50% green leaf:
  // R: (120+25)/2 = 72, G: (190+135)/2 = 162, B: (250+30)/2 = 140
  const edgePos = 20 * width + 50; // top edge of canopy
  data[edgePos * 4] = 72;
  data[edgePos * 4 + 1] = 162;
  data[edgePos * 4 + 2] = 140;
  data[edgePos * 4 + 3] = 255;

  executeFoliageTreeRemoval(srcCanvas, tgtCanvas, {
    mode: 'foliage',
    tolerance: 50,
    feather: 2,
    despillStrength: 92,
  });

  const res = tgtCanvas._buffer;

  // 1. Hole center must be completely pierced and transparent
  const holeCenterAlpha = res[(50 * width + 50) * 4 + 3];
  console.log(`Hole center alpha: ${holeCenterAlpha} (expected: 0)`);
  if (holeCenterAlpha !== 0) throw new Error('Sky hole center was not transparent!');

  // 2. Deep interior leaf must be 100% solid
  const interiorAlpha = res[(35 * width + 35) * 4 + 3];
  console.log(`Interior leaf alpha: ${interiorAlpha} (expected: 255)`);
  if (interiorAlpha !== 255) throw new Error('Interior leaf was eroded!');

  // 3. Boundary pixel adjacent to the hole: must have translucent alpha (e.g. 40 to 240, not 0 and not 255)
  // Hole edge is at y=44 (first leaf row above hole)
  const holeEdgeAlpha = res[(44 * width + 50) * 4 + 3];
  console.log(`Hole boundary leaf alpha: ${holeEdgeAlpha} (expected: translucent >0 and <255)`);
  if (holeEdgeAlpha <= 0 || holeEdgeAlpha >= 255) {
    throw new Error(`Expected translucent alpha at hole edge, got ${holeEdgeAlpha}`);
  }

  // 4. Color Decontamination: Blue sky channel on the boundary must be suppressed to leaf green
  // Pure leaf has G=135, B=30 (G >> B). Sky had B=250.
  // The boundary leaf pixel must have Green strictly dominating Blue (no blue sky fringe!)
  const holeEdgeR = res[(44 * width + 50) * 4];
  const holeEdgeG = res[(44 * width + 50) * 4 + 1];
  const holeEdgeB = res[(44 * width + 50) * 4 + 2];
  console.log(`Hole boundary color: R=${holeEdgeR}, G=${holeEdgeG}, B=${holeEdgeB} (leaf color decontaminated)`);
  if (holeEdgeB > holeEdgeG * 0.85) {
    throw new Error(`Blue sky fringe still present! G=${holeEdgeG}, B=${holeEdgeB}`);
  }

  console.log('EDGE DECONTAMINATION & TRANSLUCENCY TEST PASSED 100%!');
}

runEdgeDecontaminationTest();
