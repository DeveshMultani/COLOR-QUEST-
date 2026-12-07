import type {
  RegionData,
  ColorSwatch,
  GameDifficulty,
  PresetImage,
  ColorSchemeType,
  SegmentationQualityReport,
} from '../types/game.ts';
import { generateHarmonicPalette } from './colorMath.ts';
import {
  extractDominantColorsFromData,
  segmentImageFromPixels,
  DIFFICULTY_CONFIGS,
} from './segmentationCore.ts';
import type {
  WorkerProgressMessage,
  WorkerResultMessage,
  WorkerErrorMessage,
} from './segmentationWorker.ts';

export interface SegmentationResult {
  width: number;
  height: number;
  regions: RegionData[];
  regionMap: Int32Array;
  boundaryMap: Uint8Array;
  dominantSwatches: ColorSwatch[];
  qualityReport?: SegmentationQualityReport;
}

export interface AsyncPuzzleBuildResult extends SegmentationResult {
  rawDominantSwatches: ColorSwatch[];
  activePalette: ColorSwatch[];
  processingMs: number;
  qualityReport: SegmentationQualityReport;
}

/**
 * Handcrafted stained-glass and geometric vector compositions.
 */
export const PRESETS: PresetImage[] = [
  {
    id: 'stained-glass-rose',
    name: 'Cathedral Rose Window',
    description: 'A Gothic rose window with layered petals, radial amber facets, emerald foliage, and cobalt spandrels.',
    difficulty: 'easy',
    width: 400,
    height: 400,
    svgDataUri: `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="400" height="400">
      <rect width="400" height="400" fill="%231E3A8A"/>
      <polygon points="0,0 200,0 100,100" fill="%232563EB" stroke="%23000000" stroke-width="4"/>
      <polygon points="200,0 400,0 300,100" fill="%231D4ED8" stroke="%23000000" stroke-width="4"/>
      <polygon points="400,0 400,200 300,100" fill="%232563EB" stroke="%23000000" stroke-width="4"/>
      <polygon points="400,200 400,400 300,300" fill="%231D4ED8" stroke="%23000000" stroke-width="4"/>
      <polygon points="400,400 200,400 300,300" fill="%232563EB" stroke="%23000000" stroke-width="4"/>
      <polygon points="200,400 0,400 100,300" fill="%231D4ED8" stroke="%23000000" stroke-width="4"/>
      <polygon points="0,400 0,200 100,300" fill="%232563EB" stroke="%23000000" stroke-width="4"/>
      <polygon points="0,200 0,0 100,100" fill="%231D4ED8" stroke="%23000000" stroke-width="4"/>
      <path d="M 200 40 C 170 80 170 140 200 160 C 230 140 230 80 200 40 Z" fill="%23DC2626" stroke="%23111111" stroke-width="3"/>
      <path d="M 200 160 C 160 170 120 170 80 200 C 120 230 160 230 200 240 C 200 160 200 160 200 160 Z" fill="%23EF4444" stroke="%23111111" stroke-width="3"/>
      <path d="M 200 240 C 240 230 280 230 320 200 C 280 170 240 170 200 160 C 200 240 200 240 200 240 Z" fill="%23B91C1C" stroke="%23111111" stroke-width="3"/>
      <path d="M 200 240 C 170 260 170 320 200 360 C 230 320 230 260 200 240 Z" fill="%23991B1B" stroke="%23111111" stroke-width="3"/>
      <path d="M 200 200 C 165 160 125 110 85 85 C 110 125 160 165 200 200 Z" fill="%23F87171" stroke="%23111111" stroke-width="3"/>
      <path d="M 200 200 C 235 160 275 110 315 85 C 290 125 240 165 200 200 Z" fill="%23F43F5E" stroke="%23111111" stroke-width="3"/>
      <path d="M 200 200 C 165 240 125 290 85 315 C 110 275 160 235 200 200 Z" fill="%23E11D48" stroke="%23111111" stroke-width="3"/>
      <path d="M 200 200 C 235 240 275 290 315 315 C 290 275 240 235 200 200 Z" fill="%23BE123C" stroke="%23111111" stroke-width="3"/>
      <path d="M 85 85 C 60 45 35 60 45 95 C 60 115 85 85 85 85 Z" fill="%23047857" stroke="%23111111" stroke-width="3"/>
      <path d="M 315 85 C 340 45 365 60 355 95 C 340 115 315 85 315 85 Z" fill="%23059669" stroke="%23111111" stroke-width="3"/>
      <path d="M 85 315 C 60 355 35 340 45 305 C 60 285 85 315 85 315 Z" fill="%2310B981" stroke="%23111111" stroke-width="3"/>
      <path d="M 315 315 C 340 355 365 340 355 305 C 340 285 315 315 315 315 Z" fill="%23065F46" stroke="%23111111" stroke-width="3"/>
      <path d="M 200 130 C 180 155 180 185 200 200 C 220 185 220 155 200 130 Z" fill="%23FDA4AF" stroke="%23111111" stroke-width="3"/>
      <path d="M 200 200 C 185 220 155 220 130 200 C 155 180 185 180 200 200 Z" fill="%23FB7185" stroke="%23111111" stroke-width="3"/>
      <path d="M 200 200 C 215 180 245 180 270 200 C 245 220 215 220 200 200 Z" fill="%23F43F5E" stroke="%23111111" stroke-width="3"/>
      <path d="M 200 200 C 180 215 180 245 200 270 C 220 245 220 215 200 200 Z" fill="%23E11D48" stroke="%23111111" stroke-width="3"/>
      <circle cx="200" cy="200" r="38" fill="%23FBBF24" stroke="%23111111" stroke-width="3"/>
      <path d="M 200 162 A 38 38 0 0 1 238 200 L 200 200 Z" fill="%23F59E0B" stroke="%23111111" stroke-width="2"/>
      <path d="M 238 200 A 38 38 0 0 1 200 238 L 200 200 Z" fill="%23D97706" stroke="%23111111" stroke-width="2"/>
      <path d="M 200 238 A 38 38 0 0 1 162 200 L 200 200 Z" fill="%23B45309" stroke="%23111111" stroke-width="2"/>
      <path d="M 162 200 A 38 38 0 0 1 200 162 L 200 200 Z" fill="%23FBBF24" stroke="%23111111" stroke-width="2"/>
      <circle cx="200" cy="200" r="16" fill="%23FEF08A" stroke="%23111111" stroke-width="2"/>
    </svg>`,
  },
  {
    id: 'tropical-toucan',
    name: 'Rainforest Toucan',
    description: 'An exotic avian composition with segmented rainbow beak, emerald canopy, and sunlit sky facets.',
    difficulty: 'medium',
    width: 400,
    height: 400,
    svgDataUri: `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="400" height="400">
      <polygon points="0,0 200,0 140,120 0,80" fill="%230F172A" stroke="%23111111" stroke-width="3"/>
      <polygon points="200,0 400,0 400,100 270,90 140,120" fill="%231E293B" stroke="%23111111" stroke-width="3"/>
      <polygon points="400,100 400,240 310,210 270,90" fill="%230F172A" stroke="%23111111" stroke-width="3"/>
      <path d="M 0 0 L 120 0 L 100 90 L 0 60 Z" fill="%23064E3B" stroke="%23111111" stroke-width="3"/>
      <path d="M 400 0 L 310 0 L 330 80 L 400 60 Z" fill="%23065F46" stroke="%23111111" stroke-width="3"/>
      <path d="M 0 80 L 80 120 L 50 180 L 0 150 Z" fill="%23047857" stroke="%23111111" stroke-width="3"/>
      <path d="M 150 140 C 120 180 110 270 170 300 C 220 300 230 240 210 180 Z" fill="%231E293B" stroke="%23111111" stroke-width="3"/>
      <path d="M 110 270 C 80 320 100 380 130 390 L 150 310 Z" fill="%230F172A" stroke="%23111111" stroke-width="3"/>
      <path d="M 150 310 L 130 390 L 170 390 L 170 300 Z" fill="%23DC2626" stroke="%23111111" stroke-width="3"/>
      <path d="M 150 140 C 180 155 200 175 190 210 C 165 220 145 200 135 170 Z" fill="%23F59E0B" stroke="%23111111" stroke-width="3"/>
      <path d="M 135 170 C 160 200 185 210 175 240 C 150 250 130 225 125 195 Z" fill="%23EA580C" stroke="%23111111" stroke-width="3"/>
      <path d="M 125 195 C 150 225 170 235 160 260 C 140 265 125 245 120 220 Z" fill="%23EF4444" stroke="%23111111" stroke-width="3"/>
      <circle cx="165" cy="125" r="30" fill="%230F172A" stroke="%23111111" stroke-width="3"/>
      <circle cx="155" cy="120" r="12" fill="%2338BDF8" stroke="%23111111" stroke-width="2"/>
      <circle cx="155" cy="120" r="6" fill="%230284C7"/>
      <circle cx="155" cy="120" r="2.5" fill="%23FFFFFF"/>
      <path d="M 175 110 C 220 105 260 120 290 140 L 250 150 L 175 125 Z" fill="%23FDE047" stroke="%23111111" stroke-width="3"/>
      <path d="M 290 140 C 330 155 365 185 375 205 L 325 195 L 250 150 Z" fill="%23FACC15" stroke="%23111111" stroke-width="3"/>
      <path d="M 175 125 L 250 150 L 225 175 L 175 145 Z" fill="%23FB923C" stroke="%23111111" stroke-width="3"/>
      <path d="M 250 150 L 325 195 L 290 205 L 225 175 Z" fill="%23F97316" stroke="%23111111" stroke-width="3"/>
      <path d="M 325 195 C 355 205 375 205 375 205 C 350 225 320 215 290 205 Z" fill="%23DC2626" stroke="%23111111" stroke-width="3"/>
      <path d="M 175 145 L 225 175 L 290 205 C 250 215 200 195 175 165 Z" fill="%230284C7" stroke="%23111111" stroke-width="3"/>
      <path d="M 0 290 C 120 280 240 280 400 300 L 400 330 C 240 310 120 310 0 320 Z" fill="%2378350F" stroke="%23111111" stroke-width="3"/>
      <path d="M 0 320 L 140 300 L 100 400 L 0 400 Z" fill="%23047857" stroke="%23111111" stroke-width="3"/>
      <path d="M 240 310 L 400 330 L 400 400 L 210 400 Z" fill="%23059669" stroke="%23111111" stroke-width="3"/>
    </svg>`,
  },
  {
    id: 'japanese-koi',
    name: 'Imperial Koi & Lotus',
    description: 'An elegant pond composition with crimson koi fish, aquatic ripple facets, and floating lotus petals.',
    difficulty: 'medium',
    width: 400,
    height: 400,
    svgDataUri: `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="400" height="400">
      <polygon points="0,0 200,0 120,100 0,70" fill="%230C4A6E"/>
      <polygon points="200,0 400,0 360,110 120,100" fill="%23075985"/>
      <polygon points="400,0 400,200 300,160 360,110" fill="%230369A1"/>
      <polygon points="0,70 120,100 100,240 0,220" fill="%23075985"/>
      <polygon points="0,220 100,240 80,400 0,400" fill="%230C4A6E"/>
      <polygon points="400,200 400,400 270,360 300,160" fill="%230284C7"/>
      <polygon points="80,400 270,360 400,400" fill="%23075985"/>
      <path d="M 60 70 C 90 30 150 40 160 80 C 130 110 80 100 60 70 Z" fill="%23047857"/>
      <path d="M 160 80 C 200 40 260 50 250 100 C 210 120 170 100 160 80 Z" fill="%23059669"/>
      <path d="M 120 90 C 140 60 180 60 190 90 C 170 115 140 115 120 90 Z" fill="%23F472B6"/>
      <path d="M 140 75 C 160 50 180 50 190 75 C 180 95 150 95 140 75 Z" fill="%23FB7185"/>
      <path d="M 160 160 C 220 130 280 160 310 220 C 290 280 230 300 180 270 C 140 240 130 190 160 160 Z" fill="%23F97316"/>
      <path d="M 190 170 C 240 150 275 180 285 225 C 255 240 220 215 190 170 Z" fill="%23DC2626"/>
      <path d="M 180 270 C 150 310 130 340 120 370 C 105 340 120 300 150 280 Z" fill="%23F97316"/>
      <path d="M 120 370 C 90 390 60 380 50 360 C 70 345 100 350 120 370 Z" fill="%23FB923C"/>
      <path d="M 120 370 C 130 400 120 420 95 410 C 95 385 110 375 120 370 Z" fill="%23FBBF24"/>
      <path d="M 280 160 C 330 140 360 160 350 180 C 320 185 290 175 280 160 Z" fill="%23FDBA74"/>
      <path d="M 190 290 C 210 330 200 360 180 350 C 175 325 180 305 190 290 Z" fill="%23FED7AA"/>
      <circle cx="230" cy="210" r="14" fill="%23FEF08A"/>
      <circle cx="260" cy="235" r="10" fill="%23FEF08A"/>
      <circle cx="210" cy="240" r="12" fill="%23FFFFFF"/>
      <circle cx="285" cy="185" r="5" fill="%230F172A"/>
    </svg>`,
  },
  {
    id: 'cosmic-nebula',
    name: 'Cosmic Stellar Nebula',
    description: 'A stellar expanse combining deep space violets, cyan dust filaments, and radiant planetary rings.',
    difficulty: 'hard',
    width: 400,
    height: 400,
    svgDataUri: `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="400" height="400">
      <polygon points="0,0 200,0 150,140 0,90" fill="%2309090B"/>
      <polygon points="200,0 400,0 350,110 150,140" fill="%2318181B"/>
      <polygon points="400,0 400,200 320,180 350,110" fill="%2309090B"/>
      <polygon points="0,90 150,140 110,270 0,220" fill="%2318181B"/>
      <polygon points="0,220 110,270 80,400 0,400" fill="%2309090B"/>
      <polygon points="400,200 400,400 270,350 320,180" fill="%2318181B"/>
      <polygon points="80,400 270,350 400,400" fill="%2309090B"/>
      <path d="M 50 40 C 150 10 280 30 360 80 C 320 160 250 180 160 140 C 90 90 40 80 50 40 Z" fill="%234C1D95"/>
      <path d="M 360 80 C 390 160 380 260 330 330 C 270 290 240 220 270 170 C 300 130 330 100 360 80 Z" fill="%23581C87"/>
      <path d="M 330 330 C 260 380 130 390 60 340 C 90 270 150 260 210 290 C 260 320 300 325 330 330 Z" fill="%231E1B4B"/>
      <path d="M 60 340 C 10 270 20 160 70 100 C 110 160 130 220 100 270 C 80 300 70 320 60 340 Z" fill="%231E3A8A"/>
      <path d="M 120 160 C 180 120 260 140 280 200 C 230 220 170 210 140 180 Z" fill="%2306B6D4"/>
      <path d="M 140 180 C 180 150 240 160 250 210 C 210 230 170 220 140 180 Z" fill="%233B82F6"/>
      <path d="M 160 200 C 200 180 240 190 240 225 C 210 240 180 230 160 200 Z" fill="%238B5CF6"/>
      <path d="M 180 215 C 210 200 230 205 230 225 C 210 235 190 230 180 215 Z" fill="%23C084FC"/>
      <ellipse cx="200" cy="200" rx="96" ry="34" fill="none" stroke="%23EC4899" stroke-width="16" transform="rotate(-25 200 200)"/>
      <ellipse cx="200" cy="200" rx="60" ry="20" fill="none" stroke="%23F43F5E" stroke-width="10" transform="rotate(-25 200 200)"/>
      <circle cx="200" cy="200" r="26" fill="%23FDE047"/>
      <circle cx="200" cy="200" r="14" fill="%23FFFFFF"/>
      <circle cx="95" cy="115" r="9" fill="%2338BDF8"/>
      <circle cx="305" cy="290" r="11" fill="%23F472B6"/>
    </svg>`,
  },
];

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load image.'));
    img.src = src;
  });
}

