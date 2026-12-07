import React, { useState } from 'react';
import {
  ArrowLeft,
  Download,
  Trash2,
  Share2,
  X,
  Upload,
  Images,
  Check,
  Sun,
  Moon,
  Heart,
} from 'lucide-react';
import type { SavedArtwork, ThemeMode } from '../types/game.ts';
import { sounds } from '../services/soundEffects.ts';

interface MyGalleryScreenProps {
  artworks: SavedArtwork[];
  onBack: () => void;
  onCreateNew: () => void;
  onDeleteArtwork: (id: string) => void;
  onOpenSupport: () => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
}

export const MyGalleryScreen: React.FC<MyGalleryScreenProps> = ({
  artworks,
  onBack,
  onCreateNew,
  onDeleteArtwork,
  onOpenSupport,
  theme,
  onToggleTheme,
}) => {
  const [selectedArtwork, setSelectedArtwork] = useState<SavedArtwork | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [shareStatus, setShareStatus] = useState<string | null>(null);

  const handleDownload = (item: SavedArtwork) => {
    sounds.playClick();
    const link = document.createElement('a');
    const slug = item.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'artwork';
    link.download = `colorquest-${slug}.png`;
    link.href = item.artworkDataUrl;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleShare = async (item: SavedArtwork) => {
    sounds.playClick();
    setShareStatus(null);
    try {
      const shareText = `Look at my ColorQuest creation "${item.title}" (${item.regionCount} regions, ${item.colorScheme} harmony)!`;
      if (typeof navigator !== 'undefined' && navigator.share) {
        await navigator.share({
          title: `ColorQuest — ${item.title}`,
          text: shareText,
        });
        setShareStatus('Shared successfully!');
      } else if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(shareText);
        setShareStatus('Artwork summary copied to clipboard!');
      } else {
        setShareStatus('Download PNG to share directly.');
      }
    } catch {
      setShareStatus('Download PNG to share directly.');
    }
    setTimeout(() => setShareStatus(null), 2600);
  };

  const formatDate = (iso: string) => {
    try {
      return new Date(iso).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
    } catch {
      return '';
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#F7F5F1] dark:bg-[#15171D] text-[#24212B] dark:text-[#F8F8FA] flex flex-col overflow-x-hidden transition-colors">
      {/* Header */}
      <header className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between border-b border-[#E3DFD7] dark:border-[#323644]">
        <button
          type="button"
          onClick={() => {
            sounds.playClick();
            onBack();
          }}
          className="min-h-[42px] flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold bg-white dark:bg-[#232630] hover:bg-[#EFECE6] dark:hover:bg-[#2C303D] border border-[#E3DFD7] dark:border-[#323644] cursor-pointer transition-colors whitespace-nowrap"
        >
          <ArrowLeft className="w-4 h-4 text-[#7852C5] dark:text-[#A98CF2]" />
          <span>Home</span>
        </button>

        <h1 className="font-display text-base sm:text-lg font-bold tracking-tight">
          My Gallery
        </h1>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              sounds.playClick();
              onCreateNew();
            }}
            className="min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-bold bg-[#7852C5] hover:bg-[#6540B2] dark:bg-[#A98CF2] dark:hover:bg-[#9776EA] text-white dark:text-[#15171D] flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">New Artwork</span>
          </button>

          <button
            type="button"
            onClick={() => {
              sounds.playClick();
              onOpenSupport();
            }}
            className="min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-semibold bg-pink-50 dark:bg-pink-950/30 hover:bg-pink-100 dark:hover:bg-pink-900/40 border border-pink-200 dark:border-pink-800/40 text-pink-700 dark:text-pink-300 flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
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
            className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl bg-white dark:bg-[#232630] border border-[#E3DFD7] dark:border-[#323644] cursor-pointer"
            aria-label="Toggle Theme"
          >
            {theme === 'dark' ? (
              <Sun className="w-4 h-4 text-[#A98CF2]" />
            ) : (
              <Moon className="w-4 h-4 text-[#7852C5]" />
            )}
          </button>
        </div>
      </header>

      <main className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1">
        {artworks.length === 0 ? (
          <div className="max-w-md mx-auto my-12 bg-white dark:bg-[#232630] border border-[#E3DFD7] dark:border-[#323644] rounded-3xl p-8 text-center shadow-lg space-y-4">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-[#F7F5F1] dark:bg-[#15171D] border border-[#E3DFD7] dark:border-[#323644] flex items-center justify-center text-[#7852C5] dark:text-[#A98CF2]">
              <Images className="w-7 h-7" />
            </div>
            <h2 className="font-display text-xl font-bold">Your Gallery is Empty</h2>
            <p className="text-sm text-[#77717C] dark:text-[#ACADBB] leading-relaxed">
              Complete any studio puzzle or upload your own photograph, then click <strong>Save to Gallery</strong> on the reveal screen to keep your artworks here.
            </p>
            <button
              type="button"
              onClick={() => {
                sounds.playClick();
                onCreateNew();
              }}
              className="min-h-[46px] px-6 py-3 rounded-2xl text-sm font-bold bg-[#7852C5] hover:bg-[#6540B2] dark:bg-[#A98CF2] dark:hover:bg-[#9776EA] text-white dark:text-[#15171D] inline-flex items-center gap-2 shadow-md cursor-pointer transition-all"
            >
              <Upload className="w-4 h-4" />
              <span>Create Your First Artwork</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {artworks.map(item => (
              <article
                key={item.id}
                className="group bg-white dark:bg-[#232630] border border-[#E3DFD7] dark:border-[#323644] rounded-3xl p-4 flex flex-col gap-3 shadow-sm hover:shadow-md transition-all"
              >
                <button
                  type="button"
                  onClick={() => {
                    sounds.playClick();
                    setSelectedArtwork(item);
                    setConfirmDeleteId(null);
                  }}
                  className="w-full aspect-[4/3] rounded-2xl bg-[#F7F5F1] dark:bg-[#15171D] border border-[#E3DFD7] dark:border-[#323644] p-2.5 overflow-hidden flex items-center justify-center cursor-pointer"
                  aria-label={`Inspect ${item.title}`}
                >
                  <img
                    src={item.thumbnailDataUrl || item.artworkDataUrl}
                    alt={item.title}
                    className="max-w-full max-h-full object-contain rounded-lg group-hover:scale-[1.02] transition-transform duration-200"
                  />
                </button>

                <div className="flex items-start justify-between gap-2 px-1">
                  <div className="min-w-0">
                    <h2 className="font-display text-base font-bold truncate">{item.title}</h2>
                    <p className="text-xs text-[#77717C] dark:text-[#ACADBB] mt-0.5 capitalize">
                      {item.regionCount} regions · {item.colorScheme} · {formatDate(item.createdAt)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => handleDownload(item)}
                    className="flex-1 min-h-[40px] px-3 py-2 rounded-xl text-xs font-semibold bg-[#F7F5F1] dark:bg-[#15171D] hover:bg-[#EFECE6] dark:hover:bg-[#1C1F28] border border-[#E3DFD7] dark:border-[#323644] flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Download className="w-3.5 h-3.5 text-[#7852C5] dark:text-[#A98CF2]" />
                    <span>Download</span>
                  </button>

                  {confirmDeleteId === item.id ? (
                    <button
                      type="button"
                      onClick={() => {
                        sounds.playClick();
                        onDeleteArtwork(item.id);
                        setConfirmDeleteId(null);
                      }}
                      className="min-h-[40px] px-3 py-2 rounded-xl text-xs font-bold bg-red-600 text-white cursor-pointer"
                    >
                      Confirm Delete
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        sounds.playClick();
                        setConfirmDeleteId(item.id);
                      }}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-[#F7F5F1] dark:bg-[#15171D] hover:bg-red-50 dark:hover:bg-red-950/40 border border-[#E3DFD7] dark:border-[#323644] text-[#77717C] dark:text-[#ACADBB] hover:text-red-600 dark:hover:text-red-400 cursor-pointer transition-colors"
                      aria-label={`Delete ${item.title}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </main>

      {/* Lightbox Full-Screen Preview Modal */}
      {selectedArtwork && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="lightbox-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#15171D]/82 animate-fadeIn"
        >
          <div className="w-full max-w-3xl bg-white dark:bg-[#232630] border border-[#E3DFD7] dark:border-[#323644] rounded-3xl p-5 sm:p-7 shadow-2xl relative flex flex-col gap-4 max-h-[94vh] overflow-y-auto">
            <button
              type="button"
              onClick={() => {
                sounds.playClick();
                setSelectedArtwork(null);
              }}
              className="absolute top-4 right-4 min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl bg-[#F7F5F1] dark:bg-[#15171D] border border-[#E3DFD7] dark:border-[#323644] cursor-pointer"
              aria-label="Close artwork preview"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="pr-12">
              <h2 id="lightbox-title" className="font-display text-xl sm:text-2xl font-bold">
                {selectedArtwork.title}
              </h2>
              <p className="text-xs text-[#77717C] dark:text-[#ACADBB] mt-0.5 capitalize">
                {selectedArtwork.difficulty} · {selectedArtwork.regionCount} regions · {selectedArtwork.distinctColors} colors · {selectedArtwork.colorScheme} ({selectedArtwork.colorModel.toUpperCase()})
              </p>
            </div>

            <div className="w-full max-h-[55vh] rounded-2xl bg-[#F7F5F1] dark:bg-[#15171D] border border-[#E3DFD7] dark:border-[#323644] p-4 flex items-center justify-center overflow-hidden">
              <img
                src={selectedArtwork.artworkDataUrl}
                alt={selectedArtwork.title}
                className="max-w-full max-h-[50vh] object-contain rounded-lg shadow-sm"
              />
            </div>

            {shareStatus && (
              <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-700/40 text-emerald-800 dark:text-emerald-300 text-xs flex items-center justify-center gap-2">
                <Check className="w-4 h-4" />
                <span>{shareStatus}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleDownload(selectedArtwork)}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl text-xs font-bold bg-[#7852C5] hover:bg-[#6540B2] dark:bg-[#A98CF2] dark:hover:bg-[#9776EA] text-white dark:text-[#15171D] flex items-center gap-2 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Download PNG</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleShare(selectedArtwork)}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl text-xs font-semibold bg-[#F7F5F1] dark:bg-[#15171D] hover:bg-[#EFECE6] dark:hover:bg-[#1C1F28] border border-[#E3DFD7] dark:border-[#323644] flex items-center gap-2 cursor-pointer"
                >
                  <Share2 className="w-4 h-4 text-[#7852C5] dark:text-[#A98CF2]" />
                  <span>Share</span>
                </button>
              </div>

              {confirmDeleteId === selectedArtwork.id ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(null)}
                    className="min-h-[44px] px-3 py-2 rounded-xl text-xs font-semibold bg-[#F7F5F1] dark:bg-[#15171D] border border-[#E3DFD7] dark:border-[#323644] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      sounds.playClick();
                      onDeleteArtwork(selectedArtwork.id);
                      setSelectedArtwork(null);
                      setConfirmDeleteId(null);
                    }}
                    className="min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold bg-red-600 text-white cursor-pointer"
                  >
                    Delete Artwork
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    sounds.playClick();
                    setConfirmDeleteId(selectedArtwork.id);
                  }}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl text-xs font-semibold text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-700/40 flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Delete</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
