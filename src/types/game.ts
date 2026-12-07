export interface ColorRGB {
  r: number;
  g: number;
  b: number;
}

export interface ColorCMYK {
  c: number; // 0 to 100
  m: number; // 0 to 100
  y: number; // 0 to 100
  k: number; // 0 to 100
}

export interface ColorHSV {
  h: number; // 0 to 360 degrees
  s: number; // 0 to 100 percent
  v: number; // 0 to 100 percent
}

export interface ColorOKLab {
  L: number; // 0 to 1
  a: number; // ~ -0.4 to 0.4
  b: number; // ~ -0.4 to 0.4
}

export interface ColorSwatch {
  id: string;
  name: string;
  hex: string;
  rgb: ColorRGB;
  cmyk: ColorCMYK;
  hsv: ColorHSV;
  isWarm: boolean;
  description: string;
}

export type ColorSchemeType =
  | 'original'
  | 'monochromatic'
  | 'complementary'
  | 'analogous'
  | 'warm'
  | 'cool';

export type ColorModelMode = 'rgb' | 'cmyk';

export type GameDifficulty = 'easy' | 'medium' | 'hard';

export type TimerMode = 'adaptive' | 'untimed' | 'stopwatch';

export type ThemeMode = 'dark' | 'light';

export type AppScreen =
  | 'home'
  | 'upload'
  | 'customize'
  | 'playing'
  | 'paused'
  | 'victory'
  | 'gallery';

export type CropAspectPreset = 'original' | '1:1' | '4:3' | '16:9';

export type CropFitMode = 'cover' | 'contain';

export interface SegmentationQualityReport {
  regionCount: number;
  distinctPaletteColors: number;
  sourceChromaticColors: number;
  sourceHasMultiColor: boolean;
  largestRegionShare: number;
  hasColorCollapse: boolean;
  recoveredFromCollapse: boolean;
  passed: boolean;
  warnings: string[];
}

export interface RegionData {
  id: number;
  label: string;
  targetColorIndex: number; // Index in the active palette
  targetColorHex: string;
  filledColorHex: string | null;
  isCorrect: boolean;
  pixelCount: number;
  centerX: number; // In processing canvas pixels
  centerY: number;
  bbox: { minX: number; minY: number; maxX: number; maxY: number };
  /** Smoothed SVG path data (in processing coordinates) for resolution-independent crisp rendering & export */
  svgPath?: string;
}

export interface PaintAction {
  regionId: number;
  previousColorHex: string | null;
  newColorHex: string;
  wasCorrect: boolean;
  wasPreviouslyCorrect: boolean;
  pointsEarned: number;
}

export interface GameStats {
  score: number;
  mistakes: number;
  hintsUsed: number;
  elapsedSeconds: number;
  filledCount: number;
  totalRegions: number;
  isCompleted: boolean;
  accuracy: number;
}

export interface PresetImage {
  id: string;
  name: string;
  description: string;
  difficulty: GameDifficulty;
  svgDataUri: string;
  width: number;
  height: number;
}

export interface SavedArtwork {
  id: string;
  title: string;
  createdAt: string;
  thumbnailDataUrl: string;
  artworkDataUrl: string;
  sourceImageUrl?: string | null;
  difficulty: GameDifficulty;
  colorScheme: ColorSchemeType;
  colorModel: ColorModelMode;
  regionCount: number;
  distinctColors: number;
  score: number;
  elapsedSeconds: number;
  timerMode: TimerMode;
  accuracy: number;
}
