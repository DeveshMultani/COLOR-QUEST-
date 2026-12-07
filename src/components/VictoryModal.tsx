import React, { useEffect, useState } from 'react';
import {
  Trophy,
  RotateCcw,
  Home,
  Download,
  Sparkles,
  SplitSquareHorizontal,
  Bookmark,
  Check,
  Images,
  Upload,
} from 'lucide-react';
import type { GameDifficulty, ColorSchemeType, RegionData, TimerMode } from '../types/game.ts';
import { SCORING } from '../game/rules.ts';
import { renderArtworkDataUrl } from '../game/artworkRenderer.ts';
import { sounds } from '../services/soundEffects.ts';

interface VictoryModalProps {
  score: number;
  mistakes: number;
  hintsUsed: number;
  elapsedSeconds: number;
  timerMode: TimerMode;
  difficulty: GameDifficulty;
  colorScheme: ColorSchemeType;
  artworkName: string;
  regions: RegionData[];
  puzzleWidth: number;
  puzzleHeight: number;
  regionMap?: Int32Array;
  boundaryMap?: Uint8Array;
  sourceImageUrl?: string | null;
  onSaveToGallery: (finishedArtUrl: string, thumbnailUrl: string) => void;
  isSavedToGallery: boolean;
  saveError?: string | null;
  onOpenGallery: () => void;
  onCreateAnother: () => void;
  onReplay: () => void;
  onReturnToTitle: () => void;
  onOpenExport?: () => void;
}

