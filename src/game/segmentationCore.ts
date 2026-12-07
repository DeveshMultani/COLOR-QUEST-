import type {
  RegionData,
  ColorSwatch,
  GameDifficulty,
  ColorOKLab,
  SegmentationQualityReport,
} from '../types/game.ts';
import { createSwatch, hexToRgb, rgbToOklab, oklabDistance } from './colorMath.ts';

export interface SegmentationOptions {
  /** 0.65 (coarse/simplified) to 1.35 (finer detail), default 1.0 */
  detailScale?: number;
  /** Tightens perceptual boundaries to prevent cross-hue merging */
  strictColorGuard?: boolean;
  /** Internal recursion guard for automatic collapse recovery */
  isRecoveryPass?: boolean;
}

export interface CoreSegmentationResult {
  width: number;
  height: number;
  regions: RegionData[];
  regionMap: Int32Array;
  boundaryMap: Uint8Array;
  dominantSwatches: ColorSwatch[];
  usedPaletteIndices?: number[];
  qualityReport: SegmentationQualityReport;
}

export interface DifficultyConfig {
  targetMinRegions: number;
  targetMaxRegions: number;
  minAreaRatio: number;
  minAreaFloor: number;
  bilateralPasses: number;
  bilateralRadius: number;
  colorThreshold: number;
  modePasses: number;
  edgeGradThreshold: number;
  paletteClusters: number;
  processingMaxDim: number;
}

export const DIFFICULTY_CONFIGS: Record<GameDifficulty, DifficultyConfig> = {
  easy: {
    targetMinRegions: 18,
    targetMaxRegions: 35,
    minAreaRatio: 0.0026,
    minAreaFloor: 70,
    bilateralPasses: 2,
    bilateralRadius: 2,
    colorThreshold: 40,
    modePasses: 1,
    edgeGradThreshold: 74,
    paletteClusters: 8,
    processingMaxDim: 340,
  },
  medium: {
    targetMinRegions: 35,
    targetMaxRegions: 65,
    minAreaRatio: 0.0011,
    minAreaFloor: 38,
    bilateralPasses: 2,
    bilateralRadius: 2,
    colorThreshold: 32,
    modePasses: 1,
    edgeGradThreshold: 58,
    paletteClusters: 10,
    processingMaxDim: 390,
  },
  hard: {
    targetMinRegions: 65,
    targetMaxRegions: 110,
    minAreaRatio: 0.00045,
    minAreaFloor: 18,
    bilateralPasses: 1,
    bilateralRadius: 2,
    colorThreshold: 22,
    modePasses: 1,
    edgeGradThreshold: 44,
    paletteClusters: 12,
    processingMaxDim: 440,
  },
};

export interface SourceColorAnalysis {
  sourceChromaticColors: number;
  sourceDistinctClusters: number;
  sourceHasMultiColor: boolean;
  chromaticPixelRatio: number;
  totalOpaquePixels: number;
}

/**
 * Analyzes perceptual color diversity in raw RGBA pixels so the pipeline knows
 * whether an image genuinely contains multiple distinct colors vs monochromatic tones.
 */
export function analyzeSourceColors(imgData: Uint8ClampedArray): SourceColorAnalysis {
  const bins = new Map<number, { r: number; g: number; b: number; count: number }>();
  let totalOpaque = 0;
  let chromaticPixels = 0;

  for (let i = 0; i < imgData.length; i += 4) {
    if (imgData[i + 3] < 128) continue;
    totalOpaque++;
    const r = imgData[i];
    const g = imgData[i + 1];
    const b = imgData[i + 2];

    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    if (maxC - minC >= 24 && maxC >= 28) {
      chromaticPixels++;
    }

    const binKey = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    const existing = bins.get(binKey);
    if (existing) {
      existing.count++;
      existing.r += r;
      existing.g += g;
      existing.b += b;
    } else {
      bins.set(binKey, { r, g, b, count: 1 });
    }
  }

  if (totalOpaque === 0) {
    return {
      sourceChromaticColors: 0,
      sourceDistinctClusters: 0,
      sourceHasMultiColor: false,
      chromaticPixelRatio: 0,
      totalOpaquePixels: 0,
    };
  }

  const significantFloor = Math.max(8, Math.round(totalOpaque * 0.0025));
  const points = Array.from(bins.values())
    .filter(b => b.count >= significantFloor)
    .map(b => {
      const rgb = {
        r: Math.round(b.r / b.count),
        g: Math.round(b.g / b.count),
        b: Math.round(b.b / b.count),
      };
      const lab = rgbToOklab(rgb);
      const chroma = Math.hypot(lab.a, lab.b);
      return { lab, chroma, count: b.count };
    })
    .sort((a, b) => b.count - a.count);

  const distinctLabs: ColorOKLab[] = [];
  const chromaticDistinctLabs: ColorOKLab[] = [];

  for (const p of points) {
    let minD = Infinity;
    for (const d of distinctLabs) {
      const dist = oklabDistance(p.lab, d);
      if (dist < minD) minD = dist;
    }
    if (minD >= 11) {
      distinctLabs.push(p.lab);
    }

    if (p.chroma >= 0.045) {
      let minChromaD = Infinity;
      for (const cd of chromaticDistinctLabs) {
        const dist = oklabDistance(p.lab, cd);
        if (dist < minChromaD) minChromaD = dist;
      }
      if (minChromaD >= 11) {
        chromaticDistinctLabs.push(p.lab);
      }
    }
  }

  const chromaticPixelRatio = chromaticPixels / totalOpaque;
  const sourceHasMultiColor =
    distinctLabs.length >= 2 && (chromaticDistinctLabs.length >= 1 || chromaticPixelRatio >= 0.015);

  return {
    sourceChromaticColors: chromaticDistinctLabs.length,
    sourceDistinctClusters: distinctLabs.length,
    sourceHasMultiColor,
    chromaticPixelRatio,
    totalOpaquePixels: totalOpaque,
  };
}

/**
 * Edge-preserving bilateral spatial-color filter + chroma-safe vector outlier cleanup.
 * Preserves sharp crisp object boundaries (logos, outlines, eyes) while denoising photographic grain.
 */
