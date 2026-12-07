import test from 'node:test';
import assert from 'node:assert/strict';
import { colorDistance, createSwatch, generateHarmonicPalette } from './colorMath.ts';
import {
  cleanQuantMap,
  prefilterImageAdaptive,
  extractDominantColorsFromData,
  segmentImageFromPixels,
  DIFFICULTY_CONFIGS,
} from './segmentationCore.ts';

function createSolidCanvasBuffer(w: number, h: number, r: number, g: number, b: number): Uint8ClampedArray {
  const buf = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < buf.length; i += 4) {
    buf[i] = r;
    buf[i + 1] = g;
    buf[i + 2] = b;
    buf[i + 3] = 255;
  }
  return buf;
}

function setPixel(buf: Uint8ClampedArray, w: number, x: number, y: number, r: number, g: number, b: number) {
  const idx = (y * w + x) * 4;
  buf[idx] = r;
  buf[idx + 1] = g;
  buf[idx + 2] = b;
  buf[idx + 3] = 255;
}

// 1. Dominant white background + small vivid green icon (repro of the critical regression!)
function buildWhiteBgSmallGreenSubject(w: number, h: number): Uint8ClampedArray {
  const buf = createSolidCanvasBuffer(w, h, 250, 250, 250);
  const cx = w / 2;
  const cy = h / 2;
  const radius = Math.min(w, h) * 0.16; // ~8% area vs ~92% white background
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dist = Math.hypot(x - cx, y - cy);
      if (dist <= radius) {
        // White inner handset glyph inside emerald badge
        const inGlyph =
          Math.abs(x - cx + (y - cy) * 0.45) < radius * 0.22 &&
          Math.abs(y - cy) < radius * 0.48;
        if (inGlyph) {
          setPixel(buf, w, x, y, 255, 255, 255);
        } else {
          // WhatsApp green (#25D366 -> 37, 211, 102)
          setPixel(buf, w, x, y, 37, 211, 102);
        }
      }
    }
  }
  return buf;
}

// 2. Simple flat illustration with 4 crisp geometric zones
function buildFlatIllustration(w: number, h: number): Uint8ClampedArray {
  const buf = createSolidCanvasBuffer(w, h, 244, 239, 230); // warm paper background
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (x > 25 && x < 95 && y > 30 && y < 110) {
        setPixel(buf, w, x, y, 218, 68, 55); // coral rectangle
      } else if (Math.hypot(x - 150, y - 70) < 35) {
        setPixel(buf, w, x, y, 42, 118, 224); // cobalt circle
      } else if (x > 35 && x < 165 && y > 130 && y < 165) {
        setPixel(buf, w, x, y, 240, 186, 48); // gold bar
      }
    }
  }
  return buf;
}

// 3. Synthetic Portrait (backdrop, hair, skin highlight/midtone, eyes, shirt)
function buildSyntheticPortrait(w: number, h: number): Uint8ClampedArray {
  const buf = createSolidCanvasBuffer(w, h, 42, 54, 78); // studio slate backdrop
  const cx = w / 2;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      // Shoulders / jacket
      if (y > h * 0.68 && Math.abs(x - cx) < w * 0.36) {
        setPixel(buf, w, x, y, 128, 48, 86); // plum jacket
      }
      // Hair silhouette
      const hairDist = Math.hypot((x - cx) * 0.9, y - h * 0.36);
      if (hairDist < h * 0.24) {
        setPixel(buf, w, x, y, 36, 26, 22);
      }
      // Face oval
      const faceDist = Math.hypot((x - cx) * 1.15, y - h * 0.42);
      if (faceDist < h * 0.19) {
        const shade = x > cx ? -16 : 8;
        setPixel(buf, w, x, y, 228 + shade, 178 + shade, 146 + shade);
      }
      // Left & Right eye accents
      if (
        Math.hypot(x - (cx - 12), y - h * 0.39) < 4 ||
        Math.hypot(x - (cx + 12), y - h * 0.39) < 4
      ) {
        setPixel(buf, w, x, y, 24, 24, 30);
      }
    }
  }
  return buf;
}