export function extractDominantColors(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  clusterCount = 6
): ColorSwatch[] {
  const imgData = ctx.getImageData(0, 0, width, height).data;
  return extractDominantColorsFromData(imgData, clusterCount);
}

export function computeProcessingDimensions(
  imgWidth: number,
  imgHeight: number,
  maxDim: number
): { width: number; height: number } {
  const safeW = Math.max(1, imgWidth);
  const safeH = Math.max(1, imgHeight);
  const aspect = safeW / safeH;

  let width = maxDim;
  let height = maxDim;
  if (aspect > 1) {
    height = Math.round(maxDim / aspect);
  } else {
    width = Math.round(maxDim * aspect);
  }

  return {
    width: Math.max(140, Math.min(440, width)),
    height: Math.max(140, Math.min(440, height)),
  };
}

export function segmentImageIntoRegions(
  img: HTMLImageElement,
  difficulty: GameDifficulty,
  palette: ColorSwatch[],
  targetResolution?: number
): SegmentationResult {
  const maxDim = targetResolution ?? DIFFICULTY_CONFIGS[difficulty].processingMaxDim;
  const { width, height } = computeProcessingDimensions(img.width || 400, img.height || 400, maxDim);

  const offscreen = document.createElement('canvas');
  offscreen.width = width;
  offscreen.height = height;
  const ctx = offscreen.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas 2D context unavailable.');

  ctx.drawImage(img, 0, 0, width, height);
  const rawImgData = ctx.getImageData(0, 0, width, height).data;
  return segmentImageFromPixels(rawImgData, width, height, difficulty, palette);
}