export function prefilterImageAdaptive(
  srcData: Uint8ClampedArray,
  width: number,
  height: number,
  difficulty: GameDifficulty = 'medium',
  detailScale = 1.0
): Uint8ClampedArray {
  const cfg = DIFFICULTY_CONFIGS[difficulty];
  const clampedScale = Math.max(0.65, Math.min(1.35, detailScale));
  let current: Uint8ClampedArray = new Uint8ClampedArray(srcData);
  const next = new Uint8ClampedArray(srcData.length);

  const radius = cfg.bilateralRadius;
  const colorThreshold = Math.round(cfg.colorThreshold / Math.pow(clampedScale, 0.55));
  const passes = clampedScale >= 1.2 ? Math.max(1, cfg.bilateralPasses - 1) : cfg.bilateralPasses;

  for (let pass = 0; pass < passes; pass++) {
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const centerIdx = (y * width + x) * 4;
        const cR = current[centerIdx];
        const cG = current[centerIdx + 1];
        const cB = current[centerIdx + 2];

        let sumR = 0,
          sumG = 0,
          sumB = 0,
          weight = 0;

        for (let dy = -radius; dy <= radius; dy++) {
          const ny = y + dy;
          if (ny < 0 || ny >= height) continue;
          for (let dx = -radius; dx <= radius; dx++) {
            const nx = x + dx;
            if (nx < 0 || nx >= width) continue;

            const nIdx = (ny * width + nx) * 4;
            const nR = current[nIdx];
            const nG = current[nIdx + 1];
            const nB = current[nIdx + 2];

            const dColor = Math.abs(cR - nR) + Math.abs(cG - nG) + Math.abs(cB - nB);
            if (dColor <= colorThreshold) {
              const w = colorThreshold - dColor + 4;
              sumR += nR * w;
              sumG += nG * w;
              sumB += nB * w;
              weight += w;
            }
          }
        }

        if (weight > 0) {
          next[centerIdx] = Math.round(sumR / weight);
          next[centerIdx + 1] = Math.round(sumG / weight);
          next[centerIdx + 2] = Math.round(sumB / weight);
          next[centerIdx + 3] = current[centerIdx + 3];
        } else {
          next[centerIdx] = cR;
          next[centerIdx + 1] = cG;
          next[centerIdx + 2] = cB;
          next[centerIdx + 3] = current[centerIdx + 3];
        }
      }
    }
    current = new Uint8ClampedArray(next);
  }

  // Vector outlier speckle filter: only replaces true isolated 1px outliers (< 2 similar neighbors)
  // while leaving crisp 2px strokes and high-contrast illustration lines completely untouched.
  const dst = new Uint8ClampedArray(current.length);
  const rVec = new Uint8Array(9);
  const gVec = new Uint8Array(9);
  const bVec = new Uint8Array(9);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const centerIdx = (y * width + x) * 4;
      const cR = current[centerIdx];
      const cG = current[centerIdx + 1];
      const cB = current[centerIdx + 2];

      let count = 0;
      let similarNeighbors = 0;

      for (let dy = -1; dy <= 1; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= height) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          if (nx < 0 || nx >= width) continue;

          const nIdx = (ny * width + nx) * 4;
          const nR = current[nIdx];
          const nG = current[nIdx + 1];
          const nB = current[nIdx + 2];
          rVec[count] = nR;
          gVec[count] = nG;
          bVec[count] = nB;
          count++;

          if (dx !== 0 || dy !== 0) {
            if (Math.abs(cR - nR) + Math.abs(cG - nG) + Math.abs(cB - nB) <= 52) {
              similarNeighbors++;
            }
          }
        }
      }

      if (similarNeighbors >= 2) {
        dst[centerIdx] = cR;
        dst[centerIdx + 1] = cG;
        dst[centerIdx + 2] = cB;
        dst[centerIdx + 3] = current[centerIdx + 3];
      } else {
        // Choose vector medoid (actual pixel minimizing sum of L1 distances to neighborhood)
        let bestIdx = 0;
        let bestDistSum = Infinity;
        for (let i = 0; i < count; i++) {
          let distSum = 0;
          for (let j = 0; j < count; j++) {
            distSum +=
              Math.abs(rVec[i] - rVec[j]) +
              Math.abs(gVec[i] - gVec[j]) +
              Math.abs(bVec[i] - bVec[j]);
          }
          if (distSum < bestDistSum) {
            bestDistSum = distSum;
            bestIdx = i;
          }
        }
        dst[centerIdx] = rVec[bestIdx];
        dst[centerIdx + 1] = gVec[bestIdx];
        dst[centerIdx + 2] = bVec[bestIdx];
        dst[centerIdx + 3] = current[centerIdx + 3];
      }
    }
  }

  return dst;
}

/**
 * Extracts perceptually distinct dominant colors using salience-weighted OKLab K-Means++.
 * - Protects vibrant minority foreground colors on large white/dark backgrounds.
 * - Includes dark inks/outlines rather than discarding near-black bins.
 * - Deduplicates near-identical background shades so white/gray backgrounds never hog palette slots.
 */
export function extractDominantColorsFromData(
  imgData: Uint8ClampedArray,
  clusterCount = 6
): ColorSwatch[] {
  const bins = new Map<number, { r: number; g: number; b: number; count: number }>();
  let totalOpaque = 0;

  for (let i = 0; i < imgData.length; i += 4) {
    if (imgData[i + 3] < 128) continue;
    totalOpaque++;
    const r = imgData[i];
    const g = imgData[i + 1];
    const b = imgData[i + 2];

    const binKey = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    const existing = bins.get(binKey);
    if (existing) {
      existing.count++;
      existing.r += r;
      existing.g += g;
      existing.b += b;
    } else {
      bins.set(binKey, { r, g, b, count: 1 });
    }
  }

  if (bins.size === 0 || totalOpaque === 0) {
    return [
      createSwatch({ r: 239, g: 68, b: 68 }, 'dom-1'),
      createSwatch({ r: 59, g: 130, b: 246 }, 'dom-2'),
      createSwatch({ r: 34, g: 197, b: 94 }, 'dom-3'),
      createSwatch({ r: 234, g: 179, b: 8 }, 'dom-4'),
    ];
  }

  interface ColorPoint {
    r: number;
    g: number;
    b: number;
    lab: ColorOKLab;
    chroma: number;
    count: number;
    salienceWeight: number;
  }

  const minSignificance = Math.max(4, Math.round(totalOpaque * 0.0008));
  const allPoints: ColorPoint[] = [];

  for (const b of bins.values()) {
    const rgb = {
      r: Math.round(b.r / b.count),
      g: Math.round(b.g / b.count),
      b: Math.round(b.b / b.count),
    };
    const lab = rgbToOklab(rgb);
    const chroma = Math.hypot(lab.a, lab.b);
    // Boost minority vibrant colors in K-Means++ seeding without letting 1px antialiasing fringe dominate
    const salienceWeight = Math.pow(Math.log10(b.count + 2), 0.72) * (1 + chroma * 14);
    allPoints.push({
      ...rgb,
      lab,
      chroma,
      count: b.count,
      salienceWeight,
    });
  }

  const significantPoints = allPoints.filter(p => p.count >= minSignificance);
  const colorPoints = (significantPoints.length >= 2 ? significantPoints : allPoints).sort(
    (a, b) => b.count - a.count
  );

  // Determine whether image has strong chromatic content vs genuinely monochromatic
  const maxChroma = colorPoints.reduce((m, p) => Math.max(m, p.chroma), 0);
  const minSeedSep = maxChroma >= 0.045 ? 7.8 : 6.0;

  // Seed #1: Most dominant cluster
  const centers: ColorOKLab[] = [colorPoints[0].lab];
  const candidatePool = colorPoints.slice(0, Math.min(colorPoints.length, 420));

  while (centers.length < clusterCount) {
    let bestLab: ColorOKLab | null = null;
    let maxScore = -1;

    for (const p of candidatePool) {
      let minDist = Infinity;
      for (const c of centers) {
        const d = oklabDistance(p.lab, c);
        if (d < minDist) minDist = d;
      }
      if (minDist < minSeedSep) continue;

      const score = minDist * p.salienceWeight;
      if (score > maxScore) {
        maxScore = score;
        bestLab = p.lab;
      }
    }

    if (!bestLab) break;
    centers.push(bestLab);
  }

  // Salience-balanced OKLab K-Means refinement (prevents gigantic neutral backgrounds from pulling
  // small colorful cluster centroids too far away, while maintaining true tonal accuracy)
  for (let iter = 0; iter < 10; iter++) {
    const sums = centers.map(() => ({ L: 0, a: 0, b: 0, weight: 0 }));

    for (const p of colorPoints) {
      let bestIdx = 0;
      let minD = Infinity;
      for (let c = 0; c < centers.length; c++) {
        const d = oklabDistance(p.lab, centers[c]);
        if (d < minD) {
          minD = d;
          bestIdx = c;
        }
      }
      const w = p.count * (1 + p.chroma * 4);
      sums[bestIdx].L += p.lab.L * w;
      sums[bestIdx].a += p.lab.a * w;
      sums[bestIdx].b += p.lab.b * w;
      sums[bestIdx].weight += w;
    }

    for (let c = 0; c < centers.length; c++) {
      if (sums[c].weight > 0) {
        centers[c] = {
          L: sums[c].L / sums[c].weight,
          a: sums[c].a / sums[c].weight,
          b: sums[c].b / sums[c].weight,
        };
      }
    }
  }

  // Map converged centroids to crisp representative pixel clusters and deduplicate close colors
  const pickedSwatches: { swatch: ColorSwatch; lab: ColorOKLab; chroma: number; count: number }[] = [];

  for (let c = 0; c < centers.length; c++) {
    let bestPoint = colorPoints[0];
    let minD = Infinity;
    for (const p of colorPoints) {
      const d = oklabDistance(p.lab, centers[c]);
      if (d < minD) {
        minD = d;
        bestPoint = p;
      }
    }

    const candidateSwatch = createSwatch(
      { r: bestPoint.r, g: bestPoint.g, b: bestPoint.b },
      `dom-${pickedSwatches.length + 1}`
    );

    const tooClose = pickedSwatches.some(existing => oklabDistance(existing.lab, bestPoint.lab) < 6.8);
    if (!tooClose) {
      pickedSwatches.push({
        swatch: candidateSwatch,
        lab: bestPoint.lab,
        chroma: bestPoint.chroma,
        count: bestPoint.count,
      });
    }
  }

  // Sort lightness high-to-low so background highlights and dark accents align deterministically with harmonic schemes
  pickedSwatches.sort((a, b) => b.lab.L - a.lab.L || a.swatch.hsv.h - b.swatch.hsv.h);

  return pickedSwatches.map((entry, idx) => ({
    ...entry.swatch,
    id: `dom-${idx + 1}`,
  }));
}

