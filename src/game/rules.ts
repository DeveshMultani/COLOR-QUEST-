import type { RegionData, ColorSwatch, ColorSchemeType, GameDifficulty } from '../types/game.ts';
import { areColorsEqual, isWarmHue, isCoolHue, rgbToHsv, hexToRgb } from './colorMath.ts';

export const SCORING = {
  CORRECT: 100,
  COMPATIBLE: 40,
  INCORRECT_PENALTY: 10,
  HINT_PENALTY: 25,
  COMPLETION_BONUS: 500,
  PERFECT_BONUS: 1000,
};

export const TIMER_CONFIG = {
  BASE_SECONDS_PER_REGION: {
    easy: 3.8,
    medium: 3.2,
    hard: 2.8,
  } as Record<GameDifficulty, number>,
  SETUP_BUFFER_SECONDS: {
    easy: 18,
    medium: 20,
    hard: 25,
  } as Record<GameDifficulty, number>,
  CORRECT_STREAK_BONUS_SECS: 2,
  WRONG_MOVE_PENALTY_SECS: 4,
  MIN_TIME_SECONDS: 45,
  MAX_TIME_SECONDS: 600,
};

export interface AdaptiveTimeEstimate {
  totalSeconds: number;
  baseSeconds: number;
  complexityBonusSeconds: number;
  secondsPerRegion: number;
  smallRegionCount: number;
}

/**
 * Calculates a fair, adaptive suggested completion time based on:
 * - Actual region count
 * - Region complexity (small/intricate regions that demand finer targeting)
 * - Difficulty tier and palette diversity
 */
export function calculateAdaptiveTime(
  regions: RegionData[],
  difficulty: GameDifficulty,
  totalCanvasPixels = 100_000
): AdaptiveTimeEstimate {
  const count = regions.length;
  if (count === 0) {
    return {
      totalSeconds: 120,
      baseSeconds: 120,
      complexityBonusSeconds: 0,
      secondsPerRegion: 0,
      smallRegionCount: 0,
    };
  }

  const secsPerRegion = TIMER_CONFIG.BASE_SECONDS_PER_REGION[difficulty] ?? 3.2;
  const setupBuffer = TIMER_CONFIG.SETUP_BUFFER_SECONDS[difficulty] ?? 20;

  const baseSeconds = Math.round(setupBuffer + count * secsPerRegion);

  // Small/intricate regions (< 0.5% of canvas area) require slightly more precision
  const smallThreshold = Math.max(80, totalCanvasPixels * 0.005);
  const smallRegionCount = regions.filter(r => r.pixelCount < smallThreshold).length;
  const distinctColors = new Set(regions.map(r => r.targetColorIndex)).size;

  const complexityBonusSeconds = Math.round(
    smallRegionCount * 1.1 + Math.max(0, distinctColors - 3) * 4
  );

  const rawTotal = baseSeconds + complexityBonusSeconds;
  // Round to nearest 5 seconds for crisp HUD readability
  const rounded = Math.round(rawTotal / 5) * 5;
  const totalSeconds = Math.max(
    TIMER_CONFIG.MIN_TIME_SECONDS,
    Math.min(TIMER_CONFIG.MAX_TIME_SECONDS, rounded)
  );

  return {
    totalSeconds,
    baseSeconds,
    complexityBonusSeconds,
    secondsPerRegion: secsPerRegion,
    smallRegionCount,
  };
}

export type TimerWarningLevel = 'normal' | 'warning' | 'critical';

export function getTimerWarningLevel(
  remainingSeconds: number,
  initialTotalSeconds: number
): TimerWarningLevel {
  if (initialTotalSeconds <= 0) return 'normal';
  const ratio = remainingSeconds / initialTotalSeconds;
  if (remainingSeconds <= 15 || ratio <= 0.12) return 'critical';
  if (remainingSeconds <= 35 || ratio <= 0.25) return 'warning';
  return 'normal';
}

