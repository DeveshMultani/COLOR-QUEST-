import React, { useState } from 'react';
import { X, BookOpen, Sun, Droplets } from 'lucide-react';
import { sounds } from '../services/soundEffects.ts';

interface ColorTheoryModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ColorTheoryModal: React.FC<ColorTheoryModalProps> = ({ isOpen, onClose }) => {
  const [activeTab, setActiveTab] = useState<'models' | 'schemes' | 'rules'>('models');

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="theory-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#15171D]/80 select-none animate-fadeIn"
    >
      <div className="w-full max-w-2xl bg-white dark:bg-[#232630] border border-[#E3DFD7] dark:border-[#323644] rounded-3xl p-5 sm:p-7 shadow-2xl relative max-h-[90vh] flex flex-col text-[#24212B] dark:text-[#F8F8FA]">
        <button
          type="button"
          onClick={() => {
            sounds.playClick();
            onClose();
          }}
          className="absolute top-4 right-4 min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl hover:bg-[#EFECE6] dark:hover:bg-[#1B1E27] text-[#77717C] dark:text-[#ACADBB] transition-colors cursor-pointer"
          aria-label="Close theory guide"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Title */}
        <div className="flex items-center gap-2 mb-1 pr-10">
          <BookOpen className="w-4 h-4 text-[#7852C5] dark:text-[#A98CF2]" />
          <h2 id="theory-modal-title" className="font-display text-lg sm:text-xl font-bold">
            Color Theory Field Guide
          </h2>
        </div>
        <p className="text-xs text-[#77717C] dark:text-[#ACADBB] mb-4">
          Optical foundations of additive light, subtractive pigments, and ColorQuest gameplay.
        </p>

        {/* Navigation Tabs */}
        <div className="flex border-b border-[#E3DFD7] dark:border-[#323644] mb-4 gap-2 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => {
              sounds.playClick();
              setActiveTab('models');
            }}
            className={`pb-2.5 px-3 text-xs font-semibold border-b-2 transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'models'
                ? 'border-[#7852C5] dark:border-[#A98CF2] text-[#7852C5] dark:text-[#A98CF2]'
                : 'border-transparent text-[#77717C] dark:text-[#ACADBB]'
            }`}
          >
            Light vs. Pigment
          </button>
          <button
            type="button"
            onClick={() => {
              sounds.playClick();
              setActiveTab('schemes');
            }}
            className={`pb-2.5 px-3 text-xs font-semibold border-b-2 transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'schemes'
                ? 'border-[#7852C5] dark:border-[#A98CF2] text-[#7852C5] dark:text-[#A98CF2]'
                : 'border-transparent text-[#77717C] dark:text-[#ACADBB]'
            }`}
          >
            Harmonic Schemes
          </button>
          <button
            type="button"
            onClick={() => {
              sounds.playClick();
              setActiveTab('rules');
            }}
            className={`pb-2.5 px-3 text-xs font-semibold border-b-2 transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'rules'
                ? 'border-[#7852C5] dark:border-[#A98CF2] text-[#7852C5] dark:text-[#A98CF2]'
                : 'border-transparent text-[#77717C] dark:text-[#ACADBB]'
            }`}
          >
            Rules &amp; Controls
          </button>
        </div>

        {/* Content */}
        <div className="overflow-y-auto flex-1 pr-1 space-y-3.5 text-xs leading-relaxed text-[#77717C] dark:text-[#ACADBB]">
          {activeTab === 'models' && (
            <div className="space-y-3.5">
              <div className="p-4 rounded-2xl bg-[#F7F5F1] dark:bg-[#15171D] border border-[#E3DFD7] dark:border-[#323644]">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#24212B] dark:text-[#F8F8FA] mb-2">
                  <Sun className="w-4 h-4 text-[#7852C5] dark:text-[#A98CF2]" />
                  <span>Additive Color Model (RGB Light)</span>
                </div>
                <p className="mb-2">
                  Used by screens, projectors, and digital cameras where light waves add together.
                </p>
                <ul className="list-disc pl-5 space-y-1">
                  <li><strong>Primaries:</strong> Red, Green, Blue.</li>
                  <li><strong>Convergence:</strong> Full intensity (255, 255, 255) creates pure white light.</li>
                  <li><strong>Absence:</strong> Zero light (0, 0, 0) yields pure black.</li>
                </ul>
              </div>

              <div className="p-4 rounded-2xl bg-[#F7F5F1] dark:bg-[#15171D] border border-[#E3DFD7] dark:border-[#323644]">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#24212B] dark:text-[#F8F8FA] mb-2">
                  <Droplets className="w-4 h-4 text-sky-500" />
                  <span>Subtractive Color Model (CMYK Pigment)</span>
                </div>
                <p className="mb-2">
                  Used by printmaking, inks, and physical painting where pigments absorb wavelengths from white paper.
                </p>
                <ul className="list-disc pl-5 space-y-1">
                  <li><strong>Primaries:</strong> Cyan, Magenta, Yellow, plus Key (Black).</li>
                  <li><strong>Convergence:</strong> Mixing all inks subtracts light, yielding deep neutral tones.</li>
                </ul>
              </div>
            </div>
          )}

          {activeTab === 'schemes' && (
            <div className="space-y-3">
              <div className="p-3.5 rounded-2xl bg-[#F7F5F1] dark:bg-[#15171D] border border-[#E3DFD7] dark:border-[#323644]">
                <h4 className="font-semibold text-sm text-[#24212B] dark:text-[#F8F8FA] mb-1">Monochromatic</h4>
                <p>Variations of a single root hue with differing saturation and value steps.</p>
              </div>
              <div className="p-3.5 rounded-2xl bg-[#F7F5F1] dark:bg-[#15171D] border border-[#E3DFD7] dark:border-[#323644]">
                <h4 className="font-semibold text-sm text-[#24212B] dark:text-[#F8F8FA] mb-1">Complementary Contrast</h4>
                <p>Pairs hues 180° apart on the color wheel for maximum visual vibration.</p>
              </div>
              <div className="p-3.5 rounded-2xl bg-[#F7F5F1] dark:bg-[#15171D] border border-[#E3DFD7] dark:border-[#323644]">
                <h4 className="font-semibold text-sm text-[#24212B] dark:text-[#F8F8FA] mb-1">Analogous &amp; Thermal Spectrums</h4>
                <p>Warm tones (330°–80°) radiate solar energy; Cool tones (90°–270°) evoke water and calm depth.</p>
              </div>
            </div>
          )}

          {activeTab === 'rules' && (
            <div className="space-y-3">
              <div className="p-3.5 rounded-2xl bg-[#F7F5F1] dark:bg-[#15171D] border border-[#E3DFD7] dark:border-[#323644]">
                <h4 className="font-semibold text-sm text-[#24212B] dark:text-[#F8F8FA] mb-1">Deliberate Color Matching</h4>
                <ul className="list-disc pl-5 space-y-1.5">
                  <li><strong>Hover Watercolor Cue:</strong> Hover over any unfilled region to preview its designated pigment gradient blooming toward your cursor.</li>
                  <li><strong>Select &amp; Paint:</strong> Choose the matching swatch in the palette (or press keys 1–9), then click/tap the region for <strong>+100 pts</strong> (+2s adaptive time).</li>
                  <li><strong>Wrong Color Penalty:</strong> Painting a mismatched color deducts <strong>-10 pts</strong> and <strong>-4s</strong> in Timed mode.</li>
                </ul>
              </div>

              <div className="p-3.5 rounded-2xl bg-[#F7F5F1] dark:bg-[#15171D] border border-[#E3DFD7] dark:border-[#323644]">
                <h4 className="font-semibold text-sm text-[#24212B] dark:text-[#F8F8FA] mb-1">Adaptive Timer, Undo/Redo &amp; Touch</h4>
                <p>
                  Suggested times scale automatically with your puzzle&apos;s region count and complexity, and automatically pause during image processing or modals. You can toggle <strong>Relaxed (Untimed)</strong> mode anytime, undo (<strong>Z</strong>), redo (<strong>Y</strong>), and pinch-zoom or drag to pan effortlessly.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
