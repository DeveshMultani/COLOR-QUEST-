import React, { useEffect, useState, useMemo, useCallback } from 'react';
import {
  ArrowLeft,
  Play,
  RefreshCw,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Infinity as InfinityIcon,
  Sun,
  Moon,
  Sliders,
  Eye,
} from 'lucide-react';
import type {
  GameDifficulty,
  ColorModelMode,
  ColorSchemeType,
  TimerMode,
  ThemeMode,
} from '../types/game.ts';
import {
  buildPuzzleAsync,
  renderSourceSnapshotUrl,
  type AsyncPuzzleBuildResult,
} from '../game/imageSegmentation.ts';
import { generateHarmonicPalette } from '../game/colorMath.ts';
import { renderArtworkDataUrl } from '../game/artworkRenderer.ts';
import { calculateAdaptiveTime } from '../game/rules.ts';
import { sounds } from '../services/soundEffects.ts';

interface PuzzleCustomizeScreenProps {
  sourceImage: HTMLImageElement;
  artworkTitle: string;
  cacheKeyPrefix: string;
  difficulty: GameDifficulty;
  onChangeDifficulty: (d: GameDifficulty) => void;
  detailScale: number;
  onChangeDetailScale: (scale: number) => void;
  colorModel: ColorModelMode;
  onChangeColorModel: (m: ColorModelMode) => void;
  colorScheme: ColorSchemeType;
  onChangeColorScheme: (s: ColorSchemeType) => void;
  timerMode: TimerMode;
  onChangeTimerMode: (t: TimerMode) => void;
  onBack: () => void;
  onStartPuzzle: (builtPuzzle: AsyncPuzzleBuildResult, sourceSnapshotUrl: string | null) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
}

const DIFFICULTIES: { id: GameDifficulty; label: string; range: string }[] = [
  { id: 'easy', label: 'Easy', range: '18–35' },
  { id: 'medium', label: 'Medium', range: '35–65' },
  { id: 'hard', label: 'Hard', range: '65–110' },
];

const SCHEMES: { id: ColorSchemeType; label: string }[] = [
  { id: 'original', label: 'Original' },
  { id: 'monochromatic', label: 'Monochromatic' },
  { id: 'complementary', label: 'Complementary' },
  { id: 'analogous', label: 'Analogous' },
  { id: 'warm', label: 'Warm' },
  { id: 'cool', label: 'Cool' },
];

