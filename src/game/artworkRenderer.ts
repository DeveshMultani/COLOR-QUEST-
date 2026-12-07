import type { RegionData } from '../types/game.ts';

/**
 * Renders crisp color-blocked artwork onto an HTMLCanvasElement (using vector Path2D when available,
 * with bitmap fallback) and returns a PNG/JPEG/WebP data URL.
 */
export function renderArtworkDataUrl(options: {
  width: number;
  height: number;
  regions: RegionData[];
  regionMap?: Int32Array;
  boundaryMap?: Uint8Array;
  maxEdge?: number;
  mode?: 'target' | 'filled' | 'puzzle-outline';
  showOutlines?: boolean;
  showNumbers?: boolean;
  mimeType?: 'image/png' | 'image/webp' | 'image/jpeg';
  quality?: number;
}): string | null {
  const {
    width,
    height,
    regions,
    regionMap,
    boundaryMap,
    maxEdge = 900,
    mode = 'target',
    showOutlines = true,
    showNumbers = false,
    mimeType = 'image/png',
    quality = 0.9,
  } = options;

  if (typeof document === 'undefined' || width <= 0 || height <= 0 || regions.length === 0) {
    return null;
  }

  const scale = maxEdge / Math.max(width, height);
  const cw = Math.max(1, Math.round(width * scale));
  const ch = Math.max(1, Math.round(height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#FCFAF6';
  ctx.fillRect(0, 0, cw, ch);

  const hasAllPaths =
    typeof Path2D !== 'undefined' && regions.every(r => Boolean(r.svgPath));

  if (hasAllPaths) {
    ctx.save();
    ctx.scale(scale, scale);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    for (const r of regions) {
      if (!r.svgPath) continue;
      const p = new Path2D(r.svgPath);
      if (mode === 'target') {
        ctx.fillStyle = r.targetColorHex;
      } else if (mode === 'filled') {
        ctx.fillStyle = r.filledColorHex || r.targetColorHex;
      } else {
        // Faint translucent tint inside clean puzzle-outline preview so users clearly inspect segmentation
        ctx.fillStyle = r.targetColorHex;
      }
      ctx.fill(p, 'evenodd');

      if (showOutlines) {
        ctx.lineWidth = mode === 'puzzle-outline' ? 0.75 : 0.45;
        ctx.strokeStyle =
          mode === 'puzzle-outline' ? 'rgba(24, 24, 27, 0.72)' : 'rgba(17, 17, 19, 0.25)';
        ctx.stroke(p);
      } else {
        ctx.lineWidth = 0.35;
        ctx.strokeStyle = mode === 'filled' ? r.filledColorHex || r.targetColorHex : r.targetColorHex;
        ctx.stroke(p);
      }
    }
    ctx.restore();
  } else if (regionMap) {
    const offscreen = document.createElement('canvas');
    offscreen.width = width;
    offscreen.height = height;
    const offCtx = offscreen.getContext('2d');
    if (offCtx) {
      const imgData = offCtx.createImageData(width, height);
      const colorByRegion = new Map<number, [number, number, number]>();
      for (const r of regions) {
        const hex = (mode === 'filled' ? r.filledColorHex || r.targetColorHex : r.targetColorHex).replace('#', '');
        colorByRegion.set(r.id, [
          parseInt(hex.substring(0, 2), 16) || 120,
          parseInt(hex.substring(2, 4), 16) || 120,
          parseInt(hex.substring(4, 6), 16) || 120,
        ]);
      }

      for (let i = 0; i < width * height; i++) {
        const idx = i * 4;
        const c = colorByRegion.get(regionMap[i]) || [248, 246, 242];
        imgData.data[idx] = c[0];
        imgData.data[idx + 1] = c[1];
        imgData.data[idx + 2] = c[2];
        imgData.data[idx + 3] = 255;
        if (showOutlines && boundaryMap && boundaryMap[i] === 1) {
          imgData.data[idx] = 28;
          imgData.data[idx + 1] = 26;
          imgData.data[idx + 2] = 32;
        }
      }
      offCtx.putImageData(imgData, 0, 0);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(offscreen, 0, 0, cw, ch);
    }
  }

  if (showNumbers) {
    const minDist = 20;
    const placed: { x: number; y: number }[] = [];
    const sorted = [...regions].sort((a, b) => b.pixelCount - a.pixelCount);
    const badgeR = Math.max(8, Math.round(7.5 * scale));
    const fontPx = Math.max(9, Math.round(8.5 * scale));

    for (const r of sorted) {
      const bx = r.centerX * scale;
      const by = r.centerY * scale;
      if (placed.some(p => Math.hypot(p.x - bx, p.y - by) < minDist)) continue;
      placed.push({ x: bx, y: by });

      ctx.save();
      ctx.beginPath();
      ctx.arc(bx, by, badgeR, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(21, 23, 29, 0.84)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.lineWidth = Math.max(1, 0.8 * scale);
      ctx.stroke();

      ctx.fillStyle = '#F8F8FA';
      ctx.font = `700 ${fontPx}px 'Plus Jakarta Sans', system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${r.targetColorIndex + 1}`, bx, by + 0.5);
      ctx.restore();
    }
  }

  return canvas.toDataURL(mimeType, quality);
}

/**
 * Crops/frames an uploaded HTMLImageElement according to the user's chosen aspect preset and fit mode
 * before segmentation & preview.
 */
export function renderFramedImage(
  img: HTMLImageElement,
  aspectPreset: 'original' | '1:1' | '4:3' | '16:9',
  fitMode: 'cover' | 'contain'
): Promise<HTMLImageElement> {
  const natW = img.naturalWidth || img.width || 400;
  const natH = img.naturalHeight || img.height || 400;

  if (aspectPreset === 'original') {
    return Promise.resolve(img);
  }

  const ratioMap: Record<'1:1' | '4:3' | '16:9', number> = {
    '1:1': 1,
    '4:3': 4 / 3,
    '16:9': 16 / 9,
  };
  const targetRatio = ratioMap[aspectPreset];
  const baseLong = Math.min(1200, Math.max(natW, natH, 600));
  const outW = targetRatio >= 1 ? baseLong : Math.round(baseLong * targetRatio);
  const outH = targetRatio >= 1 ? Math.round(baseLong / targetRatio) : baseLong;

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return Promise.resolve(img);

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, outW, outH);

  const imgRatio = natW / natH;
  if (fitMode === 'cover') {
    let sx = 0,
      sy = 0,
      sw = natW,
      sh = natH;
    if (imgRatio > targetRatio) {
      sw = natH * targetRatio;
      sx = (natW - sw) / 2;
    } else {
      sh = natW / targetRatio;
      sy = (natH - sh) / 2;
    }
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outW, outH);
  } else {
    let dw = outW,
      dh = outH,
      dx = 0,
      dy = 0;
    if (imgRatio > targetRatio) {
      dh = outW / imgRatio;
      dy = (outH - dh) / 2;
    } else {
      dw = outH * imgRatio;
      dx = (outW - dw) / 2;
    }
    ctx.drawImage(img, 0, 0, natW, natH, dx, dy, dw, dh);
  }

  return new Promise((resolve, reject) => {
    const outImg = new Image();
    outImg.onload = () => resolve(outImg);
    outImg.onerror = () => reject(new Error('Failed to crop/frame image.'));
    outImg.src = canvas.toDataURL('image/png');
  });
}
