import React, { useEffect, useState } from 'react';
import {
  Play,
  Upload,
  Volume2,
  VolumeX,
  HelpCircle,
  Sun,
  Moon,
  Images,
  SlidersHorizontal,
  Paintbrush,
  ArrowRight,
  Sparkles,
  Heart,
} from 'lucide-react';
import type { PresetImage, ThemeMode } from '../types/game.ts';
import { PRESETS } from '../game/imageSegmentation.ts';
import { sounds } from '../services/soundEffects.ts';

interface TitleScreenProps {
  onStartUpload: () => void;
  onSelectPresetForCustomize: (preset: PresetImage) => void;
  onQuickStartPreset: (preset: PresetImage) => void;
  onOpenGallery: () => void;
  savedCount: number;
  onOpenHelp: () => void;
  onOpenSupport: () => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  isMuted: boolean;
  onToggleMute: () => void;
}

const HOW_IT_WORKS = [
  {
    step: '01',
    title: 'Upload & Frame',
    desc: 'Drop any photograph, portrait, landscape, or illustration and frame its aspect ratio.',
    icon: Upload,
  },
  {
    step: '02',
    title: 'Tune Harmony & Detail',
    desc: 'Inspect a live puzzle preview across Easy, Medium, or Hard complexity and RGB/CMYK schemes.',
    icon: SlidersHorizontal,
  },
  {
    step: '03',
    title: 'Paint & Reveal',
    desc: 'Hover regions for watercolor pigment cues, match swatches cleanly, and export in high resolution.',
    icon: Paintbrush,
  },
];

