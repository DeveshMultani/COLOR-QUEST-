import type { ColorRGB, ColorCMYK, ColorHSV, ColorOKLab, ColorSwatch, ColorSchemeType } from '../types/game.ts';

export function rgbToHex(rgb: ColorRGB): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  const r = clamp(rgb.r).toString(16).padStart(2, '0');
  const g = clamp(rgb.g).toString(16).padStart(2, '0');
  const b = clamp(rgb.b).toString(16).padStart(2, '0');
  return `#${r}${g}${b}`.toUpperCase();
}

export function hexToRgb(hex: string): ColorRGB {
  let cleanHex = hex.replace(/^#/, '').trim();
  if (cleanHex.length === 3) {
    cleanHex = cleanHex.split('').map(c => c + c).join('');
  }
  const intVal = parseInt(cleanHex, 16);
  if (isNaN(intVal) || cleanHex.length !== 6) {
    return { r: 128, g: 128, b: 128 };
  }
  return {
    r: (intVal >> 16) & 255,
    g: (intVal >> 8) & 255,
    b: intVal & 255,
  };
}

export function rgbToHsv(rgb: ColorRGB): ColorHSV {
  const rNorm = Math.max(0, Math.min(255, rgb.r)) / 255;
  const gNorm = Math.max(0, Math.min(255, rgb.g)) / 255;
  const bNorm = Math.max(0, Math.min(255, rgb.b)) / 255;

  const max = Math.max(rNorm, gNorm, bNorm);
  const min = Math.min(rNorm, gNorm, bNorm);
  const delta = max - min;

  let h = 0;
  if (delta > 0.00001) {
    if (max === rNorm) {
      h = ((gNorm - bNorm) / delta) % 6;
    } else if (max === gNorm) {
      h = (bNorm - rNorm) / delta + 2;
    } else {
      h = (rNorm - gNorm) / delta + 4;
    }
    h = Math.round(h * 60);
    if (h < 0) h += 360;
  }

  const s = max === 0 ? 0 : Math.round((delta / max) * 100);
  const v = Math.round(max * 100);

  return { h, s, v };
}

export function hsvToRgb(hsv: ColorHSV): ColorRGB {
  const h = ((hsv.h % 360) + 360) % 360;
  const s = Math.max(0, Math.min(100, hsv.s)) / 100;
  const v = Math.max(0, Math.min(100, hsv.v)) / 100;

  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;

  let r1 = 0, g1 = 0, b1 = 0;
  if (h >= 0 && h < 60) {
    r1 = c; g1 = x; b1 = 0;
  } else if (h >= 60 && h < 120) {
    r1 = x; g1 = c; b1 = 0;
  } else if (h >= 120 && h < 180) {
    r1 = 0; g1 = c; b1 = x;
  } else if (h >= 180 && h < 240) {
    r1 = 0; g1 = x; b1 = c;
  } else if (h >= 240 && h < 300) {
    r1 = x; g1 = 0; b1 = c;
  } else {
    r1 = c; g1 = 0; b1 = x;
  }

  return {
    r: Math.round((r1 + m) * 255),
    g: Math.round((g1 + m) * 255),
    b: Math.round((b1 + m) * 255),
  };
}

/**
 * Standard Additive RGB to Subtractive CMYK conversion.
 */
export function rgbToCmyk(rgb: ColorRGB): ColorCMYK {
  const rNorm = Math.max(0, Math.min(255, rgb.r)) / 255;
  const gNorm = Math.max(0, Math.min(255, rgb.g)) / 255;
  const bNorm = Math.max(0, Math.min(255, rgb.b)) / 255;

  const kNorm = 1 - Math.max(rNorm, gNorm, bNorm);
  if (kNorm >= 0.9999) {
    return { c: 0, m: 0, y: 0, k: 100 };
  }

  const c = Math.round(((1 - rNorm - kNorm) / (1 - kNorm)) * 100);
  const m = Math.round(((1 - gNorm - kNorm) / (1 - kNorm)) * 100);
  const y = Math.round(((1 - bNorm - kNorm) / (1 - kNorm)) * 100);
  const k = Math.round(kNorm * 100);

  return {
    c: Math.max(0, Math.min(100, c)),
    m: Math.max(0, Math.min(100, m)),
    y: Math.max(0, Math.min(100, y)),
    k: Math.max(0, Math.min(100, k)),
  };
}

/**
 * Subtractive CMYK to Additive RGB conversion.
 */
export function cmykToRgb(cmyk: ColorCMYK): ColorRGB {
  const cNorm = Math.max(0, Math.min(100, cmyk.c)) / 100;
  const mNorm = Math.max(0, Math.min(100, cmyk.m)) / 100;
  const yNorm = Math.max(0, Math.min(100, cmyk.y)) / 100;
  const kNorm = Math.max(0, Math.min(100, cmyk.k)) / 100;

  const r = Math.round(255 * (1 - cNorm) * (1 - kNorm));
  const g = Math.round(255 * (1 - mNorm) * (1 - kNorm));
  const b = Math.round(255 * (1 - yNorm) * (1 - kNorm));

  return {
    r: Math.max(0, Math.min(255, r)),
    g: Math.max(0, Math.min(255, g)),
    b: Math.max(0, Math.min(255, b)),
  };
}

function srgbToLinear(c: number): number {
  const v = Math.max(0, Math.min(255, c)) / 255;
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

function linearToSrgb(c: number): number {
  const clamped = Math.max(0, Math.min(1, c));
  const v = clamped <= 0.0031308 ? 12.92 * clamped : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
  return Math.round(v * 255);
}

/**
 * Converts sRGB to Bjorn Ottosson's perceptual OKLab color space.
 */
export function rgbToOklab(rgb: ColorRGB): ColorOKLab {
  const r = srgbToLinear(rgb.r);
  const g = srgbToLinear(rgb.g);
  const b = srgbToLinear(rgb.b);

  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);

  return {
    L: 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
    a: 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
    b: 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s,
  };
}

/**
 * Converts OKLab back to clamped sRGB.
 */
export function oklabToRgb(lab: ColorOKLab): ColorRGB {
  const l_ = lab.L + 0.3963377774 * lab.a + 0.2158037573 * lab.b;
  const m_ = lab.L - 0.1055613458 * lab.a - 0.0638541728 * lab.b;
  const s_ = lab.L - 0.0894841775 * lab.a - 1.2914855480 * lab.b;

  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;

  const r = +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const b = -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s;

  return {
    r: linearToSrgb(r),
    g: linearToSrgb(g),
    b: linearToSrgb(b),
  };
}

/**
 * Perceptual Euclidean distance in OKLab (scaled roughly 0..100 for ergonomics).
 */
export function oklabDistance(c1: ColorOKLab, c2: ColorOKLab): number {
  const dL = c1.L - c2.L;
  const da = c1.a - c2.a;
  const db = c1.b - c2.b;
  return Math.sqrt(dL * dL + da * da + db * db) * 100;
}

/**
 * Documented Warm classification:
 * Hues in [330, 360] or [0, 80] (Crimson, Red, Orange, Amber, Warm Yellow).
 */
export function isWarmHue(hue: number): boolean {
  const h = ((hue % 360) + 360) % 360;
  return h >= 330 || h <= 80;
}

/**
 * Documented Cool classification:
 * Hues in [90, 270] (Emerald, Green, Cyan, Azure, Cobalt, Deep Blue).
 */
export function isCoolHue(hue: number): boolean {
  const h = ((hue % 360) + 360) % 360;
  return h >= 90 && h <= 270;
}

/**
 * Redmean perceptual color distance metric.
 */
export function colorDistance(c1: ColorRGB, c2: ColorRGB): number {
  const rMean = (c1.r + c2.r) / 2;
  const dR = c1.r - c2.r;
  const dG = c1.g - c2.g;
  const dB = c1.b - c2.b;
  const weightR = 2 + rMean / 256;
  const weightG = 4.0;
  const weightB = 2 + (255 - rMean) / 256;
  return Math.sqrt(weightR * dR * dR + weightG * dG * dG + weightB * dB * dB);
}

/**
 * Checks if two colors are perceptually equivalent within a tolerance.
 */
export function areColorsEqual(c1: string | ColorRGB, c2: string | ColorRGB, tolerance = 18): boolean {
  const rgb1 = typeof c1 === 'string' ? hexToRgb(c1) : c1;
  const rgb2 = typeof c2 === 'string' ? hexToRgb(c2) : c2;
  return colorDistance(rgb1, rgb2) <= tolerance;
}

/**
 * Assigns an intuitive educational name to a color based on HSV values.
 */
export function getColorName(rgb: ColorRGB): string {
  const hsv = rgbToHsv(rgb);
  const { h, s, v } = hsv;

  if (v < 12) return 'Obsidian Black';
  if (s < 10) {
    if (v > 90) return 'Pure Alabaster';
    if (v > 70) return 'Silver Mist';
    if (v > 40) return 'Neutral Slate';
    return 'Deep Charcoal';
  }

  if (h >= 345 || h < 12) {
    if (v < 45) return 'Crimson Shadow';
    if (s < 50) return 'Rose Quartz';
    return 'Ruby Vermilion';
  }
  if (h >= 12 && h < 42) {
    if (v < 50) return 'Burnt Sienna';
    if (s < 60) return 'Warm Terracotta';
    return 'Solar Tangerine';
  }
  if (h >= 42 && h < 68) {
    if (s < 50) return 'Champagne Gold';
    return 'Sunlit Amber';
  }
  if (h >= 68 && h < 155) {
    if (v < 45) return 'Forest Pine';
    if (s < 45) return 'Sage Mint';
    return 'Emerald Oasis';
  }
  if (h >= 155 && h < 205) {
    if (s < 45) return 'Glacier Teal';
    return 'Vibrant Cyan';
  }
  if (h >= 205 && h < 255) {
    if (v < 45) return 'Midnight Abyss';
    if (s < 50) return 'Steel Cobalt';
    return 'Azure Horizon';
  }
  if (h >= 255 && h < 290) {
    if (v < 45) return 'Imperial Indigo';
    return 'Royal Violet';
  }
  if (h >= 290 && h < 345) {
    if (v < 45) return 'Deep Mulberry';
    return 'Prismatic Magenta';
  }
  return 'Prismatic Tint';
}

export function createSwatch(rgb: ColorRGB, id: string): ColorSwatch {
  const hex = rgbToHex(rgb);
  const cmyk = rgbToCmyk(rgb);
  const hsv = rgbToHsv(rgb);
  const isWarm = isWarmHue(hsv.h);
  const name = getColorName(rgb);

  const tempDesc = isWarm ? 'Warm radiant tone' : 'Cool serene tone';
  const desc = `${name} (${tempDesc}) · Hue ${hsv.h}° at ${hsv.s}% saturation.`;

  return {
    id,
    name,
    hex,
    rgb,
    cmyk,
    hsv,
    isWarm,
    description: desc,
  };
}

/**
 * Generates an educational palette according to one of the 5 requested colour schemes,
 * plus preserves original extracted palette when scheme === 'original'.
 * Picks the most chromatic dominant swatch as the harmony anchor so neutral backgrounds
 * never force monochromatic/complementary palettes to default hue 0.
 */
export function generateHarmonicPalette(
  dominantSwatches: ColorSwatch[],
  scheme: ColorSchemeType,
  targetCount = 6
): ColorSwatch[] {
  if (dominantSwatches.length === 0) {
    return [
      createSwatch({ r: 239, g: 68, b: 68 }, 'swatch-1'),
      createSwatch({ r: 59, g: 130, b: 246 }, 'swatch-2'),
      createSwatch({ r: 34, g: 197, b: 94 }, 'swatch-3'),
      createSwatch({ r: 234, g: 179, b: 8 }, 'swatch-4'),
    ];
  }

  if (scheme === 'original') {
    return dominantSwatches.slice(0, Math.max(dominantSwatches.length, targetCount));
  }

  // Pick most vibrant chromatic swatch as root hue anchor (avoiding neutral white/black)
  const primary =
    [...dominantSwatches].sort((a, b) => b.hsv.s * b.hsv.v - a.hsv.s * a.hsv.v)[0] ||
    dominantSwatches[0];
  const baseH = primary.hsv.s >= 12 ? primary.hsv.h : 258;
  const baseS = primary.hsv.s > 22 ? Math.min(90, primary.hsv.s) : 72;
  const baseV = primary.hsv.v > 35 && primary.hsv.v < 94 ? primary.hsv.v : 78;

  const actualCount = Math.max(2, Math.min(8, targetCount));
  const result: ColorSwatch[] = [];

  switch (scheme) {
    case 'monochromatic': {
      const steps = [
        { s: Math.max(10, baseS - 48), v: Math.min(97, baseV + 20) },
        { s: Math.max(22, baseS - 25), v: Math.min(92, baseV + 12) },
        { s: baseS, v: baseV },
        { s: Math.min(95, baseS + 10), v: Math.max(36, baseV - 20) },
        { s: Math.max(40, baseS - 5), v: Math.max(24, baseV - 42) },
        { s: Math.min(100, baseS + 15), v: Math.max(15, baseV - 58) },
        { s: Math.max(8, baseS - 55), v: 98 },
        { s: Math.min(98, baseS + 18), v: 20 },
      ];
      for (let i = 0; i < Math.min(actualCount, steps.length); i++) {
        const rgb = hsvToRgb({ h: baseH, s: steps[i].s, v: steps[i].v });
        result.push(createSwatch(rgb, `mono-${i + 1}`));
      }
      break;
    }

    case 'complementary': {
      const compH = (baseH + 180) % 360;
      const hues = [baseH, compH];
      const variations = [
        { hueIdx: 0, s: baseS, v: baseV },
        { hueIdx: 1, s: baseS, v: baseV },
        { hueIdx: 0, s: Math.max(18, baseS - 35), v: Math.min(96, baseV + 16) },
        { hueIdx: 1, s: Math.max(18, baseS - 35), v: Math.min(96, baseV + 16) },
        { hueIdx: 0, s: Math.min(95, baseS + 10), v: Math.max(28, baseV - 30) },
        { hueIdx: 1, s: Math.min(95, baseS + 10), v: Math.max(28, baseV - 30) },
        { hueIdx: 0, s: Math.max(12, baseS - 50), v: 95 },
        { hueIdx: 1, s: Math.min(98, baseS + 14), v: 22 },
      ];
      for (let i = 0; i < Math.min(actualCount, variations.length); i++) {
        const v = variations[i];
        const rgb = hsvToRgb({ h: hues[v.hueIdx], s: v.s, v: v.v });
        result.push(createSwatch(rgb, `comp-${i + 1}`));
      }
      break;
    }

    case 'analogous': {
      const hLeft = (baseH - 34 + 360) % 360;
      const hCenter = baseH;
      const hRight = (baseH + 34) % 360;
      const triplets = [
        { h: hLeft, s: baseS, v: baseV },
        { h: hCenter, s: baseS, v: baseV },
        { h: hRight, s: baseS, v: baseV },
        { h: hLeft, s: Math.max(20, baseS - 30), v: Math.min(96, baseV + 16) },
        { h: hCenter, s: Math.min(95, baseS + 10), v: Math.max(30, baseV - 28) },
        { h: hRight, s: Math.max(24, baseS - 20), v: Math.min(92, baseV + 12) },
        { h: hCenter, s: Math.max(12, baseS - 45), v: 96 },
        { h: hLeft, s: Math.min(95, baseS + 12), v: 24 },
      ];
      for (let i = 0; i < Math.min(actualCount, triplets.length); i++) {
        const t = triplets[i];
        const rgb = hsvToRgb({ h: t.h, s: t.s, v: t.v });
        result.push(createSwatch(rgb, `ana-${i + 1}`));
      }
      break;
    }

    case 'warm': {
      const warmSpecs = [
        { h: 355, s: 78, v: 86 },
        { h: 18, s: 82, v: 92 },
        { h: 38, s: 76, v: 95 },
        { h: 52, s: 52, v: 97 },
        { h: 8, s: 86, v: 58 },
        { h: 338, s: 70, v: 68 },
        { h: 28, s: 35, v: 96 },
        { h: 2, s: 88, v: 36 },
      ];
      for (let i = 0; i < Math.min(actualCount, warmSpecs.length); i++) {
        const w = warmSpecs[i];
        const rgb = hsvToRgb({ h: w.h, s: w.s, v: w.v });
        result.push(createSwatch(rgb, `warm-${i + 1}`));
      }
      break;
    }

    case 'cool': {
      const coolSpecs = [
        { h: 145, s: 72, v: 78 },
        { h: 178, s: 76, v: 82 },
        { h: 202, s: 74, v: 92 },
        { h: 224, s: 78, v: 74 },
        { h: 248, s: 68, v: 64 },
        { h: 192, s: 32, v: 96 },
        { h: 230, s: 82, v: 38 },
        { h: 122, s: 64, v: 60 },
      ];
      for (let i = 0; i < Math.min(actualCount, coolSpecs.length); i++) {
        const c = coolSpecs[i];
        const rgb = hsvToRgb({ h: c.h, s: c.s, v: c.v });
        result.push(createSwatch(rgb, `cool-${i + 1}`));
      }
      break;
    }
  }

  // Order from lightest tint to deepest shadow so light areas remain bright across scheme switches
  return result.sort((a, b) => rgbToOklab(b.rgb).L - rgbToOklab(a.rgb).L);
}
