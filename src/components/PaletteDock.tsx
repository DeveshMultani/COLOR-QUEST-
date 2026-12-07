import React, { useState } from 'react';
import { Check, Sliders, ChevronUp, X, Palette } from 'lucide-react';
import type { ColorSwatch, ColorModelMode, ColorSchemeType, RegionData } from '../types/game.ts';
import { sounds } from '../services/soundEffects.ts';

interface PaletteDockProps {
  palette: ColorSwatch[];
  selectedSwatchIndex: number;
  onSelectSwatch: (index: number) => void;
  colorModel: ColorModelMode;
  onToggleModel: (model: ColorModelMode) => void;
  colorScheme: ColorSchemeType;
  onChangeScheme: (scheme: ColorSchemeType) => void;
  regions: RegionData[];
  onToggleInspector: () => void;
  isInspectorOpen: boolean;
  highlightedSwatchIndex?: number | null;
}

const SCHEMES: { id: ColorSchemeType; label: string; desc: string }[] = [
  { id: 'original', label: 'Original', desc: 'Preserves extracted source colors.' },
  { id: 'monochromatic', label: 'Mono', desc: 'One base hue with saturation & lightness steps.' },
  { id: 'complementary', label: 'Complement', desc: 'Opposite hues on the 360° wheel.' },
  { id: 'analogous', label: 'Analogous', desc: 'Three neighboring harmonic hues.' },
  { id: 'warm', label: 'Warm', desc: 'Radiant reds, oranges & golden tones.' },
  { id: 'cool', label: 'Cool', desc: 'Emeralds, teals & cobalt blues.' },
];