// Persistent Worker Singleton & Result Cache
let workerInstance: Worker | null = null;
let jobCounter = 1;
const puzzleCache = new Map<string, AsyncPuzzleBuildResult>();

function getWorker(): Worker | null {
  if (typeof Worker === 'undefined') return null;
  if (!workerInstance) {
    try {
      workerInstance = new Worker(new URL('./segmentationWorker.ts', import.meta.url), {
        type: 'module',
      });
    } catch {
      return null;
    }
  }
  return workerInstance;
}

/**
 * Generates a high-resolution data URL snapshot of the original source image
 * matching the natural aspect ratio (up to 1200px) for before/after comparisons.
 */
export function renderSourceSnapshotUrl(img: HTMLImageElement, maxDim = 1200): string {
  const w = img.naturalWidth || img.width || 400;
  const h = img.naturalHeight || img.height || 400;
  const scale = Math.min(1, maxDim / Math.max(w, h));
  const outW = Math.max(1, Math.round(w * scale));
  const outH = Math.max(1, Math.round(h * scale));

  const c = document.createElement('canvas');
  c.width = outW;
  c.height = outH;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.drawImage(img, 0, 0, outW, outH);
  }
  return c.toDataURL('image/png');
}

/**
 * Non-blocking Web Worker puzzle builder with stage progress feedback, detail scaling, and caching.
 */