export interface EvaluationResult {
  status: 'correct' | 'compatible' | 'incorrect';
  pointsDelta: number;
  message: string;
}

/**
 * Evaluates a player's painting move against the target region and active color scheme.
 */
export function evaluateMove(
  region: RegionData,
  selectedColorHex: string,
  _palette: ColorSwatch[],
  scheme: ColorSchemeType
): EvaluationResult {
  const targetHex = region.targetColorHex;

  if (areColorsEqual(selectedColorHex, targetHex, 20)) {
    return {
      status: 'correct',
      pointsDelta: SCORING.CORRECT,
      message: 'Spot on! Correct harmonic color placed.',
    };
  }

  const selectedRgb = hexToRgb(selectedColorHex);
  const selectedHsv = rgbToHsv(selectedRgb);
  const targetRgb = hexToRgb(targetHex);
  const targetHsv = rgbToHsv(targetRgb);

  if (scheme === 'warm' && isWarmHue(selectedHsv.h) && isWarmHue(targetHsv.h)) {
    return {
      status: 'compatible',
      pointsDelta: SCORING.COMPATIBLE,
      message: 'Harmonious warm tone! Matches the warm scheme palette.',
    };
  }

  if (scheme === 'cool' && isCoolHue(selectedHsv.h) && isCoolHue(targetHsv.h)) {
    return {
      status: 'compatible',
      pointsDelta: SCORING.COMPATIBLE,
      message: 'Harmonious cool tone! Matches the cool scheme palette.',
    };
  }

  if (scheme === 'monochromatic') {
    const hueDiff = Math.abs(selectedHsv.h - targetHsv.h);
    const circularHueDiff = Math.min(hueDiff, 360 - hueDiff);
    if (circularHueDiff < 20) {
      return {
        status: 'compatible',
        pointsDelta: SCORING.COMPATIBLE,
        message: 'Valid monochromatic shade! Fits the base hue family.',
      };
    }
  }

  let guidance = 'Incorrect color choice for this region.';
  if (scheme === 'warm' && !isWarmHue(selectedHsv.h)) {
    guidance = 'Notice: This is a cool hue, but the active puzzle uses a Warm harmony scheme!';
  } else if (scheme === 'cool' && !isCoolHue(selectedHsv.h)) {
    guidance = 'Notice: This is a warm hue, but the active puzzle uses a Cool harmony scheme!';
  } else if (scheme === 'complementary') {
    guidance = `Try the complementary opposite color on the color wheel for Region #${region.id}.`;
  }

  return {
    status: 'incorrect',
    pointsDelta: -SCORING.INCORRECT_PENALTY,
    message: guidance,
  };
}

export function calculateProgress(regions: RegionData[]): number {
  if (regions.length === 0) return 0;
  const filled = regions.filter(r => r.isCorrect).length;
  return Math.round((filled / regions.length) * 100);
}

export function checkCompletion(regions: RegionData[]): boolean {
  if (regions.length === 0) return false;
  return regions.every(r => r.isCorrect);
}

export function findHintRegion(regions: RegionData[]): RegionData | null {
  const unfilled = regions.filter(r => !r.isCorrect);
  if (unfilled.length === 0) return null;
  return [...unfilled].sort((a, b) => b.pixelCount - a.pixelCount)[0];
}

export function calculateFinalScore(stats: {
  baseScore: number;
  mistakes: number;
  hintsUsed: number;
  isCompleted: boolean;
}): number {
  if (!stats.isCompleted) {
    return Math.max(0, stats.baseScore);
  }

  let final = stats.baseScore + SCORING.COMPLETION_BONUS;
  if (stats.mistakes === 0 && stats.hintsUsed === 0) {
    final += SCORING.PERFECT_BONUS;
  }
  return Math.max(0, final);
}

export function updateScore(currentScore: number, delta: number): number {
  return Math.max(0, currentScore + delta);
}
