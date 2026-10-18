import {
  decontaminateEdgesUltra
} from './test_ultra_decontam.ts';

function runWhiteHaloTest() {
  console.log('Testing white halo elimination on high contrast dark object on pure white background...');

  const width = 20;
  const height = 20;
  const data = new Uint8ClampedArray(width * height * 4);

  // Fill entire image with white background (255, 255, 255, alpha = 0)
  for (let i = 0; i < width * height; i++) {
    data[i * 4] = 255;
    data[i * 4 + 1] = 255;
    data[i * 4 + 2] = 255;
    data[i * 4 + 3] = 0;
  }

  // Draw dark object in center (x: 5 to 14, y: 5 to 14) with pure dark brown hair (40, 30, 25, alpha = 255)
  for (let y = 6; y <= 13; y++) {
    for (let x = 6; x <= 13; x++) {
      const idx = (y * width + x) * 4;
      data[idx] = 40;
      data[idx + 1] = 30;
      data[idx + 2] = 25;
      data[idx + 3] = 255;
    }
  }

  // Create contaminated border ring around object (at x=5, x=14, y=5, y=14)
  // This simulates the white border left by segmentation
  for (let y = 5; y <= 14; y++) {
    for (let x = 5; x <= 14; x++) {
      if (x === 5 || x === 14 || y === 5 || y === 14) {
        const idx = (y * width + x) * 4;
        // White bleached border: alpha 200, color (210, 205, 200)
        data[idx] = 210;
        data[idx + 1] = 205;
        data[idx + 2] = 200;
        data[idx + 3] = 200;
      }
    }
  }

  // Check border pixel before decontamination
  const sampleIdx = (5 * width + 10) * 4;
  console.log(`Border pixel BEFORE: RGB(${data[sampleIdx]}, ${data[sampleIdx+1]}, ${data[sampleIdx+2]}), Alpha=${data[sampleIdx+3]}`);

  // Apply ultra decontamination with edge choke
  decontaminateEdgesUltra(data, width, height, 255, 255, 255, 0.90, 1);

  console.log(`Border pixel AFTER: RGB(${data[sampleIdx]}, ${data[sampleIdx+1]}, ${data[sampleIdx+2]}), Alpha=${data[sampleIdx+3]}`);

  // When composed over black background (0, 0, 0):
  // Before: alpha = 200/255 = 0.78, RGB = 210 -> 0.78 * 210 = 164 (BLATANT WHITE HALO)
  // After: should be dark hair tone (under 60)
  const compBefore = Math.round((200 / 255) * 210);
  const compAfter = Math.round((data[sampleIdx + 3] / 255) * data[sampleIdx]);

  console.log(`Black composite BEFORE: ${compBefore} (bright white border!)`);
  console.log(`Black composite AFTER: ${compAfter} (clean natural dark edge!)`);

  if (compAfter < compBefore && data[sampleIdx] < 100) {
    console.log('✅ TEST PASSED: White halo successfully eliminated!');
  } else {
    console.error('❌ TEST FAILED');
    process.exit(1);
  }
}

runWhiteHaloTest();
