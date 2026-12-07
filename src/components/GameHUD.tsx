import React, { useState } from 'react';
import {
  RotateCcw,
  Undo2,
  Redo2,
  Lightbulb,
  Volume2,
  VolumeX,
  HelpCircle,
  Home,
  Clock,
  Award,
  RefreshCw,
  Image as ImageIcon,
  Download,
  Sun,
  Moon,
  MoreHorizontal,
  AlertTriangle,
  Infinity as InfinityIcon,
  Pause,
  Images,
  Heart,
} from 'lucide-react';
import type {
  GameDifficulty,
  ColorSchemeType,
  ColorModelMode,
  TimerMode,
  ThemeMode,
} from '../types/game.ts';
import { getTimerWarningLevel } from '../game/rules.ts';
import { sounds } from '../services/soundEffects.ts';

interface GameHUDProps {
  score: number;
  progressPercent: number;
  filledCount: number;
  totalRegions: number;
  mistakes: number;
  hintsUsed: number;
  timerSeconds: number;
  initialTimerSeconds: number;
  timerMode: TimerMode;
  onToggleTimerMode: () => void;
  onPauseToggle: () => void;
  timeDelta?: { text: string; type: 'bonus' | 'penalty' } | null;
  difficulty: GameDifficulty;
  colorScheme: ColorSchemeType;
  colorModel: ColorModelMode;
  artworkName: string;
  canUndo: boolean;
  onUndo: () => void;
  canRedo: boolean;
  onRedo: () => void;
  onHint: () => void;
  onReset: () => void;
  onOpenUpload: () => void;
  onOpenGallery: () => void;
  onOpenHelp: () => void;
  onOpenSupport: () => void;
  onOpenExport: () => void;
  onReturnToTitle: () => void;
  isMuted: boolean;
  onToggleMute: () => void;
  onRegenerate: () => void;
  isRegenerating?: boolean;
  theme: ThemeMode;
  onToggleTheme: () => void;
}

