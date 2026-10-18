/**
 * Test anti-halo decontamination on simulated image with white background
 */

function colorDistSq(r1: number, g1: number, b1: number, r2: number, g2: number, b2: number): number {
  return (r1 - r2) ** 2 + (g1 - g2) ** 2 + (b1 - b2) ** 2;
}

export function decontaminateEdgesUltra(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  bgR: number,
  bgG: number,
  bgB: number,
  strength: number = 0.85,
  edgeChoke: number = 1
): void {
  const str = Math.max(0, Math.min(1, strength));
  if (str <= 0) return;

  const totalPixels = width * height;
  const isBoundary = new Uint8Array(totalPixels);
  // 0: background or unclassified
  // 1: semi-transparent boundary (0 < alpha < 255)
  // 2: inner edge ring 1 (alpha >= 240 touching transparent/semi-trans)
  // 3: inner edge ring 2 (alpha >= 240 touching ring 1)
  // 4: deep solid foreground (alpha >= 250, distance to boundary >= 3)

  // Pass 1: Mark semi-transparent and direct edge touching transparency
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const alpha = data[idx * 4 + 3];

      if (alpha === 0) continue;

      if (alpha < 255) {
        isBoundary[idx] = 1;
      } else {
        // alpha === 255: check if any 4-neighbor has alpha < 200
        let hasTransNeighbor = false;
        if (x > 0 && data[(idx - 1) * 4 + 3] < 200) hasTransNeighbor = true;
        else if (x < width - 1 && data[(idx + 1) * 4 + 3] < 200) hasTransNeighbor = true;
        else if (y > 0 && data[(idx - width) * 4 + 3] < 200) hasTransNeighbor = true;
        else if (y < height - 1 && data[(idx + width) * 4 + 3] < 200) hasTransNeighbor = true;

        if (hasTransNeighbor) {
          isBoundary[idx] = 2; // Layer 1
        }
      }
    }
  }

  // Pass 2: Mark Layer 2 (adjacent to Layer 1 or transition)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      if (data[idx * 4 + 3] >= 250 && isBoundary[idx] === 0) {
        let touchesLayer1 = false;
        if (x > 0 && isBoundary[idx - 1] === 2) touchesLayer1 = true;
        else if (x < width - 1 && isBoundary[idx + 1] === 2) touchesLayer1 = true;
        else if (y > 0 && isBoundary[idx - width] === 2) touchesLayer1 = true;
        else if (y < height - 1 && isBoundary[idx + width] === 2) touchesLayer1 = true;

        if (touchesLayer1) {
          isBoundary[idx] = 3; // Layer 2
        } else {
          isBoundary[idx] = 4; // Solid deep core
        }
      }
    }
  }

  // Pass 3: Edge Choke for white backgrounds
  // If outer boundary pixel is touching transparent background and is overwhelmingly background color, choke it
  const isWhiteBg = (bgR + bgG + bgB) / 3 > 210;
  if (edgeChoke > 0 && isWhiteBg) {
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = y * width + x;
        if (isBoundary[idx] === 1 || isBoundary[idx] === 2) {
          const r = data[idx * 4];
          const g = data[idx * 4 + 1];
          const b = data[idx * 4 + 2];
          const distToBg = Math.sqrt(colorDistSq(r, g, b, bgR, bgG, bgB));

          // Touching transparent background
          let touchesZeroAlpha = false;
          if (x > 0 && data[(idx - 1) * 4 + 3] === 0) touchesZeroAlpha = true;
          else if (x < width - 1 && data[(idx + 1) * 4 + 3] === 0) touchesZeroAlpha = true;
          else if (y > 0 && data[(idx - width) * 4 + 3] === 0) touchesZeroAlpha = true;
          else if (y < height - 1 && data[(idx + width) * 4 + 3] === 0) touchesZeroAlpha = true;

          if (touchesZeroAlpha) {
            // If pixel is extremely close to background white
            if (distToBg < 45) {
              data[idx * 4 + 3] = 0; // Completely prune outer white fringe
              isBoundary[idx] = 0;
            } else if (distToBg < 80) {
              // Attenuate alpha to eliminate outer brightness
              const factor = (distToBg - 45) / 35;
              data[idx * 4 + 3] = Math.round(data[idx * 4 + 3] * factor * 0.7);
            }
          }
        }
      }
    }
  }

  // Pass 4: Chromaticity Inpainting / Foreground Bleed (Eradicates white halo from RGB channels)
  const searchRadius = 6;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const bType = isBoundary[idx];
      if (bType !== 1 && bType !== 2 && bType !== 3) continue;

      const alphaVal = data[idx * 4 + 3];
      if (alphaVal === 0) continue;

      const r = data[idx * 4];
      const g = data[idx * 4 + 1];
      const b = data[idx * 4 + 2];

      const distToBg = Math.sqrt(colorDistSq(r, g, b, bgR, bgG, bgB));

      // Search for nearest solid, non-background foreground pixel
      let sumWeight = 0;
      let accumR = 0;
      let accumG = 0;
      let accumB = 0;
      let foundSolid = false;

      for (let dy = -searchRadius; dy <= searchRadius; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= height) continue;
        for (let dx = -searchRadius; dx <= searchRadius; dx++) {
          const nx = x + dx;
          if (nx < 0 || nx >= width) continue;

          const nIdx = ny * width + nx;
          if (data[nIdx * 4 + 3] >= 240) {
            const nr = data[nIdx * 4];
            const ng = data[nIdx * 4 + 1];
            const nb = data[nIdx * 4 + 2];
            const nDistToBg = Math.sqrt(colorDistSq(nr, ng, nb, bgR, bgG, bgB));

            // Must be genuine foreground (not another contaminated pixel)
            if (nDistToBg > 40) {
              const geomDistSq = dx * dx + dy * dy;
              const weight = (1 / (1 + geomDistSq)) * (nDistToBg / 255);
              accumR += nr * weight;
              accumG += ng * weight;
              accumB += nb * weight;
              sumWeight += weight;
              foundSolid = true;
            }
          }
        }
      }

      if (foundSolid && sumWeight > 0) {
        const fgR = Math.round(accumR / sumWeight);
        const fgG = Math.round(accumG / sumWeight);
        const fgB = Math.round(accumB / sumWeight);

        // Determine replacement strength based on transparency and contamination
        let bleedFactor = str;
        if (bType === 1) {
          // Semi-transparent: replace heavily with true foreground color
          const alphaNorm = alphaVal / 255;
          bleedFactor = Math.min(1, str * (0.5 + (1 - alphaNorm) * 0.5));
        } else if (bType === 2) {
          // Layer 1 of opaque edge: replace if contaminated towards white
          bleedFactor = Math.min(0.9, str * 0.85);
        } else if (bType === 3) {
          // Layer 2: gentle replacement
          bleedFactor = Math.min(0.6, str * 0.5);
        }

        // Apply replacement
        data[idx * 4] = Math.round(r * (1 - bleedFactor) + fgR * bleedFactor);
        data[idx * 4 + 1] = Math.round(g * (1 - bleedFactor) + fgG * bleedFactor);
        data[idx * 4 + 2] = Math.round(b * (1 - bleedFactor) + fgB * bleedFactor);
      }
    }
  }

  // Pass 5: Unpremultiply White Matte for semi-transparent pixels
  if (isWhiteBg) {
    for (let i = 0; i < totalPixels; i++) {
      const alphaVal = data[i * 4 + 3];
      if (alphaVal > 0 && alphaVal < 255) {
        const a = alphaVal / 255;
        const invA = 1 - a;
        // Strip residual white matte
        const r = data[i * 4];
        const g = data[i * 4 + 1];
        const b = data[i * 4 + 2];

        const unmixR = Math.max(0, (r - invA * bgR) / Math.max(0.1, a));
        const unmixG = Math.max(0, (g - invA * bgG) / Math.max(0.1, a));
        const unmixB = Math.max(0, (b - invA * bgB) / Math.max(0.1, a));

        // Never let it exceed the in-painted genuine color
        data[i * 4] = Math.min(r, Math.round(unmixR));
        data[i * 4 + 1] = Math.min(g, Math.round(unmixG));
        data[i * 4 + 2] = Math.min(b, Math.round(unmixB));
      }
    }
  }
}