export const PaletteDock: React.FC<PaletteDockProps> = ({
  palette,
  selectedSwatchIndex,
  onSelectSwatch,
  colorModel,
  onToggleModel,
  colorScheme,
  onChangeScheme,
  regions,
  onToggleInspector,
  isInspectorOpen,
  highlightedSwatchIndex,
}) => {
  const [mobileSheetOpen, setMobileSheetOpen] = useState<boolean>(false);

  const swatchProgress = React.useMemo(() => {
    return palette.map((_swatch, idx) => {
      const associatedRegions = regions.filter(r => r.targetColorIndex === idx);
      const filledCount = associatedRegions.filter(r => r.isCorrect).length;
      const total = associatedRegions.length;
      return {
        total,
        filled: filledCount,
        isComplete: total > 0 && filledCount === total,
      };
    });
  }, [palette, regions]);

  const activeSchemeObj = SCHEMES.find(s => s.id === colorScheme) || SCHEMES[0];

  return (
    <>
      {/* Desktop Persistent Right-Side Studio Palette (>= lg) */}
      <aside
        aria-label="Color Palette and Theory Controls"
        className="hidden lg:flex flex-col w-76 xl:w-80 shrink-0 h-full bg-white dark:bg-[#232630] border-l border-[#E3DFD7] dark:border-[#323644] select-none transition-colors z-20 overflow-hidden"
      >
        {/* Palette Header & Model Toggle */}
        <div className="p-4 border-b border-[#E3DFD7] dark:border-[#323644] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Palette className="w-4 h-4 text-[#7852C5] dark:text-[#A98CF2]" />
              <h2 className="font-display text-sm font-bold">Color Palette</h2>
            </div>

            <div className="flex items-center rounded-xl bg-[#F7F5F1] dark:bg-[#15171D] p-0.5 border border-[#E3DFD7] dark:border-[#323644]">
              <button
                type="button"
                onClick={() => {
                  sounds.playClick();
                  onToggleModel('rgb');
                }}
                className={`min-h-[32px] px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  colorModel === 'rgb'
                    ? 'bg-white dark:bg-[#232630] text-[#24212B] dark:text-[#F8F8FA] shadow-xs'
                    : 'text-[#77717C] dark:text-[#ACADBB]'
                }`}
              >
                RGB
              </button>
              <button
                type="button"
                onClick={() => {
                  sounds.playClick();
                  onToggleModel('cmyk');
                }}
                className={`min-h-[32px] px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  colorModel === 'cmyk'
                    ? 'bg-white dark:bg-[#232630] text-[#7852C5] dark:text-[#A98CF2] shadow-xs'
                    : 'text-[#77717C] dark:text-[#ACADBB]'
                }`}
              >
                CMYK
              </button>
            </div>
          </div>

          {/* Harmonic Schemes Grid */}
          <div className="grid grid-cols-3 gap-1.5" role="tablist" aria-label="Color Harmonies">
            {SCHEMES.map(s => {
              const isActive = s.id === colorScheme;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    sounds.playClick();
                    onChangeScheme(s.id);
                  }}
                  role="tab"
                  aria-selected={isActive}
                  title={s.desc}
                  className={`min-h-[34px] px-2 py-1 rounded-xl text-[11px] font-semibold transition-all cursor-pointer truncate ${
                    isActive
                      ? 'bg-[#7852C5] dark:bg-[#A98CF2] text-white dark:text-[#15171D] shadow-xs'
                      : 'bg-[#F7F5F1] dark:bg-[#15171D] text-[#77717C] dark:text-[#ACADBB] hover:text-[#24212B] dark:hover:text-[#F8F8FA] border border-[#E3DFD7] dark:border-[#323644]'
                  }`}
                >
                  {s.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Swatches Vertical List */}
        <div
          className="flex-1 overflow-y-auto p-3 space-y-2"
          role="radiogroup"
          aria-label="Palette Swatches"
        >
          {palette.map((swatch, idx) => {
            const isSelected = idx === selectedSwatchIndex;
            const isHoverTarget = idx === highlightedSwatchIndex;
            const progress = swatchProgress[idx] || { total: 0, filled: 0, isComplete: false };

            return (
              <button
                key={swatch.id || idx}
                type="button"
                onClick={() => {
                  sounds.playClick();
                  onSelectSwatch(idx);
                }}
                role="radio"
                aria-checked={isSelected}
                aria-label={`Swatch ${idx + 1}: ${swatch.name}, ${swatch.hex}`}
                className={`w-full min-h-[52px] flex items-center gap-3 p-2.5 rounded-2xl border text-left transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-[#F7F5F1] dark:bg-[#1B1E27] border-[#7852C5] dark:border-[#A98CF2] ring-2 ring-[#7852C5]/25 dark:ring-[#A98CF2]/30 shadow-xs'
                    : isHoverTarget
                      ? 'bg-[#F7F5F1]/85 dark:bg-[#1B1E27]/85 border-[#7852C5]/70 dark:border-[#A98CF2]/70 ring-1 ring-[#7852C5]/35 dark:ring-[#A98CF2]/35'
                      : 'bg-[#F7F5F1]/60 dark:bg-[#15171D] border-[#E3DFD7] dark:border-[#323644] hover:border-[#7852C5]/45 dark:hover:border-[#A98CF2]/45'
                }`}
              >
                <div
                  className="relative w-9 h-9 rounded-xl shadow-inner border border-black/15 dark:border-white/20 shrink-0 flex items-center justify-center font-bold text-xs"
                  style={{ backgroundColor: swatch.hex }}
                >
                  {progress.isComplete ? (
                    <div className="w-5 h-5 rounded-full bg-black/75 text-emerald-400 flex items-center justify-center">
                      <Check className="w-3 h-3 stroke-[3]" />
                    </div>
                  ) : (
                    <span className="w-5 h-5 rounded-full bg-black/60 text-white text-[11px] flex items-center justify-center font-mono">
                      {idx + 1}
                    </span>
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-semibold truncate">{swatch.name}</span>
                    {isHoverTarget && !isSelected && (
                      <span className="text-[10px] font-bold text-[#7852C5] dark:text-[#A98CF2]">
                        Match
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-[#77717C] dark:text-[#ACADBB] mt-0.5">
                    <span>
                      {colorModel === 'rgb'
                        ? swatch.hex
                        : `${swatch.cmyk.c}/${swatch.cmyk.m}/${swatch.cmyk.y}/${swatch.cmyk.k}`}
                    </span>
                    {progress.total > 0 && (
                      <span className="tabular-nums font-semibold">
                        {progress.filled}/{progress.total}
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Footer Note & Inspector Trigger */}
        <div className="p-3.5 border-t border-[#E3DFD7] dark:border-[#323644] space-y-2.5 bg-[#F7F5F1]/60 dark:bg-[#1B1E27]/60">
          <div className="text-[11px] text-[#77717C] dark:text-[#ACADBB] leading-snug">
            <strong className="text-[#7852C5] dark:text-[#A98CF2] font-semibold">
              {activeSchemeObj.label}:{' '}
            </strong>
            {activeSchemeObj.desc}
          </div>

          <button
            type="button"
            onClick={() => {
              sounds.playClick();
              onToggleInspector();
            }}
            className={`w-full min-h-[40px] flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
              isInspectorOpen
                ? 'bg-[#7852C5] dark:bg-[#A98CF2] border-transparent text-white dark:text-[#15171D]'
                : 'bg-white dark:bg-[#232630] border-[#E3DFD7] dark:border-[#323644] text-[#24212B] dark:text-[#F8F8FA] hover:bg-[#EFECE6] dark:hover:bg-[#2C303D]'
            }`}
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>{isInspectorOpen ? 'Hide Color Inspector' : 'Inspect Active Color'}</span>
          </button>
        </div>
      </aside>

      {/* Mobile & Tablet Bottom Palette Dock (< lg) */}
      <aside
        aria-label="Color Palette Controls"
        className="lg:hidden w-full bg-white dark:bg-[#232630] border-t border-[#E3DFD7] dark:border-[#323644] px-3 py-2.5 select-none transition-colors z-20 shrink-0"
      >
        <div className="flex items-center gap-2">
          {/* Scrollable Swatches */}
          <div
            className="flex-1 flex items-center gap-2 overflow-x-auto py-0.5 no-scrollbar"
            role="radiogroup"
            aria-label="Palette Swatches Mobile"
          >
            {palette.map((swatch, idx) => {
              const isSelected = idx === selectedSwatchIndex;
              const isHoverTarget = idx === highlightedSwatchIndex;
              const progress = swatchProgress[idx] || { total: 0, filled: 0, isComplete: false };

              return (
                <button
                  key={swatch.id || idx}
                  type="button"
                  onClick={() => {
                    sounds.playClick();
                    onSelectSwatch(idx);
                  }}
                  role="radio"
                  aria-checked={isSelected}
                  aria-label={`Swatch ${idx + 1}: ${swatch.name}, ${swatch.hex}`}
                  className={`min-h-[46px] min-w-[46px] flex items-center gap-2 px-2.5 py-1.5 rounded-xl border transition-all cursor-pointer shrink-0 ${
                    isSelected
                      ? 'bg-[#F7F5F1] dark:bg-[#1B1E27] border-[#7852C5] dark:border-[#A98CF2] ring-2 ring-[#7852C5]/25 dark:ring-[#A98CF2]/30 shadow-xs'
                      : isHoverTarget
                        ? 'bg-[#F7F5F1] dark:bg-[#1B1E27] border-[#7852C5]/70 dark:border-[#A98CF2]/70'
                        : 'bg-[#F7F5F1]/60 dark:bg-[#15171D] border-[#E3DFD7] dark:border-[#323644]'
                  }`}
                >
                  <div
                    className="w-8 h-8 rounded-lg border border-black/15 dark:border-white/20 shrink-0 flex items-center justify-center font-bold text-xs"
                    style={{ backgroundColor: swatch.hex }}
                  >
                    {progress.isComplete ? (
                      <div className="w-4 h-4 rounded-full bg-black/75 text-emerald-400 flex items-center justify-center">
                        <Check className="w-2.5 h-2.5 stroke-[3]" />
                      </div>
                    ) : (
                      <span className="w-4 h-4 rounded-full bg-black/60 text-white text-[10px] flex items-center justify-center font-mono">
                        {idx + 1}
                      </span>
                    )}
                  </div>

                  <div className="hidden sm:flex flex-col text-left">
                    <span className="text-[11px] font-semibold truncate max-w-[84px]">
                      {swatch.name}
                    </span>
                    <span className="text-[10px] font-mono text-[#77717C] dark:text-[#ACADBB] tabular-nums">
                      {progress.filled}/{progress.total}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Mobile Bottom-Sheet Controls Trigger */}
          <button
            type="button"
            onClick={() => {
              sounds.playClick();
              setMobileSheetOpen(true);
            }}
            className="min-h-[46px] px-3 py-2 rounded-xl bg-[#F7F5F1] dark:bg-[#15171D] border border-[#E3DFD7] dark:border-[#323644] text-xs font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer"
            aria-label="Open Harmony & Model Controls"
          >
            <ChevronUp className="w-4 h-4 text-[#7852C5] dark:text-[#A98CF2]" />
            <span className="hidden sm:inline">{activeSchemeObj.label}</span>
          </button>
        </div>

        {/* Bottom Sheet Drawer for Mobile/Tablet Schemes + Model + Inspector */}
        {mobileSheetOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Palette and Color Theory Settings"
            className="fixed inset-0 z-50 flex items-end bg-black/60 animate-fadeIn"
            onClick={() => setMobileSheetOpen(false)}
          >
            <div
              className="w-full bg-white dark:bg-[#232630] border-t border-[#E3DFD7] dark:border-[#323644] rounded-t-3xl p-5 space-y-4 max-h-[80vh] overflow-y-auto"
              onClick={e => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-bold">Palette &amp; Harmonies</h3>
                <button
                  type="button"
                  onClick={() => setMobileSheetOpen(false)}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-[#F7F5F1] dark:bg-[#15171D] cursor-pointer"
                  aria-label="Close palette settings"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div>
                <span className="text-xs font-bold text-[#77717C] dark:text-[#ACADBB] block mb-2">
                  Harmonic Scheme
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {SCHEMES.map(s => {
                    const isActive = s.id === colorScheme;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => {
                          sounds.playClick();
                          onChangeScheme(s.id);
                        }}
                        className={`min-h-[42px] px-2.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer ${
                          isActive
                            ? 'bg-[#7852C5] dark:bg-[#A98CF2] text-white dark:text-[#15171D] border-transparent'
                            : 'bg-[#F7F5F1] dark:bg-[#15171D] border-[#E3DFD7] dark:border-[#323644]'
                        }`}
                      >
                        {s.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between gap-3">
                <div className="flex-1 grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#F7F5F1] dark:bg-[#15171D] border border-[#E3DFD7] dark:border-[#323644]">
                  <button
                    type="button"
                    onClick={() => {
                      sounds.playClick();
                      onToggleModel('rgb');
                    }}
                    className={`min-h-[42px] rounded-lg text-xs font-semibold cursor-pointer ${
                      colorModel === 'rgb'
                        ? 'bg-white dark:bg-[#232630] shadow-xs'
                        : 'text-[#77717C] dark:text-[#ACADBB]'
                    }`}
                  >
                    RGB Light
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      sounds.playClick();
                      onToggleModel('cmyk');
                    }}
                    className={`min-h-[42px] rounded-lg text-xs font-semibold cursor-pointer ${
                      colorModel === 'cmyk'
                        ? 'bg-white dark:bg-[#232630] text-[#7852C5] dark:text-[#A98CF2] shadow-xs'
                        : 'text-[#77717C] dark:text-[#ACADBB]'
                    }`}
                  >
                    CMYK Ink
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    sounds.playClick();
                    setMobileSheetOpen(false);
                    onToggleInspector();
                  }}
                  className="min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold bg-[#7852C5] dark:bg-[#A98CF2] text-white dark:text-[#15171D] flex items-center gap-1.5 cursor-pointer"
                >
                  <Sliders className="w-4 h-4" />
                  <span>Inspect</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </aside>
    </>
  );
};