export async function buildPuzzleAsync(
  img: HTMLImageElement,
  difficulty: GameDifficulty,
  scheme: ColorSchemeType,
  cacheKeyPrefix: string,
  onProgress?: (stage: string, percent: number) => void,
  detailScale = 1.0
): Promise<AsyncPuzzleBuildResult> {
  const detailBucket = detailScale.toFixed(2);
  const cacheKey = `${cacheKeyPrefix}:${difficulty}:${scheme}:${detailBucket}`;
  const cached = puzzleCache.get(cacheKey);
  if (cached) {
    onProgress?.('Loaded cached puzzle geometry…', 100);
    return {
      ...cached,
      regions: cached.regions.map(r => ({
        ...r,
        filledColorHex: null,
        isCorrect: false,
      })),
    };
  }

  const startMs = performance.now();
  const cfg = DIFFICULTY_CONFIGS[difficulty];
  const { width, height } = computeProcessingDimensions(
    img.naturalWidth || img.width || 400,
    img.naturalHeight || img.height || 400,
    cfg.processingMaxDim
  );

  onProgress?.('Sampling image at adaptive resolution…', 12);

  const offscreen = document.createElement('canvas');
  offscreen.width = width;
  offscreen.height = height;
  const ctx = offscreen.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas 2D context unavailable.');
  ctx.drawImage(img, 0, 0, width, height);
  const rawImgData = ctx.getImageData(0, 0, width, height).data;

  const worker = getWorker();

  if (worker) {
    return new Promise<AsyncPuzzleBuildResult>((resolve, reject) => {
      const id = jobCounter++;
      const copyBuf = rawImgData.buffer.slice(0);

      const handleMessage = (
        ev: MessageEvent<WorkerProgressMessage | WorkerResultMessage | WorkerErrorMessage>
      ) => {
        const msg = ev.data;
        if (!msg || msg.id !== id) return;

        if (msg.type === 'progress') {
          onProgress?.(msg.stage, msg.percent);
        } else if (msg.type === 'result') {
          cleanup();
          const result: AsyncPuzzleBuildResult = {
            width: msg.width,
            height: msg.height,
            regions: msg.regions,
            regionMap: new Int32Array(msg.regionMapBuffer),
            boundaryMap: new Uint8Array(msg.boundaryMapBuffer),
            dominantSwatches: msg.activePalette,
            rawDominantSwatches: msg.dominantSwatches,
            activePalette: msg.activePalette,
            processingMs: Math.round(performance.now() - startMs),
            qualityReport: msg.qualityReport,
          };
          if (puzzleCache.size > 16) {
            const firstKey = puzzleCache.keys().next().value;
            if (firstKey) puzzleCache.delete(firstKey);
          }
          puzzleCache.set(cacheKey, result);
          onProgress?.('Puzzle ready', 100);
          resolve(result);
        } else if (msg.type === 'error') {
          cleanup();
          reject(new Error(msg.message));
        }
      };

      const handleError = (err: ErrorEvent) => {
        cleanup();
        reject(new Error(err.message || 'Worker crashed during segmentation.'));
      };

      const cleanup = () => {
        worker.removeEventListener('message', handleMessage);
        worker.removeEventListener('error', handleError);
      };

      worker.addEventListener('message', handleMessage);
      worker.addEventListener('error', handleError);
      worker.postMessage(
        { id, rgbaBuffer: copyBuf, width, height, difficulty, scheme, detailScale },
        [copyBuf]
      );
    });
  }

  // Fallback main-thread path
  onProgress?.('Extracting perceptual OKLab color palette…', 35);
  const dominantSwatches = extractDominantColorsFromData(rawImgData, cfg.paletteClusters);
  onProgress?.('Optimizing regions & vector contours…', 70);
  const seg = segmentImageFromPixels(rawImgData, width, height, difficulty, dominantSwatches, {
    detailScale,
  });
  const usedDominant = seg.dominantSwatches.length > 0 ? seg.dominantSwatches : dominantSwatches;
  const activePalette = generateHarmonicPalette(usedDominant, scheme, usedDominant.length);
  const mappedRegions =
    scheme === 'original'
      ? seg.regions
      : seg.regions.map(r => {
          const swatch = activePalette[r.targetColorIndex % activePalette.length];
          return swatch
            ? {
                ...r,
                targetColorIndex: r.targetColorIndex % activePalette.length,
                targetColorHex: swatch.hex,
              }
            : r;
        });

  const result: AsyncPuzzleBuildResult = {
    ...seg,
    regions: mappedRegions,
    dominantSwatches: activePalette,
    rawDominantSwatches: usedDominant,
    activePalette,
    processingMs: Math.round(performance.now() - startMs),
    qualityReport: seg.qualityReport,
  };
  puzzleCache.set(cacheKey, result);
  onProgress?.('Puzzle ready', 100);
  return result;
}
