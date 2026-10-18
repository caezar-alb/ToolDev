/**
 * Simulation and benchmark script for Anti-Halo & Edge Defringe algorithm
 */

function colorDistSq(r1: number, g1: number, b1: number, r2: number, g2: number, b2: number): number {
  return (r1 - r2) ** 2 + (g1 - g2) ** 2 + (b1 - b2) ** 2;
}

interface Pixel {
  r: number;
  g: number;
  b: number;
  a: number;
}

// Create a 1D synthetic edge:
// Background (white 255, 255, 255) -> Boundary (contaminated) -> Foreground (dark brown hair 45, 38, 35)
function runSimulation() {
  const width = 10;
  const height = 1;
  const data = new Uint8ClampedArray(width * 4);

  // Pixel 0, 1: Background (transparent after cutout, but original was white)
  // Pixel 2: Outer edge of hair (alpha 60, color 230, 225, 220 - heavily bleached by white bg)
  // Pixel 3: Mid edge of hair (alpha 140, color 180, 165, 155 - bleached)
  // Pixel 4: Inner edge of hair (alpha 220, color 110, 95, 85 - bleached)
  // Pixel 5: Outer solid hair (alpha 255, color 70, 58, 50 - slight spill)
  // Pixel 6..9: Deep solid hair (alpha 255, color 45, 38, 35)

  const pixels = [
    { r: 255, g: 255, b: 255, a: 0 },
    { r: 255, g: 255, b: 255, a: 0 },
    { r: 230, g: 225, b: 220, a: 60 },
    { r: 180, g: 165, b: 155, a: 140 },
    { r: 110, g: 95, b: 85, a: 220 },
    { r: 70, g: 58, b: 50, a: 255 },
    { r: 45, g: 38, b: 35, a: 255 },
    { r: 45, g: 38, b: 35, a: 255 },
    { r: 45, g: 38, b: 35, a: 255 },
    { r: 45, g: 38, b: 35, a: 255 },
  ];

  for (let i = 0; i < width; i++) {
    data[i * 4] = pixels[i].r;
    data[i * 4 + 1] = pixels[i].g;
    data[i * 4 + 2] = pixels[i].b;
    data[i * 4 + 3] = pixels[i].a;
  }

  console.log("Original contaminated pixels:");
  for (let i = 2; i <= 5; i++) {
    console.log(`Pixel ${i}: RGB(${data[i*4]}, ${data[i*4+1]}, ${data[i*4+2]}), Alpha=${data[i*4+3]}`);
  }
}

runSimulation();
