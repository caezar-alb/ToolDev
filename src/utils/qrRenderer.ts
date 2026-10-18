import QRCode from 'qrcode';

export interface QrRenderOptions {
  text: string;
  size: number;
  dotStyle: 'squares' | 'dots' | 'rounded' | 'diamond';
  colorType: 'solid' | 'gradient';
  primaryColor: string;
  gradientSecondaryColor: string;
  backgroundColor: string;
  transparentBg: boolean;
  
  // Center logo
  logoImage?: HTMLImageElement | null;
  logoSizePercent: number; // 15 to 30
  logoShape: 'circle' | 'rounded' | 'square';
  logoBgColor: string;

  // Frame and Badge
  frameText?: string;
  frameStyle: 'none' | 'bottom-badge' | 'top-banner' | 'card';

  // 3D Rendering on canvas
  is3D: boolean;
}

/**
 * Render custom styled QR Code onto an HTMLCanvasElement
 */
export async function renderCustomQr(
  canvas: HTMLCanvasElement,
  options: QrRenderOptions
): Promise<void> {
  const qr = QRCode.create(options.text || 'https://tooldev.com.br', {
    errorCorrectionLevel: 'H', // Maximum 30% error correction for reliable logo scan
  });

  const matrix = qr.modules;
  const moduleCount = matrix.size;

  // Layout sizing
  const baseQrSize = options.size;
  const padding = options.frameStyle !== 'none' ? Math.round(baseQrSize * 0.12) : Math.round(baseQrSize * 0.08);
  const bottomFrameHeight = options.frameStyle === 'bottom-badge' || options.frameStyle === 'card' ? 70 : 0;
  const topFrameHeight = options.frameStyle === 'top-banner' ? 60 : 0;

  const totalWidth = baseQrSize + padding * 2;
  const totalHeight = baseQrSize + padding * 2 + bottomFrameHeight + topFrameHeight;

  // If 3D render is enabled on canvas, create extra canvas space for isometric extrusion and shadows
  if (options.is3D) {
    canvas.width = Math.round(totalWidth * 1.3);
    canvas.height = Math.round(totalHeight * 1.3);
  } else {
    canvas.width = totalWidth;
    canvas.height = totalHeight;
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // If 3D mode, apply 3D transformation and isometric extrusion
  if (options.is3D) {
    ctx.save();
    // Center isometric projection
    ctx.translate(canvas.width / 2, canvas.height / 2 + 10);
    ctx.transform(1, -0.22, 0.35, 0.85, 0, 0);
    ctx.translate(-totalWidth / 2, -totalHeight / 2);

    // Draw realistic 3D Extrusion Slab (multiple bevel layers)
    const slabDepth = 24;
    for (let d = slabDepth; d > 0; d--) {
      ctx.fillStyle = d === slabDepth ? 'rgba(0, 0, 0, 0.35)' : `rgba(15, 23, 42, ${0.4 + (d / slabDepth) * 0.5})`;
      drawRoundedRect(ctx, 0, d, totalWidth, totalHeight, 24);
      ctx.fill();
    }
  }

  // Draw card background
  if (!options.transparentBg) {
    ctx.fillStyle = options.backgroundColor;
    drawRoundedRect(ctx, 0, 0, totalWidth, totalHeight, 20);
    ctx.fill();

    // Subtle border
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  // Draw top banner frame if requested
  if (options.frameStyle === 'top-banner' && options.frameText) {
    ctx.fillStyle = options.primaryColor;
    ctx.beginPath();
    ctx.roundRect(padding, padding / 2, totalWidth - padding * 2, 42, 8);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 15px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(options.frameText.toUpperCase(), totalWidth / 2, padding / 2 + 21);
  }

  // QR Modules drawing zone
  const qrStartX = padding;
  const qrStartY = padding + topFrameHeight;
  const moduleSize = baseQrSize / moduleCount;

  // Setup gradient or solid fill
  let moduleFill: string | CanvasGradient = options.primaryColor;
  if (options.colorType === 'gradient') {
    const grad = ctx.createLinearGradient(qrStartX, qrStartY, qrStartX + baseQrSize, qrStartY + baseQrSize);
    grad.addColorStop(0, options.primaryColor);
    grad.addColorStop(1, options.gradientSecondaryColor);
    moduleFill = grad;
  }

  // Calculate center logo exclusion zone in module coordinates
  const logoPercent = (options.logoImage ? options.logoSizePercent : 0) / 100;
  const logoModulesCount = Math.ceil(moduleCount * logoPercent);
  const logoModuleStart = Math.floor((moduleCount - logoModulesCount) / 2);
  const logoModuleEnd = logoModuleStart + logoModulesCount;

  // Draw QR Modules
  ctx.fillStyle = moduleFill;

  for (let r = 0; r < moduleCount; r++) {
    for (let c = 0; c < moduleCount; c++) {
      const isDark = matrix.get(r, c);
      if (!isDark) continue;

      // Check if module is within center logo zone
      if (
        options.logoImage &&
        r >= logoModuleStart - 1 &&
        r <= logoModuleEnd &&
        c >= logoModuleStart - 1 &&
        c <= logoModuleEnd
      ) {
        continue; // Skip center area for logo
      }

      const x = qrStartX + c * moduleSize;
      const y = qrStartY + r * moduleSize;

      // Draw module by style
      if (options.dotStyle === 'dots') {
        ctx.beginPath();
        ctx.arc(x + moduleSize / 2, y + moduleSize / 2, (moduleSize / 2) * 0.9, 0, Math.PI * 2);
        ctx.fill();
      } else if (options.dotStyle === 'rounded') {
        ctx.beginPath();
        ctx.roundRect(x + 0.5, y + 0.5, moduleSize - 1, moduleSize - 1, moduleSize * 0.35);
        ctx.fill();
      } else if (options.dotStyle === 'diamond') {
        ctx.beginPath();
        ctx.moveTo(x + moduleSize / 2, y);
        ctx.lineTo(x + moduleSize, y + moduleSize / 2);
        ctx.lineTo(x + moduleSize / 2, y + moduleSize);
        ctx.lineTo(x, y + moduleSize / 2);
        ctx.closePath();
        ctx.fill();
      } else {
        // Standard squares
        ctx.fillRect(x, y, moduleSize, moduleSize);
      }
    }
  }

  // Draw Central Logo if present
  if (options.logoImage) {
    const logoPixelSize = baseQrSize * logoPercent;
    const logoX = qrStartX + (baseQrSize - logoPixelSize) / 2;
    const logoY = qrStartY + (baseQrSize - logoPixelSize) / 2;

    const pad = Math.max(6, Math.round(logoPixelSize * 0.12));
    const plateX = logoX - pad;
    const plateY = logoY - pad;
    const plateSize = logoPixelSize + pad * 2;

    // Protective backdrop plate
    ctx.fillStyle = options.logoBgColor || '#ffffff';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.15)';
    ctx.shadowBlur = 10;

    if (options.logoShape === 'circle') {
      ctx.beginPath();
      ctx.arc(plateX + plateSize / 2, plateY + plateSize / 2, plateSize / 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = options.primaryColor;
      ctx.lineWidth = 2.5;
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.roundRect(plateX, plateY, plateSize, plateSize, 12);
      ctx.fill();
      ctx.strokeStyle = options.primaryColor;
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }

    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;

    // Draw the logo centered inside the plate
    ctx.save();
    if (options.logoShape === 'circle') {
      ctx.beginPath();
      ctx.arc(logoX + logoPixelSize / 2, logoY + logoPixelSize / 2, logoPixelSize / 2, 0, Math.PI * 2);
      ctx.clip();
    }
    ctx.drawImage(options.logoImage, logoX, logoY, logoPixelSize, logoPixelSize);
    ctx.restore();
  }

  // Draw bottom badge / frame text if requested
  if ((options.frameStyle === 'bottom-badge' || options.frameStyle === 'card') && options.frameText) {
    const badgeY = qrStartY + baseQrSize + 18;

    ctx.fillStyle = options.primaryColor;
    ctx.beginPath();
    ctx.roundRect(padding, badgeY, totalWidth - padding * 2, 40, 10);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(options.frameText.toUpperCase(), totalWidth / 2, badgeY + 20);
  }

  // Restore 3D context if applicable
  if (options.is3D) {
    ctx.restore();
  }
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}
