import type {
  GameDifficulty,
  ColorSchemeType,
  ColorSwatch,
  SegmentationQualityReport,
} from '../types/game.ts';
import { generateHarmonicPalette } from './colorMath.ts';
import {
  extractDominantColorsFromData,
  segmentImageFromPixels,
  DIFFICULTY_CONFIGS,
} from './segmentationCore.ts';

export interface WorkerRequest {
  id: number;
  rgbaBuffer: ArrayBuffer;
  width: number;
  height: number;
  difficulty: GameDifficulty;
  scheme: ColorSchemeType;
  detailScale?: number;
}

export interface WorkerProgressMessage {
  id: number;
  type: 'progress';
  stage: string;
  percent: number;
}

export interface WorkerResultMessage {
  id: number;
  type: 'result';
  dominantSwatches: ColorSwatch[];
  activePalette: ColorSwatch[];
  width: number;
  height: number;
  regions: ReturnType<typeof segmentImageFromPixels>['regions'];
  regionMapBuffer: ArrayBuffer;
  boundaryMapBuffer: ArrayBuffer;
  qualityReport: SegmentationQualityReport;
}

export interface WorkerErrorMessage {
  id: number;
  type: 'error';
  message: string;
}

self.onmessage = (e: MessageEvent<WorkerRequest>) => {
  const { id, rgbaBuffer, width, height, difficulty, scheme, detailScale = 1.0 } = e.data;

  try {
    const rgba = new Uint8ClampedArray(rgbaBuffer);
    const cfg = DIFFICULTY_CONFIGS[difficulty];

    self.postMessage({
      id,
      type: 'progress',
      stage: 'Extracting perceptual OKLab color palette…',
      percent: 25,
    } satisfies WorkerProgressMessage);

    // Extract source dominant colors first so image boundaries stay faithful in every harmonic scheme
    const dominantSwatches = extractDominantColorsFromData(rgba, cfg.paletteClusters);

    self.postMessage({
      id,
      type: 'progress',
      stage: 'Smoothing edges & optimizing puzzle regions…',
      percent: 58,
    } satisfies WorkerProgressMessage);

    const seg = segmentImageFromPixels(rgba, width, height, difficulty, dominantSwatches, {
      detailScale,
    });

    self.postMessage({
      id,
      type: 'progress',
      stage: 'Vectorizing crisp region contours…',
      percent: 92,
    } satisfies WorkerProgressMessage);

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

    const regionMapBuffer = seg.regionMap.buffer as ArrayBuffer;
    const boundaryMapBuffer = seg.boundaryMap.buffer as ArrayBuffer;

    const resultMsg: WorkerResultMessage = {
      id,
      type: 'result',
      dominantSwatches: usedDominant,
      activePalette,
      width: seg.width,
      height: seg.height,
      regions: mappedRegions,
      regionMapBuffer,
      boundaryMapBuffer,
      qualityReport: seg.qualityReport,
    };

    (self as unknown as { postMessage: (msg: unknown, transfer: Transferable[]) => void }).postMessage(
      resultMsg,
      [regionMapBuffer, boundaryMapBuffer]
    );
  } catch (err) {
    self.postMessage({
      id,
      type: 'error',
      message: err instanceof Error ? err.message : 'Segmentation worker failed.',
    } satisfies WorkerErrorMessage);
  }
};
