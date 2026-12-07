import React, { useState, useRef } from 'react';
import {
  Upload,
  ArrowLeft,
  ArrowRight,
  AlertCircle,
  Image as ImageIcon,
  Loader2,
  X,
  Crop,
  Maximize,
  Sun,
  Moon,
} from 'lucide-react';
import type { CropAspectPreset, CropFitMode, ThemeMode } from '../types/game.ts';
import { renderFramedImage } from '../game/artworkRenderer.ts';
import { sounds } from '../services/soundEffects.ts';

interface ImageUploadScreenProps {
  onBack: () => void;
  onContinue: (img: HTMLImageElement, title: string) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
}

const ASPECT_OPTIONS: { id: CropAspectPreset; label: string }[] = [
  { id: 'original', label: 'Original' },
  { id: '1:1', label: 'Square 1:1' },
  { id: '4:3', label: 'Classic 4:3' },
  { id: '16:9', label: 'Wide 16:9' },
];

export const ImageUploadScreen: React.FC<ImageUploadScreenProps> = ({
  onBack,
  onContinue,
  theme,
  onToggleTheme,
}) => {
  const [dragActive, setDragActive] = useState<boolean>(false);
  const [previewSrc, setPreviewSrc] = useState<string | null>(null);
  const [imageMeta, setImageMeta] = useState<{
    name: string;
    size: string;
    width: number;
    height: number;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isLoadingFile, setIsLoadingFile] = useState<boolean>(false);
  const [isContinuing, setIsContinuing] = useState<boolean>(false);

  const [aspectPreset, setAspectPreset] = useState<CropAspectPreset>('original');
  const [fitMode, setFitMode] = useState<CropFitMode>('cover');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const loadedImageRef = useRef<HTMLImageElement | null>(null);

  const validateAndProcessFile = (file: File) => {
    setErrorMsg(null);
    sounds.playClick();

    const validTypes = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif'];
    const looksLikeImage =
      validTypes.includes(file.type) || /\.(png|jpe?g|webp|gif)$/i.test(file.name);
    if (!looksLikeImage) {
      setErrorMsg('Unsupported file format. Please upload a PNG, JPEG, or WEBP image.');
      return;
    }

    if (file.size > 20 * 1024 * 1024) {
      setErrorMsg('File exceeds the 20 MB limit. Please select a smaller image.');
      return;
    }

    setIsLoadingFile(true);
    const reader = new FileReader();
    reader.onload = e => {
      const result = e.target?.result as string;
      const img = new Image();
      img.onload = () => {
        loadedImageRef.current = img;
        setPreviewSrc(result);
        setAspectPreset('original');
        setImageMeta({
          name: file.name,
          size:
            file.size > 1024 * 1024
              ? `${(file.size / (1024 * 1024)).toFixed(1)} MB`
              : `${(file.size / 1024).toFixed(1)} KB`,
          width: img.naturalWidth || img.width,
          height: img.naturalHeight || img.height,
        });
        setIsLoadingFile(false);
      };
      img.onerror = () => {
        setIsLoadingFile(false);
        setErrorMsg('Could not decode this image file. Please try another photo or graphic.');
      };
      img.src = result;
    };
    reader.onerror = () => {
      setIsLoadingFile(false);
      setErrorMsg('Failed to read the selected file.');
    };
    reader.readAsDataURL(file);
  };

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      validateAndProcessFile(e.dataTransfer.files[0]);
    }
  };

  const handleContinue = async () => {
    if (!loadedImageRef.current || isContinuing) return;
    sounds.playClick();
    setIsContinuing(true);
    setErrorMsg(null);
    try {
      const framedImg = await renderFramedImage(loadedImageRef.current, aspectPreset, fitMode);
      const rawName = (imageMeta?.name || 'Custom Artwork').replace(/\.[^/.]+$/, '');
      onContinue(framedImg, rawName || 'Custom Artwork');
    } catch {
      setErrorMsg('Could not prepare framed image. Please try again.');
    } finally {
      setIsContinuing(false);
    }
  };

  const previewAspectClass =
    aspectPreset === '1:1'
      ? 'aspect-square max-w-[360px]'
      : aspectPreset === '4:3'
        ? 'aspect-[4/3] max-w-[460px]'
        : aspectPreset === '16:9'
          ? 'aspect-video max-w-[520px]'
          : 'max-w-full';

  return (
    <div className="min-h-screen w-full bg-[#F7F5F1] dark:bg-[#15171D] text-[#24212B] dark:text-[#F8F8FA] flex flex-col overflow-x-hidden transition-colors">
      {/* Top Bar */}
      <header className="w-full max-w-5xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between border-b border-[#E3DFD7] dark:border-[#323644]">
        <button
          type="button"
          onClick={() => {
            sounds.playClick();
            onBack();
          }}
          className="min-h-[42px] flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold bg-white dark:bg-[#232630] hover:bg-[#EFECE6] dark:hover:bg-[#2C303D] border border-[#E3DFD7] dark:border-[#323644] cursor-pointer transition-colors whitespace-nowrap"
        >
          <ArrowLeft className="w-4 h-4 text-[#7852C5] dark:text-[#A98CF2]" />
          <span>Back Home</span>
        </button>

        <span className="font-display text-sm sm:text-base font-bold tracking-tight">
          Step 1 · Upload &amp; Frame Image
        </span>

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

      <main className="w-full max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-10 flex-1 flex flex-col justify-center">
        <div className="bg-white dark:bg-[#232630] border border-[#E3DFD7] dark:border-[#323644] rounded-3xl p-5 sm:p-8 shadow-xl space-y-6 animate-fadeIn">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
                Upload Your Image
              </h1>
              <p className="text-xs sm:text-sm text-[#77717C] dark:text-[#ACADBB] mt-1">
                Photos, logos, portraits, or landscapes. Distinct subject colors and outlines stay crisp before you start.
              </p>
            </div>
          </div>

          {!previewSrc ? (
            <div
              onDragEnter={handleDrag}
              onDragLeave={handleDrag}
              onDragOver={handleDrag}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`border-2 border-dashed rounded-2xl p-10 sm:p-14 text-center cursor-pointer transition-all flex flex-col items-center justify-center gap-4 ${
                dragActive
                  ? 'border-[#7852C5] dark:border-[#A98CF2] bg-[#EFECE6] dark:bg-[#1B1E27]'
                  : 'border-[#E3DFD7] dark:border-[#3A3E50] hover:border-[#7852C5] dark:hover:border-[#A98CF2] bg-[#F7F5F1] dark:bg-[#15171D]'
              }`}
            >
              <div className="w-14 h-14 rounded-2xl bg-white dark:bg-[#232630] border border-[#E3DFD7] dark:border-[#323644] flex items-center justify-center text-[#7852C5] dark:text-[#A98CF2] shadow-sm">
                {isLoadingFile ? (
                  <Loader2 className="w-7 h-7 animate-spin" />
                ) : (
                  <Upload className="w-7 h-7" />
                )}
              </div>

              <div className="space-y-1.5">
                <p className="font-display text-base sm:text-lg font-bold">
                  {isLoadingFile
                    ? 'Decoding your image…'
                    : 'Drag & drop your image here, or tap to browse'}
                </p>
                <p className="text-xs sm:text-sm text-[#77717C] dark:text-[#ACADBB]">
                  Supports PNG, JPEG, and WEBP up to 20 MB · Runs completely in your browser
                </p>
              </div>

              <span className="min-h-[40px] px-5 py-2 rounded-xl text-xs font-semibold bg-[#7852C5] dark:bg-[#A98CF2] text-white dark:text-[#15171D] inline-flex items-center gap-2">
                <ImageIcon className="w-4 h-4" />
                <span>Choose File</span>
              </span>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Preview Frame */}
              <div className="lg:col-span-7 flex flex-col gap-3">
                <div className="relative w-full min-h-[260px] sm:min-h-[340px] rounded-2xl bg-[#F7F5F1] dark:bg-[#15171D] border border-[#E3DFD7] dark:border-[#323644] p-4 flex items-center justify-center overflow-hidden">
                  <div
                    className={`relative w-full flex items-center justify-center overflow-hidden rounded-xl border border-[#E3DFD7] dark:border-[#323644] bg-white shadow-sm ${previewAspectClass}`}
                  >
                    <img
                      src={previewSrc}
                      alt="Uploaded preview"
                      className={`w-full h-full max-h-[360px] ${
                        aspectPreset === 'original'
                          ? 'object-contain'
                          : fitMode === 'cover'
                            ? 'object-cover'
                            : 'object-contain'
                      }`}
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      sounds.playClick();
                      setPreviewSrc(null);
                      setImageMeta(null);
                      loadedImageRef.current = null;
                    }}
                    className="absolute top-3 right-3 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-white/95 dark:bg-[#232630]/95 border border-[#E3DFD7] dark:border-[#323644] hover:bg-[#EFECE6] dark:hover:bg-[#2C303D] shadow-sm cursor-pointer"
                    aria-label="Choose a different image"
                    title="Choose a different image"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {imageMeta && (
                  <div className="flex items-center justify-between text-xs px-3.5 py-2.5 rounded-xl bg-[#F7F5F1] dark:bg-[#15171D] border border-[#E3DFD7] dark:border-[#323644] text-[#77717C] dark:text-[#ACADBB]">
                    <span className="font-semibold text-[#24212B] dark:text-[#F8F8FA] truncate max-w-[220px]">
                      {imageMeta.name}
                    </span>
                    <span className="font-mono tabular-nums">
                      {imageMeta.width}×{imageMeta.height}px · {imageMeta.size}
                    </span>
                  </div>
                )}
              </div>

              {/* Framing & Crop Controls */}
              <div className="lg:col-span-5 flex flex-col gap-5 bg-[#F7F5F1] dark:bg-[#15171D] border border-[#E3DFD7] dark:border-[#323644] rounded-2xl p-4 sm:p-5">
                <div>
                  <div className="flex items-center gap-2 text-xs font-bold mb-2.5">
                    <Crop className="w-4 h-4 text-[#7852C5] dark:text-[#A98CF2]" />
                    <span>Aspect Framing</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {ASPECT_OPTIONS.map(opt => {
                      const active = aspectPreset === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            sounds.playClick();
                            setAspectPreset(opt.id);
                          }}
                          className={`min-h-[42px] px-3 py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                            active
                              ? 'bg-white dark:bg-[#232630] border-[#7852C5] dark:border-[#A98CF2] text-[#7852C5] dark:text-[#A98CF2] shadow-xs'
                              : 'bg-white/60 dark:bg-[#232630]/60 border-[#E3DFD7] dark:border-[#323644] text-[#77717C] dark:text-[#ACADBB] hover:text-[#24212B] dark:hover:text-[#F8F8FA]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {aspectPreset !== 'original' && (
                  <div>
                    <div className="flex items-center gap-2 text-xs font-bold mb-2.5">
                      <Maximize className="w-4 h-4 text-[#7852C5] dark:text-[#A98CF2]" />
                      <span>Image Fit</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-white dark:bg-[#232630] border border-[#E3DFD7] dark:border-[#323644]">
                      <button
                        type="button"
                        onClick={() => {
                          sounds.playClick();
                          setFitMode('cover');
                        }}
                        className={`min-h-[38px] rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                          fitMode === 'cover'
                            ? 'bg-[#7852C5] dark:bg-[#A98CF2] text-white dark:text-[#15171D]'
                            : 'text-[#77717C] dark:text-[#ACADBB]'
                        }`}
                      >
                        Fill &amp; Crop
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          sounds.playClick();
                          setFitMode('contain');
                        }}
                        className={`min-h-[38px] rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                          fitMode === 'contain'
                            ? 'bg-[#7852C5] dark:bg-[#A98CF2] text-white dark:text-[#15171D]'
                            : 'text-[#77717C] dark:text-[#ACADBB]'
                        }`}
                      >
                        Fit Whole Image
                      </button>
                    </div>
                  </div>
                )}

                <div className="text-xs text-[#77717C] dark:text-[#ACADBB] leading-relaxed">
                  Next, you will preview your puzzle’s color regions, adjust detail and scheme harmonies, and start painting when ready.
                </div>

                <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="min-h-[44px] px-4 py-2.5 rounded-xl text-xs font-semibold bg-white dark:bg-[#232630] border border-[#E3DFD7] dark:border-[#323644] hover:bg-[#EFECE6] dark:hover:bg-[#2C303D] cursor-pointer transition-colors"
                  >
                    Replace
                  </button>

                  <button
                    type="button"
                    onClick={handleContinue}
                    disabled={isContinuing}
                    className="flex-1 min-h-[46px] px-5 py-2.5 rounded-xl text-sm font-bold bg-[#7852C5] hover:bg-[#6540B2] dark:bg-[#A98CF2] dark:hover:bg-[#9776EA] text-white dark:text-[#15171D] flex items-center justify-center gap-2 shadow-md cursor-pointer transition-all disabled:opacity-60"
                  >
                    {isContinuing ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Framing…</span>
                      </>
                    ) : (
                      <>
                        <span>Continue</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          )}

          <input
            ref={fileInputRef}
            type="file"
            data-testid="image-upload-input"
            accept="image/png,image/jpeg,image/webp,image/*"
            className="hidden"
            onChange={e => {
              if (e.target.files && e.target.files[0]) {
                validateAndProcessFile(e.target.files[0]);
              }
            }}
          />

          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-red-50 dark:bg-[#2D1A1C] border border-red-200 dark:border-red-500/40 text-red-700 dark:text-red-300 text-xs flex items-center gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};