// Test with synthetic row
const width = 8;
const height = 1;
const data = new Uint8ClampedArray(width * 4);

// Pixel 0: Trans (0)
// Pixel 1: Outer edge (alpha 70, bleached: 235, 230, 225)
// Pixel 2: Mid edge (alpha 150, bleached: 175, 160, 150)
// Pixel 3: Layer 1 (alpha 255, bleached: 120, 105, 95)
// Pixel 4: Layer 2 (alpha 255, slight: 75, 60, 52)
// Pixel 5..7: Solid dark hair (alpha 255, genuine: 42, 35, 30)

const samplePixels = [
  { r: 255, g: 255, b: 255, a: 0 },
  { r: 235, g: 230, b: 225, a: 70 },
  { r: 175, g: 160, b: 150, a: 150 },
  { r: 120, g: 105, b: 95, a: 255 },
  { r: 75, g: 60, b: 52, a: 255 },
  { r: 42, g: 35, b: 30, a: 255 },
  { r: 42, g: 35, b: 30, a: 255 },
  { r: 42, g: 35, b: 30, a: 255 },
];

for (let i = 0; i < width; i++) {
  data[i * 4] = samplePixels[i].r;
  data[i * 4 + 1] = samplePixels[i].g;
  data[i * 4 + 2] = samplePixels[i].b;
  data[i * 4 + 3] = samplePixels[i].a;
}

console.log("BEFORE DECONTAMINATION:");
for (let i = 1; i <= 4; i++) {
  console.log(`Pixel ${i}: RGB(${data[i*4]}, ${data[i*4+1]}, ${data[i*4+2]}), Alpha=${data[i*4+3]}`);
}

decontaminateEdgesUltra(data, width, height, 255, 255, 255, 0.85, 1);

console.log("\nAFTER ULTRA DECONTAMINATION:");
for (let i = 1; i <= 4; i++) {
  console.log(`Pixel ${i}: RGB(${data[i*4]}, ${data[i*4+1]}, ${data[i*4+2]}), Alpha=${data[i*4+3]}`);
}