// 4. Synthetic Landscape (blue sky gradient, bright sun, slate mountains, emerald hills)
function buildSyntheticLandscape(w: number, h: number): Uint8ClampedArray {
  const buf = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      // Sky gradient
      const t = y / h;
      let r = Math.round(70 + t * 90);
      let g = Math.round(145 + t * 65);
      let b = Math.round(235 - t * 20);

      // Sun disc
      if (Math.hypot(x - w * 0.78, y - h * 0.22) < Math.min(w, h) * 0.09) {
        r = 254;
        g = 224;
        b = 64;
      }

      // Mountain ridge
      const ridgeY = h * 0.56 - Math.abs(((x % 90) - 45)) * 0.65;
      if (y >= ridgeY && y < h * 0.68) {
        r = 96;
        g = 90;
        b = 112;
      }

      // Foreground emerald meadow
      if (y >= h * 0.68) {
        r = 38;
        g = 148;
        b = 76;
      }

      setPixel(buf, w, x, y, r, g, b);
    }
  }
  return buf;
}

// 5. Complex multicolor noisy photograph
function buildNoisyComplexTexture(w: number, h: number): Uint8ClampedArray {
  const buf = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const cx = x - w / 2;
      const cy = y - h / 2;
      const dist = Math.hypot(cx, cy);
      const noise = ((x * 73 + y * 139) % 29) - 14;

      let r = 24,
        g = 88,
        b = 152;
      if (dist < Math.min(w, h) * 0.24) {
        r = 225 - Math.round(dist * 0.6);
        g = 128 + Math.round((x / w) * 40);
        b = 64;
      } else if (y > h * 0.68) {
        r = 38 + ((x >> 2) % 2) * 18;
        g = 148;
        b = 72;
      } else if (x < w * 0.28 && y < h * 0.45) {
        r = 242;
        g = 198;
        b = 74;
      }

      buf[idx] = Math.max(0, Math.min(255, r + noise));
      buf[idx + 1] = Math.max(0, Math.min(255, g + noise));
      buf[idx + 2] = Math.max(0, Math.min(255, b + noise));
      buf[idx + 3] = 255;
    }
  }
  return buf;
}

// 6. Near-monochromatic grayscale study
function buildNearMonochromatic(w: number, h: number): Uint8ClampedArray {
  const buf = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const band = Math.floor((x / w) * 3);
      const val = band === 0 ? 54 : band === 1 ? 132 : 210;
      setPixel(buf, w, x, y, val, val + 2, val + 4);
    }
  }
  return buf;
}

test('colorDistance accurately measures sRGB color differences', () => {
  const red = { r: 255, g: 0, b: 0 };
  const darkRed = { r: 200, g: 0, b: 0 };
  const blue = { r: 0, g: 0, b: 255 };

  assert.ok(colorDistance(red, darkRed) < colorDistance(red, blue));
});

test('cleanQuantMap eliminates isolated pixel speckles', () => {
  const map = new Uint8Array([
    0, 0, 0, 0,
    0, 1, 0, 0,
    0, 0, 0, 0,
    0, 0, 0, 0,
  ]);
  const cleaned = cleanQuantMap(map, 4, 4, 1);
  assert.equal(cleaned[5], 0, 'Isolated single speckle must be absorbed by neighbors');
});

test('prefilterImageAdaptive reduces speckle variance while keeping distinct edges', () => {
  const w = 40;
  const h = 40;
  const raw = buildNoisyComplexTexture(w, h);
  const smoothed = prefilterImageAdaptive(raw, w, h, 'medium');
  assert.equal(smoothed.length, raw.length);

  let rawVar = 0;
  let smoothVar = 0;
  for (let x = w - 12; x < w - 3; x++) {
    const i1 = (6 * w + x) * 4;
    const i2 = (6 * w + x + 1) * 4;
    rawVar += Math.abs(raw[i1] - raw[i2]);
    smoothVar += Math.abs(smoothed[i1] - smoothed[i2]);
  }
  assert.ok(smoothVar < rawVar, `Expected smoothed variance (${smoothVar}) < raw (${rawVar})`);
});

