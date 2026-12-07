import React from 'react';
import { Info, X } from 'lucide-react';
import type { ColorSwatch, ColorModelMode, ColorSchemeType } from '../types/game.ts';

interface ColorInspectorProps {
  swatch: ColorSwatch | null;
  activeModel: ColorModelMode;
  activeScheme: ColorSchemeType;
  onClose?: () => void;
  isCompact?: boolean;
}

export const ColorInspector: React.FC<ColorInspectorProps> = ({
  swatch,
  activeModel,
  onClose,
}) => {
  if (!swatch) {
    return (
      <div className="bg-white dark:bg-[#18181C] border border-[#DFDBD0] dark:border-[#2D2D36] rounded-xl p-4 text-[#57534E] dark:text-[#9E9A92] text-xs flex items-center gap-2">
        <Info className="w-4 h-4 shrink-0" />
        <span>Select any palette swatch to inspect its RGB, CMYK, and HSV coordinates.</span>
      </div>
    );
  }

  const { rgb, cmyk, hsv, isWarm, name, hex, description } = swatch;

  return (
    <div className="bg-white dark:bg-[#232630] border border-[#E3DFD7] dark:border-[#323644] rounded-2xl p-4 text-[#24212B] dark:text-[#F8F8FA] shadow-lg relative">
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          className="absolute top-3 right-3 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl hover:bg-[#EFECE6] dark:hover:bg-[#1B1E27] text-[#77717C] dark:text-[#ACADBB] transition-colors cursor-pointer"
          aria-label="Close Inspector"
        >
          <X className="w-4 h-4" />
        </button>
      )}

      {/* Header swatch presentation */}
      <div className="flex items-center gap-3.5 mb-4 pr-8">
        <div
          className="w-12 h-12 rounded-xl shadow-inner border border-black/15 dark:border-white/20 shrink-0"
          style={{ backgroundColor: hex }}
        />
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="font-semibold text-sm">{name}</h3>
            <span className="text-[11px] text-[#77717C] dark:text-[#ACADBB]">
              {isWarm ? 'Warm Spectrum' : 'Cool Spectrum'}
            </span>
          </div>
          <div className="text-xs font-mono text-[#7852C5] dark:text-[#A98CF2] mt-0.5">{hex}</div>
        </div>
      </div>

      {/* Model Channel Matrices */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3 mb-3">
        <div
          className={`p-3 rounded-xl border ${
            activeModel === 'rgb'
              ? 'bg-[#F7F5F1] dark:bg-[#1B1E27] border-[#7852C5]/55 dark:border-[#A98CF2]/55'
              : 'bg-[#F7F5F1]/60 dark:bg-[#15171D] border-[#E3DFD7] dark:border-[#323644]'
          }`}
        >
          <div className="flex items-center justify-between text-[11px] font-medium text-[#77717C] dark:text-[#ACADBB] mb-2">
            <span>Additive Light (RGB)</span>
            <span className="text-[10px] font-mono">0–255</span>
          </div>
          <div className="space-y-1.5 font-mono text-xs">
            <div className="flex items-center justify-between">
              <span className="text-rose-600 dark:text-rose-400 font-semibold">Red</span>
              <div className="flex items-center gap-2">
                <div className="w-16 h-1.5 bg-[#E3DFD7] dark:bg-[#15171D] rounded-full overflow-hidden">
                  <div className="h-full bg-rose-500" style={{ width: `${(rgb.r / 255) * 100}%` }} />
                </div>
                <span className="tabular-nums w-8 text-right">{rgb.r}</span>
              </div>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-emerald-600 dark:text-emerald-400 font-semibold">Green</span>
              <div className="flex items-center gap-2">
                <div className="w-16 h-1.5 bg-[#E3DFD7] dark:bg-[#15171D] rounded-full overflow-hidden">
                  <div className="h-full bg-emerald-500" style={{ width: `${(rgb.g / 255) * 100}%` }} />
                </div>
                <span className="tabular-nums w-8 text-right">{rgb.g}</span>
              </div>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sky-600 dark:text-sky-400 font-semibold">Blue</span>
              <div className="flex items-center gap-2">
                <div className="w-16 h-1.5 bg-[#E3DFD7] dark:bg-[#15171D] rounded-full overflow-hidden">
                  <div className="h-full bg-sky-500" style={{ width: `${(rgb.b / 255) * 100}%` }} />
                </div>
                <span className="tabular-nums w-8 text-right">{rgb.b}</span>
              </div>
            </div>
          </div>
        </div>

        <div
          className={`p-3 rounded-xl border ${
            activeModel === 'cmyk'
              ? 'bg-[#F7F5F1] dark:bg-[#1B1E27] border-[#7852C5]/55 dark:border-[#A98CF2]/55'
              : 'bg-[#F7F5F1]/60 dark:bg-[#15171D] border-[#E3DFD7] dark:border-[#323644]'
          }`}
        >
          <div className="flex items-center justify-between text-[11px] font-medium text-[#77717C] dark:text-[#ACADBB] mb-2">
            <span>Subtractive Pigment (CMYK)</span>
            <span className="text-[10px] font-mono">0–100%</span>
          </div>
          <div className="space-y-1 font-mono text-xs">
            <div className="flex items-center justify-between">
              <span className="text-sky-600 dark:text-sky-400 font-semibold">Cyan</span>
              <span className="tabular-nums">{cmyk.c}%</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-pink-600 dark:text-pink-400 font-semibold">Magenta</span>
              <span className="tabular-nums">{cmyk.m}%</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-amber-600 dark:text-amber-400 font-semibold">Yellow</span>
              <span className="tabular-nums">{cmyk.y}%</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#77717C] dark:text-[#ACADBB] font-semibold">Key (Black)</span>
              <span className="tabular-nums">{cmyk.k}%</span>
            </div>
          </div>
        </div>
      </div>

      {/* HSV Wheel Coordinate Footnote */}
      <div className="p-2.5 bg-[#F7F5F1] dark:bg-[#15171D] border border-[#E3DFD7] dark:border-[#323644] rounded-xl flex items-center justify-between text-xs font-mono text-[#77717C] dark:text-[#ACADBB]">
        <span>Hue: <strong className="text-[#24212B] dark:text-[#F8F8FA]">{Math.round(hsv.h)}°</strong></span>
        <span>Sat: <strong className="text-[#24212B] dark:text-[#F8F8FA]">{Math.round(hsv.s)}%</strong></span>
        <span>Val: <strong className="text-[#24212B] dark:text-[#F8F8FA]">{Math.round(hsv.v)}%</strong></span>
      </div>

      {description && (
        <p className="text-xs text-[#77717C] dark:text-[#ACADBB] mt-2.5 leading-relaxed">
          {description}
        </p>
      )}
    </div>
  );
};