export const PuzzleCustomizeScreen: React.FC<PuzzleCustomizeScreenProps> = ({
  sourceImage,
  artworkTitle,
  cacheKeyPrefix,
  difficulty,
  onChangeDifficulty,
  detailScale,
  onChangeDetailScale,
  colorModel,
  onChangeColorModel,
  colorScheme,
  onChangeColorScheme,
  timerMode,
  onChangeTimerMode,
  onBack,
  onStartPuzzle,
  theme,
  onToggleTheme,
}) => {
  const [regenNonce, setRegenNonce] = useState<number>(0);
  const [basePuzzle, setBasePuzzle] = useState<AsyncPuzzleBuildResult | null>(null);
  const [isBuilding, setIsBuilding] = useState<boolean>(true);
  const [buildProgress, setBuildProgress] = useState<{ stage: string; percent: number }>({
    stage: 'Analyzing source colors…',
    percent: 15,
  });
  const [showNumbersOnPreview, setShowNumbersOnPreview] = useState<boolean>(true);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const sourceSnapshotUrl = useMemo(() => {
    try {
      return renderSourceSnapshotUrl(sourceImage, 900);
    } catch {
      return null;
    }
  }, [sourceImage]);

  // Build segmentation cleanly in background worker whenever source, difficulty, detailScale, or manual regenerate changes
  useEffect(() => {
    let cancelled = false;
    setIsBuilding(true);
    setBuildProgress({ stage: 'Preparing adaptive segmentation…', percent: 12 });

    const key = `${cacheKeyPrefix}:regen-${regenNonce}`;
    void buildPuzzleAsync(
      sourceImage,
      difficulty,
      'original',
      key,
      (stage, percent) => {
        if (!cancelled) setBuildProgress({ stage, percent });
      },
      detailScale
    )
      .then(built => {
        if (!cancelled) {
          setBasePuzzle(built);
          setIsBuilding(false);
        }
      })
      .catch(() => {
        if (!cancelled) setIsBuilding(false);
      });

    return () => {
      cancelled = true;
    };
  }, [sourceImage, difficulty, detailScale, cacheKeyPrefix, regenNonce]);

  // Apply chosen harmonic scheme onto the segmented puzzle synchronously
  const customizedPuzzle = useMemo<AsyncPuzzleBuildResult | null>(() => {
    if (!basePuzzle) return null;
    if (colorScheme === 'original') return basePuzzle;

    const harmonicPalette = generateHarmonicPalette(
      basePuzzle.rawDominantSwatches,
      colorScheme,
      basePuzzle.rawDominantSwatches.length
    );

    const mappedRegions = basePuzzle.regions.map(r => {
      const swIdx = r.targetColorIndex % harmonicPalette.length;
      return {
        ...r,
        targetColorIndex: swIdx,
        targetColorHex: harmonicPalette[swIdx]?.hex || r.targetColorHex,
      };
    });

    return {
      ...basePuzzle,
      regions: mappedRegions,
      dominantSwatches: harmonicPalette,
      activePalette: harmonicPalette,
    };
  }, [basePuzzle, colorScheme]);

  // Render live preview PNG whenever customizedPuzzle or showNumbers toggles
  useEffect(() => {
    if (!customizedPuzzle) {
      setPreviewUrl(null);
      return;
    }
    const url = renderArtworkDataUrl({
      width: customizedPuzzle.width,
      height: customizedPuzzle.height,
      regions: customizedPuzzle.regions,
      regionMap: customizedPuzzle.regionMap,
      boundaryMap: customizedPuzzle.boundaryMap,
      maxEdge: 680,
      mode: 'puzzle-outline',
      showOutlines: true,
      showNumbers: showNumbersOnPreview,
    });
    setPreviewUrl(url);
  }, [customizedPuzzle, showNumbersOnPreview]);

  const timeEstimate = useMemo(() => {
    if (!customizedPuzzle) return null;
    return calculateAdaptiveTime(
      customizedPuzzle.regions,
      difficulty,
      customizedPuzzle.width * customizedPuzzle.height
    );
  }, [customizedPuzzle, difficulty]);

  const formatEstimatedTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return m > 0 ? `${m}m ${s}s` : `${s}s`;
  };

  const detailLabel =
    detailScale < 0.85 ? 'Simplified' : detailScale > 1.15 ? 'Detailed' : 'Balanced';

  const handleRegenerate = useCallback(() => {
    sounds.playClick();
    setRegenNonce(n => n + 1);
  }, []);

  return (
    <div className="min-h-screen w-full bg-[#F7F5F1] dark:bg-[#15171D] text-[#24212B] dark:text-[#F8F8FA] flex flex-col overflow-x-hidden transition-colors">
      {/* Header */}
      <header className="w-full max-w-6xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between border-b border-[#E3DFD7] dark:border-[#323644]">
        <button
          type="button"
          onClick={() => {
            sounds.playClick();
            onBack();
          }}
          className="min-h-[42px] flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold bg-white dark:bg-[#232630] hover:bg-[#EFECE6] dark:hover:bg-[#2C303D] border border-[#E3DFD7] dark:border-[#323644] cursor-pointer transition-colors whitespace-nowrap"
        >
          <ArrowLeft className="w-4 h-4 text-[#7852C5] dark:text-[#A98CF2]" />
          <span>Back</span>
        </button>

        <div className="text-center px-2 truncate">
          <h1 className="font-display text-sm sm:text-base font-bold tracking-tight truncate">
            Customize Puzzle · {artworkTitle}
          </h1>
        </div>

        <button
          type="button"
          onClick={() => {
            sounds.playClick();
            onToggleTheme();
          }}
          className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl bg-white dark:bg-[#232630] hover:bg-[#EFECE6] dark:hover:bg-[#2C303D] border border-[#E3DFD7] dark:border-[#323644] cursor-pointer transition-colors"
          aria-label="Toggle Light or Dark Theme"
        >
          {theme === 'dark' ? (
            <Sun className="w-4 h-4 text-[#A98CF2]" />
          ) : (
            <Moon className="w-4 h-4 text-[#7852C5]" />
          )}
        </button>
      </header>

      <main className="w-full max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 flex-1 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Original vs Live Segmented Preview */}
        <section className="lg:col-span-7 flex flex-col gap-4">
          <div className="bg-white dark:bg-[#232630] border border-[#E3DFD7] dark:border-[#323644] rounded-3xl p-4 sm:p-5 shadow-lg space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base sm:text-lg font-bold">
                  Live Puzzle Preview
                </h2>
                <p className="text-xs text-[#77717C] dark:text-[#ACADBB]">
                  Verify region clarity &amp; palette before your studio timer starts.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    sounds.playClick();
                    setShowNumbersOnPreview(v => !v);
                  }}
                  className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold border flex items-center gap-1.5 cursor-pointer transition-colors ${
                    showNumbersOnPreview
                      ? 'bg-[#7852C5]/10 dark:bg-[#A98CF2]/15 border-[#7852C5]/40 dark:border-[#A98CF2]/40 text-[#7852C5] dark:text-[#A98CF2]'
                      : 'bg-[#F7F5F1] dark:bg-[#15171D] border-[#E3DFD7] dark:border-[#323644] text-[#77717C] dark:text-[#ACADBB]'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>{showNumbersOnPreview ? 'Numbers On' : 'Numbers Off'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleRegenerate}
                  disabled={isBuilding}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#F7F5F1] dark:bg-[#15171D] hover:bg-[#EFECE6] dark:hover:bg-[#1C1F28] border border-[#E3DFD7] dark:border-[#323644] flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isBuilding ? 'animate-spin' : ''}`} />
                  <span className="hidden sm:inline">Regenerate Preview</span>
                </button>
              </div>
            </div>

            {/* Side-by-side Visual Preview */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-2xl bg-[#F7F5F1] dark:bg-[#15171D] border border-[#E3DFD7] dark:border-[#323644] p-3 flex flex-col gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#77717C] dark:text-[#ACADBB]">
                  Original Image
                </span>
                <div className="flex-1 min-h-[190px] max-h-[280px] flex items-center justify-center overflow-hidden rounded-xl">
                  {sourceSnapshotUrl && (
                    <img
                      src={sourceSnapshotUrl}
                      alt="Original source"
                      className="max-w-full max-h-[260px] object-contain rounded-lg"
                    />
                  )}
                </div>
              </div>

              <div className="relative rounded-2xl bg-[#F7F5F1] dark:bg-[#15171D] border border-[#E3DFD7] dark:border-[#323644] p-3 flex flex-col gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#7852C5] dark:text-[#A98CF2]">
                  Generated Puzzle Preview
                </span>
                <div className="flex-1 min-h-[190px] max-h-[280px] flex items-center justify-center overflow-hidden rounded-xl relative">
                  {previewUrl && !isBuilding ? (
                    <img
                      src={previewUrl}
                      alt="Segmented puzzle preview"
                      className="max-w-full max-h-[260px] object-contain rounded-lg shadow-xs"
                    />
                  ) : (
                    <div className="flex flex-col items-center justify-center gap-2 text-center p-4">
                      <Loader2 className="w-6 h-6 animate-spin text-[#7852C5] dark:text-[#A98CF2]" />
                      <span className="text-xs font-medium text-[#77717C] dark:text-[#ACADBB]">
                        {buildProgress.stage}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Extracted Palette Strip & Live Stats */}
            {customizedPuzzle && (
              <div className="space-y-3 pt-1">
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="rounded-xl bg-[#F7F5F1] dark:bg-[#15171D] border border-[#E3DFD7] dark:border-[#323644] p-3">
                    <div className="text-[11px] text-[#77717C] dark:text-[#ACADBB]">Regions</div>
                    <div
                      data-testid="preview-region-count"
                      className="font-mono text-lg font-bold tabular-nums mt-0.5"
                    >
                      {customizedPuzzle.regions.length}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#F7F5F1] dark:bg-[#15171D] border border-[#E3DFD7] dark:border-[#323644] p-3">
                    <div className="text-[11px] text-[#77717C] dark:text-[#ACADBB]">Colors</div>
                    <div
                      data-testid="preview-color-count"
                      className="font-mono text-lg font-bold tabular-nums mt-0.5"
                    >
                      {customizedPuzzle.activePalette.length}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#F7F5F1] dark:bg-[#15171D] border border-[#E3DFD7] dark:border-[#323644] p-3">
                    <div className="text-[11px] text-[#77717C] dark:text-[#ACADBB]">
                      {timerMode === 'untimed' ? 'Pacing' : 'Est. Time'}
                    </div>
                    <div className="font-mono text-lg font-bold tabular-nums mt-0.5">
                      {timerMode === 'untimed'
                        ? 'Relaxed'
                        : timeEstimate
                          ? formatEstimatedTime(timeEstimate.totalSeconds)
                          : '—'}
                    </div>
                  </div>
                </div>

                {/* Color Swatches Preview */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {customizedPuzzle.activePalette.map((sw, idx) => (
                    <div
                      key={sw.id || idx}
                      className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#F7F5F1] dark:bg-[#15171D] border border-[#E3DFD7] dark:border-[#323644] text-xs"
                    >
                      <span
                        className="w-4 h-4 rounded-md border border-black/15 dark:border-white/20 shrink-0"
                        style={{ backgroundColor: sw.hex }}
                      />
                      <span className="font-mono text-[11px] font-medium">{sw.hex}</span>
                    </div>
                  ))}
                </div>

                {/* Segmentation Quality Validation Banner */}
                <div
                  className={`p-3 rounded-xl border text-xs flex items-center gap-2.5 ${
                    customizedPuzzle.qualityReport.passed
                      ? 'bg-emerald-50 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-700/40 text-emerald-800 dark:text-emerald-300'
                      : 'bg-amber-50 dark:bg-amber-950/35 border-amber-200 dark:border-amber-700/40 text-amber-800 dark:text-amber-300'
                  }`}
                >
                  {customizedPuzzle.qualityReport.passed ? (
                    <>
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>
                        Quality check passed — distinct subject colors and playable partitions preserved cleanly.
                      </span>
                    </>
                  ) : (
                    <>
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>
                        {customizedPuzzle.qualityReport.warnings[0] ||
                          'Try increasing Detail or switching to Medium/Hard for finer separation.'}
                      </span>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Right: Puzzle Controls */}
        <section className="lg:col-span-5 bg-white dark:bg-[#232630] border border-[#E3DFD7] dark:border-[#323644] rounded-3xl p-5 sm:p-6 shadow-lg space-y-5">
          {/* Difficulty */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold uppercase tracking-wider text-[#77717C] dark:text-[#ACADBB]">
                Difficulty
              </span>
              <span className="text-xs font-mono text-[#7852C5] dark:text-[#A98CF2]">
                {DIFFICULTIES.find(d => d.id === difficulty)?.range} target regions
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#F7F5F1] dark:bg-[#15171D] border border-[#E3DFD7] dark:border-[#323644]">
              {DIFFICULTIES.map(d => {
                const active = difficulty === d.id;
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => {
                      sounds.playClick();
                      onChangeDifficulty(d.id);
                    }}
                    className={`min-h-[44px] rounded-lg px-2 py-1.5 flex flex-col items-center justify-center transition-all cursor-pointer ${
                      active
                        ? 'bg-white dark:bg-[#232630] text-[#24212B] dark:text-[#F8F8FA] shadow-xs border border-[#E3DFD7] dark:border-[#3A3E50]'
                        : 'text-[#77717C] dark:text-[#ACADBB] hover:text-[#24212B] dark:hover:text-[#F8F8FA]'
                    }`}
                  >
                    <span className="text-xs font-bold">{d.label}</span>
                    <span className="text-[10px] opacity-80 font-mono">{d.range}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Detail Adjustment Slider */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label
                htmlFor="detail-slider"
                className="text-xs font-bold uppercase tracking-wider text-[#77717C] dark:text-[#ACADBB] flex items-center gap-1.5"
              >
                <Sliders className="w-3.5 h-3.5 text-[#7852C5] dark:text-[#A98CF2]" />
                <span>Detail Level</span>
              </label>
              <span className="text-xs font-semibold text-[#7852C5] dark:text-[#A98CF2]">
                {detailLabel} ({Math.round(detailScale * 100)}%)
              </span>
            </div>
            <input
              id="detail-slider"
              type="range"
              min={0.65}
              max={1.35}
              step={0.1}
              value={detailScale}
              onChange={e => onChangeDetailScale(parseFloat(e.target.value))}
              className="w-full accent-[#7852C5] dark:accent-[#A98CF2] cursor-pointer"
            />
            <div className="flex justify-between text-[11px] text-[#77717C] dark:text-[#ACADBB] mt-1">
              <span>Broader Blocks</span>
              <span>Finer Features</span>
            </div>
          </div>

          {/* Color Model */}
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-[#77717C] dark:text-[#ACADBB] block mb-2">
              Color Theory Model
            </span>
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#F7F5F1] dark:bg-[#15171D] border border-[#E3DFD7] dark:border-[#323644]">
              <button
                type="button"
                onClick={() => {
                  sounds.playClick();
                  onChangeColorModel('rgb');
                }}
                className={`min-h-[42px] rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  colorModel === 'rgb'
                    ? 'bg-white dark:bg-[#232630] text-[#24212B] dark:text-[#F8F8FA] shadow-xs border border-[#E3DFD7] dark:border-[#3A3E50]'
                    : 'text-[#77717C] dark:text-[#ACADBB]'
                }`}
              >
                RGB Light
              </button>
              <button
                type="button"
                onClick={() => {
                  sounds.playClick();
                  onChangeColorModel('cmyk');
                }}
                className={`min-h-[42px] rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  colorModel === 'cmyk'
                    ? 'bg-white dark:bg-[#232630] text-[#7852C5] dark:text-[#A98CF2] shadow-xs border border-[#E3DFD7] dark:border-[#3A3E50]'
                    : 'text-[#77717C] dark:text-[#ACADBB]'
                }`}
              >
                CMYK Pigment
              </button>
            </div>
          </div>

          {/* Harmonic Scheme */}
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-[#77717C] dark:text-[#ACADBB] block mb-2">
              Color Harmony Scheme
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {SCHEMES.map(s => {
                const active = colorScheme === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      sounds.playClick();
                      onChangeColorScheme(s.id);
                    }}
                    className={`min-h-[40px] px-2.5 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                      active
                        ? 'bg-[#7852C5] dark:bg-[#A98CF2] text-white dark:text-[#15171D] border-transparent shadow-xs'
                        : 'bg-[#F7F5F1] dark:bg-[#15171D] border-[#E3DFD7] dark:border-[#323644] text-[#77717C] dark:text-[#ACADBB] hover:text-[#24212B] dark:hover:text-[#F8F8FA]'
                    }`}
                  >
                    {s.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Pacing / Timer Mode */}
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-[#77717C] dark:text-[#ACADBB] block mb-2">
              Play Mode
            </span>
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#F7F5F1] dark:bg-[#15171D] border border-[#E3DFD7] dark:border-[#323644]">
              <button
                type="button"
                onClick={() => {
                  sounds.playClick();
                  onChangeTimerMode('adaptive');
                }}
                className={`min-h-[42px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  timerMode !== 'untimed'
                    ? 'bg-white dark:bg-[#232630] text-[#24212B] dark:text-[#F8F8FA] shadow-xs border border-[#E3DFD7] dark:border-[#3A3E50]'
                    : 'text-[#77717C] dark:text-[#ACADBB]'
                }`}
              >
                <Clock className="w-3.5 h-3.5 text-[#7852C5] dark:text-[#A98CF2]" />
                <span>Timed</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  sounds.playClick();
                  onChangeTimerMode('untimed');
                }}
                className={`min-h-[42px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  timerMode === 'untimed'
                    ? 'bg-white dark:bg-[#232630] text-emerald-700 dark:text-emerald-300 shadow-xs border border-[#E3DFD7] dark:border-[#3A3E50]'
                    : 'text-[#77717C] dark:text-[#ACADBB]'
                }`}
              >
                <InfinityIcon className="w-3.5 h-3.5" />
                <span>Relaxed</span>
              </button>
            </div>
          </div>

          {/* Start Creating CTA */}
          <button
            type="button"
            data-start="true"
            disabled={isBuilding || !customizedPuzzle}
            onClick={() => {
              if (!customizedPuzzle) return;
              sounds.playClick();
              onStartPuzzle(customizedPuzzle, sourceSnapshotUrl);
            }}
            className="w-full min-h-[52px] py-3.5 px-6 rounded-2xl font-bold text-sm sm:text-base bg-[#7852C5] hover:bg-[#6540B2] dark:bg-[#A98CF2] dark:hover:bg-[#9776EA] text-white dark:text-[#15171D] flex items-center justify-center gap-2.5 shadow-lg shadow-[#7852C5]/25 dark:shadow-[#A98CF2]/20 cursor-pointer transition-all disabled:opacity-50"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Start Creating</span>
          </button>
        </section>
      </main>
    </div>
  );
};