export const TitleScreen: React.FC<TitleScreenProps> = ({
  onStartUpload,
  onSelectPresetForCustomize,
  onQuickStartPreset,
  onOpenGallery,
  savedCount,
  onOpenHelp,
  onOpenSupport,
  theme,
  onToggleTheme,
  isMuted,
  onToggleMute,
}) => {
  const [selectedPresetId, setSelectedPresetId] = useState<string>(PRESETS[0].id);
  const activePreset = PRESETS.find(p => p.id === selectedPresetId) || PRESETS[0];

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        sounds.playClick();
        onSelectPresetForCustomize(activePreset);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activePreset, onSelectPresetForCustomize]);

  return (
    <div className="relative min-h-screen w-full bg-[#F7F5F1] dark:bg-[#15171D] text-[#24212B] dark:text-[#F8F8FA] flex flex-col justify-between overflow-x-hidden transition-colors">
      {/* Subtle Violet Editorial Atmosphere */}
      <div className="absolute inset-0 pointer-events-none bg-[radial-gradient(ellipse_75%_45%_at_50%_-10%,rgba(120,82,197,0.11),transparent)] dark:bg-[radial-gradient(ellipse_75%_45%_at_50%_-10%,rgba(169,140,242,0.12),transparent)]" />

      {/* Minimal Top Navigation */}
      <header className="relative z-10 w-full max-w-6xl mx-auto px-3.5 sm:px-6 lg:px-8 py-3.5 sm:py-4 flex items-center justify-between gap-2 border-b border-[#E3DFD7] dark:border-[#323644]">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[#7852C5] dark:bg-[#A98CF2] flex items-center justify-center text-white dark:text-[#15171D] font-display font-extrabold text-base shadow-xs shrink-0">
            C
          </div>
          <div className="flex flex-col min-w-0">
            <span className="font-display text-base sm:text-xl font-bold tracking-tight leading-none truncate">
              ColorQuest
            </span>
            <span className="text-[11px] text-[#77717C] dark:text-[#ACADBB] mt-0.5 hidden sm:block">
              Creative Color-Theory Studio
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              sounds.playClick();
              onOpenGallery();
            }}
            className="min-h-[40px] sm:min-h-[42px] flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3.5 py-2 rounded-xl text-xs font-semibold bg-white dark:bg-[#232630] hover:bg-[#EFECE6] dark:hover:bg-[#2C303D] border border-[#E3DFD7] dark:border-[#323644] text-[#24212B] dark:text-[#F8F8FA] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Images className="w-4 h-4 text-[#7852C5] dark:text-[#A98CF2]" />
            <span className="sm:hidden">Gallery</span>
            <span className="hidden sm:inline">My Gallery</span>
            {savedCount > 0 && (
              <span className="tabular-nums font-mono text-[11px] font-bold text-[#7852C5] dark:text-[#A98CF2]">
                ({savedCount})
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              sounds.playClick();
              onOpenHelp();
            }}
            className="min-h-[40px] min-w-[40px] sm:min-h-[42px] flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-xl text-xs font-semibold bg-white dark:bg-[#232630] hover:bg-[#EFECE6] dark:hover:bg-[#2C303D] border border-[#E3DFD7] dark:border-[#323644] transition-colors cursor-pointer whitespace-nowrap"
            aria-label="Color Theory Field Guide"
          >
            <HelpCircle className="w-4 h-4 text-[#7852C5] dark:text-[#A98CF2]" />
            <span className="hidden md:inline">Field Guide</span>
          </button>

          <button
            type="button"
            onClick={() => {
              sounds.playClick();
              onOpenSupport();
            }}
            className="min-h-[40px] sm:min-h-[42px] flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-xl text-xs font-semibold bg-pink-50 dark:bg-pink-950/30 hover:bg-pink-100 dark:hover:bg-pink-900/40 border border-pink-200 dark:border-pink-800/40 text-pink-700 dark:text-pink-300 transition-colors cursor-pointer whitespace-nowrap"
            aria-label="Support Creator"
          >
            <Heart className="w-4 h-4 fill-current text-pink-600 dark:text-pink-400" />
            <span className="hidden sm:inline">Support</span>
          </button>

          <button
            type="button"
            onClick={() => {
              sounds.playClick();
              onToggleTheme();
            }}
            className="min-h-[40px] min-w-[40px] sm:min-h-[42px] sm:min-w-[42px] flex items-center justify-center rounded-xl bg-white dark:bg-[#232630] hover:bg-[#EFECE6] dark:hover:bg-[#2C303D] border border-[#E3DFD7] dark:border-[#323644] transition-colors cursor-pointer"
            aria-label={theme === 'dark' ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
            title={theme === 'dark' ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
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
            className="min-h-[40px] min-w-[40px] sm:min-h-[42px] sm:min-w-[42px] flex items-center justify-center rounded-xl bg-white dark:bg-[#232630] hover:bg-[#EFECE6] dark:hover:bg-[#2C303D] border border-[#E3DFD7] dark:border-[#323644] transition-colors cursor-pointer"
            aria-label={isMuted ? 'Unmute Audio' : 'Mute Audio'}
          >
            {isMuted ? (
              <VolumeX className="w-4 h-4 text-[#77717C] dark:text-[#ACADBB]" />
            ) : (
              <Volume2 className="w-4 h-4 text-[#7852C5] dark:text-[#A98CF2]" />
            )}
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 flex-1 flex flex-col gap-12 sm:gap-16">
        {/* Hero Split */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          <div className="lg:col-span-6 flex flex-col gap-5">
            <div className="inline-flex items-center gap-2 text-xs font-semibold tracking-wider uppercase text-[#7852C5] dark:text-[#A98CF2]">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Color-Blocked Creative Atelier</span>
            </div>

            <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.4rem] font-extrabold tracking-tight leading-[1.08] text-balance">
              Every color tells a story.
            </h1>

            <p className="text-base sm:text-lg text-[#77717C] dark:text-[#ACADBB] leading-relaxed max-w-xl">
              Turn your favorite photographs, illustrations, or studio presets into clean, playable color-theory puzzles. Preview partitions before you begin, explore RGB &amp; CMYK harmonies, and paint at your own pace.
            </p>

            {/* Primary CTA Cluster */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => {
                  sounds.playClick();
                  onStartUpload();
                }}
                className="min-h-[50px] px-7 py-3.5 rounded-2xl font-bold text-sm sm:text-base bg-[#7852C5] hover:bg-[#6540B2] dark:bg-[#A98CF2] dark:hover:bg-[#9776EA] text-white dark:text-[#15171D] flex items-center justify-center gap-2.5 shadow-lg shadow-[#7852C5]/20 dark:shadow-[#A98CF2]/20 transition-all cursor-pointer whitespace-nowrap"
              >
                <Upload className="w-4 h-4" />
                <span>Create Your Artwork</span>
              </button>

              <button
                type="button"
                data-start="true"
                onClick={() => {
                  sounds.playClick();
                  onQuickStartPreset(activePreset);
                }}
                className="min-h-[50px] px-6 py-3.5 rounded-2xl font-semibold text-sm bg-white dark:bg-[#232630] hover:bg-[#EFECE6] dark:hover:bg-[#2C303D] border border-[#E3DFD7] dark:border-[#323644] text-[#24212B] dark:text-[#F8F8FA] flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Play className="w-4 h-4 fill-current text-[#7852C5] dark:text-[#A98CF2]" />
                <span>Start Creating</span>
              </button>
            </div>
          </div>

          {/* Right Spotlight Preview Card */}
          <div className="lg:col-span-6">
            <div className="bg-white dark:bg-[#232630] border border-[#E3DFD7] dark:border-[#323644] rounded-3xl p-5 sm:p-6 shadow-xl">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-semibold text-[#7852C5] dark:text-[#A98CF2]">
                  Featured Studio Study
                </span>
                <span className="text-xs font-mono text-[#77717C] dark:text-[#ACADBB] capitalize">
                  {activePreset.difficulty} baseline
                </span>
              </div>

              <div className="w-full aspect-[4/3] rounded-2xl bg-[#F7F5F1] dark:bg-[#15171D] border border-[#E3DFD7] dark:border-[#323644] p-4 flex items-center justify-center overflow-hidden mb-4">
                <img
                  src={activePreset.svgDataUri}
                  alt={activePreset.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain drop-shadow-sm"
                />
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-bold leading-snug">
                    {activePreset.name}
                  </h2>
                  <p className="text-xs text-[#77717C] dark:text-[#ACADBB] mt-0.5 line-clamp-2">
                    {activePreset.description}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    sounds.playClick();
                    onSelectPresetForCustomize(activePreset);
                  }}
                  className="min-h-[42px] px-4 py-2 rounded-xl text-xs font-semibold bg-[#F7F5F1] dark:bg-[#15171D] hover:bg-[#EFECE6] dark:hover:bg-[#1C1F28] border border-[#E3DFD7] dark:border-[#323644] flex items-center justify-center gap-1.5 shrink-0 cursor-pointer transition-colors whitespace-nowrap"
                >
                  <span>Customize</span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#7852C5] dark:text-[#A98CF2]" />
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* 3-Step How It Works */}
        <section aria-labelledby="how-it-works-heading" className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <h2 id="how-it-works-heading" className="font-display text-2xl font-bold tracking-tight">
                How It Works
              </h2>
              <p className="text-sm text-[#77717C] dark:text-[#ACADBB] mt-1">
                From source artwork to finished color-blocked composition in three mindful steps.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
            {HOW_IT_WORKS.map(item => {
              const Icon = item.icon;
              return (
                <div
                  key={item.step}
                  className="bg-white dark:bg-[#232630] border border-[#E3DFD7] dark:border-[#323644] rounded-2xl p-5 flex flex-col gap-3 shadow-xs"
                >
                  <div className="flex items-center justify-between">
                    <div className="w-10 h-10 rounded-xl bg-[#F7F5F1] dark:bg-[#15171D] border border-[#E3DFD7] dark:border-[#323644] flex items-center justify-center text-[#7852C5] dark:text-[#A98CF2]">
                      <Icon className="w-5 h-5" />
                    </div>
                    <span className="font-mono text-xs font-semibold text-[#77717C] dark:text-[#ACADBB]">
                      {item.step}
                    </span>
                  </div>
                  <h3 className="font-display text-base font-bold">{item.title}</h3>
                  <p className="text-xs sm:text-sm text-[#77717C] dark:text-[#ACADBB] leading-relaxed">
                    {item.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Example Artworks Gallery */}
        <section aria-labelledby="examples-heading" className="space-y-5">
          <div className="flex items-end justify-between gap-4">
            <div>
              <h2 id="examples-heading" className="font-display text-2xl font-bold tracking-tight">
                Curated Studio Studies
              </h2>
              <p className="text-sm text-[#77717C] dark:text-[#ACADBB] mt-1">
                Pick any study to preview its puzzle partitions, tune difficulty, or jump straight into painting.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {PRESETS.map(preset => {
              const isSelected = preset.id === selectedPresetId;
              return (
                <div
                  key={preset.id}
                  className={`group bg-white dark:bg-[#232630] rounded-2xl border p-3.5 flex flex-col gap-3 transition-all ${
                    isSelected
                      ? 'border-[#7852C5] dark:border-[#A98CF2] ring-2 ring-[#7852C5]/20 dark:ring-[#A98CF2]/25 shadow-md'
                      : 'border-[#E3DFD7] dark:border-[#323644] hover:border-[#7852C5]/50 dark:hover:border-[#A98CF2]/50'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      sounds.playClick();
                      setSelectedPresetId(preset.id);
                    }}
                    className="w-full aspect-square rounded-xl bg-[#F7F5F1] dark:bg-[#15171D] border border-[#E3DFD7] dark:border-[#323644] p-2.5 overflow-hidden cursor-pointer flex items-center justify-center"
                    aria-label={`Select ${preset.name}`}
                  >
                    <img
                      src={preset.svgDataUri}
                      alt={preset.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-contain group-hover:scale-[1.03] transition-transform duration-200"
                    />
                  </button>

                  <div className="flex-1 flex flex-col justify-between gap-2">
                    <div>
                      <h3 className="font-display text-sm font-bold leading-snug truncate">
                        {preset.name}
                      </h3>
                      <p className="text-[11px] text-[#77717C] dark:text-[#ACADBB] capitalize mt-0.5">
                        {preset.difficulty} study
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        sounds.playClick();
                        onSelectPresetForCustomize(preset);
                      }}
                      className="w-full min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#F7F5F1] dark:bg-[#15171D] hover:bg-[#7852C5] hover:text-white dark:hover:bg-[#A98CF2] dark:hover:text-[#15171D] border border-[#E3DFD7] dark:border-[#323644] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Open in Studio
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </main>

      {/* Clean Footer */}
      <footer className="relative z-10 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#77717C] dark:text-[#ACADBB] border-t border-[#E3DFD7] dark:border-[#323644]">
        <span>ColorQuest Studio · Perceptual Color-Theory Puzzles</span>
        <span className="font-mono text-[11px] hidden sm:inline">
          Press Enter or Space to customize featured study
        </span>
      </footer>
    </div>
  );
};