export const VictoryModal: React.FC<VictoryModalProps> = ({
  score,
  mistakes,
  hintsUsed,
  elapsedSeconds,
  timerMode,
  difficulty,
  colorScheme,
  artworkName,
  regions,
  puzzleWidth,
  puzzleHeight,
  regionMap,
  boundaryMap,
  sourceImageUrl,
  onSaveToGallery,
  isSavedToGallery,
  saveError,
  onOpenGallery,
  onCreateAnother,
  onReplay,
  onReturnToTitle,
  onOpenExport,
}) => {
  const [finishedArtUrl, setFinishedArtUrl] = useState<string | null>(null);
  const [thumbnailUrl, setThumbnailUrl] = useState<string | null>(null);
  const [showCompare, setShowCompare] = useState<boolean>(false);
  const [splitPercent, setSplitPercent] = useState<number>(50);

  useEffect(() => {
    sounds.playVictory();
  }, []);

  useEffect(() => {
    const hi = renderArtworkDataUrl({
      width: puzzleWidth,
      height: puzzleHeight,
      regions,
      regionMap,
      boundaryMap,
      maxEdge: 960,
      mode: 'filled',
      showOutlines: true,
    });
    const thumb = renderArtworkDataUrl({
      width: puzzleWidth,
      height: puzzleHeight,
      regions,
      regionMap,
      boundaryMap,
      maxEdge: 420,
      mode: 'filled',
      showOutlines: true,
      mimeType: 'image/webp',
      quality: 0.82,
    });
    setFinishedArtUrl(hi);
    setThumbnailUrl(thumb || hi);
  }, [regions, puzzleWidth, puzzleHeight, regionMap, boundaryMap]);

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}m ${s}s`;
  };

  const isPerfect = mistakes === 0 && hintsUsed === 0;
  const accuracy = Math.round(Math.max(0, 100 - mistakes * 10 - hintsUsed * 4));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="victory-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#15171D]/80 select-none animate-fadeIn"
    >
      <div className="w-full max-w-2xl bg-white dark:bg-[#232630] border border-[#E3DFD7] dark:border-[#323644] rounded-3xl p-5 sm:p-8 shadow-2xl text-center relative overflow-y-auto max-h-[94vh] text-[#24212B] dark:text-[#F8F8FA]">
        {/* Header */}
        <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-[#F7F5F1] dark:bg-[#15171D] border border-[#E3DFD7] dark:border-[#323644] text-[#7852C5] dark:text-[#A98CF2] mb-2.5 animate-pop">
          <Trophy className="w-6 h-6" />
        </div>

        <h2 id="victory-title" className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight mb-0.5">
          Artwork Complete
        </h2>
        <p className="text-xs sm:text-sm text-[#77717C] dark:text-[#ACADBB] mb-4">
          {artworkName} · {difficulty} ({regions.length} regions) · {colorScheme.toUpperCase()}
        </p>

        {/* Finished Artwork Reveal */}
        {finishedArtUrl && (
          <div className="mb-4">
            <div className="relative w-full h-56 sm:h-72 rounded-2xl bg-[#F7F5F1] dark:bg-[#15171D] border border-[#E3DFD7] dark:border-[#323644] overflow-hidden flex items-center justify-center p-3">
              {showCompare && sourceImageUrl ? (
                <div className="relative inline-flex items-center justify-center overflow-hidden rounded-xl shadow-md">
                  <img
                    src={finishedArtUrl}
                    alt="Completed Color Block Artwork"
                    className="max-h-52 sm:max-h-64 max-w-full w-auto h-auto block"
                  />
                  <div
                    className="absolute inset-y-0 left-0 overflow-hidden pointer-events-none"
                    style={{ width: `${splitPercent}%` }}
                  >
                    <img
                      src={sourceImageUrl}
                      alt="Original Uploaded Artwork"
                      className="h-full max-w-none w-auto block"
                    />
                  </div>
                  <div
                    className="absolute top-0 bottom-0 w-0.5 bg-white shadow-md pointer-events-none"
                    style={{ left: `${splitPercent}%` }}
                  />
                </div>
              ) : (
                <img
                  src={finishedArtUrl}
                  alt="Completed Color Block Artwork"
                  className="max-h-52 sm:max-h-64 max-w-full w-auto h-auto rounded-xl shadow-md"
                />
              )}

              {sourceImageUrl && (
                <button
                  type="button"
                  onClick={() => {
                    sounds.playClick();
                    setShowCompare(v => !v);
                  }}
                  className={`absolute bottom-2.5 right-2.5 min-h-[36px] px-3 py-1 rounded-xl text-[11px] font-semibold flex items-center gap-1.5 border shadow-sm cursor-pointer transition-colors ${
                    showCompare
                      ? 'bg-[#7852C5] dark:bg-[#A98CF2] text-white dark:text-[#15171D] border-transparent'
                      : 'bg-white/95 dark:bg-[#232630]/95 border-[#E3DFD7] dark:border-[#323644]'
                  }`}
                >
                  <SplitSquareHorizontal className="w-3.5 h-3.5" />
                  <span>{showCompare ? 'Split View' : 'Before / After'}</span>
                </button>
              )}
            </div>

            {showCompare && sourceImageUrl && (
              <div className="flex items-center gap-3 px-3 py-1.5 mt-2 bg-[#F7F5F1] dark:bg-[#15171D] rounded-xl border border-[#E3DFD7] dark:border-[#323644] text-[11px]">
                <span className="text-[#77717C] dark:text-[#ACADBB]">Original</span>
                <input
                  type="range"
                  min={5}
                  max={95}
                  value={splitPercent}
                  onChange={e => setSplitPercent(Number(e.target.value))}
                  aria-label="Victory comparison slider"
                  className="flex-1 accent-[#7852C5] dark:accent-[#A98CF2] cursor-pointer"
                />
                <span className="font-semibold text-[#7852C5] dark:text-[#A98CF2]">Artwork</span>
              </div>
            )}
          </div>
        )}

        {/* Score & Flawless Strip */}
        <div className="bg-[#F7F5F1] dark:bg-[#15171D] border border-[#E3DFD7] dark:border-[#323644] rounded-2xl p-3.5 mb-3.5 flex flex-col sm:flex-row items-center justify-between gap-2">
          <div className="text-center sm:text-left">
            <div className="text-[11px] font-medium text-[#77717C] dark:text-[#ACADBB]">Final Score</div>
            <div className="text-3xl font-bold font-mono text-[#7852C5] dark:text-[#A98CF2] tabular-nums">
              {score.toLocaleString()}
            </div>
          </div>

          {isPerfect && (
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-950/60 border border-emerald-500/30 px-3 py-1.5 rounded-xl">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Flawless (+{SCORING.PERFECT_BONUS})</span>
            </div>
          )}
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-3 gap-2.5 mb-4 text-left">
          <div className="bg-[#F7F5F1] dark:bg-[#15171D] border border-[#E3DFD7] dark:border-[#323644] rounded-xl p-2.5">
            <div className="text-[10px] font-medium text-[#77717C] dark:text-[#ACADBB]">
              {timerMode === 'untimed' ? 'Pacing' : 'Clear Time'}
            </div>
            <div className="text-sm font-bold font-mono mt-0.5 tabular-nums">
              {timerMode === 'untimed' ? 'Relaxed' : formatTime(elapsedSeconds)}
            </div>
          </div>
          <div className="bg-[#F7F5F1] dark:bg-[#15171D] border border-[#E3DFD7] dark:border-[#323644] rounded-xl p-2.5">
            <div className="text-[10px] font-medium text-[#77717C] dark:text-[#ACADBB]">Accuracy</div>
            <div className="text-sm font-bold font-mono mt-0.5 tabular-nums">{accuracy}%</div>
          </div>
          <div className="bg-[#F7F5F1] dark:bg-[#15171D] border border-[#E3DFD7] dark:border-[#323644] rounded-xl p-2.5">
            <div className="text-[10px] font-medium text-[#77717C] dark:text-[#ACADBB]">Mistakes / Hints</div>
            <div className="text-sm font-bold font-mono mt-0.5 tabular-nums">
              {mistakes} / {hintsUsed}
            </div>
          </div>
        </div>

        {saveError && (
          <div className="mb-3 p-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-700/40 text-xs text-red-700 dark:text-red-300">
            {saveError}
          </div>
        )}

        {/* Primary Action CTAs */}
        <div className="flex flex-col gap-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {onOpenExport && (
              <button
                type="button"
                onClick={() => {
                  sounds.playClick();
                  onOpenExport();
                }}
                className="min-h-[46px] py-2.5 px-5 rounded-xl font-bold text-sm bg-[#7852C5] hover:bg-[#6540B2] dark:bg-[#A98CF2] dark:hover:bg-[#9776EA] text-white dark:text-[#15171D] flex items-center justify-center gap-2 shadow-md cursor-pointer transition-all"
              >
                <Download className="w-4 h-4" />
                <span>Download High-Res PNG</span>
              </button>
            )}

            <button
              type="button"
              disabled={!finishedArtUrl || isSavedToGallery}
              onClick={() => {
                if (!finishedArtUrl || isSavedToGallery) return;
                sounds.playClick();
                onSaveToGallery(finishedArtUrl, thumbnailUrl || finishedArtUrl);
              }}
              className={`min-h-[46px] py-2.5 px-5 rounded-xl font-bold text-sm flex items-center justify-center gap-2 border cursor-pointer transition-all ${
                isSavedToGallery
                  ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-700/50 text-emerald-700 dark:text-emerald-300'
                  : 'bg-[#F7F5F1] dark:bg-[#15171D] hover:bg-[#EFECE6] dark:hover:bg-[#1B1E27] border-[#E3DFD7] dark:border-[#323644]'
              }`}
            >
              {isSavedToGallery ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>Saved to Gallery</span>
                </>
              ) : (
                <>
                  <Bookmark className="w-4 h-4 text-[#7852C5] dark:text-[#A98CF2]" />
                  <span>Save to Gallery</span>
                </>
              )}
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              sounds.playClick();
              onCreateAnother();
            }}
            className="w-full min-h-[44px] py-2.5 px-5 rounded-xl font-semibold text-xs bg-[#F7F5F1] hover:bg-[#EFECE6] dark:bg-[#15171D] dark:hover:bg-[#1B1E27] border border-[#E3DFD7] dark:border-[#323644] flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <Upload className="w-4 h-4 text-[#7852C5] dark:text-[#A98CF2]" />
            <span>Create Another Artwork</span>
          </button>

          <div className="flex flex-wrap items-center justify-center gap-4 pt-1">
            <button
              type="button"
              onClick={() => {
                sounds.playClick();
                onOpenGallery();
              }}
              className="min-h-[38px] text-xs font-medium text-[#77717C] dark:text-[#ACADBB] hover:text-[#24212B] dark:hover:text-[#F8F8FA] flex items-center gap-1.5 px-2 cursor-pointer"
            >
              <Images className="w-3.5 h-3.5" />
              <span>My Gallery</span>
            </button>

            <span className="text-[#E3DFD7] dark:text-[#323644]" aria-hidden="true">·</span>

            <button
              type="button"
              onClick={() => {
                sounds.playClick();
                onReplay();
              }}
              className="min-h-[38px] text-xs font-medium text-[#77717C] dark:text-[#ACADBB] hover:text-[#24212B] dark:hover:text-[#F8F8FA] flex items-center gap-1.5 px-2 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Paint Again</span>
            </button>

            <span className="text-[#E3DFD7] dark:text-[#323644]" aria-hidden="true">·</span>

            <button
              type="button"
              onClick={() => {
                sounds.playClick();
                onReturnToTitle();
              }}
              className="min-h-[38px] text-xs font-medium text-[#77717C] dark:text-[#ACADBB] hover:text-[#24212B] dark:hover:text-[#F8F8FA] flex items-center gap-1.5 px-2 cursor-pointer"
            >
              <Home className="w-3.5 h-3.5" />
              <span>Home</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
