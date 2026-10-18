/**
 * Test and verify perfect zero-white-halo algorithm
 */

function colorDistSq(r1: number, g1: number, b1: number, r2: number, g2: number, b2: number): number {
  return (r1 - r2) ** 2 + (g1 - g2) ** 2 + (b1 - b2) ** 2;
}

export function eliminateWhiteHalos(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  bgR: number = 255,
  bgG: number = 255,
  bgB: number = 255,
  strength: number = 1.0,
  chokePx: number = 1.5
): void {
  const total = width * height;
  const isTrans = new Uint8Array(total);
  const isSolidFg = new Uint8Array(total);

  const bgLum = (bgR + bgG + bgB) / 3;
  const isWhiteBg = bgLum > 190;

  // Step 1: Identify transparent, semi-transparent, and solid foreground
  for (let i = 0; i < total; i++) {
    const a = data[i * 4 + 3];
    if (a === 0) {
      isTrans[i] = 1;
    } else if (a >= 240) {
      const r = data[i * 4];
      const g = data[i * 4 + 1];
      const b = data[i * 4 + 2];
      const dist = Math.sqrt(colorDistSq(r, g, b, bgR, bgG, bgB));
      // Only consider as solid foreground if it is NOT bleached background color
      if (dist > 40) {
        isSolidFg[i] = 1;
      }
    }
  }

  // Step 2: Edge Choke (Iterative erosion of outer boundary pixels that resemble background)
  // Run choke iterations based on chokePx
  const chokeIterations = Math.max(1, Math.round(chokePx));
  for (let iter = 0; iter < chokeIterations; iter++) {
    const toPrune: number[] = [];
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = y * width + x;
        const a = data[idx * 4 + 3];
        if (a === 0) continue;

        // Check if touches transparency (8-neighborhood)
        let touchesTrans = false;
        for (let dy = -1; dy <= 1 && !touchesTrans; dy++) {
          const ny = y + dy;
          if (ny < 0 || ny >= height) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx;
            if (nx < 0 || nx >= width) continue;
            if (data[(ny * width + nx) * 4 + 3] === 0) {
              touchesTrans = true;
              break;
            }
          }
        }

        if (touchesTrans) {
          const r = data[idx * 4];
          const g = data[idx * 4 + 1];
          const b = data[idx * 4 + 2];
          const dist = Math.sqrt(colorDistSq(r, g, b, bgR, bgG, bgB));

          if (isWhiteBg) {
            // If pixel is overwhelmingly white/background, eliminate completely
            if (dist < 55) {
              toPrune.push(idx);
            } else if (dist < 90) {
              // Moderate transition: reduce alpha significantly
              data[idx * 4 + 3] = Math.round(data[idx * 4 + 3] * ((dist - 55) / 35) * 0.6);
            }
          } else {
            if (dist < 35) {
              toPrune.push(idx);
            }
          }
        }
      }
    }

    for (const idx of toPrune) {
      data[idx * 4 + 3] = 0;
      isTrans[idx] = 1;
      isSolidFg[idx] = 0;
    }
  }

  // Step 3: Color Decontamination / Foreground Chromaticity Push
  // For all pixels touching transparency or semi-transparent (alpha < 255),
  // replace contaminated RGB with the true foreground color from nearest solid foreground!
  const radius = Math.min(8, Math.max(4, Math.round(width / 120)));
  const outR = new Uint8ClampedArray(total);
  const outG = new Uint8ClampedArray(total);
  const outB = new Uint8ClampedArray(total);
  const modified = new Uint8Array(total);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const a = data[idx * 4 + 3];
      if (a === 0) continue;

      // Check if it's a boundary pixel (semi-transparent OR within 3px of transparency)
      let isEdge = a < 255;
      if (!isEdge) {
        for (let dy = -2; dy <= 2 && !isEdge; dy++) {
          const ny = y + dy;
          if (ny < 0 || ny >= height) continue;
          for (let dx = -2; dx <= 2; dx++) {
            const nx = x + dx;
            if (nx < 0 || nx >= width) continue;
            if (data[(ny * width + nx) * 4 + 3] === 0) {
              isEdge = true;
              break;
            }
          }
        }
      }

      if (!isEdge) continue;

      const r = data[idx * 4];
      const g = data[idx * 4 + 1];
      const b = data[idx * 4 + 2];
      const dist = Math.sqrt(colorDistSq(r, g, b, bgR, bgG, bgB));

      // If already far from background and solid, don't touch
      if (a === 255 && dist > 110) continue;

      // Find nearest genuine foreground pixels
      let sumWeight = 0;
      let accR = 0, accG = 0, accB = 0;

      for (let dy = -radius; dy <= radius; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= height) continue;
        for (let dx = -radius; dx <= radius; dx++) {
          const nx = x + dx;
          if (nx < 0 || nx >= width) continue;

          const nIdx = ny * width + nx;
          if (isSolidFg[nIdx]) {
            const nr = data[nIdx * 4];
            const ng = data[nIdx * 4 + 1];
            const nb = data[nIdx * 4 + 2];
            const dSq = dx * dx + dy * dy;
            const weight = 1 / (1 + dSq);

            accR += nr * weight;
            accG += ng * weight;
            accB += nb * weight;
            sumWeight += weight;
          }
        }
      }

      if (sumWeight > 0) {
        const trueR = accR / sumWeight;
        const trueG = accG / sumWeight;
        const trueB = accB / sumWeight;

        // Replace edge color with true foreground color
        // If the pixel was close to background white, replace 100%!
        let replaceRatio = strength;
        if (isWhiteBg) {
          if (dist < 70) {
            replaceRatio = 1.0;
          } else {
            replaceRatio = Math.max(0.7, strength);
          }
        }

        outR[idx] = Math.round(r * (1 - replaceRatio) + trueR * replaceRatio);
        outG[idx] = Math.round(g * (1 - replaceRatio) + trueG * replaceRatio);
        outB[idx] = Math.round(b * (1 - replaceRatio) + trueB * replaceRatio);
        modified[idx] = 1;
      }
    }
  }

  // Apply modified colors
  for (let i = 0; i < total; i++) {
    if (modified[i]) {
      data[i * 4] = outR[i];
      data[i * 4 + 1] = outG[i];
      data[i * 4 + 2] = outB[i];
    }
  }
}