/**
 * 3x3 Majority Mode Filtering on the quantized map.
 * Uses conservative threshold (`maxVotes >= 6`) to eliminate single-pixel dust
 * while preserving 2px strokes and thin distinct accents.
 */
export function cleanQuantMap(
  quantMap: Uint8Array,
  width: number,
  height: number,
  paletteSize: number,
  passes = 1
): Uint8Array {
  let current = new Uint8Array(quantMap);
  const voteHistogram = new Uint16Array(Math.max(2, paletteSize + 1));

  for (let pass = 0; pass < passes; pass++) {
    const cleaned = new Uint8Array(current.length);

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const centerPos = y * width + x;
        const centerColor = current[centerPos];
        voteHistogram.fill(0);

        let sameNeighbors = 0;
        for (let dy = -1; dy <= 1; dy++) {
          const ny = y + dy;
          if (ny < 0 || ny >= height) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx;
            if (nx < 0 || nx >= width) continue;
            const colorIdx = current[ny * width + nx];
            if (colorIdx < voteHistogram.length) {
              voteHistogram[colorIdx]++;
            }
            if ((dx !== 0 || dy !== 0) && colorIdx === centerColor) {
              sameNeighbors++;
            }
          }
        }

        let majorityColor = centerColor;
        let maxVotes = 0;
        for (let c = 0; c < voteHistogram.length; c++) {
          if (voteHistogram[c] > maxVotes) {
            maxVotes = voteHistogram[c];
            majorityColor = c;
          }
        }

        cleaned[centerPos] =
          sameNeighbors === 0 || maxVotes >= 6 ? majorityColor : centerColor;
      }
    }
    current = cleaned;
  }

  return current;
}

class DisjointSet {
  parent: Int32Array;

  constructor(size: number) {
    this.parent = new Int32Array(size);
    for (let i = 0; i < size; i++) {
      this.parent[i] = i;
    }
  }

  find(i: number): number {
    let root = i;
    while (root !== this.parent[root]) {
      root = this.parent[root];
    }
    let curr = i;
    while (curr !== root) {
      const next = this.parent[curr];
      this.parent[curr] = root;
      curr = next;
    }
    return root;
  }

  union(i: number, j: number) {
    const rootI = this.find(i);
    const rootJ = this.find(j);
    if (rootI !== rootJ) {
      this.parent[rootI] = rootJ;
    }
  }
}

/**
 * Watertight Topological Half-Edge Contour Extraction + 2-Pass Chaikin Curve Smoothing.
 */
