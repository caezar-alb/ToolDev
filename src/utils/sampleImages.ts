/**
 * Programmatic realistic sample image generator for testing hair and tree foliage matting
 */

export function generateTreeSample(): File {
  const canvas = document.createElement('canvas');
  canvas.width = 600;
  canvas.height = 600;
  const ctx = canvas.getContext('2d')!;

  // 1. Sky Background (Bright blue sky with soft white clouds)
  const skyGrad = ctx.createLinearGradient(0, 0, 0, 600);
  skyGrad.addColorStop(0, '#5ea8f5');
  skyGrad.addColorStop(0.6, '#93c5fd');
  skyGrad.addColorStop(1, '#e0f2fe');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, 600, 600);

  // Fluffy clouds in background
  ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
  ctx.beginPath();
  ctx.arc(150, 120, 50, 0, Math.PI * 2);
  ctx.arc(200, 110, 65, 0, Math.PI * 2);
  ctx.arc(260, 125, 45, 0, Math.PI * 2);
  ctx.arc(440, 90, 55, 0, Math.PI * 2);
  ctx.arc(490, 85, 70, 0, Math.PI * 2);
  ctx.fill();

  // 2. Trunk and branches (Dark wood bark)
  ctx.fillStyle = '#4a2c11';
  ctx.beginPath();
  ctx.moveTo(270, 600);
  ctx.quadraticCurveTo(285, 420, 290, 320);
  ctx.quadraticCurveTo(305, 420, 330, 600);
  ctx.fill();

  // Secondary branches spreading out
  ctx.strokeStyle = '#3e230b';
  ctx.lineCap = 'round';

  const drawBranch = (startX: number, startY: number, endX: number, endY: number, width: number) => {
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.lineTo(endX, endY);
    ctx.stroke();
  };

  drawBranch(290, 350, 170, 250, 14);
  drawBranch(170, 250, 90, 200, 8);
  drawBranch(170, 250, 130, 170, 7);

  drawBranch(300, 330, 420, 230, 15);
  drawBranch(420, 230, 500, 180, 9);
  drawBranch(420, 230, 440, 140, 7);

  drawBranch(295, 300, 300, 160, 12);
  drawBranch(300, 160, 240, 100, 7);
  drawBranch(300, 160, 360, 90, 7);

  // 3. Hundreds of individual leaves with holes of sky between them!
  const leafColors = ['#15803d', '#16a34a', '#22c55e', '#14532d', '#4ade80', '#65a30d'];

  // Seeded random for consistent realistic clusters
  let seed = 42;
  const rand = () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };

  const clusters = [
    { cx: 120, cy: 190, r: 85, density: 70 },
    { cx: 200, cy: 160, r: 75, density: 60 },
    { cx: 300, cy: 120, r: 90, density: 85 },
    { cx: 400, cy: 150, r: 80, density: 65 },
    { cx: 480, cy: 180, r: 75, density: 60 },
    { cx: 250, cy: 230, r: 70, density: 55 },
    { cx: 350, cy: 220, r: 70, density: 55 },
  ];

  clusters.forEach((cl) => {
    for (let i = 0; i < cl.density; i++) {
      const angle = rand() * Math.PI * 2;
      const dist = rand() * cl.r;
      // Skip some spots so the blue sky shines through between leaves
      if (rand() > 0.85) continue;

      const lx = cl.cx + Math.cos(angle) * dist;
      const ly = cl.cy + Math.sin(angle) * dist;
      const leafColor = leafColors[Math.floor(rand() * leafColors.length)];

      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(rand() * Math.PI * 2);

      // Draw leaf shape
      ctx.fillStyle = leafColor;
      ctx.beginPath();
      ctx.ellipse(0, 0, 7 + rand() * 5, 4 + rand() * 3, 0, 0, Math.PI * 2);
      ctx.fill();

      // Leaf vein
      ctx.strokeStyle = 'rgba(0,0,0,0.2)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(-6, 0);
      ctx.lineTo(6, 0);
      ctx.stroke();

      ctx.restore();
    }
  });

  return dataUrlToFile(canvas.toDataURL('image/png'), 'arvore-com-folhas-e-ceu.png');
}

export function generateHairSample(): File {
  const canvas = document.createElement('canvas');
  canvas.width = 500;
  canvas.height = 500;
  const ctx = canvas.getContext('2d')!;

  // Light studio background
  const bgGrad = ctx.createRadialGradient(250, 200, 40, 250, 250, 320);
  bgGrad.addColorStop(0, '#f8fafc');
  bgGrad.addColorStop(1, '#cbd5e1');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, 500, 500);

  // Head silhouette
  ctx.fillStyle = '#fbcfe8';
  ctx.beginPath();
  ctx.ellipse(250, 270, 75, 105, 0, 0, Math.PI * 2);
  ctx.fill();

  // Neck and shoulders
  ctx.beginPath();
  ctx.moveTo(215, 360);
  ctx.lineTo(160, 500);
  ctx.lineTo(340, 500);
  ctx.lineTo(285, 360);
  ctx.fill();

  // Hair Base (Brown / Dark Amber)
  ctx.fillStyle = '#29180c';
  ctx.beginPath();
  ctx.ellipse(250, 230, 95, 115, 0, 0, Math.PI * 2);
  ctx.fill();

  // Fine Hair Strands blowing outwards with semi-transparency
  const strandColors = ['#1c0f08', '#2d180b', '#3d2010', '#543018', '#6b3d1f', '#854d27'];

  let seed = 101;
  const rand = () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };

  // Draw 240 fine delicate hair strands blowing left and right
  for (let i = 0; i < 240; i++) {
    const side = rand() > 0.5 ? 1 : -1;
    const startY = 160 + rand() * 180;
    const startX = 250 + side * (75 + rand() * 20);

    const length = 40 + rand() * 65;
    const endX = startX + side * length;
    const endY = startY + (rand() - 0.25) * 40;
    const cpX = startX + side * (length * 0.55);
    const cpY = startY + (rand() - 0.4) * 35;

    ctx.strokeStyle = strandColors[Math.floor(rand() * strandColors.length)];
    ctx.lineWidth = 0.8 + rand() * 1.5;
    ctx.globalAlpha = 0.4 + rand() * 0.5;

    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.quadraticCurveTo(cpX, cpY, endX, endY);
    ctx.stroke();
  }

  ctx.globalAlpha = 1.0;

  return dataUrlToFile(canvas.toDataURL('image/png'), 'cabelo-fios-finos.png');
}

function dataUrlToFile(dataUrl: string, filename: string): File {
  const arr = dataUrl.split(',');
  const mime = arr[0].match(/:(.*?);/)![1];
  const bstr = atob(arr[1]);
  let n = bstr.length;
  const u8arr = new Uint8Array(n);
  while (n--) {
    u8arr[n] = bstr.charCodeAt(n);
  }
  return new File([u8arr], filename, { type: mime });
}
