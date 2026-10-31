import { executeFoliageTreeRemoval } from '../src/utils/backgroundRemoval.ts';
import { executeFoliageNeuralMatting } from '../src/utils/foliageNeuralMatting.ts';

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

async function runDirectProductionTest() {
  const width = 300;
  const height = 300;
  const srcCanvas = createMockCanvas(width, height);
  const tgtCanvas = createMockCanvas(width, height);
  const data = srcCanvas._buffer;

  // Sky gradient from top (#5ea8f5: 94, 168, 245) to bottom (#e0f2fe: 224, 242, 254)
  for (let y = 0; y < height; y++) {
    const t = y / height;
    const r = Math.round(94 + t * (224 - 94));
    const g = Math.round(168 + t * (242 - 168));
    const b = Math.round(245 + t * (254 - 245));
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = 255;
    }
  }

  // Trunk at bottom center (x: 135..165, y: 180..299)
  for (let y = 180; y < height; y++) {
    for (let x = 135; x <= 165; x++) {
      const idx = (y * width + x) * 4;
      data[idx] = 74;
      data[idx + 1] = 44;
      data[idx + 2] = 17;
      data[idx + 3] = 255;
    }
  }

  // Branch spreading left (y: 150..170, x: 70..140)
  for (let x = 70; x <= 140; x++) {
    const y = 160;
    for (let dy = -3; dy <= 3; dy++) {
      const idx = ((y + dy) * width + x) * 4;
      data[idx] = 62;
      data[idx + 1] = 35;
      data[idx + 2] = 11;
      data[idx + 3] = 255;
    }
  }

  // Canopy with multiple sky holes:
  // Green leaves fill x: 60..240, y: 40..170
  for (let y = 40; y <= 170; y++) {
    for (let x = 60; x <= 240; x++) {
      const distToCanopy = Math.hypot(x - 150, y - 110);
      if (distToCanopy <= 80) {
        const idx = (y * width + x) * 4;
        data[idx] = 25; // R
        data[idx + 1] = 150; // G
        data[idx + 2] = 35; // B
        data[idx + 3] = 255;
      }
    }
  }

  // Punch 5 distinct sky holes inside the dense canopy
  const holes = [
    { x: 120, y: 80, r: 6 },
    { x: 170, y: 75, r: 8 },
    { x: 140, y: 120, r: 5 },
    { x: 190, y: 130, r: 7 },
    { x: 100, y: 130, r: 6 },
  ];

  for (const h of holes) {
    for (let dy = -h.r; dy <= h.r; dy++) {
      for (let dx = -h.r; dx <= h.r; dx++) {
        if (dx * dx + dy * dy <= h.r * h.r) {
          const x = h.x + dx;
          const y = h.y + dy;
          const t = y / height;
          const r = Math.round(94 + t * (224 - 94));
          const g = Math.round(168 + t * (242 - 168));
          const b = Math.round(245 + t * (254 - 245));
          const idx = (y * width + x) * 4;
          data[idx] = r;
          data[idx + 1] = g;
          data[idx + 2] = b;
          data[idx + 3] = 255;
        }
      }
    }
  }

  // Test 1: executeFoliageTreeRemoval directly
  const start1 = Date.now();
  executeFoliageTreeRemoval(srcCanvas, tgtCanvas, {
    mode: 'foliage',
    tolerance: 50,
    feather: 0,
    despillStrength: 90,
  });
  const dur1 = Date.now() - start1;

  let result = tgtCanvas._buffer;
  let trunkAlpha = result[(240 * width + 150) * 4 + 3];
  let leafAlpha = result[(60 * width + 150) * 4 + 3];

  console.log(`[executeFoliageTreeRemoval] Trunk alpha: ${trunkAlpha} (expected: 255)`);
  console.log(`[executeFoliageTreeRemoval] Canopy leaf alpha: ${leafAlpha} (expected: 255)`);
  if (trunkAlpha !== 255) throw new Error('Trunk was incorrectly removed in executeFoliageTreeRemoval');
  if (leafAlpha !== 255) throw new Error('Leaf was incorrectly removed in executeFoliageTreeRemoval');

  for (let i = 0; i < holes.length; i++) {
    const h = holes[i];
    const holeAlpha = result[(h.y * width + h.x) * 4 + 3];
    console.log(`[executeFoliageTreeRemoval] Sky hole ${i + 1} alpha: ${holeAlpha} (expected: 0)`);
    if (holeAlpha !== 0) throw new Error(`Hole ${i + 1} was NOT vazado!`);
  }
  console.log(`executeFoliageTreeRemoval duration: ${dur1}ms`);

  // Test 2: executeFoliageNeuralMatting (used by BackgroundRemover component)
  const progressReports: string[] = [];
  const start2 = Date.now();
  await executeFoliageNeuralMatting(
    srcCanvas,
    tgtCanvas,
    (s) => progressReports.push(`${s.percent}%: ${s.stage}`),
    90,
    50
  );
  const dur2 = Date.now() - start2;

  result = tgtCanvas._buffer;
  trunkAlpha = result[(240 * width + 150) * 4 + 3];
  leafAlpha = result[(60 * width + 150) * 4 + 3];

  console.log(`[executeFoliageNeuralMatting] Progress events: ${progressReports.length}`);
  console.log(`[executeFoliageNeuralMatting] Trunk alpha: ${trunkAlpha} (expected: 255)`);
  console.log(`[executeFoliageNeuralMatting] Canopy leaf alpha: ${leafAlpha} (expected: 255)`);
  if (trunkAlpha !== 255) throw new Error('Trunk was incorrectly removed in executeFoliageNeuralMatting');
  if (leafAlpha !== 255) throw new Error('Leaf was incorrectly removed in executeFoliageNeuralMatting');

  for (let i = 0; i < holes.length; i++) {
    const h = holes[i];
    const holeAlpha = result[(h.y * width + h.x) * 4 + 3];
    console.log(`[executeFoliageNeuralMatting] Sky hole ${i + 1} alpha: ${holeAlpha} (expected: 0)`);
    if (holeAlpha !== 0) throw new Error(`Hole ${i + 1} was NOT vazado in executeFoliageNeuralMatting!`);
  }
  console.log(`executeFoliageNeuralMatting duration: ${dur2}ms`);

  console.log('ALL PRODUCTION FOLIAGE REMOVAL TESTS PASSED SUCCESSFULLY!');
}

runDirectProductionTest();