export const GameHUD: React.FC<GameHUDProps> = ({
  score,
  progressPercent,
  filledCount,
  totalRegions,
  timerSeconds,
  initialTimerSeconds,
  timerMode,
  onToggleTimerMode,
  onPauseToggle,
  timeDelta,
  difficulty,
  artworkName,
  canUndo,
  onUndo,
  canRedo,
  onRedo,
  onHint,
  onReset,
  onOpenUpload,
  onOpenGallery,
  onOpenHelp,
  onOpenSupport,
  onOpenExport,
  onReturnToTitle,
  isMuted,
  onToggleMute,
  onRegenerate,
  isRegenerating = false,
  theme,
  onToggleTheme,
}) => {
  const [moreOpen, setMoreOpen] = useState(false);

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  const warningLevel =
    timerMode === 'adaptive' ? getTimerWarningLevel(timerSeconds, initialTimerSeconds) : 'normal';

  const timerLabel =
    timerMode === 'adaptive' ? 'Adaptive' : timerMode === 'untimed' ? 'Relaxed' : 'Run';

  return (
    <header className="w-full bg-white dark:bg-[#232630] border-b border-[#E3DFD7] dark:border-[#323644] px-3 sm:px-4 py-2 select-none z-30 transition-colors shrink-0">
      <div className="max-w-[1600px] mx-auto flex items-center justify-between gap-2 sm:gap-3">
        {/* Left: Home & Artwork Context */}
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => {
              sounds.playClick();
              onReturnToTitle();
            }}
            className="min-h-[42px] flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F7F5F1] dark:bg-[#15171D] hover:bg-[#EFECE6] dark:hover:bg-[#1B1E27] border border-[#E3DFD7] dark:border-[#323644] text-xs font-semibold transition-colors cursor-pointer shrink-0"
            aria-label="Return to Homepage"
          >
            <Home className="w-4 h-4 text-[#7852C5] dark:text-[#A98CF2]" />
            <span className="hidden sm:inline">Home</span>
          </button>

          <div className="hidden md:flex items-center gap-2 min-w-0">
            <span className="font-display text-sm font-bold tracking-tight truncate max-w-[160px]">
              {artworkName}
            </span>
            <span className="text-[#77717C] dark:text-[#ACADBB]" aria-hidden="true">·</span>
            <span className="text-xs font-semibold text-[#7852C5] dark:text-[#A98CF2] capitalize whitespace-nowrap">
              {difficulty}
            </span>
          </div>
        </div>

        {/* Center: Progress + Timer + Pause */}
        <div className="flex items-center gap-1.5 sm:gap-3 flex-1 max-w-md justify-center min-w-0">
          <div className="flex-1 min-w-[56px] max-w-[160px] flex flex-col gap-1">
            <div className="flex items-center justify-between text-[11px] font-mono text-[#77717C] dark:text-[#ACADBB]">
              <span className="hidden sm:inline">Progress</span>
              <span className="text-[#24212B] dark:text-[#F8F8FA] font-semibold tabular-nums whitespace-nowrap">
                {filledCount}/{totalRegions}
                <span className="hidden sm:inline"> ({progressPercent}%)</span>
              </span>
            </div>
            <div className="w-full h-1.5 bg-[#EFECE6] dark:bg-[#15171D] rounded-full overflow-hidden border border-[#E3DFD7] dark:border-[#323644]">
              <div
                className="h-full bg-[#7852C5] dark:bg-[#A98CF2] transition-all duration-300"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>

          <div className="relative flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                sounds.playClick();
                onToggleTimerMode();
              }}
              className={`min-h-[40px] sm:min-h-[42px] flex items-center gap-1.5 px-2 sm:px-3 py-1.5 rounded-xl border font-mono transition-all cursor-pointer whitespace-nowrap ${
                warningLevel === 'critical'
                  ? 'bg-red-50 dark:bg-red-950/50 border-red-500 text-red-700 dark:text-red-300 ring-2 ring-red-500/30'
                  : warningLevel === 'warning'
                    ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-500/80 text-amber-800 dark:text-amber-300'
                    : 'bg-[#F7F5F1] dark:bg-[#15171D] border-[#E3DFD7] dark:border-[#323644]'
              }`}
              aria-label={`Timer mode: ${timerLabel}. Click to switch`}
              title="Click to cycle: Timed -> Relaxed -> Stopwatch"
            >
              {warningLevel !== 'normal' ? (
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              ) : timerMode === 'untimed' ? (
                <InfinityIcon className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              ) : (
                <Clock className="w-3.5 h-3.5 text-[#7852C5] dark:text-[#A98CF2] shrink-0" />
              )}

              <span className="tabular-nums font-bold text-xs">
                {timerMode === 'untimed' ? 'Relaxed' : formatTime(timerSeconds)}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                sounds.playClick();
                onPauseToggle();
              }}
              className="min-h-[42px] min-w-[42px] hidden sm:flex items-center justify-center rounded-xl bg-[#F7F5F1] dark:bg-[#15171D] hover:bg-[#EFECE6] dark:hover:bg-[#1B1E27] border border-[#E3DFD7] dark:border-[#323644] cursor-pointer transition-colors"
              aria-label="Pause Studio [P]"
              title="Pause [P]"
            >
              <Pause className="w-3.5 h-3.5 text-[#77717C] dark:text-[#ACADBB]" />
            </button>

            {timeDelta && (
              <div
                className={`absolute -bottom-6 right-0 text-[11px] font-mono font-bold px-1.5 py-0.5 rounded shadow-md z-40 pointer-events-none ${
                  timeDelta.type === 'bonus'
                    ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-500/40'
                    : 'bg-red-100 dark:bg-red-950 text-red-800 dark:text-red-300 border border-red-500/40'
                }`}
              >
                {timeDelta.text}
              </div>
            )}
          </div>
        </div>

        {/* Right: Score & Painting Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          <div className="min-h-[42px] hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#F7F5F1] dark:bg-[#15171D] border border-[#E3DFD7] dark:border-[#323644] text-[#7852C5] dark:text-[#A98CF2] text-xs font-mono">
            <Award className="w-3.5 h-3.5 shrink-0" />
            <span className="tabular-nums font-bold">{score}</span>
          </div>

          <button
            type="button"
            onClick={() => {
              sounds.playClick();
              onUndo();
            }}
            disabled={!canUndo}
            className={`min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl border transition-colors ${
              canUndo
                ? 'bg-[#F7F5F1] dark:bg-[#15171D] hover:bg-[#EFECE6] dark:hover:bg-[#1B1E27] border-[#E3DFD7] dark:border-[#323644] cursor-pointer'
                : 'bg-transparent border-[#E3DFD7]/50 dark:border-[#323644]/50 text-[#ACADBB]/50 cursor-not-allowed'
            }`}
            aria-label="Undo Last Move [Z]"
            title="Undo [Z]"
          >
            <Undo2 className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              sounds.playClick();
              onRedo();
            }}
            disabled={!canRedo}
            className={`hidden sm:flex min-h-[42px] min-w-[42px] items-center justify-center rounded-xl border transition-colors ${
              canRedo
                ? 'bg-[#F7F5F1] dark:bg-[#15171D] hover:bg-[#EFECE6] dark:hover:bg-[#1B1E27] border-[#E3DFD7] dark:border-[#323644] cursor-pointer'
                : 'bg-transparent border-[#E3DFD7]/50 dark:border-[#323644]/50 text-[#ACADBB]/50 cursor-not-allowed'
            }`}
            aria-label="Redo Move [Y]"
            title="Redo [Y]"
          >
            <Redo2 className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              sounds.playClick();
              onHint();
            }}
            className="min-h-[42px] min-w-[42px] flex items-center justify-center gap-1 px-2 sm:px-3 rounded-xl bg-[#F7F5F1] dark:bg-[#15171D] hover:bg-[#EFECE6] dark:hover:bg-[#1B1E27] border border-[#E3DFD7] dark:border-[#323644] text-xs font-semibold text-[#7852C5] dark:text-[#A98CF2] transition-colors cursor-pointer"
            aria-label="Use Hint [H]"
            title="Highlight an unfilled region (-25 pts) [H]"
          >
            <Lightbulb className="w-4 h-4 shrink-0" />
            <span className="hidden lg:inline">Hint</span>
          </button>

          <button
            type="button"
            onClick={() => {
              sounds.playClick();
              onOpenExport();
            }}
            className="min-h-[42px] hidden sm:flex items-center justify-center gap-1.5 px-3 rounded-xl bg-[#7852C5] hover:bg-[#6540B2] dark:bg-[#A98CF2] dark:hover:bg-[#9776EA] text-white dark:text-[#15171D] text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
            aria-label="Export High-Resolution Artwork"
            title="Export High-Resolution Artwork"
          >
            <Download className="w-4 h-4 shrink-0" />
            <span className="hidden lg:inline">Export</span>
          </button>

          {/* Desktop Secondary Actions */}
          <div className="hidden xl:flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                sounds.playClick();
                onReset();
              }}
              className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl bg-[#F7F5F1] dark:bg-[#15171D] hover:bg-[#EFECE6] dark:hover:bg-[#1B1E27] border border-[#E3DFD7] dark:border-[#323644] cursor-pointer"
              aria-label="Reset Canvas"
              title="Reset Canvas"
            >
              <RotateCcw className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                sounds.playClick();
                onRegenerate();
              }}
              disabled={isRegenerating}
              className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl bg-[#F7F5F1] dark:bg-[#15171D] hover:bg-[#EFECE6] dark:hover:bg-[#1B1E27] border border-[#E3DFD7] dark:border-[#323644] cursor-pointer"
              aria-label="Regenerate Segmentation"
              title="Regenerate Segmentation"
            >
              <RefreshCw
                className={`w-4 h-4 ${isRegenerating ? 'animate-spin text-[#7852C5] dark:text-[#A98CF2]' : ''}`}
              />
            </button>

            <button
              type="button"
              onClick={() => {
                sounds.playClick();
                onOpenUpload();
              }}
              className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl bg-[#F7F5F1] dark:bg-[#15171D] hover:bg-[#EFECE6] dark:hover:bg-[#1B1E27] border border-[#E3DFD7] dark:border-[#323644] cursor-pointer"
              aria-label="Upload Image"
              title="Upload New Image"
            >
              <ImageIcon className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                sounds.playClick();
                onToggleTheme();
              }}
              className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl bg-[#F7F5F1] dark:bg-[#15171D] hover:bg-[#EFECE6] dark:hover:bg-[#1B1E27] border border-[#E3DFD7] dark:border-[#323644] cursor-pointer"
              aria-label="Toggle Light or Dark Theme"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-[#A98CF2]" />
              ) : (
                <Moon className="w-4 h-4 text-[#7852C5]" />
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                sounds.playClick();
                onToggleMute();
              }}
              className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl bg-[#F7F5F1] dark:bg-[#15171D] hover:bg-[#EFECE6] dark:hover:bg-[#1B1E27] border border-[#E3DFD7] dark:border-[#323644] cursor-pointer"
              aria-label={isMuted ? 'Unmute Sound' : 'Mute Sound'}
            >
              {isMuted ? (
                <VolumeX className="w-4 h-4 text-[#77717C] dark:text-[#ACADBB]" />
              ) : (
                <Volume2 className="w-4 h-4 text-[#7852C5] dark:text-[#A98CF2]" />
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                sounds.playClick();
                onOpenSupport();
              }}
              className="min-h-[42px] px-3 py-2 flex items-center gap-1.5 rounded-xl bg-pink-50 dark:bg-pink-950/30 hover:bg-pink-100 dark:hover:bg-pink-900/40 border border-pink-200 dark:border-pink-800/40 text-pink-700 dark:text-pink-300 text-xs font-semibold cursor-pointer whitespace-nowrap"
              aria-label="Support Creator"
            >
              <Heart className="w-4 h-4 fill-current text-pink-600 dark:text-pink-400" />
              <span>Support</span>
            </button>

            <button
              type="button"
              onClick={() => {
                sounds.playClick();
                onOpenHelp();
              }}
              className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl bg-[#F7F5F1] dark:bg-[#15171D] hover:bg-[#EFECE6] dark:hover:bg-[#1B1E27] border border-[#E3DFD7] dark:border-[#323644] text-[#7852C5] dark:text-[#A98CF2] cursor-pointer"
              aria-label="Color Theory Field Guide"
            >
              <HelpCircle className="w-4 h-4" />
            </button>
          </div>

          {/* Overflow Menu (< xl) */}
          <div className="relative xl:hidden">
            <button
              type="button"
              onClick={() => {
                sounds.playClick();
                setMoreOpen(o => !o);
              }}
              className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl bg-[#F7F5F1] dark:bg-[#15171D] hover:bg-[#EFECE6] dark:hover:bg-[#1B1E27] border border-[#E3DFD7] dark:border-[#323644] cursor-pointer"
              aria-label="More Workspace Tools"
              aria-expanded={moreOpen}
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>

            {moreOpen && (
              <div
                className="absolute right-0 mt-2 w-56 rounded-2xl bg-white dark:bg-[#232630] border border-[#E3DFD7] dark:border-[#323644] shadow-2xl p-2 z-50 flex flex-col gap-1"
                onMouseLeave={() => setMoreOpen(false)}
              >
                <div className="sm:hidden flex items-center justify-between px-3 py-2 text-xs font-mono border-b border-[#E3DFD7] dark:border-[#323644] mb-1">
                  <span className="text-[#77717C] dark:text-[#ACADBB]">Score</span>
                  <span className="font-bold text-[#7852C5] dark:text-[#A98CF2] tabular-nums">{score}</span>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setMoreOpen(false);
                    onOpenExport();
                  }}
                  className="sm:hidden min-h-[42px] flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold hover:bg-[#F7F5F1] dark:hover:bg-[#15171D] text-left cursor-pointer"
                >
                  <Download className="w-4 h-4 text-[#7852C5] dark:text-[#A98CF2]" />
                  <span>Export High-Res PNG</span>
                </button>

                <button
                  type="button"
                  disabled={!canRedo}
                  onClick={() => {
                    setMoreOpen(false);
                    onRedo();
                  }}
                  className="sm:hidden min-h-[42px] flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium hover:bg-[#F7F5F1] dark:hover:bg-[#15171D] text-left cursor-pointer disabled:opacity-45"
                >
                  <Redo2 className="w-4 h-4 text-[#7852C5] dark:text-[#A98CF2]" />
                  <span>Redo Move</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMoreOpen(false);
                    onPauseToggle();
                  }}
                  className="sm:hidden min-h-[42px] flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium hover:bg-[#F7F5F1] dark:hover:bg-[#15171D] text-left cursor-pointer"
                >
                  <Pause className="w-4 h-4 text-[#7852C5] dark:text-[#A98CF2]" />
                  <span>Pause Studio</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMoreOpen(false);
                    onOpenUpload();
                  }}
                  className="min-h-[42px] flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium hover:bg-[#F7F5F1] dark:hover:bg-[#15171D] text-left cursor-pointer"
                >
                  <ImageIcon className="w-4 h-4 text-[#7852C5] dark:text-[#A98CF2]" />
                  <span>Upload Image</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMoreOpen(false);
                    onOpenGallery();
                  }}
                  className="min-h-[42px] flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium hover:bg-[#F7F5F1] dark:hover:bg-[#15171D] text-left cursor-pointer"
                >
                  <Images className="w-4 h-4 text-[#7852C5] dark:text-[#A98CF2]" />
                  <span>My Gallery</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMoreOpen(false);
                    onReset();
                  }}
                  className="min-h-[42px] flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium hover:bg-[#F7F5F1] dark:hover:bg-[#15171D] text-left cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Reset Canvas</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMoreOpen(false);
                    onRegenerate();
                  }}
                  className="min-h-[42px] flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium hover:bg-[#F7F5F1] dark:hover:bg-[#15171D] text-left cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Re-segment Artwork</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMoreOpen(false);
                    onToggleTheme();
                  }}
                  className="min-h-[42px] flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium hover:bg-[#F7F5F1] dark:hover:bg-[#15171D] text-left cursor-pointer"
                >
                  {theme === 'dark' ? (
                    <>
                      <Sun className="w-4 h-4 text-[#A98CF2]" />
                      <span>Switch to Light Mode</span>
                    </>
                  ) : (
                    <>
                      <Moon className="w-4 h-4 text-[#7852C5]" />
                      <span>Switch to Dark Mode</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMoreOpen(false);
                    onToggleMute();
                  }}
                  className="min-h-[42px] flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium hover:bg-[#F7F5F1] dark:hover:bg-[#15171D] text-left cursor-pointer"
                >
                  {isMuted ? (
                    <VolumeX className="w-4 h-4" />
                  ) : (
                    <Volume2 className="w-4 h-4 text-[#7852C5] dark:text-[#A98CF2]" />
                  )}
                  <span>{isMuted ? 'Unmute Audio' : 'Mute Audio'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMoreOpen(false);
                    onOpenHelp();
                  }}
                  className="min-h-[42px] flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium hover:bg-[#F7F5F1] dark:hover:bg-[#15171D] text-left cursor-pointer"
                >
                  <HelpCircle className="w-4 h-4 text-[#7852C5] dark:text-[#A98CF2]" />
                  <span>Field Guide</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