export function extractSmoothVectorPaths(
  regionMap: Int32Array,
  width: number,
  height: number
): Map<number, string> {
  const VW = width + 1;
  const encodeV = (vx: number, vy: number) => vy * VW + vx;

  interface DirectedEdge {
    from: number;
    to: number;
    leftRegion: number;
    rightRegion: number;
    dir: number;
    visited: boolean;
  }

  const edgesByRegion = new Map<number, DirectedEdge[]>();
  const degreeAtVertex = new Map<number, number>();

  const bumpDeg = (v: number) => degreeAtVertex.set(v, (degreeAtVertex.get(v) || 0) + 1);
  const addEdge = (from: number, to: number, rightRegion: number, leftRegion: number, dir: number) => {
    let list = edgesByRegion.get(rightRegion);
    if (!list) {
      list = [];
      edgesByRegion.set(rightRegion, list);
    }
    list.push({ from, to, leftRegion, rightRegion, dir, visited: false });
    bumpDeg(from);
    bumpDeg(to);
  };

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const r = regionMap[y * width + x];
      if (r <= 0) continue;

      const top = y > 0 ? regionMap[(y - 1) * width + x] : 0;
      const right = x < width - 1 ? regionMap[y * width + (x + 1)] : 0;
      const bottom = y < height - 1 ? regionMap[(y + 1) * width + x] : 0;
      const left = x > 0 ? regionMap[y * width + (x - 1)] : 0;

      if (top !== r) addEdge(encodeV(x, y), encodeV(x + 1, y), r, top, 0);
      if (right !== r) addEdge(encodeV(x + 1, y), encodeV(x + 1, y + 1), r, right, 1);
      if (bottom !== r) addEdge(encodeV(x + 1, y + 1), encodeV(x, y + 1), r, bottom, 2);
      if (left !== r) addEdge(encodeV(x, y + 1), encodeV(x, y), r, left, 3);
    }
  }

  const smoothedChainCache = new Map<string, [number, number][]>();

  const chaikinSmoothOpen = (
    pts: [number, number][],
    pinStart: boolean,
    pinEnd: boolean
  ): [number, number][] => {
    if (pts.length <= 2) return pts;
    let curr = pts;
    for (let pass = 0; pass < 2; pass++) {
      const out: [number, number][] = [];
      if (pinStart) out.push(curr[0]);
      for (let i = 0; i < curr.length - 1; i++) {
        const [x0, y0] = curr[i];
        const [x1, y1] = curr[i + 1];
        if (i > 0 || !pinStart) {
          out.push([0.75 * x0 + 0.25 * x1, 0.75 * y0 + 0.25 * y1]);
        }
        if (i < curr.length - 2 || !pinEnd) {
          out.push([0.25 * x0 + 0.75 * x1, 0.25 * y0 + 0.75 * y1]);
        }
      }
      if (pinEnd) out.push(curr[curr.length - 1]);
      curr = out;
    }
    return curr;
  };

  const chaikinSmoothClosed = (pts: [number, number][]): [number, number][] => {
    if (pts.length <= 3) return pts;
    let curr = pts;
    for (let pass = 0; pass < 2; pass++) {
      const out: [number, number][] = [];
      for (let i = 0; i < curr.length; i++) {
        const [x0, y0] = curr[i];
        const [x1, y1] = curr[(i + 1) % curr.length];
        out.push([0.75 * x0 + 0.25 * x1, 0.75 * y0 + 0.25 * y1]);
        out.push([0.25 * x0 + 0.75 * x1, 0.25 * y0 + 0.75 * y1]);
      }
      curr = out;
    }
    return curr;
  };

  const paths = new Map<number, string>();

  for (const [regionId, edges] of edgesByRegion.entries()) {
    const outMap = new Map<number, DirectedEdge[]>();
    for (const e of edges) {
      let arr = outMap.get(e.from);
      if (!arr) {
        arr = [];
        outMap.set(e.from, arr);
      }
      arr.push(e);
    }

    const loops: DirectedEdge[][] = [];

    for (const startEdge of edges) {
      if (startEdge.visited) continue;
      const loop: DirectedEdge[] = [];
      let curr: DirectedEdge | undefined = startEdge;

      while (curr && !curr.visited) {
        curr.visited = true;
        loop.push(curr);

        const nextCandidates = outMap.get(curr.to);
        if (!nextCandidates || nextCandidates.length === 0) break;

        let chosen: DirectedEdge | undefined;
        if (nextCandidates.length === 1) {
          if (!nextCandidates[0].visited) chosen = nextCandidates[0];
        } else {
          const order = [(curr.dir + 1) % 4, curr.dir, (curr.dir + 3) % 4, (curr.dir + 2) % 4];
          for (const targetDir of order) {
            const match = nextCandidates.find(c => !c.visited && c.dir === targetDir);
            if (match) {
              chosen = match;
              break;
            }
          }
        }
        curr = chosen;
      }

      if (loop.length >= 3) {
        loops.push(loop);
      }
    }

    const svgParts: string[] = [];

    for (const loop of loops) {
      const isJunction = (idx: number) => {
        const prev = loop[(idx - 1 + loop.length) % loop.length];
        const curr = loop[idx];
        const deg = degreeAtVertex.get(curr.from) || 0;
        return deg !== 4 || prev.leftRegion !== curr.leftRegion;
      };

      let firstJunction = -1;
      for (let i = 0; i < loop.length; i++) {
        if (isJunction(i)) {
          firstJunction = i;
          break;
        }
      }

      if (firstJunction === -1) {
        const rawPts: [number, number][] = loop.map(e => [e.from % VW, Math.floor(e.from / VW)]);
        const minR = Math.min(regionId, loop[0].leftRegion);
        const maxR = Math.max(regionId, loop[0].leftRegion);
        const minV = Math.min(...loop.map(e => e.from));
        const cacheKey = `loop:${minR}:${maxR}:${minV}:${loop.length}`;

        let smoothed = smoothedChainCache.get(cacheKey);
        if (!smoothed) {
          smoothed = chaikinSmoothClosed(rawPts);
          smoothedChainCache.set(cacheKey, smoothed);
        }

        if (smoothed.length > 0) {
          svgParts.push(
            `M${smoothed[0][0].toFixed(2)},${smoothed[0][1].toFixed(2)}` +
              smoothed
                .slice(1)
                .map(p => `L${p[0].toFixed(2)},${p[1].toFixed(2)}`)
                .join('') +
              'Z'
          );
        }
      } else {
        const loopPts: [number, number][] = [];
        let cursor = firstJunction;
        const n = loop.length;
        let walked = 0;

        while (walked < n) {
          const chainEdges: DirectedEdge[] = [loop[cursor]];
          walked++;
          let nextIdx = (cursor + 1) % n;
          while (walked < n && !isJunction(nextIdx)) {
            chainEdges.push(loop[nextIdx]);
            walked++;
            nextIdx = (nextIdx + 1) % n;
          }

          const startV = chainEdges[0].from;
          const endV = chainEdges[chainEdges.length - 1].to;
          const otherR = chainEdges[0].leftRegion;
          const isCanvasFrame = otherR === 0;

          if (isCanvasFrame || chainEdges.length <= 1) {
            for (const ce of chainEdges) {
              loopPts.push([ce.from % VW, Math.floor(ce.from / VW)]);
            }
          } else {
            const forward = regionId < otherR || (regionId === otherR && startV < endV);
            const minR = Math.min(regionId, otherR);
            const maxR = Math.max(regionId, otherR);
            const canonicalStart = forward ? startV : endV;
            const canonicalEnd = forward ? endV : startV;
            const cacheKey = `chain:${minR}:${maxR}:${canonicalStart}:${canonicalEnd}:${chainEdges.length}`;

            let smoothed = smoothedChainCache.get(cacheKey);
            if (!smoothed) {
              const pts: [number, number][] = [];
              if (forward) {
                for (const ce of chainEdges) {
                  pts.push([ce.from % VW, Math.floor(ce.from / VW)]);
                }
                pts.push([endV % VW, Math.floor(endV / VW)]);
              } else {
                pts.push([endV % VW, Math.floor(endV / VW)]);
                for (let k = chainEdges.length - 1; k >= 0; k--) {
                  const ce = chainEdges[k];
                  pts.push([ce.from % VW, Math.floor(ce.from / VW)]);
                }
              }
              smoothed = chaikinSmoothOpen(pts, true, true);
              smoothedChainCache.set(cacheKey, smoothed);
            }

            if (forward) {
              for (let k = 0; k < smoothed.length - 1; k++) {
                loopPts.push(smoothed[k]);
              }
            } else {
              for (let k = smoothed.length - 1; k >= 1; k--) {
                loopPts.push(smoothed[k]);
              }
            }
          }

          cursor = nextIdx;
        }

        if (loopPts.length >= 3) {
          svgParts.push(
            `M${loopPts[0][0].toFixed(2)},${loopPts[0][1].toFixed(2)}` +
              loopPts
                .slice(1)
                .map(p => `L${p[0].toFixed(2)},${p[1].toFixed(2)}`)
                .join('') +
              'Z'
          );
        }
      }
    }

    if (svgParts.length > 0) {
      paths.set(regionId, svgParts.join(' '));
    }
  }

  return paths;
}

