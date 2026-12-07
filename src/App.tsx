/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { Loader2, Clock, Infinity as InfinityIcon } from 'lucide-react';
import type {
  AppScreen,
  GameDifficulty,
  ColorModelMode,
  ColorSchemeType,
  PresetImage,
  ColorSwatch,
  RegionData,
  PaintAction,
  TimerMode,
  ThemeMode,
  SavedArtwork,
} from './types/game.ts';
import {
  PRESETS,
  loadImage,
  buildPuzzleAsync,
  renderSourceSnapshotUrl,
  type AsyncPuzzleBuildResult,
  type SegmentationResult,
} from './game/imageSegmentation.ts';
import { generateHarmonicPalette } from './game/colorMath.ts';
import {
  evaluateMove,
  calculateProgress,
  checkCompletion,
  findHintRegion,
  calculateFinalScore,
  updateScore,
  calculateAdaptiveTime,
  SCORING,
  TIMER_CONFIG,
} from './game/rules.ts';
import {
  loadSavedArtworks,
  saveArtworkToGallery,
  deleteArtworkFromGallery,
} from './services/galleryStorage.ts';
import { sounds } from './services/soundEffects.ts';

// UI Components
import { TitleScreen } from './components/TitleScreen.tsx';
import { ImageUploadScreen } from './components/ImageUploadScreen.tsx';
import { PuzzleCustomizeScreen } from './components/PuzzleCustomizeScreen.tsx';
import { MyGalleryScreen } from './components/MyGalleryScreen.tsx';
import { GameHUD } from './components/GameHUD.tsx';
import { PuzzleCanvas } from './components/PuzzleCanvas.tsx';
import { PaletteDock } from './components/PaletteDock.tsx';
import { ColorInspector } from './components/ColorInspector.tsx';
import { VictoryModal } from './components/VictoryModal.tsx';
import { ColorTheoryModal } from './components/ColorTheoryModal.tsx';
import { ExportArtworkModal } from './components/ExportArtworkModal.tsx';
import { SupportCreatorModal } from './components/SupportCreatorModal.tsx';

function getInitialTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem('colorquest-theme');
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // ignore storage errors
  }
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return 'dark';
}