test('Scenario 1: Dominant white background + small green subject preserves distinct colors and prevents 2-white collapse', () => {
  const w = 200;
  const h = 200;
  const pixels = buildWhiteBgSmallGreenSubject(w, h);
  const palette = extractDominantColorsFromData(pixels, 6);
  const res = segmentImageFromPixels(pixels, w, h, 'easy', palette);

  const greenRegions = res.regions.filter(r => {
    const hex = r.targetColorHex.replace('#', '');
    const rCh = parseInt(hex.slice(0, 2), 16);
    const gCh = parseInt(hex.slice(2, 4), 16);
    const bCh = parseInt(hex.slice(4, 6), 16);
    return gCh - rCh > 45 && gCh - bCh > 25;
  });

  assert.ok(res.regions.length >= 2, 'Should keep separate subject and background regions');
  assert.ok(greenRegions.length >= 1, 'Small vibrant green subject must NOT be merged into white');
  assert.ok(res.qualityReport.distinctPaletteColors >= 2, 'Palette must retain >= 2 distinct colors');
  assert.equal(res.qualityReport.hasColorCollapse, false, 'Quality guard must report no color collapse');
});

test('Scenario 2: Simple flat illustration preserves coral, cobalt, gold, and paper regions cleanly', () => {
  const w = 200;
  const h = 190;
  const pixels = buildFlatIllustration(w, h);
  const palette = extractDominantColorsFromData(pixels, 6);
  const res = segmentImageFromPixels(pixels, w, h, 'easy', palette);

  const distinctHexes = new Set(res.regions.map(r => r.targetColorHex.toUpperCase()));
  assert.ok(distinctHexes.size >= 4, `Expected >= 4 flat illustration colors, got ${distinctHexes.size}`);
  assert.equal(res.qualityReport.passed, true);
});

test('Scenario 3: Portrait preserves distinct skin, hair, backdrop, and clothing compartments', () => {
  const w = 180;
  const h = 180;
  const pixels = buildSyntheticPortrait(w, h);
  const palette = extractDominantColorsFromData(pixels, 7);
  const res = segmentImageFromPixels(pixels, w, h, 'medium', palette);

  assert.ok(res.qualityReport.distinctPaletteColors >= 3, 'Portrait should preserve >= 3 distinct palette tones');
  assert.ok(res.regions.length >= 4, 'Portrait should produce separate figure & backdrop regions');
  assert.equal(res.qualityReport.hasColorCollapse, false);
});

test('Scenario 4: Landscape keeps bright sun distinct from sky gradient, mountain, and meadow', () => {
  const w = 200;
  const h = 160;
  const pixels = buildSyntheticLandscape(w, h);
  const palette = extractDominantColorsFromData(pixels, 7);
  const res = segmentImageFromPixels(pixels, w, h, 'medium', palette);

  const hasYellowSun = res.regions.some(r => {
    const hex = r.targetColorHex.replace('#', '');
    const rv = parseInt(hex.slice(0, 2), 16);
    const gv = parseInt(hex.slice(2, 4), 16);
    const bv = parseInt(hex.slice(4, 6), 16);
    return rv > 180 && gv > 165 && bv < 130;
  });

  assert.ok(hasYellowSun, 'Bright sun disc must remain separate from surrounding blue sky');
  assert.ok(res.qualityReport.distinctPaletteColors >= 3);
});

test('Scenario 5: Complex noisy multicolor photo stays bounded across difficulties and scales with detailScale', () => {
  const w = 180;
  const h = 150;
  const pixels = buildNoisyComplexTexture(w, h);
  const palette = extractDominantColorsFromData(pixels, 6);
  assert.ok(palette.length >= 3, 'Should extract multiple perceptual colors');

  const easy = segmentImageFromPixels(pixels, w, h, 'easy', palette, { detailScale: 0.7 });
  const medium = segmentImageFromPixels(pixels, w, h, 'medium', palette, { detailScale: 1.0 });
  const hard = segmentImageFromPixels(pixels, w, h, 'hard', palette, { detailScale: 1.3 });

  assert.ok(
    easy.regions.length >= 2 && easy.regions.length <= DIFFICULTY_CONFIGS.easy.targetMaxRegions + 4,
    `Easy region count (${easy.regions.length}) should stay bounded`
  );
  assert.ok(
    medium.regions.length <= DIFFICULTY_CONFIGS.medium.targetMaxRegions + 6,
    `Medium region count (${medium.regions.length}) should stay bounded`
  );
  assert.ok(
    hard.regions.length <= DIFFICULTY_CONFIGS.hard.targetMaxRegions + 35,
    `Hard region count (${hard.regions.length}) should stay bounded`
  );
  assert.ok(
    hard.regions.length >= easy.regions.length,
    `Higher difficulty + detailScale (${hard.regions.length}) should yield >= regions vs simplified Easy (${easy.regions.length})`
  );

  for (const r of easy.regions) {
    assert.ok(r.svgPath && r.svgPath.includes('M') && r.svgPath.includes('Z'), `Region ${r.id} missing closed svgPath`);
    assert.ok(r.pixelCount > 0, `Region ${r.id} must have positive area`);
  }
});