/**
 * Validates segmentation output against source color richness to catch unexpected
 * monochromatic collapse or empty puzzles before gameplay begins.
 */
export function validateSegmentationQuality(
  sourceAnalysis: SourceColorAnalysis,
  regions: RegionData[],
  compactedPalette: ColorSwatch[],
  totalPixels: number,
  recoveredFromCollapse = false
): SegmentationQualityReport {
  const distinctPaletteColors = new Set(regions.map(r => r.targetColorIndex)).size;
  const maxRegionPixels = regions.reduce((m, r) => Math.max(m, r.pixelCount), 0);
  const largestRegionShare = totalPixels > 0 ? maxRegionPixels / totalPixels : 1;

  const warnings: string[] = [];

  if (regions.length === 0) {
    warnings.push('No playable regions were generated.');
  }

  const invalidMapping = regions.some(
    r => r.targetColorIndex < 0 || r.targetColorIndex >= compactedPalette.length
  );
  if (invalidMapping) {
    warnings.push('Region palette mapping mismatch detected.');
  }

  // Only flag collapse when source genuinely contains multiple well-separated colors
  const hasColorCollapse =
    regions.length === 0 ||
    (sourceAnalysis.sourceHasMultiColor &&
      (distinctPaletteColors < 2 || regions.length <= 1 || largestRegionShare > 0.992));

  if (hasColorCollapse) {
    warnings.push(
      'Distinct subject colors risked merging into background; try higher Detail or Medium/Hard complexity.'
    );
  }

  return {
    regionCount: regions.length,
    distinctPaletteColors,
    sourceChromaticColors: sourceAnalysis.sourceChromaticColors,
    sourceHasMultiColor: sourceAnalysis.sourceHasMultiColor,
    largestRegionShare: Number(largestRegionShare.toFixed(3)),
    hasColorCollapse,
    recoveredFromCollapse,
    passed: !hasColorCollapse && !invalidMapping && regions.length > 0,
    warnings,
  };
}

/**
 * Adaptive, Perceptually-Aware Image Segmentation Pipeline (DOM-free pure pixel computation).
 * - Protects minority vibrant subjects & clear perceptual boundaries in OKLab space.
 * - Preserves connected regions separately from palette color count.
 * - Adapts detail cleanly across Easy (15-30), Medium (30-58), and Hard (60-98) without
 *   over-merging simple multi-color images into monochromatic blocks.
 */