export default function App() {
  // Theme State (respects saved preference, falls back to OS preference)
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem('colorquest-theme', theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  const handleToggleTheme = useCallback(() => {
    setTheme(prev => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  // Multi-screen navigation state
  const [screen, setScreen] = useState<AppScreen>('home');

  // Gallery state
  const [galleryArtworks, setGalleryArtworks] = useState<SavedArtwork[]>(() => loadSavedArtworks());
  const [isSavedToGallery, setIsSavedToGallery] = useState<boolean>(false);
  const [gallerySaveError, setGallerySaveError] = useState<string | null>(null);

  // Studio Configuration State
  const [difficulty, setDifficulty] = useState<GameDifficulty>('easy');
  const [detailScale, setDetailScale] = useState<number>(1.0);
  const [colorModel, setColorModel] = useState<ColorModelMode>('rgb');
  const [colorScheme, setColorScheme] = useState<ColorSchemeType>('original');
  const [activePreset, setActivePreset] = useState<PresetImage>(PRESETS[0]);
  const [customImage, setCustomImage] = useState<HTMLImageElement | null>(null);
  const [customImageKey, setCustomImageKey] = useState<string>('custom');
  const [customArtworkName, setCustomArtworkName] = useState<string>('Custom Artwork');
  const [sourceImageUrl, setSourceImageUrl] = useState<string | null>(null);

  // Pending image waiting in Customize screen (Screen 3)
  const [pendingImage, setPendingImage] = useState<HTMLImageElement | null>(null);
  const [pendingTitle, setPendingTitle] = useState<string>(PRESETS[0].name);
  const [pendingCacheKey, setPendingCacheKey] = useState<string>(`preset:${PRESETS[0].id}`);
  const [pendingOrigin, setPendingOrigin] = useState<'upload' | 'preset'>('preset');

  // Active Segmentation & Puzzle State
  const [segmentation, setSegmentation] = useState<SegmentationResult | null>(null);
  const [activePalette, setActivePalette] = useState<ColorSwatch[]>([]);
  const [rawDominantSwatches, setRawDominantSwatches] = useState<ColorSwatch[]>([]);
  const [regions, setRegions] = useState<RegionData[]>([]);
  const [selectedSwatchIndex, setSelectedSwatchIndex] = useState<number>(0);
  const [hintRegionId, setHintRegionId] = useState<number | null>(null);
  const [hoveredRegionId, setHoveredRegionId] = useState<number | null>(null);

  // Background Processing State
  const [processingState, setProcessingState] = useState<{
    active: boolean;
    stage: string;
    percent: number;
  }>({ active: false, stage: '', percent: 0 });

  // Identify which swatch in the palette is designated for the hovered region
  const hoveredTargetSwatchIndex = useMemo(() => {
    if (hoveredRegionId === null) return null;
    const r = regions.find(item => item.id === hoveredRegionId);
    return r && !r.isCorrect ? r.targetColorIndex : null;
  }, [hoveredRegionId, regions]);

  // Gameplay Metrics & Adaptive Timer State
  const [score, setScore] = useState<number>(0);
  const [mistakes, setMistakes] = useState<number>(0);
  const [hintsUsed, setHintsUsed] = useState<number>(0);
  const [history, setHistory] = useState<PaintAction[]>([]);
  const [redoHistory, setRedoHistory] = useState<PaintAction[]>([]);
  const [timerMode, setTimerMode] = useState<TimerMode>('adaptive');
  const [initialTimerSeconds, setInitialTimerSeconds] = useState<number>(120);
  const [timerSeconds, setTimerSeconds] = useState<number>(120);
  const [isTimerRunning, setIsTimerRunning] = useState<boolean>(false);
  const [isTimedOut, setIsTimedOut] = useState<boolean>(false);
  const [timeDelta, setTimeDelta] = useState<{ text: string; type: 'bonus' | 'penalty' } | null>(null);
  const timeDeltaTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const triggerTimeDelta = useCallback((deltaText: string, type: 'bonus' | 'penalty') => {
    setTimeDelta({ text: deltaText, type });
    if (timeDeltaTimeoutRef.current) clearTimeout(timeDeltaTimeoutRef.current);
    timeDeltaTimeoutRef.current = setTimeout(() => {
      setTimeDelta(null);
    }, 1200);
  }, []);

  // Feedback banner & UI toggles
  const [lastFeedback, setLastFeedback] = useState<{
    message: string;
    type: 'correct' | 'compatible' | 'incorrect';
  } | null>(null);
  const [isInspectorOpen, setIsInspectorOpen] = useState<boolean>(false);
  const [isHelpOpen, setIsHelpOpen] = useState<boolean>(false);
  const [isExportOpen, setIsExportOpen] = useState<boolean>(false);
  const [isSupportOpen, setIsSupportOpen] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [isRegenerating, setIsRegenerating] = useState<boolean>(false);
  const actionLockRef = useRef<boolean>(false);

  // Mirror state machine to document.body.dataset.state
  useEffect(() => {
    const mapped =
      screen === 'home' ? 'title' : screen === 'victory' ? 'gameover' : screen;
    document.body.dataset.state = mapped;
  }, [screen]);

  // Adaptive Timer loop — auto-pauses during processing, modals, pause, victory, or untimed mode
  const isModalBlockingTimer = isExportOpen || isHelpOpen;
  useEffect(() => {
    if (
      screen !== 'playing' ||
      !isTimerRunning ||
      isTimedOut ||
      processingState.active ||
      isRegenerating ||
      isModalBlockingTimer ||
      timerMode === 'untimed'
    ) {
      return;
    }

    const interval = setInterval(() => {
      if (timerMode === 'adaptive') {
        setTimerSeconds(prev => {
          if (prev <= 1) {
            setIsTimerRunning(false);
            setIsTimedOut(true);
            sounds.playIncorrect();
            return 0;
          }
          return prev - 1;
        });
      } else if (timerMode === 'stopwatch') {
        setTimerSeconds(s => s + 1);
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [
    screen,
    isTimerRunning,
    isTimedOut,
    processingState.active,
    isRegenerating,
    isModalBlockingTimer,
    timerMode,
  ]);

  // Apply a finished puzzle build directly into the interactive studio
  const applyBuiltPuzzleToStudio = useCallback(
    (
      built: AsyncPuzzleBuildResult,
      snapshotUrl: string | null,
      diff: GameDifficulty,
      activeTimerMode: TimerMode
    ) => {
      setRawDominantSwatches(built.rawDominantSwatches);
      setActivePalette(built.activePalette);
      setSegmentation(built);
      setRegions(built.regions);
      setSourceImageUrl(snapshotUrl);
      setSelectedSwatchIndex(0);
      setHintRegionId(null);
      setHoveredRegionId(null);
      setHistory([]);
      setRedoHistory([]);
      setScore(0);
      setMistakes(0);
      setHintsUsed(0);
      setLastFeedback(null);
      setIsSavedToGallery(false);
      setGallerySaveError(null);

      const adaptive = calculateAdaptiveTime(built.regions, diff, built.width * built.height);
      setInitialTimerSeconds(adaptive.totalSeconds);
      if (activeTimerMode === 'adaptive') {
        setTimerSeconds(adaptive.totalSeconds);
      } else {
        setTimerSeconds(0);
      }
      setIsTimedOut(false);
      setIsTimerRunning(activeTimerMode !== 'untimed');
    },
    []
  );

  // Core Non-Blocking Web Worker Puzzle Initializer (for quick-start & regenerate)
  const initializePuzzle = useCallback(
    async (
      imgElement: HTMLImageElement,
      diff: GameDifficulty,
      scheme: ColorSchemeType,
      cacheKeyPrefix: string,
      activeTimerMode: TimerMode,
      scaleDetail = detailScale
    ) => {
      setIsRegenerating(true);
      setProcessingState({ active: true, stage: 'Preparing image canvas…', percent: 8 });
      try {
        let snapshot: string | null = null;
        try {
          snapshot = renderSourceSnapshotUrl(imgElement);
        } catch {
          snapshot = null;
        }

        const built = await buildPuzzleAsync(
          imgElement,
          diff,
          scheme,
          cacheKeyPrefix,
          (stage, percent) => {
            setProcessingState({ active: true, stage, percent });
          },
          scaleDetail
        );

        applyBuiltPuzzleToStudio(built, snapshot, diff, activeTimerMode);
      } catch (err) {
        console.error('Failed to initialize puzzle:', err);
        setLastFeedback({
          message: 'Could not segment image. Please try another photo or artwork.',
          type: 'incorrect',
        });
      } finally {
        setIsRegenerating(false);
        setProcessingState({ active: false, stage: '', percent: 100 });
      }
    },
    [applyBuiltPuzzleToStudio, detailScale]
  );

  // Handle scheme change on the fly
  const handleChangeScheme = useCallback(
    (newScheme: ColorSchemeType) => {
      setColorScheme(newScheme);
      if (rawDominantSwatches.length > 0 && segmentation) {
        const newPalette = generateHarmonicPalette(
          rawDominantSwatches,
          newScheme,
          rawDominantSwatches.length || 6
        );
        setActivePalette(newPalette);

        setRegions(prevRegions =>
          prevRegions.map(r => {
            const swatchIdx = r.targetColorIndex % newPalette.length;
            const swatch = newPalette[swatchIdx];
            return {
              ...r,
              targetColorIndex: swatchIdx,
              targetColorHex: swatch.hex,
              isCorrect: r.filledColorHex
                ? evaluateMove(r, r.filledColorHex, newPalette, newScheme).status === 'correct'
                : false,
            };
          })
        );
        setRedoHistory([]);
      }
    },
    [rawDominantSwatches, segmentation]
  );

  // Cycle timer mode: Adaptive Countdown -> Relaxed (Untimed) -> Speedrun Stopwatch
  const handleToggleTimerMode = useCallback(() => {
    sounds.playClick();
    setTimerMode(prev => {
      const next: TimerMode =
        prev === 'adaptive' ? 'untimed' : prev === 'untimed' ? 'stopwatch' : 'adaptive';
      if (next === 'adaptive') {
        const estimate = calculateAdaptiveTime(
          regions,
          difficulty,
          segmentation ? segmentation.width * segmentation.height : 100_000
        );
        setInitialTimerSeconds(estimate.totalSeconds);
        setTimerSeconds(estimate.totalSeconds);
        setIsTimedOut(false);
        setIsTimerRunning(true);
      } else if (next === 'untimed') {
        setIsTimedOut(false);
        setIsTimerRunning(false);
      } else {
        setTimerSeconds(0);
        setIsTimedOut(false);
        setIsTimerRunning(true);
      }
      return next;
    });
  }, [regions, difficulty, segmentation]);

  // Quick-start a preset directly into Screen 4 (used by hero CTA & ?autostart=1)
  const handleQuickStartPreset = useCallback(
    async (preset: PresetImage, diffOverride?: GameDifficulty, modelOverride?: ColorModelMode) => {
      const targetDiff = diffOverride ?? preset.difficulty ?? difficulty;
      const targetModel = modelOverride ?? colorModel;
      setDifficulty(targetDiff);
      setColorModel(targetModel);
      setActivePreset(preset);
      setCustomImage(null);
      setCustomArtworkName(preset.name);
      setScreen('playing');

      try {
        const img = await loadImage(preset.svgDataUri);
        await initializePuzzle(img, targetDiff, colorScheme, `preset:${preset.id}`, timerMode, 1.0);
      } catch (err) {
        console.error('Failed to load preset image:', err);
      }
    },
    [difficulty, colorModel, colorScheme, initializePuzzle, timerMode]
  );

  // Autostart URL parameter support (?autostart=1)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      void handleQuickStartPreset(PRESETS[0], 'easy', 'rgb');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Select preset on Screen 1 -> transition to Screen 3 Customize
  const handleSelectPresetForCustomize = useCallback(async (preset: PresetImage) => {
    setActivePreset(preset);
    setCustomImage(null);
    setDifficulty(preset.difficulty);
    setDetailScale(1.0);
    setPendingTitle(preset.name);
    setPendingCacheKey(`preset:${preset.id}`);
    setPendingOrigin('preset');
    try {
      const img = await loadImage(preset.svgDataUri);
      setPendingImage(img);
      setScreen('customize');
    } catch (err) {
      console.error('Failed to load preset for customization:', err);
    }
  }, []);

  // Screen 2 Upload -> Continue to Screen 3 Customize
  const handleUploadContinue = useCallback((img: HTMLImageElement, title: string) => {
    const uploadId = `upload:${Date.now()}:${img.naturalWidth || img.width}x${img.naturalHeight || img.height}`;
    setCustomImage(img);
    setCustomImageKey(uploadId);
    setCustomArtworkName(title || 'Custom Artwork');
    setPendingImage(img);
    setPendingTitle(title || 'Custom Artwork');
    setPendingCacheKey(uploadId);
    setPendingOrigin('upload');
    setDetailScale(1.0);
    setScreen('customize');
  }, []);

  // Screen 3 Customize -> Start Creating in Screen 4 Studio
  const handleStartCustomizedPuzzle = useCallback(
    (builtPuzzle: AsyncPuzzleBuildResult, sourceSnapshot: string | null) => {
      if (pendingOrigin === 'upload') {
        setCustomImage(pendingImage);
        setCustomImageKey(pendingCacheKey);
        setCustomArtworkName(pendingTitle);
      } else {
        setCustomImage(null);
        setCustomArtworkName(pendingTitle);
      }
      applyBuiltPuzzleToStudio(builtPuzzle, sourceSnapshot, difficulty, timerMode);
      setScreen('playing');
    },
    [
      pendingOrigin,
      pendingImage,
      pendingCacheKey,
      pendingTitle,
      difficulty,
      timerMode,
      applyBuiltPuzzleToStudio,
    ]
  );

  // Interactive Region Click handler: Deliberate Swatch Selection (no auto-switch!)
  const handleRegionClick = useCallback(
    (regionId: number) => {
      if (actionLockRef.current || processingState.active) return;
      actionLockRef.current = true;
      setTimeout(() => {
        actionLockRef.current = false;
      }, 180);

      const regionIndex = regions.findIndex(r => r.id === regionId);
      if (regionIndex === -1) return;

      const region = regions[regionIndex];

      if (region.isCorrect) {
        sounds.playClick();
        setLastFeedback({
          message: `Partition #${regionId} is already painted cleanly.`,
          type: 'correct',
        });
        return;
      }

      const swatchToApply = activePalette[selectedSwatchIndex];
      if (!swatchToApply) return;

      const evalResult = evaluateMove(region, swatchToApply.hex, activePalette, colorScheme);

      if (evalResult.status === 'correct' || evalResult.status === 'compatible') {
        if (evalResult.status === 'correct') {
          sounds.playCorrect();
        } else {
          sounds.playCompatible();
        }

        const updatedRegion: RegionData = {
          ...region,
          filledColorHex: swatchToApply.hex,
          isCorrect: true,
        };
        const nextRegions = [...regions];
        nextRegions[regionIndex] = updatedRegion;
        setRegions(nextRegions);

        const nextScore = updateScore(score, evalResult.pointsDelta);
        setScore(nextScore);

        if (timerMode === 'adaptive') {
          const bonus = evalResult.status === 'correct' ? TIMER_CONFIG.CORRECT_STREAK_BONUS_SECS : 1;
          setTimerSeconds(s => Math.min(TIMER_CONFIG.MAX_TIME_SECONDS, s + bonus));
          triggerTimeDelta(`+${bonus}s`, 'bonus');
        }

        const action: PaintAction = {
          regionId,
          previousColorHex: region.filledColorHex,
          newColorHex: swatchToApply.hex,
          wasCorrect: true,
          wasPreviouslyCorrect: Boolean(region.isCorrect),
          pointsEarned: evalResult.pointsDelta,
        };
        setHistory(prev => [...prev, action]);
        setRedoHistory([]);
        setLastFeedback({ message: evalResult.message, type: evalResult.status });

        if (hintRegionId === regionId) {
          setHintRegionId(null);
        }

        if (checkCompletion(nextRegions)) {
          setIsTimerRunning(false);
          const finalScore = calculateFinalScore({
            baseScore: nextScore,
            mistakes,
            hintsUsed,
            isCompleted: true,
          });
          setScore(finalScore);
          setTimeout(() => {
            setScreen('victory');
          }, 420);
        }
      } else {
        sounds.playIncorrect();
        setMistakes(m => m + 1);
        setScore(s => updateScore(s, evalResult.pointsDelta));
        if (timerMode === 'adaptive') {
          setTimerSeconds(s => Math.max(0, s - TIMER_CONFIG.WRONG_MOVE_PENALTY_SECS));
          triggerTimeDelta(`-${TIMER_CONFIG.WRONG_MOVE_PENALTY_SECS}s`, 'penalty');
        }
        setLastFeedback({
          message: `Mismatch! Partition #${regionId} needs Swatch #${region.targetColorIndex + 1} (${region.targetColorHex.toUpperCase()}). You selected Swatch #${selectedSwatchIndex + 1}.`,
          type: 'incorrect',
        });
      }
    },
    [
      processingState.active,
      regions,
      activePalette,
      selectedSwatchIndex,
      colorScheme,
      hintRegionId,
      score,
      mistakes,
      hintsUsed,
      timerMode,
      triggerTimeDelta,
    ]
  );

  // Hint button handler
  const handleHint = useCallback(() => {
    const hintRegion = findHintRegion(regions);
    if (!hintRegion) return;

    sounds.playHint();
    setHintsUsed(h => h + 1);
    setScore(s => updateScore(s, -SCORING.HINT_PENALTY));
    setHintRegionId(hintRegion.id);

    if (hintRegion.targetColorIndex < activePalette.length) {
      setSelectedSwatchIndex(hintRegion.targetColorIndex);
    }

    setLastFeedback({
      message: `Hint: Partition #${hintRegion.id} needs Swatch #${hintRegion.targetColorIndex + 1}!`,
      type: 'compatible',
    });
  }, [regions, activePalette]);

  // Undo handler
  const handleUndo = useCallback(() => {
    if (history.length === 0) return;
    const lastAction = history[history.length - 1];
    sounds.playClick();

    setRegions(prevRegions =>
      prevRegions.map(r =>
        r.id === lastAction.regionId
          ? {
              ...r,
              filledColorHex: lastAction.previousColorHex,
              isCorrect: lastAction.wasPreviouslyCorrect,
            }
          : r
      )
    );

    setScore(s => updateScore(s, -lastAction.pointsEarned));
    setHistory(prev => prev.slice(0, -1));
    setRedoHistory(prev => [...prev, lastAction]);
    setLastFeedback({ message: 'Move undone.', type: 'compatible' });
  }, [history]);

  // Redo handler
  const handleRedo = useCallback(() => {
    if (redoHistory.length === 0) return;
    const actionToRestore = redoHistory[redoHistory.length - 1];
    sounds.playClick();

    const nextRegions = regions.map(r =>
      r.id === actionToRestore.regionId
        ? {
            ...r,
            filledColorHex: actionToRestore.newColorHex,
            isCorrect: actionToRestore.wasCorrect,
          }
        : r
    );

    setRegions(nextRegions);
    const nextScore = updateScore(score, actionToRestore.pointsEarned);
    setScore(nextScore);
    setRedoHistory(prev => prev.slice(0, -1));
    setHistory(prev => [...prev, actionToRestore]);
    setLastFeedback({ message: 'Move redone.', type: 'correct' });

    if (checkCompletion(nextRegions)) {
      setIsTimerRunning(false);
      const finalScore = calculateFinalScore({
        baseScore: nextScore,
        mistakes,
        hintsUsed,
        isCompleted: true,
      });
      setScore(finalScore);
      setTimeout(() => {
        setScreen('victory');
      }, 420);
    }
  }, [redoHistory, regions, score, mistakes, hintsUsed]);

  // Sync debug/verification state to window.__CQ__
  useEffect(() => {
    (window as unknown as Record<string, unknown>).__CQ__ = {
      screen,
      regions,
      activePalette,
      selectedSwatchIndex,
      handleRegionClick,
      colorScheme,
      timerMode,
      initialTimerSeconds,
      timerSeconds,
      canRedo: redoHistory.length > 0,
      handleUndo,
      handleRedo,
    };
  }, [
    screen,
    regions,
    activePalette,
    selectedSwatchIndex,
    handleRegionClick,
    colorScheme,
    timerMode,
    initialTimerSeconds,
    timerSeconds,
    redoHistory.length,
    handleUndo,
    handleRedo,
  ]);

  // Reset current puzzle
  const handleResetPuzzle = useCallback(() => {
    sounds.playClick();
    setRegions(prev =>
      prev.map(r => ({
        ...r,
        filledColorHex: null,
        isCorrect: false,
      }))
    );
    setHistory([]);
    setRedoHistory([]);
    setHintRegionId(null);
    setScore(0);
    setMistakes(0);
    setHintsUsed(0);
    setIsSavedToGallery(false);
    setGallerySaveError(null);
    if (timerMode === 'adaptive') {
      setTimerSeconds(initialTimerSeconds);
    } else {
      setTimerSeconds(0);
    }
    setIsTimedOut(false);
    setIsTimerRunning(timerMode !== 'untimed');
    setLastFeedback({ message: 'Canvas reset. All partitions cleared.', type: 'compatible' });
  }, [timerMode, initialTimerSeconds]);

  // Add overtime or switch to relaxed when adaptive timer expires
  const handleAddOvertime = useCallback(() => {
    sounds.playClick();
    setTimerSeconds(60);
    setIsTimedOut(false);
    setIsTimerRunning(true);
    setScore(s => Math.max(0, s - 50));
    setLastFeedback({ message: '+60s Overtime added (-50 pts)! Keep painting!', type: 'compatible' });
  }, []);

  const handleSwitchToRelaxedAfterTimeout = useCallback(() => {
    sounds.playClick();
    setTimerMode('untimed');
    setIsTimedOut(false);
    setIsTimerRunning(false);
    setLastFeedback({ message: 'Switched to Relaxed (Untimed) mode.', type: 'compatible' });
  }, []);

  // Regenerate segmentation inside Studio
  const handleRegenerate = useCallback(async () => {
    const currentImg = customImage || (await loadImage(activePreset.svgDataUri));
    const key = customImage
      ? `${customImageKey}:regen:${Date.now()}`
      : `preset:${activePreset.id}:regen:${Date.now()}`;
    await initializePuzzle(currentImg, difficulty, colorScheme, key, timerMode, detailScale);
    setLastFeedback({ message: 'Puzzle re-segmented cleanly.', type: 'compatible' });
  }, [customImage, customImageKey, activePreset, difficulty, colorScheme, initializePuzzle, timerMode, detailScale]);

  // Save finished artwork to persistent My Gallery
  const currentArtworkTitle = customImage ? customArtworkName : activePreset.name;

  const handleSaveToGallery = useCallback(
    (finishedArtUrl: string, thumbnailUrl: string) => {
      setGallerySaveError(null);
      const elapsedSeconds =
        timerMode === 'adaptive'
          ? Math.max(1, initialTimerSeconds - timerSeconds)
          : timerSeconds;
      const accuracy = Math.round(Math.max(0, 100 - mistakes * 10 - hintsUsed * 4));
      try {
        const res = saveArtworkToGallery({
          title: currentArtworkTitle,
          artworkDataUrl: finishedArtUrl,
          thumbnailDataUrl: thumbnailUrl,
          sourceImageUrl,
          difficulty,
          colorScheme,
          colorModel,
          regionCount: regions.length,
          distinctColors: activePalette.length,
          score,
          elapsedSeconds,
          timerMode,
          accuracy,
        });
        setGalleryArtworks(res.all);
        setIsSavedToGallery(true);
      } catch (err) {
        setGallerySaveError(
          err instanceof Error ? err.message : 'Unable to save artwork to browser storage.'
        );
      }
    },
    [
      currentArtworkTitle,
      sourceImageUrl,
      difficulty,
      colorScheme,
      colorModel,
      regions.length,
      activePalette.length,
      score,
      timerMode,
      initialTimerSeconds,
      timerSeconds,
      mistakes,
      hintsUsed,
    ]
  );

  const handleDeleteArtwork = useCallback((id: string) => {
    const next = deleteArtworkFromGallery(id);
    setGalleryArtworks(next);
  }, []);

  const handleOpenGallery = useCallback(() => {
    setScreen('gallery');
  }, []);

  // Toggle Mute
  const handleToggleMute = useCallback(() => {
    const nextMuted = !isMuted;
    sounds.setMuted(nextMuted);
    setIsMuted(nextMuted);
  }, [isMuted]);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      if (e.key >= '1' && e.key <= '9') {
        const num = parseInt(e.key, 10) - 1;
        if (num < activePalette.length && screen === 'playing') {
          sounds.playClick();
          setSelectedSwatchIndex(num);
        }
      } else if (e.key === 'h' || e.key === 'H') {
        if (screen === 'playing') handleHint();
      } else if ((e.key === 'z' || e.key === 'Z') && !e.shiftKey) {
        if (screen === 'playing') handleUndo();
      } else if (
        e.key === 'y' ||
        e.key === 'Y' ||
        ((e.key === 'z' || e.key === 'Z') && e.shiftKey)
      ) {
        if (screen === 'playing') handleRedo();
      } else if (e.key === 'm' || e.key === 'M') {
        handleToggleMute();
      } else if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
        if (isExportOpen || isHelpOpen) return;
        if (screen === 'playing') {
          setScreen('paused');
        } else if (screen === 'paused') {
          setScreen('playing');
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    screen,
    activePalette.length,
    handleHint,
    handleUndo,
    handleRedo,
    handleToggleMute,
    isExportOpen,
    isHelpOpen,
  ]);

  const progressPercent = calculateProgress(regions);
  const filledCount = regions.filter(r => r.isCorrect).length;
  const selectedSwatch = activePalette[selectedSwatchIndex] || null;

  return (
    <div className="relative w-full h-screen bg-[#F7F5F1] dark:bg-[#15171D] text-[#24212B] dark:text-[#F8F8FA] flex flex-col overflow-hidden select-none transition-colors">
      {/* Screen 1: Editorial Homepage */}
      {screen === 'home' && (
        <div className="flex-1 overflow-y-auto">
          <TitleScreen
            onStartUpload={() => setScreen('upload')}
            onSelectPresetForCustomize={preset => void handleSelectPresetForCustomize(preset)}
            onQuickStartPreset={preset => void handleQuickStartPreset(preset)}
            onOpenGallery={handleOpenGallery}
            savedCount={galleryArtworks.length}
            onOpenHelp={() => setIsHelpOpen(true)}
            onOpenSupport={() => setIsSupportOpen(true)}
            theme={theme}
            onToggleTheme={handleToggleTheme}
            isMuted={isMuted}
            onToggleMute={handleToggleMute}
          />
        </div>
      )}

      {/* Screen 2: Dedicated Image Upload & Framing Screen */}
      {screen === 'upload' && (
        <div className="flex-1 overflow-y-auto">
          <ImageUploadScreen
            onBack={() => setScreen('home')}
            onContinue={handleUploadContinue}
            theme={theme}
            onToggleTheme={handleToggleTheme}
          />
        </div>
      )}

      {/* Screen 3: Puzzle Customization & Live Preview Screen */}
      {screen === 'customize' && pendingImage && (
        <div className="flex-1 overflow-y-auto">
          <PuzzleCustomizeScreen
            sourceImage={pendingImage}
            artworkTitle={pendingTitle}
            cacheKeyPrefix={pendingCacheKey}
            difficulty={difficulty}
            onChangeDifficulty={setDifficulty}
            detailScale={detailScale}
            onChangeDetailScale={setDetailScale}
            colorModel={colorModel}
            onChangeColorModel={setColorModel}
            colorScheme={colorScheme}
            onChangeColorScheme={setColorScheme}
            timerMode={timerMode}
            onChangeTimerMode={setTimerMode}
            onBack={() => setScreen(pendingOrigin === 'upload' ? 'upload' : 'home')}
            onStartPuzzle={handleStartCustomizedPuzzle}
            theme={theme}
            onToggleTheme={handleToggleTheme}
          />
        </div>
      )}

      {/* Screen 6: My Gallery */}
      {screen === 'gallery' && (
        <div className="flex-1 overflow-y-auto">
          <MyGalleryScreen
            artworks={galleryArtworks}
            onBack={() => setScreen('home')}
            onCreateNew={() => setScreen('upload')}
            onDeleteArtwork={handleDeleteArtwork}
            onOpenSupport={() => setIsSupportOpen(true)}
            theme={theme}
            onToggleTheme={handleToggleTheme}
          />
        </div>
      )}

      {/* Screen 4 (and Screen 5 Victory Overlay): Painting Studio */}
      {(screen === 'playing' || screen === 'paused' || screen === 'victory') && (
        <>
          <GameHUD
            score={score}
            progressPercent={progressPercent}
            filledCount={filledCount}
            totalRegions={regions.length}
            mistakes={mistakes}
            hintsUsed={hintsUsed}
            timerSeconds={timerSeconds}
            initialTimerSeconds={initialTimerSeconds}
            timerMode={timerMode}
            onToggleTimerMode={handleToggleTimerMode}
            onPauseToggle={() => setScreen(s => (s === 'paused' ? 'playing' : 'paused'))}
            timeDelta={timeDelta}
            difficulty={difficulty}
            colorScheme={colorScheme}
            colorModel={colorModel}
            artworkName={currentArtworkTitle}
            canUndo={history.length > 0}
            onUndo={handleUndo}
            canRedo={redoHistory.length > 0}
            onRedo={handleRedo}
            onHint={handleHint}
            onReset={handleResetPuzzle}
            onOpenUpload={() => {
              setIsTimerRunning(false);
              setScreen('upload');
            }}
            onOpenGallery={handleOpenGallery}
            onOpenHelp={() => setIsHelpOpen(true)}
            onOpenSupport={() => setIsSupportOpen(true)}
            onOpenExport={() => setIsExportOpen(true)}
            onReturnToTitle={() => {
              setScreen('home');
              setIsTimerRunning(false);
              setIsTimedOut(false);
            }}
            isMuted={isMuted}
            onToggleMute={handleToggleMute}
            onRegenerate={handleRegenerate}
            isRegenerating={isRegenerating}
            theme={theme}
            onToggleTheme={handleToggleTheme}
          />

          {/* Compact Feedback Strip */}
          {lastFeedback && (
            <div
              className={`w-full py-1.5 px-4 text-center text-xs font-medium tracking-wide border-b transition-colors shrink-0 truncate ${
                lastFeedback.type === 'correct'
                  ? 'bg-emerald-50 dark:bg-[#172821] text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/40'
                  : lastFeedback.type === 'compatible'
                    ? 'bg-violet-50 dark:bg-[#241E35] text-[#5B3CA1] dark:text-[#C5B3F6] border-violet-200 dark:border-[#3E335C]'
                    : 'bg-red-50 dark:bg-[#2C191C] text-red-700 dark:text-red-300 border-red-200 dark:border-red-800/40'
              }`}
            >
              {lastFeedback.message}
            </div>
          )}

          {/* Responsive Studio Workspace: Canvas Center + Persistent Desktop Palette Right + Mobile Bottom Dock */}
          <div className="relative flex-1 flex flex-col lg:flex-row min-h-0 w-full overflow-hidden">
            <main
              aria-label="Coloring Canvas Area"
              className="flex-1 min-h-0 relative bg-[#EFECE6] dark:bg-[#15171D]"
            >
              {segmentation ? (
                <PuzzleCanvas
                  width={segmentation.width}
                  height={segmentation.height}
                  regions={regions}
                  regionMap={segmentation.regionMap}
                  boundaryMap={segmentation.boundaryMap}
                  palette={activePalette}
                  selectedSwatch={selectedSwatch}
                  hintRegionId={hintRegionId}
                  onRegionClick={handleRegionClick}
                  lastFeedback={lastFeedback}
                  onOpenExport={() => setIsExportOpen(true)}
                  onHoverRegionChange={setHoveredRegionId}
                  sourceImageUrl={sourceImageUrl}
                  theme={theme}
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-[#77717C] dark:text-[#ACADBB] text-xs">
                  Preparing color partitions...
                </div>
              )}

              {/* Non-blocking Background Web Worker Progress Overlay */}
              {processingState.active && (
                <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#15171D]/60 p-4">
                  <div className="w-full max-w-sm bg-white dark:bg-[#232630] border border-[#E3DFD7] dark:border-[#323644] rounded-3xl p-5 shadow-2xl text-center">
                    <div className="flex items-center justify-center gap-2 text-sm font-semibold mb-2">
                      <Loader2 className="w-4 h-4 animate-spin text-[#7852C5] dark:text-[#A98CF2]" />
                      <span>Optimizing Puzzle Regions</span>
                    </div>
                    <p className="text-xs text-[#77717C] dark:text-[#ACADBB] mb-3">
                      {processingState.stage || 'Running adaptive OKLab segmentation…'}
                    </p>
                    <div className="w-full h-2 bg-[#F7F5F1] dark:bg-[#15171D] rounded-full overflow-hidden border border-[#E3DFD7] dark:border-[#323644]">
                      <div
                        className="h-full bg-[#7852C5] dark:bg-[#A98CF2] transition-all duration-200"
                        style={{ width: `${Math.max(8, processingState.percent)}%` }}
                      />
                    </div>
                    <p className="text-[11px] text-[#77717C] dark:text-[#ACADBB] mt-2 font-mono">
                      Timer paused while processing
                    </p>
                  </div>
                </div>
              )}

              {/* Floating/Overlay Color Inspector on Mobile/Tablet (< lg) */}
              {isInspectorOpen && (
                <div className="lg:hidden absolute inset-x-3 bottom-3 z-30 max-h-[60vh] overflow-y-auto shadow-2xl rounded-2xl">
                  <ColorInspector
                    swatch={selectedSwatch}
                    activeModel={colorModel}
                    activeScheme={colorScheme}
                    onClose={() => setIsInspectorOpen(false)}
                  />
                </div>
              )}
            </main>

            {/* Sliding Color Inspector Panel on Desktop (lg+) */}
            {isInspectorOpen && (
              <div className="hidden lg:block w-80 xl:w-88 border-l border-[#E3DFD7] dark:border-[#323644] p-4 bg-[#F7F5F1] dark:bg-[#1B1E27] overflow-y-auto shrink-0">
                <ColorInspector
                  swatch={selectedSwatch}
                  activeModel={colorModel}
                  activeScheme={colorScheme}
                  onClose={() => setIsInspectorOpen(false)}
                />
              </div>
            )}

            {/* Right Sidebar on Desktop (lg+), Horizontal Bottom Bar on Tablet/Mobile (< lg) */}
            <PaletteDock
              palette={activePalette}
              selectedSwatchIndex={selectedSwatchIndex}
              onSelectSwatch={setSelectedSwatchIndex}
              colorModel={colorModel}
              onToggleModel={setColorModel}
              colorScheme={colorScheme}
              onChangeScheme={handleChangeScheme}
              regions={regions}
              onToggleInspector={() => setIsInspectorOpen(open => !open)}
              isInspectorOpen={isInspectorOpen}
              highlightedSwatchIndex={hoveredTargetSwatchIndex}
            />
          </div>
        </>
      )}

      {/* Paused Modal */}
      {screen === 'paused' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pause-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#15171D]/78 select-none animate-fadeIn"
        >
          <div className="w-full max-w-sm bg-white dark:bg-[#232630] border border-[#E3DFD7] dark:border-[#323644] rounded-3xl p-6 text-center shadow-2xl">
            <h2 id="pause-title" className="font-display text-xl font-bold mb-2">
              Studio Paused
            </h2>
            <p className="text-xs text-[#77717C] dark:text-[#ACADBB] mb-6">
              Timer is paused while you inspect the palette.
            </p>
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  sounds.playClick();
                  setScreen('playing');
                }}
                className="w-full min-h-[44px] py-2.5 rounded-xl font-bold text-xs bg-[#7852C5] hover:bg-[#6540B2] dark:bg-[#A98CF2] dark:hover:bg-[#9776EA] text-white dark:text-[#15171D] cursor-pointer transition-all"
              >
                Resume Painting
              </button>
              <button
                type="button"
                onClick={() => {
                  sounds.playClick();
                  handleResetPuzzle();
                  setScreen('playing');
                }}
                className="w-full min-h-[44px] py-2.5 rounded-xl font-semibold text-xs bg-[#F7F5F1] hover:bg-[#EFECE6] dark:bg-[#15171D] dark:hover:bg-[#1B1E27] border border-[#E3DFD7] dark:border-[#323644] cursor-pointer transition-colors"
              >
                Restart Artwork
              </button>
              <button
                type="button"
                onClick={() => {
                  sounds.playClick();
                  setScreen('home');
                }}
                className="w-full min-h-[44px] py-2.5 rounded-xl font-semibold text-xs bg-[#F7F5F1] hover:bg-[#EFECE6] dark:bg-[#15171D] dark:hover:bg-[#1B1E27] border border-[#E3DFD7] dark:border-[#323644] cursor-pointer transition-colors"
              >
                Return Home
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Adaptive Timer Timeout Modal */}
      {isTimedOut && screen === 'playing' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="timeout-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#15171D]/78 select-none animate-fadeIn"
        >
          <div className="w-full max-w-sm bg-white dark:bg-[#232630] border border-red-300 dark:border-red-500/40 rounded-3xl p-6 text-center shadow-2xl">
            <div className="w-12 h-12 mx-auto mb-3 rounded-2xl bg-red-50 dark:bg-red-500/15 border border-red-200 dark:border-red-500/30 flex items-center justify-center text-red-600 dark:text-red-400">
              <Clock className="w-6 h-6" />
            </div>
            <h2 id="timeout-title" className="font-display text-xl font-bold mb-1">
              Time Expired
            </h2>
            <p className="text-xs text-[#77717C] dark:text-[#ACADBB] mb-5">
              You finished {filledCount} of {regions.length} partitions ({Math.round(progressPercent)}%).
            </p>
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={handleAddOvertime}
                className="w-full min-h-[44px] py-2.5 rounded-xl font-bold text-xs bg-[#7852C5] hover:bg-[#6540B2] dark:bg-[#A98CF2] dark:hover:bg-[#9776EA] text-white dark:text-[#15171D] cursor-pointer transition-all shadow-md"
              >
                +60s Overtime (-50 pts)
              </button>
              <button
                type="button"
                onClick={handleSwitchToRelaxedAfterTimeout}
                className="w-full min-h-[44px] py-2.5 rounded-xl font-semibold text-xs bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-700/40 text-emerald-800 dark:text-emerald-300 flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <InfinityIcon className="w-4 h-4" />
                <span>Continue in Relaxed (Untimed) Mode</span>
              </button>
              <button
                type="button"
                onClick={handleResetPuzzle}
                className="w-full min-h-[44px] py-2.5 rounded-xl font-semibold text-xs bg-[#F7F5F1] hover:bg-[#EFECE6] dark:bg-[#15171D] dark:hover:bg-[#1B1E27] border border-[#E3DFD7] dark:border-[#323644] cursor-pointer transition-colors"
              >
                Restart Artwork
              </button>
              <button
                type="button"
                onClick={() => {
                  sounds.playClick();
                  setIsTimedOut(false);
                  setScreen('home');
                }}
                className="w-full min-h-[42px] py-2.5 rounded-xl font-semibold text-xs text-[#77717C] dark:text-[#ACADBB] hover:text-[#24212B] dark:hover:text-[#F8F8FA] cursor-pointer transition-colors"
              >
                Return Home
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Screen 5: Completion & Artwork Reveal */}
      {screen === 'victory' && segmentation && (
        <VictoryModal
          score={score}
          mistakes={mistakes}
          hintsUsed={hintsUsed}
          elapsedSeconds={
            timerMode === 'adaptive'
              ? Math.max(1, initialTimerSeconds - timerSeconds)
              : timerSeconds
          }
          timerMode={timerMode}
          difficulty={difficulty}
          colorScheme={colorScheme}
          artworkName={currentArtworkTitle}
          regions={regions}
          puzzleWidth={segmentation.width}
          puzzleHeight={segmentation.height}
          regionMap={segmentation.regionMap}
          boundaryMap={segmentation.boundaryMap}
          sourceImageUrl={sourceImageUrl}
          onSaveToGallery={handleSaveToGallery}
          isSavedToGallery={isSavedToGallery}
          saveError={gallerySaveError}
          onOpenGallery={handleOpenGallery}
          onCreateAnother={() => setScreen('upload')}
          onReplay={() => {
            handleResetPuzzle();
            setScreen('playing');
          }}
          onReturnToTitle={() => setScreen('home')}
          onOpenExport={() => setIsExportOpen(true)}
        />
      )}

      {/* Export / Download High-Res PNG Modal */}
      {segmentation && (
        <ExportArtworkModal
          isOpen={isExportOpen}
          onClose={() => setIsExportOpen(false)}
          puzzleWidth={segmentation.width}
          puzzleHeight={segmentation.height}
          regions={regions}
          regionMap={segmentation.regionMap}
          boundaryMap={segmentation.boundaryMap}
          palette={activePalette}
          colorScheme={colorScheme}
          colorModel={colorModel}
          artworkName={currentArtworkTitle}
          sourceImageUrl={sourceImageUrl}
        />
      )}

      {/* Educational Color Theory Field Guide Modal */}
      <ColorTheoryModal isOpen={isHelpOpen} onClose={() => setIsHelpOpen(false)} />

      {/* Support Creator QR Code Modal */}
      <SupportCreatorModal isOpen={isSupportOpen} onClose={() => setIsSupportOpen(false)} />
    </div>
  );
}
