import React from 'react';
import { X, Heart } from 'lucide-react';
import { sounds } from '../services/soundEffects.ts';

interface SupportCreatorModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const SupportCreatorModal: React.FC<SupportCreatorModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="support-creator-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#15171D]/80 select-none animate-fadeIn"
    >
      <div className="w-full max-w-sm bg-white dark:bg-[#232630] border border-[#E3DFD7] dark:border-[#323644] rounded-3xl p-6 shadow-2xl relative flex flex-col items-center text-center text-[#24212B] dark:text-[#F8F8FA]">
        <button
          type="button"
          onClick={() => {
            sounds.playClick();
            onClose();
          }}
          className="absolute top-4 right-4 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-[#EFECE6] dark:hover:bg-[#1B1E27] text-[#77717C] dark:text-[#ACADBB] transition-colors cursor-pointer"
          aria-label="Close support creator modal"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="w-12 h-12 rounded-2xl bg-pink-50 dark:bg-pink-950/40 border border-pink-200 dark:border-pink-800/40 flex items-center justify-center text-pink-600 dark:text-pink-400 mb-3 shadow-xs">
          <Heart className="w-6 h-6 fill-current" />
        </div>

        <h2 id="support-creator-title" className="font-display text-lg font-bold mb-1">
          Support the Creator
        </h2>

        <p className="text-xs text-[#77717C] dark:text-[#ACADBB] leading-relaxed mb-4 px-2">
          If you like the game you can support the creator.
        </p>

        <div className="w-64 h-64 rounded-2xl bg-[#F7F5F1] dark:bg-[#15171D] border border-[#E3DFD7] dark:border-[#323644] p-3 flex items-center justify-center overflow-hidden mb-3 shadow-inner">
          <img
            src="/assets/aistudio/WhatsApp_Image_2026-12-07_at_1.26.08_PM_317e0caa.jpeg"
            alt="Payment QR Code"
            className="w-full h-full object-contain rounded-xl"
          />
        </div>

        <div className="text-xs font-mono font-bold text-[#7852C5] dark:text-[#A98CF2] mb-1">
          UPI ID: deveshmultani05@oksbi
        </div>

        <div className="text-[11px] text-[#77717C] dark:text-[#ACADBB]">
          Scan with any UPI payment app
        </div>
      </div>
    </div>
  );
};