export function segmentImageFromPixels(
  rawImgData: Uint8ClampedArray,
  width: number,
  height: number,
  difficulty: GameDifficulty,
  palette: ColorSwatch[],
  options: SegmentationOptions = {}
): CoreSegmentationResult {
  const cfg = DIFFICULTY_CONFIGS[difficulty];
  const detailScale = Math.max(0.65, Math.min(1.35, options.detailScale ?? 1.0));
  const strictColorGuard = Boolean(options.strictColorGuard);
  const totalPixels = width * height;

  const sourceAnalysis = analyzeSourceColors(rawImgData);

  // Target count bounds adjusted smoothly by detailScale
  const targetMaxRegions = Math.max(
    8,
    Math.round(cfg.targetMaxRegions * detailScale)
  );
  const effectiveMinAreaRatio = cfg.minAreaRatio / Math.pow(detailScale, 1.15);
  const effectiveMinAreaFloor = Math.max(12, Math.round(cfg.minAreaFloor / detailScale));

  // 1. Edge-Preserving Pre-filtering
  const smoothedData = prefilterImageAdaptive(
    rawImgData,
    width,
    height,
    difficulty,
    strictColorGuard ? Math.max(1.2, detailScale) : detailScale
  );

  // 2. Structural Boundary & Edge Strength Detection
  const isOutline = new Uint8Array(totalPixels);
  const edgeStrength = new Uint8Array(totalPixels);
  let darkPixelCount = 0;

  for (let i = 0; i < totalPixels; i++) {
    const idx = i * 4;
    if (smoothedData[idx] < 24 && smoothedData[idx + 1] < 24 && smoothedData[idx + 2] < 24) {
      isOutline[i] = 1;
      darkPixelCount++;
    }
  }

  // Only treat dark pixels as draw-line outlines when they act as thin linework (0.5%..22%),
  // not when the entire dark night background is black!
  const hasDarkOutlines =
    darkPixelCount >= totalPixels * 0.006 && darkPixelCount <= totalPixels * 0.22;
  if (!hasDarkOutlines) {
    isOutline.fill(0);
  }

  const gradThreshold = strictColorGuard
    ? Math.max(36, cfg.edgeGradThreshold * 0.72)
    : Math.round(cfg.edgeGradThreshold / Math.pow(detailScale, 0.3));

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const pos = y * width + x;
      const idx = pos * 4;
      let maxGrad = 0;

      if (x < width - 1) {
        const rIdx = (pos + 1) * 4;
        const g =
          Math.abs(smoothedData[idx] - smoothedData[rIdx]) +
          Math.abs(smoothedData[idx + 1] - smoothedData[rIdx + 1]) +
          Math.abs(smoothedData[idx + 2] - smoothedData[rIdx + 2]);
        if (g > maxGrad) maxGrad = g;
      }
      if (y < height - 1) {
        const dIdx = (pos + width) * 4;
        const g =
          Math.abs(smoothedData[idx] - smoothedData[dIdx]) +
          Math.abs(smoothedData[idx + 1] - smoothedData[dIdx + 1]) +
          Math.abs(smoothedData[idx + 2] - smoothedData[dIdx + 2]);
        if (g > maxGrad) maxGrad = g;
      }

      edgeStrength[pos] = Math.min(255, Math.round(maxGrad / 3));

      if (!hasDarkOutlines && maxGrad > gradThreshold) {
        isOutline[pos] = 1;
      }
    }
  }

  // 3. Perceptual OKLab Quantization + Conservative Speckle Cleanup
  const safePalette =
    palette.length > 0
      ? palette
      : extractDominantColorsFromData(rawImgData, cfg.paletteClusters);
  const labPalette = safePalette.map(p => rgbToOklab(hexToRgb(p.hex)));
  const rawQuantMap = new Uint8Array(totalPixels);
  const pixelLabs: ColorOKLab[] = new Array(totalPixels);

  for (let i = 0; i < totalPixels; i++) {
    const idx = i * 4;
    const lab = rgbToOklab({
      r: smoothedData[idx],
      g: smoothedData[idx + 1],
      b: smoothedData[idx + 2],
    });
    pixelLabs[i] = lab;
    let bestIdx = 0;
    let minD = Infinity;
    for (let s = 0; s < labPalette.length; s++) {
      const d = oklabDistance(lab, labPalette[s]);
      if (d < minD) {
        minD = d;
        bestIdx = s;
      }
    }
    rawQuantMap[i] = bestIdx;
  }

  const quantMap = cleanQuantMap(
    rawQuantMap,
    width,
    height,
    safePalette.length,
    strictColorGuard ? 0 : cfg.modePasses
  );

  // 4. Boundary-Aware Connected Component Labeling (CCL)
  const labels = new Int32Array(totalPixels);
  const dsu = new DisjointSet(totalPixels + 2);
  let nextLabel = 1;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const pos = y * width + x;
      if (isOutline[pos]) continue;

      const colorVal = quantMap[pos];
      const upPos = (y - 1) * width + x;
      const leftPos = y * width + (x - 1);

      const hasUp = y > 0 && !isOutline[upPos] && quantMap[upPos] === colorVal;
      const hasLeft = x > 0 && !isOutline[leftPos] && quantMap[leftPos] === colorVal;

      if (hasUp && hasLeft) {
        const labelUp = labels[upPos];
        const labelLeft = labels[leftPos];
        labels[pos] = labelUp;
        if (labelUp !== labelLeft) {
          dsu.union(labelUp, labelLeft);
        }
      } else if (hasUp) {
        labels[pos] = labels[upPos];
      } else if (hasLeft) {
        labels[pos] = labels[leftPos];
      } else {
        labels[pos] = nextLabel++;
      }
    }
  }

  // Assign outline pixels strictly to nearest interior neighbor with closest perceptual color
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const pos = y * width + x;
      if (isOutline[pos]) {
        let assigned = 0;
        let bestColorDist = Infinity;
        const pLab = pixelLabs[pos];

        for (let dist = 1; dist <= 5 && assigned === 0; dist++) {
          const candidates = [
            x >= dist ? pos - dist : -1,
            x + dist < width ? pos + dist : -1,
            y >= dist ? pos - dist * width : -1,
            y + dist < height ? pos + dist * width : -1,
          ];
          for (const nPos of candidates) {
            if (nPos >= 0 && !isOutline[nPos] && labels[nPos] > 0) {
              const d = oklabDistance(pLab, labPalette[quantMap[nPos]]);
              if (d < bestColorDist) {
                bestColorDist = d;
                assigned = labels[nPos];
              }
            }
          }
        }
        labels[pos] = assigned > 0 ? assigned : nextLabel;
      }
    }
  }

  for (let i = 0; i < totalPixels; i++) {
    labels[i] = dsu.find(labels[i]);
  }

  // 5. Perceptual & Salience-Aware Region Optimization
  const minArea = Math.max(effectiveMinAreaFloor, Math.round(totalPixels * effectiveMinAreaRatio));
  const microSpeckleArea = Math.max(6, Math.round(totalPixels * 0.00022));

  function buildRegionGraph() {
    const counts = new Map<number, number>();
    const regionMeta = new Map<
      number,
      { sumL: number; sumA: number; sumB: number; count: number; swVotes: Map<number, number> }
    >();

    for (let i = 0; i < totalPixels; i++) {
      labels[i] = dsu.find(labels[i]);
      const root = labels[i];
      counts.set(root, (counts.get(root) || 0) + 1);

      let cs = regionMeta.get(root);
      if (!cs) {
        cs = { sumL: 0, sumA: 0, sumB: 0, count: 0, swVotes: new Map() };
        regionMeta.set(root, cs);
      }
      const pLab = pixelLabs[i];
      cs.sumL += pLab.L;
      cs.sumA += pLab.a;
      cs.sumB += pLab.b;
      cs.count++;
      const sw = quantMap[i];
      cs.swVotes.set(sw, (cs.swVotes.get(sw) || 0) + 1);
    }

    const avgLab = new Map<number, ColorOKLab>();
    const domSwatch = new Map<number, number>();
    const swatchRegionCounts = new Map<number, number>();

    for (const [root, cs] of regionMeta.entries()) {
      let bestSw = 0;
      let maxV = -1;
      for (const [sw, v] of cs.swVotes.entries()) {
        if (v > maxV) {
          maxV = v;
          bestSw = sw;
        }
      }
      domSwatch.set(root, bestSw);
      swatchRegionCounts.set(bestSw, (swatchRegionCounts.get(bestSw) || 0) + 1);

      avgLab.set(root, {
        L: cs.sumL / Math.max(1, cs.count),
        a: cs.sumA / Math.max(1, cs.count),
        b: cs.sumB / Math.max(1, cs.count),
      });
    }

    const adjacency = new Map<number, Map<number, { borderLen: number; edgeSum: number }>>();
    const recordNeighbor = (r1: number, r2: number, edgeVal: number) => {
      let m1 = adjacency.get(r1);
      if (!m1) {
        m1 = new Map();
        adjacency.set(r1, m1);
      }
      const existing1 = m1.get(r2);
      if (existing1) {
        existing1.borderLen++;
        existing1.edgeSum += edgeVal;
      } else {
        m1.set(r2, { borderLen: 1, edgeSum: edgeVal });
      }
    };

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const pos = y * width + x;
        const l = labels[pos];
        if (x < width - 1) {
          const rightL = labels[pos + 1];
          if (l !== rightL) {
            const e = Math.max(edgeStrength[pos], edgeStrength[pos + 1]);
            recordNeighbor(l, rightL, e);
            recordNeighbor(rightL, l, e);
          }
        }
        if (y < height - 1) {
          const downL = labels[pos + width];
          if (l !== downL) {
            const e = Math.max(edgeStrength[pos], edgeStrength[pos + width]);
            recordNeighbor(l, downL, e);
            recordNeighbor(downL, l, e);
          }
        }
      }
    }

    return { counts, avgLab, domSwatch, swatchRegionCounts, adjacency };
  }

  const measurePairDist = (
    labA: ColorOKLab,
    labB: ColorOKLab,
    swA: number,
    swB: number
  ): number => {
    const rawDist = oklabDistance(labA, labB);
    const palDist =
      labPalette[swA] && labPalette[swB] ? oklabDistance(labPalette[swA], labPalette[swB]) : 0;
    return Math.max(rawDist, palDist * 0.9);
  };

  // Phase A: Absorb noise speckles without destroying salient high-contrast minority subjects
  const maxPhaseAColorJump = strictColorGuard ? 13 : 19;
  for (let pass = 0; pass < 8; pass++) {
    const { counts, avgLab, domSwatch, swatchRegionCounts, adjacency } = buildRegionGraph();
    let merged = false;

    const smallList = Array.from(counts.entries())
      .filter(([, count]) => count < minArea)
      .sort((a, b) => a[1] - b[1]);

    for (const [comp, area] of smallList) {
      const rootA = dsu.find(comp);
      const neighbors = adjacency.get(comp);
      if (!neighbors || neighbors.size === 0) continue;

      const labA = avgLab.get(comp) || labPalette[0];
      const swA = domSwatch.get(comp) ?? 0;
      const isLastOfSwatch = (swatchRegionCounts.get(swA) || 0) <= 1;

      let bestNeighbor = 0;
      let minCost = Infinity;

      for (const [nLabel, info] of neighbors.entries()) {
        const rootB = dsu.find(nLabel);
        if (rootA === rootB) continue;

        const labB = avgLab.get(nLabel) || labPalette[0];
        const swB = domSwatch.get(nLabel) ?? 0;
        const okDist = measurePairDist(labA, labB, swA, swB);

        // Guardrail:
        // - True dust (< microSpeckleArea, ~6-15px) can always merge into its closest perceptual neighbor.
        // - Larger coherent regions (>= microSpeckleArea) MUST NOT merge across high perceptual contrast,
        //   nor erase the last surviving instance of a distinct palette swatch!
        if (area >= microSpeckleArea) {
          if (okDist > maxPhaseAColorJump) continue;
          if (isLastOfSwatch && swA !== swB && okDist > 10) continue;
        }

        const avgEdge = info.edgeSum / info.borderLen;
        const cost = okDist * 2.2 + avgEdge * 0.45 - Math.log2(info.borderLen + 1) * 6;
        if (cost < minCost) {
          minCost = cost;
          bestNeighbor = nLabel;
        }
      }

      if (bestNeighbor > 0 && dsu.find(comp) !== dsu.find(bestNeighbor)) {
        dsu.union(comp, bestNeighbor);
        merged = true;
      }
    }

    if (!merged) break;
  }

  for (let i = 0; i < totalPixels; i++) {
    labels[i] = dsu.find(labels[i]);
  }

  // Phase B: Iterative simplification toward target region count, strictly respecting perceptual color & structural edges
  const hardColorBoundary = strictColorGuard ? 14 : 21;
  for (let pass = 0; pass < 14; pass++) {
    const { counts, avgLab, domSwatch, swatchRegionCounts, adjacency } = buildRegionGraph();
    if (counts.size <= targetMaxRegions) break;

    const candidates: { a: number; b: number; cost: number }[] = [];
    for (const [a, neighbors] of adjacency.entries()) {
      const areaA = counts.get(a) || 1;
      const labA = avgLab.get(a) || labPalette[0];
      const swA = domSwatch.get(a) ?? 0;

      for (const [b, info] of neighbors.entries()) {
        if (a >= b) continue;
        const areaB = counts.get(b) || 1;
        const labB = avgLab.get(b) || labPalette[0];
        const swB = domSwatch.get(b) ?? 0;

        const minAreaPair = Math.min(areaA, areaB);
        const okDist = measurePairDist(labA, labB, swA, swB);
        const avgEdge = info.edgeSum / info.borderLen;

        // Perceptual boundary guardrails (OR logic — avoids collapsing distinct foreground subjects)
        if (okDist > hardColorBoundary) continue;
        if (okDist > 14 && minAreaPair > Math.max(24, minArea * 0.65)) continue;
        if (avgEdge > 42 && okDist > 9) continue;

        // Preserve palette coverage: never eliminate the final region representing a distinct color swatch
        const aIsLastSwatch = (swatchRegionCounts.get(swA) || 0) <= 1;
        const bIsLastSwatch = (swatchRegionCounts.get(swB) || 0) <= 1;
        if (swA !== swB && okDist > 10) {
          if (areaA <= areaB && aIsLastSwatch && areaA >= microSpeckleArea) continue;
          if (areaB < areaA && bIsLastSwatch && areaB >= microSpeckleArea) continue;
        }

        const sizeFactor = Math.sqrt(minAreaPair);
        const colorFactor = 1 + okDist * 0.22;
        const edgeFactor = 1 + avgEdge * 0.03;
        const borderDiscount = Math.log2(info.borderLen + 2);
        const cost = (sizeFactor * colorFactor * edgeFactor) / borderDiscount;
        candidates.push({ a, b, cost });
      }
    }

    if (candidates.length === 0) break;
    candidates.sort((x, y) => x.cost - y.cost);

    let remainingCount = counts.size;
    const mergeQuota = Math.max(
      1,
      Math.min(candidates.length, Math.ceil((remainingCount - targetMaxRegions) * 0.6))
    );
    let mergedThisPass = 0;

    for (
      let k = 0;
      k < candidates.length && remainingCount > targetMaxRegions && mergedThisPass < mergeQuota;
      k++
    ) {
      const { a, b } = candidates[k];
      const rA = dsu.find(a);
      const rB = dsu.find(b);
      if (rA !== rB) {
        dsu.union(rA, rB);
        remainingCount--;
        mergedThisPass++;
      }
    }

    if (mergedThisPass === 0) break;
  }

  for (let i = 0; i < totalPixels; i++) {
    labels[i] = dsu.find(labels[i]);
  }

  // 6. Sequential 1-based IDs + 1px contour polish
  const rawFinalMap = new Int32Array(totalPixels);
  const uniqueRoots = new Map<number, number>();
  let assignedId = 1;

  for (let i = 0; i < totalPixels; i++) {
    const root = dsu.find(labels[i]);
    if (!uniqueRoots.has(root)) {
      uniqueRoots.set(root, assignedId++);
    }
    rawFinalMap[i] = uniqueRoots.get(root)!;
  }

  let polishSrc = rawFinalMap;
  const finalRegionMap = new Int32Array(rawFinalMap);
  const neighIds = new Int32Array(9);
  const neighCounts = new Uint8Array(9);

  for (let pass = 0; pass < 2; pass++) {
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const pos = y * width + x;
        const center = polishSrc[pos];
        if (isOutline[pos]) {
          let uniqueN = 0;
          for (let dy = -1; dy <= 1; dy++) {
            const row = (y + dy) * width + x;
            for (let dx = -1; dx <= 1; dx++) {
              const nid = polishSrc[row + dx];
              let found = false;
              for (let k = 0; k < uniqueN; k++) {
                if (neighIds[k] === nid) {
                  neighCounts[k]++;
                  found = true;
                  break;
                }
              }
              if (!found) {
                neighIds[uniqueN] = nid;
                neighCounts[uniqueN] = 1;
                uniqueN++;
              }
            }
          }
          let bestId = center;
          let bestVotes = 0;
          for (let k = 0; k < uniqueN; k++) {
            if (neighCounts[k] > bestVotes) {
              bestVotes = neighCounts[k];
              bestId = neighIds[k];
            }
          }
          finalRegionMap[pos] = bestVotes >= 5 ? bestId : center;
        } else {
          const nUp = polishSrc[pos - width];
          const nDown = polishSrc[pos + width];
          const nLeft = polishSrc[pos - 1];
          const nRight = polishSrc[pos + 1];

          let sameCount = 0;
          if (nUp === center) sameCount++;
          if (nDown === center) sameCount++;
          if (nLeft === center) sameCount++;
          if (nRight === center) sameCount++;

          if (sameCount <= 1) {
            if (nUp === nDown && nUp === nLeft) finalRegionMap[pos] = nUp;
            else if (nUp === nDown && nUp === nRight) finalRegionMap[pos] = nUp;
            else if (nLeft === nRight && nLeft === nUp) finalRegionMap[pos] = nLeft;
            else if (nLeft === nRight && nLeft === nDown) finalRegionMap[pos] = nLeft;
          }
        }
      }
    }
    if (pass === 0) {
      polishSrc = new Int32Array(finalRegionMap);
    }
  }

  // Re-normalize contiguous 1..K IDs
  const compactMap = new Int32Array(totalPixels);
  const idRemap = new Map<number, number>();
  let finalNextId = 1;
  for (let i = 0; i < totalPixels; i++) {
    const id = finalRegionMap[i];
    let mapped = idRemap.get(id);
    if (!mapped) {
      mapped = finalNextId++;
      idRemap.set(id, mapped);
    }
    compactMap[i] = mapped;
  }

  const totalUniqueRegions = idRemap.size;

  // 7. Accumulate region stats & boundary map
  const regionStats = Array.from({ length: totalUniqueRegions + 1 }, () => ({
    count: 0,
    sumX: 0,
    sumY: 0,
    minX: width,
    minY: height,
    maxX: 0,
    maxY: 0,
    swatchVotes: new Map<number, number>(),
    points: [] as [number, number][],
  }));

  const boundaryMap = new Uint8Array(totalPixels);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const pos = y * width + x;
      const rId = compactMap[pos];
      const stat = regionStats[rId];
      stat.count++;
      stat.sumX += x;
      stat.sumY += y;
      if (x < stat.minX) stat.minX = x;
      if (x > stat.maxX) stat.maxX = x;
      if (y < stat.minY) stat.minY = y;
      if (y > stat.maxY) stat.maxY = y;

      const swIdx = quantMap[pos];
      stat.swatchVotes.set(swIdx, (stat.swatchVotes.get(swIdx) || 0) + 1);

      if (stat.points.length < 400 || stat.count % 4 === 0) {
        stat.points.push([x, y]);
      }

      if (
        (x > 0 && compactMap[pos - 1] !== rId) ||
        (x < width - 1 && compactMap[pos + 1] !== rId) ||
        (y > 0 && compactMap[pos - width] !== rId) ||
        (y < height - 1 && compactMap[pos + width] !== rId)
      ) {
        boundaryMap[pos] = 1;
      }
    }
  }

  // 8. Extract watertight smoothed SVG vector paths
  const vectorPaths = extractSmoothVectorPaths(compactMap, width, height);

  // 9. Assemble final RegionData list
  const regions: RegionData[] = [];
  for (let id = 1; id <= totalUniqueRegions; id++) {
    const stat = regionStats[id];
    // Preserve any valid region with >= 1 pixel so thin letter strokes, dots, and small logos are never deleted
    if (stat.count < 1) continue;

    let bestSwatchIdx = 0;
    let maxVotes = -1;
    for (const [swIdx, votes] of stat.swatchVotes.entries()) {
      if (votes > maxVotes && swIdx < safePalette.length) {
        maxVotes = votes;
        bestSwatchIdx = swIdx;
      }
    }

    const swatch = safePalette[bestSwatchIdx] || safePalette[0];
    const approxX = Math.round(stat.sumX / stat.count);
    const approxY = Math.round(stat.sumY / stat.count);

    let bestCenterX = approxX;
    let bestCenterY = approxY;
    let maxClearance = -1;

    const step = Math.max(1, Math.floor(stat.points.length / 75));
    for (let pIdx = 0; pIdx < stat.points.length; pIdx += step) {
      const [px, py] = stat.points[pIdx];
      const pos = py * width + px;
      if (compactMap[pos] !== id || boundaryMap[pos] === 1) continue;

      let dUp = 0,
        dDown = 0,
        dLeft = 0,
        dRight = 0;
      while (py - dUp > 0 && compactMap[(py - dUp) * width + px] === id) dUp++;
      while (py + dDown < height - 1 && compactMap[(py + dDown) * width + px] === id) dDown++;
      while (px - dLeft > 0 && compactMap[py * width + (px - dLeft)] === id) dLeft++;
      while (px + dRight < width - 1 && compactMap[py * width + (px + dRight)] === id) dRight++;

      const clearance = Math.min(dUp, dDown, dLeft, dRight);
      const distFromCentroid = Math.hypot(px - approxX, py - approxY);
      const score = clearance * 2 - distFromCentroid * 0.35;

      if (score > maxClearance) {
        maxClearance = score;
        bestCenterX = px;
        bestCenterY = py;
      }
    }

    regions.push({
      id,
      label: `${id}`,
      targetColorIndex: bestSwatchIdx,
      targetColorHex: swatch.hex,
      filledColorHex: null,
      isCorrect: false,
      pixelCount: stat.count,
      centerX: bestCenterX,
      centerY: bestCenterY,
      bbox: {
        minX: stat.minX,
        minY: stat.minY,
        maxX: stat.maxX,
        maxY: stat.maxY,
      },
      svgPath: vectorPaths.get(id),
    });
  }

  // Re-index regions sequentially (1..N) after filtering micro-dust
  regions.forEach((r, idx) => {
    const newId = idx + 1;
    r.label = `${newId}`;
  });

  // Compact palette cleanly so every displayed swatch owns >= 1 region
  const usedPaletteIndices = Array.from(new Set(regions.map(r => r.targetColorIndex))).sort(
    (a, b) => a - b
  );
  const swatchRemap = new Map<number, number>();
  const compactedSwatches: ColorSwatch[] = [];
  usedPaletteIndices.forEach((origIdx, newIdx) => {
    swatchRemap.set(origIdx, newIdx);
    if (safePalette[origIdx]) compactedSwatches.push(safePalette[origIdx]);
  });

  if (compactedSwatches.length > 0 && compactedSwatches.length <= safePalette.length) {
    for (const r of regions) {
      const mapped = swatchRemap.get(r.targetColorIndex);
      if (mapped !== undefined) {
        r.targetColorIndex = mapped;
        r.targetColorHex = compactedSwatches[mapped].hex;
      }
    }
  }

  const finalSwatches = compactedSwatches.length > 0 ? compactedSwatches : safePalette;
  const qualityReport = validateSegmentationQuality(
    sourceAnalysis,
    regions,
    finalSwatches,
    totalPixels,
    Boolean(options.isRecoveryPass)
  );

  // Automatic Self-Recovery if a multicolor source collapsed into a single uniform shade
  if (qualityReport.hasColorCollapse && !options.isRecoveryPass) {
    const recoveredPalette = extractDominantColorsFromData(
      rawImgData,
      Math.max(cfg.paletteClusters, 8)
    );
    const recovery = segmentImageFromPixels(
      rawImgData,
      width,
      height,
      difficulty,
      recoveredPalette,
      {
        detailScale: Math.max(1.25, detailScale),
        strictColorGuard: true,
        isRecoveryPass: true,
      }
    );
    if (
      recovery.qualityReport.distinctPaletteColors > qualityReport.distinctPaletteColors ||
      recovery.regions.length > regions.length
    ) {
      return recovery;
    }
  }

  return {
    width,
    height,
    regions,
    regionMap: compactMap,
    boundaryMap,
    dominantSwatches: finalSwatches,
    usedPaletteIndices,
    qualityReport,
  };
}
