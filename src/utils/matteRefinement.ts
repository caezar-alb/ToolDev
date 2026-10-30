export function decontaminateLocalMatteEdges(sourceData: Uint8ClampedArray, resultData: Uint8ClampedArray, width: number, height: number, strength = 0.85): void {
  const totalPixels = width * height;
  if (width <= 0 || height <= 0 || sourceData.length < totalPixels * 4 || resultData.length < totalPixels * 4) {
    throw new Error('Invalid image buffers supplied to matte refinement.');
  }
  const amount = Math.max(0, Math.min(1, strength));
  if (amount === 0) return;

  // Preserve the model's alpha mask exactly; only RGB edge colors are refined.
  const alpha = new Uint8Array(totalPixels);
  for (let p = 0; p < totalPixels; p++) alpha[p] = resultData[p * 4 + 3];

  // Local sampling handles backgrounds that change color across the image.
  const radius = 4;
  const radiusSq = radius * radius;
  const transparentThreshold = 12;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const pixel = y * width + x;
      const offset = pixel * 4;
      const alphaByte = alpha[pixel];
      if (alphaByte < 48 || alphaByte > 247) continue;

      const a = alphaByte / 255;
      let totalWeight = 0;
      let bgR = 0;
      let bgG = 0;
      let bgB = 0;

      for (let dy = -radius; dy <= radius; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= height) continue;
        for (let dx = -radius; dx <= radius; dx++) {
          const distanceSq = dx * dx + dy * dy;
          if (distanceSq === 0 || distanceSq > radiusSq) continue;
          const nx = x + dx;
          if (nx < 0 || nx >= width) continue;

          const neighbor = ny * width + nx;
          if (alpha[neighbor] > transparentThreshold) continue;
          const neighborOffset = neighbor * 4;
          const weight = 1 / (1 + distanceSq);
          bgR += sourceData[neighborOffset] * weight;
          bgG += sourceData[neighborOffset + 1] * weight;
          bgB += sourceData[neighborOffset + 2] * weight;
          totalWeight += weight;
        }
      }

      if (totalWeight < 0.08) continue;
      bgR /= totalWeight;
      bgG /= totalWeight;
      bgB /= totalWeight;

      const correction = amount * Math.min(1, totalWeight / 0.45);
      for (let channel = 0; channel < 3; channel++) {
        const observed = sourceData[offset + channel];
        const background = channel === 0 ? bgR : channel === 1 ? bgG : bgB;
        const recovered = Math.max(0, Math.min(255, (observed - background * (1 - a)) / a));
        resultData[offset + channel] = Math.round(
          resultData[offset + channel] + (recovered - resultData[offset + channel]) * correction
        );
      }
    }
  }
}