// Run verification test
function test() {
  const width = 10;
  const height = 10;
  const data = new Uint8ClampedArray(width * height * 4);

  // Background is pure white (255, 255, 255, alpha = 0)
  for (let i = 0; i < width * height; i++) {
    data[i * 4] = 255;
    data[i * 4 + 1] = 255;
    data[i * 4 + 2] = 255;
    data[i * 4 + 3] = 0;
  }

  // Inside object: dark hair (40, 30, 20, alpha = 255)
  for (let y = 3; y <= 7; y++) {
    for (let x = 3; x <= 7; x++) {
      const idx = (y * width + x) * 4;
      data[idx] = 40;
      data[idx + 1] = 30;
      data[idx + 2] = 20;
      data[idx + 3] = 255;
    }
  }

  // Outer edge (halo): bleached white pixel left by segmentation (x=2, y=5)
  // RGB = (240, 240, 240), alpha = 210
  const haloIdx = (5 * width + 2) * 4;
  data[haloIdx] = 240;
  data[haloIdx + 1] = 240;
  data[haloIdx + 2] = 240;
  data[haloIdx + 3] = 210;

  // Semi-transparent transition hair (x=2, y=4)
  // RGB = (180, 160, 150), alpha = 140
  const hairEdgeIdx = (4 * width + 2) * 4;
  data[hairEdgeIdx] = 180;
  data[hairEdgeIdx + 1] = 160;
  data[hairEdgeIdx + 2] = 150;
  data[hairEdgeIdx + 3] = 140;

  console.log(`BEFORE Halo Pixel: RGB(${data[haloIdx]}, ${data[haloIdx+1]}, ${data[haloIdx+2]}), Alpha=${data[haloIdx+3]}`);
  console.log(`BEFORE Hair Edge: RGB(${data[hairEdgeIdx]}, ${data[hairEdgeIdx+1]}, ${data[hairEdgeIdx+2]}), Alpha=${data[hairEdgeIdx+3]}`);

  eliminateWhiteHalos(data, width, height, 255, 255, 255, 1.0, 1.5);

  console.log(`AFTER Halo Pixel: RGB(${data[haloIdx]}, ${data[haloIdx+1]}, ${data[haloIdx+2]}), Alpha=${data[haloIdx+3]}`);
  console.log(`AFTER Hair Edge: RGB(${data[hairEdgeIdx]}, ${data[hairEdgeIdx+1]}, ${data[hairEdgeIdx+2]}), Alpha=${data[hairEdgeIdx+3]}`);

  // Test composite on Black Background (0,0,0)
  const hairCompBefore = Math.round((140 / 255) * 180);
  const hairCompAfter = Math.round((data[hairEdgeIdx+3] / 255) * data[hairEdgeIdx]);
  console.log(`Hair on black composite brightness: Before = ${hairCompBefore} (bright halo), After = ${hairCompAfter} (pure clean hair!)`);
}

test();
