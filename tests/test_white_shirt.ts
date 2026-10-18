/**
 * Test white object protection in hair mode with perimeter flood reachability
 */

function colorDistSq(r1: number, g1: number, b1: number, r2: number, g2: number, b2: number): number {
  return (r1 - r2) ** 2 + (g1 - g2) ** 2 + (b1 - b2) ** 2;
}

function testWhiteShirtProtection() {
  const width = 20;
  const height = 20;
  const total = width * height;
  const srcData = new Uint8ClampedArray(total * 4);
  const tgtData = new Uint8ClampedArray(total * 4);

  // Background is pure white (255, 255, 255)
  for (let i = 0; i < total; i++) {
    srcData[i * 4] = 255;
    srcData[i * 4 + 1] = 255;
    srcData[i * 4 + 2] = 255;
    srcData[i * 4 + 3] = 255;
  }

  // Draw subject:
  // Dark hair / skin outline (x: 4 to 15, y: 4 to 15) with dark color (50, 40, 30)
  for (let y = 4; y <= 15; y++) {
    for (let x = 4; x <= 15; x++) {
      const idx = (y * width + x) * 4;
      srcData[idx] = 50;
      srcData[idx + 1] = 40;
      srcData[idx + 2] = 30;
    }
  }

  // Inside subject: White shirt / teeth / reflection (x: 8 to 11, y: 8 to 11)
  // Pure white (255, 255, 255)!
  for (let y = 8; y <= 11; y++) {
    for (let x = 8; x <= 11; x++) {
      const idx = (y * width + x) * 4;
      srcData[idx] = 255;
      srcData[idx + 1] = 255;
      srcData[idx + 2] = 255;
    }
  }

  tgtData.set(srcData);

  const bgR = 255, bgG = 255, bgB = 255;
  const tol = 30;
  const innerThreshold = 55;
  const outerThreshold = 95;

  // Compute perimeter reachability
  const isExternalBg = new Uint8Array(total);
  const queue: number[] = [];

  // Seed with perimeter pixels
  for (let x = 0; x < width; x++) {
    // Top border
    const topIdx = x;
    if (Math.sqrt(colorDistSq(srcData[topIdx * 4], srcData[topIdx * 4 + 1], srcData[topIdx * 4 + 2], bgR, bgG, bgB)) <= outerThreshold) {
      isExternalBg[topIdx] = 1;
      queue.push(x, 0);
    }
    // Bottom border
    const botIdx = (height - 1) * width + x;
    if (Math.sqrt(colorDistSq(srcData[botIdx * 4], srcData[botIdx * 4 + 1], srcData[botIdx * 4 + 2], bgR, bgG, bgB)) <= outerThreshold) {
      isExternalBg[botIdx] = 1;
      queue.push(x, height - 1);
    }
  }

  for (let y = 1; y < height - 1; y++) {
    // Left border
    const leftIdx = y * width;
    if (Math.sqrt(colorDistSq(srcData[leftIdx * 4], srcData[leftIdx * 4 + 1], srcData[leftIdx * 4 + 2], bgR, bgG, bgB)) <= outerThreshold) {
      isExternalBg[leftIdx] = 1;
      queue.push(0, y);
    }
    // Right border
    const rightIdx = y * width + (width - 1);
    if (Math.sqrt(colorDistSq(srcData[rightIdx * 4], srcData[rightIdx * 4 + 1], srcData[rightIdx * 4 + 2], bgR, bgG, bgB)) <= outerThreshold) {
      isExternalBg[rightIdx] = 1;
      queue.push(width - 1, y);
    }
  }

  let head = 0;
  while (head < queue.length) {
    const cx = queue[head++];
    const cy = queue[head++];

    const neighbors = [
      [cx + 1, cy],
      [cx - 1, cy],
      [cx, cy + 1],
      [cx, cy - 1]
    ];

    for (const [nx, ny] of neighbors) {
      if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
        const nIdx = ny * width + nx;
        if (!isExternalBg[nIdx]) {
          const d = Math.sqrt(colorDistSq(srcData[nIdx * 4], srcData[nIdx * 4 + 1], srcData[nIdx * 4 + 2], bgR, bgG, bgB));
          if (d <= outerThreshold) {
            isExternalBg[nIdx] = 1;
            queue.push(nx, ny);
          }
        }
      }
    }
  }

  // Now assign alpha:
  for (let i = 0; i < total; i++) {
    const d = Math.sqrt(colorDistSq(srcData[i * 4], srcData[i * 4 + 1], srcData[i * 4 + 2], bgR, bgG, bgB));
    if (isExternalBg[i]) {
      if (d <= innerThreshold) {
        tgtData[i * 4 + 3] = 0;
      } else {
        const t = (d - innerThreshold) / (outerThreshold - innerThreshold);
        tgtData[i * 4 + 3] = Math.round(t * t * (3 - 2 * t) * 255);
      }
    } else {
      // Protected foreground!
      tgtData[i * 4 + 3] = 255;
    }
  }

  const whiteShirtIdx = (9 * width + 9) * 4;
  const externalBgIdx = (1 * width + 1) * 4;

  console.log(`External background pixel alpha: ${tgtData[externalBgIdx + 3]} (expected 0)`);
  console.log(`Internal white shirt pixel alpha: ${tgtData[whiteShirtIdx + 3]} (expected 255)`);
  if (tgtData[externalBgIdx + 3] === 0 && tgtData[whiteShirtIdx + 3] === 255) {
    console.log('✅ PASS: White shirt completely protected from deletion while white background removed!');
  } else {
    console.error('❌ FAIL');
    process.exit(1);
  }
}

testWhiteShirtProtection();