test('Scenario 6: Near-monochromatic source passes validation cleanly without false collapse warnings', () => {
  const w = 150;
  const h = 120;
  const pixels = buildNearMonochromatic(w, h);
  const palette = extractDominantColorsFromData(pixels, 5);
  const res = segmentImageFromPixels(pixels, w, h, 'easy', palette);

  assert.equal(res.qualityReport.sourceHasMultiColor, false);
  assert.equal(res.qualityReport.passed, true);
  assert.ok(res.regions.length >= 2);
});

test('Scenario 7: Thin lettering and logo strokes on dark background are preserved', () => {
  const w = 220;
  const h = 160;
  // Dark slate background
  const pixels = createSolidCanvasBuffer(w, h, 20, 24, 32);
  // Draw thin bright lettering strokes (e.g., "Bk")
  for (let y = 40; y < 120; y++) {
    for (let x = 60; x < 80; x++) {
      setPixel(pixels, w, x, y, 240, 240, 248); // vertical bar of B/k
    }
    for (let x = 120; x < 140; x++) {
      setPixel(pixels, w, x, y, 240, 240, 248); // vertical bar of k
    }
  }
  for (let x = 80; x < 110; x++) {
    setPixel(pixels, w, x, 78, 240, 240, 248); // diagonal/horizontal stroke
  }

  const palette = extractDominantColorsFromData(pixels, 6);
  const res = segmentImageFromPixels(pixels, w, h, 'medium', palette);

  assert.ok(res.regions.length >= 2, 'Should preserve both background and lettering regions');
  const brightRegions = res.regions.filter(r => {
    const hex = r.targetColorHex.replace('#', '');
    const rv = parseInt(hex.slice(0, 2), 16);
    return rv > 180;
  });
  assert.ok(brightRegions.length >= 1, 'Thin lettering strokes must not be lost or deleted');
});

test('generateHarmonicPalette anchors harmony to chromatic subject and preserves brightness hierarchy', () => {
  const paperWhite = createSwatch({ r: 250, g: 250, b: 250 }, 'white');
  const vividGreen = createSwatch({ r: 37, g: 211, b: 102 }, 'green');
  const darkInk = createSwatch({ r: 24, g: 28, b: 36 }, 'ink');

  const warm = generateHarmonicPalette([paperWhite, vividGreen, darkInk], 'warm', 3);
  assert.equal(warm.length, 3);
  // Brightest swatch should remain noticeably brighter than darkest swatch
  const luma0 = warm[0].rgb.r + warm[0].rgb.g + warm[0].rgb.b;
  const luma2 = warm[2].rgb.r + warm[2].rgb.g + warm[2].rgb.b;
  assert.ok(luma0 > luma2, 'Harmonic output should preserve descending lightness hierarchy');
});

test('PRESETS contains 4 rich vector artworks with valid dimensions and SVG URIs', async () => {
  const { PRESETS } = await import('./imageSegmentation.ts');
  assert.strictEqual(PRESETS.length, 4);

  for (const preset of PRESETS) {
    assert.ok(preset.name.length > 3);
    assert.ok(preset.width >= 300);
    assert.ok(preset.height >= 300);
    assert.ok(preset.svgDataUri.startsWith('data:image/svg+xml'));
  }
});
