import React, { useRef, useState, useEffect } from 'react';
import {
  X,
  Download,
  Check,
  Sparkles,
  Printer,
  Image as ImageIcon,
  SplitSquareHorizontal,
} from 'lucide-react';
import type { RegionData, ColorSwatch, ColorSchemeType, ColorModelMode } from '../types/game.ts';
import { sounds } from '../services/soundEffects.ts';

interface ExportArtworkModalProps {
  isOpen: boolean;
  onClose: () => void;
  puzzleWidth: number;
  puzzleHeight: number;
  regions: RegionData[];
  regionMap: Int32Array;
  boundaryMap: Uint8Array;
  palette: ColorSwatch[];
  colorScheme: ColorSchemeType;
  colorModel: ColorModelMode;
  artworkName: string;
  sourceImageUrl?: string | null;
}

export const ExportArtworkModal: React.FC<ExportArtworkModalProps> = ({
  isOpen,
  onClose,
  puzzleWidth,
  puzzleHeight,
  regions,
  regionMap,
  boundaryMap,
  palette,
  colorScheme,
  colorModel,
  artworkName,
  sourceImageUrl,
}) => {
  const [exportMode, setExportMode] = useState<'masterpiece' | 'current' | 'coloring-sheet'>('masterpiece');
  const [includeLegend, setIncludeLegend] = useState<boolean>(false);
  const [includeOutlines, setIncludeOutlines] = useState<boolean>(true);
  const [compareBeforeAfter, setCompareBeforeAfter] = useState<boolean>(false);
  const [splitPercent, setSplitPercent] = useState<number>(50);
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);
  const [exportDimensions, setExportDimensions] = useState<{ w: number; h: number }>({ w: 1600, h: 1600 });
  const [downloadSuccess, setDownloadSuccess] = useState<boolean>(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!isOpen || puzzleWidth === 0 || puzzleHeight === 0) return;

    const renderExportCanvas = () => {
      // Scale long edge cleanly to >= 1600px independent of processing resolution, preserving aspect ratio
      const targetLongEdge = 1600;
      const scaleFactor = targetLongEdge / Math.max(puzzleWidth, puzzleHeight);
      const artW = Math.round(puzzleWidth * scaleFactor);
      const artH = Math.round(puzzleHeight * scaleFactor);

      const legendHeight = includeLegend ? 136 : 0;
      const totalWidth = artW;
      const totalHeight = artH + legendHeight;
      setExportDimensions({ w: totalWidth, h: totalHeight });

      const canvas = document.createElement('canvas');
      canvas.width = totalWidth;
      canvas.height = totalHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // 1. Clean background substrate
      ctx.fillStyle = exportMode === 'coloring-sheet' ? '#FFFFFF' : '#FCFAF6';
      ctx.fillRect(0, 0, totalWidth, totalHeight);

      const hasAllPaths =
        typeof Path2D !== 'undefined' &&
        regions.length > 0 &&
        regions.every(r => Boolean(r.svgPath));

      if (hasAllPaths) {
        // High-resolution crisp vector Path2D rendering (gap-free, razor-sharp curves)
        ctx.save();
        ctx.scale(scaleFactor, scaleFactor);
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';

        for (const r of regions) {
          if (!r.svgPath) continue;
          const p = new Path2D(r.svgPath);
          if (exportMode === 'masterpiece') {
            ctx.fillStyle = r.targetColorHex;
            ctx.fill(p, 'evenodd');
          } else if (exportMode === 'current') {
            ctx.fillStyle = r.filledColorHex || '#F5F2EC';
            ctx.fill(p, 'evenodd');
          } else {
            ctx.fillStyle = '#FFFFFF';
            ctx.fill(p, 'evenodd');
          }

          if (includeOutlines) {
            ctx.lineWidth = exportMode === 'coloring-sheet' ? 0.9 : 0.45;
            ctx.strokeStyle =
              exportMode === 'coloring-sheet'
                ? 'rgba(24, 24, 27, 0.85)'
                : 'rgba(17, 17, 19, 0.28)';
            ctx.stroke(p);
          } else if (exportMode === 'masterpiece') {
            // Micro-bleed stroke in target color eliminates any subpixel antialiasing seam
            ctx.lineWidth = 0.4;
            ctx.strokeStyle = r.targetColorHex;
            ctx.stroke(p);
          }
        }
        ctx.restore();
      } else {
        // Fallback smooth bitmap path if vector paths unavailable
        const offscreen = document.createElement('canvas');
        offscreen.width = puzzleWidth;
        offscreen.height = puzzleHeight;
        const offCtx = offscreen.getContext('2d');
        if (offCtx) {
          const imgData = offCtx.createImageData(puzzleWidth, puzzleHeight);
          const totalPixels = puzzleWidth * puzzleHeight;
          const targetColors = new Map<number, { r: number; g: number; b: number }>();
          const currentColors = new Map<number, { r: number; g: number; b: number }>();

          for (const r of regions) {
            const tHex = r.targetColorHex.replace('#', '');
            targetColors.set(r.id, {
              r: parseInt(tHex.substring(0, 2), 16) || 120,
              g: parseInt(tHex.substring(2, 4), 16) || 120,
              b: parseInt(tHex.substring(4, 6), 16) || 120,
            });
            if (r.filledColorHex) {
              const fHex = r.filledColorHex.replace('#', '');
              currentColors.set(r.id, {
                r: parseInt(fHex.substring(0, 2), 16) || 120,
                g: parseInt(fHex.substring(2, 4), 16) || 120,
                b: parseInt(fHex.substring(4, 6), 16) || 120,
              });
            }
          }

          for (let i = 0; i < totalPixels; i++) {
            const rId = regionMap[i];
            const idx = i * 4;
            if (exportMode === 'masterpiece') {
              const col = targetColors.get(rId) || { r: 245, g: 242, b: 236 };
              imgData.data[idx] = col.r;
              imgData.data[idx + 1] = col.g;
              imgData.data[idx + 2] = col.b;
              imgData.data[idx + 3] = 255;
            } else if (exportMode === 'current') {
              const col = currentColors.get(rId);
              imgData.data[idx] = col ? col.r : 245;
              imgData.data[idx + 1] = col ? col.g : 242;
              imgData.data[idx + 2] = col ? col.b : 236;
              imgData.data[idx + 3] = 255;
            } else {
              imgData.data[idx] = 255;
              imgData.data[idx + 1] = 255;
              imgData.data[idx + 2] = 255;
              imgData.data[idx + 3] = 255;
            }

            if (includeOutlines && boundaryMap[i] === 1) {
              imgData.data[idx] = 24;
              imgData.data[idx + 1] = 24;
              imgData.data[idx + 2] = 27;
              imgData.data[idx + 3] = 255;
            }
          }

          offCtx.putImageData(imgData, 0, 0);
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(offscreen, 0, 0, artW, artH);
        }
      }

      // 2. Number badges ONLY on Coloring Sheet or In-Progress (never on clean Masterpiece)
      if (exportMode === 'coloring-sheet' || exportMode === 'current') {
        const badges = exportMode === 'coloring-sheet' ? regions : regions.filter(r => !r.isCorrect);
        const minFontPx = Math.max(13, Math.round(9 * scaleFactor));
        const badgeR = Math.max(11, Math.round(7.5 * scaleFactor));

        for (const r of badges) {
          const bx = r.centerX * scaleFactor;
          const by = r.centerY * scaleFactor;

          ctx.save();
          ctx.beginPath();
          ctx.arc(bx, by, badgeR, 0, Math.PI * 2);
          ctx.fillStyle = exportMode === 'coloring-sheet' ? 'rgba(255, 255, 255, 0.94)' : 'rgba(24, 24, 27, 0.88)';
          ctx.fill();
          ctx.lineWidth = Math.max(1.2, 0.7 * scaleFactor);
          ctx.strokeStyle = exportMode === 'coloring-sheet' ? '#52525B' : '#E4E4E7';
          ctx.stroke();

          ctx.fillStyle = exportMode === 'coloring-sheet' ? '#18181B' : '#F4F2ED';
          ctx.font = `700 ${minFontPx}px 'Plus Jakarta Sans', system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(`${r.targetColorIndex + 1}`, bx, by + 1);
          ctx.restore();
        }
      }

      // 3. Optional Atelier Palette Legend Footer
      if (includeLegend) {
        const legendY = artH;
        const isLightBar = exportMode === 'coloring-sheet';
        ctx.fillStyle = isLightBar ? '#F7F5F1' : '#15171D';
        ctx.fillRect(0, legendY, totalWidth, legendHeight);

        ctx.strokeStyle = isLightBar ? '#E3DFD7' : 'rgba(248, 248, 250, 0.14)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, legendY);
        ctx.lineTo(totalWidth, legendY);
        ctx.stroke();

        ctx.fillStyle = isLightBar ? '#24212B' : '#F8F8FA';
        ctx.font = `bold 28px 'Plus Jakarta Sans', system-ui, sans-serif`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(artworkName, 36, legendY + 20);

        ctx.fillStyle = isLightBar ? '#57534E' : '#9E9A92';
        ctx.font = `18px 'Plus Jakarta Sans', sans-serif`;
        ctx.fillText(
          `${colorScheme.toUpperCase()} Harmony · ${colorModel.toUpperCase()} Color Model · ${regions.length} Partitions`,
          36,
          legendY + 56
        );

        const chipStartX = Math.max(36, totalWidth - palette.length * 145 - 20);
        const chipY = legendY + 42;
        const chipStep = Math.min(145, Math.floor((totalWidth - 72) / Math.max(1, palette.length)));

        palette.forEach((swatch, idx) => {
          const cx = chipStartX > 460 ? chipStartX + idx * chipStep : 36 + idx * chipStep;
          if (chipStartX <= 460) return; // keep compact when portrait/narrow
          ctx.fillStyle = swatch.hex;
          ctx.fillRect(cx, chipY, 28, 28);
          ctx.strokeStyle = isLightBar ? '#D4D4D8' : 'rgba(255,255,255,0.22)';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(cx, chipY, 28, 28);

          ctx.fillStyle = isLightBar ? '#27272A' : '#E4E4E7';
          ctx.font = `bold 15px 'JetBrains Mono', monospace`;
          ctx.textBaseline = 'middle';
          ctx.fillText(`${idx + 1}. ${swatch.hex}`, cx + 36, chipY + 14);
        });
      }

      canvasRef.current = canvas;
      setPreviewDataUrl(canvas.toDataURL('image/png'));
    };

    renderExportCanvas();
  }, [
    isOpen,
    exportMode,
    includeLegend,
    includeOutlines,
    puzzleWidth,
    puzzleHeight,
    regions,
    regionMap,
    boundaryMap,
    palette,
    colorScheme,
    colorModel,
    artworkName,
  ]);

  if (!isOpen) return null;

  const handleDownload = () => {
    if (!canvasRef.current) return;
    setIsGenerating(true);
    sounds.playClick();

    try {
      const dataUrl = canvasRef.current.toDataURL('image/png');
      const link = document.createElement('a');
      const cleanName = artworkName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      link.download = `colorquest-${cleanName}-${exportMode}.png`;
      link.href = dataUrl;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      setDownloadSuccess(true);
      setTimeout(() => setDownloadSuccess(false), 2500);
    } catch (err) {
      console.error('Failed to export artwork:', err);
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#15171D]/80 select-none animate-fadeIn"
    >
      <div className="w-full max-w-2xl bg-white dark:bg-[#232630] border border-[#E3DFD7] dark:border-[#323644] rounded-3xl p-5 sm:p-7 shadow-2xl relative flex flex-col max-h-[92vh] overflow-y-auto text-[#24212B] dark:text-[#F8F8FA]">
        <button
          type="button"
          onClick={() => {
            sounds.playClick();
            onClose();
          }}
          className="absolute top-4 right-4 min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl hover:bg-[#EFECE6] dark:hover:bg-[#1B1E27] text-[#77717C] dark:text-[#ACADBB] transition-colors cursor-pointer"
          aria-label="Close export window"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Header */}
        <div className="mb-4 pr-10">
          <div className="flex items-center gap-2 mb-1">
            <Sparkles className="w-4 h-4 text-[#7852C5] dark:text-[#A98CF2]" />
            <h2 id="export-modal-title" className="text-xl font-bold font-display">
              Export High-Resolution Artwork
            </h2>
          </div>
          <p className="text-xs text-[#77717C] dark:text-[#ACADBB]">
            Clean scalable color-blocked output rendered at {exportDimensions.w}×{exportDimensions.h}px PNG.
          </p>
        </div>

        {/* Mode Tabs */}
        <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#F7F5F1] dark:bg-[#15171D] rounded-xl border border-[#E3DFD7] dark:border-[#323644] mb-4">
          <button
            type="button"
            onClick={() => {
              sounds.playClick();
              setExportMode('masterpiece');
            }}
            className={`min-h-[42px] py-2 px-2.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              exportMode === 'masterpiece'
                ? 'bg-white dark:bg-[#232630] text-[#24212B] dark:text-[#F8F8FA] border border-[#E3DFD7] dark:border-[#3A3E50] shadow-xs'
                : 'text-[#77717C] dark:text-[#ACADBB]'
            }`}
          >
            <ImageIcon className="w-3.5 h-3.5 text-[#7852C5] dark:text-[#A98CF2] shrink-0" />
            <span className="truncate">Clean Art</span>
          </button>

          <button
            type="button"
            onClick={() => {
              sounds.playClick();
              setExportMode('current');
            }}
            className={`min-h-[42px] py-2 px-2.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              exportMode === 'current'
                ? 'bg-white dark:bg-[#232630] text-[#24212B] dark:text-[#F8F8FA] border border-[#E3DFD7] dark:border-[#3A3E50] shadow-xs'
                : 'text-[#77717C] dark:text-[#ACADBB]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span className="truncate">In-Progress</span>
          </button>

          <button
            type="button"
            onClick={() => {
              sounds.playClick();
              setExportMode('coloring-sheet');
            }}
            className={`min-h-[42px] py-2 px-2.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              exportMode === 'coloring-sheet'
                ? 'bg-white dark:bg-[#232630] text-[#24212B] dark:text-[#F8F8FA] border border-[#E3DFD7] dark:border-[#3A3E50] shadow-xs'
                : 'text-[#77717C] dark:text-[#ACADBB]'
            }`}
          >
            <Printer className="w-3.5 h-3.5 text-[#7852C5] dark:text-[#A98CF2] shrink-0" />
            <span className="truncate">Printable</span>
          </button>
        </div>

        {/* Live Artwork Preview + Before/After Toggle (no clipPath inside backdrop-blur!) */}
        <div className="relative w-full h-64 sm:h-72 bg-[#F7F5F1] dark:bg-[#15171D] border border-[#E3DFD7] dark:border-[#323644] rounded-2xl overflow-hidden flex items-center justify-center mb-3 p-3">
          {previewDataUrl ? (
            compareBeforeAfter && sourceImageUrl ? (
              <div className="relative inline-flex items-center justify-center overflow-hidden rounded-lg shadow-md">
                <img
                  src={previewDataUrl}
                  alt="Artwork Export Preview"
                  className="max-h-56 sm:max-h-64 max-w-full w-auto h-auto block"
                />
                <div
                  className="absolute inset-y-0 left-0 overflow-hidden pointer-events-none"
                  style={{ width: `${splitPercent}%` }}
                >
                  <img
                    src={sourceImageUrl}
                    alt="Original Source"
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
                src={previewDataUrl}
                alt="Artwork Export Preview"
                referrerPolicy="no-referrer"
                className="max-w-full max-h-full object-contain rounded shadow-md"
              />
            )
          ) : (
            <div className="text-xs text-[#77717C] dark:text-[#ACADBB]">Rendering crisp vector export...</div>
          )}

          {sourceImageUrl && (
            <button
              type="button"
              onClick={() => {
                sounds.playClick();
                setCompareBeforeAfter(v => !v);
              }}
              className={`absolute bottom-2.5 right-2.5 min-h-[36px] px-3 py-1 rounded-xl text-[11px] font-semibold flex items-center gap-1.5 border shadow-sm cursor-pointer transition-colors ${
                compareBeforeAfter
                  ? 'bg-[#7852C5] dark:bg-[#A98CF2] text-white dark:text-[#15171D] border-transparent'
                  : 'bg-white/95 dark:bg-[#232630]/95 border-[#E3DFD7] dark:border-[#323644]'
              }`}
            >
              <SplitSquareHorizontal className="w-3.5 h-3.5" />
              <span>{compareBeforeAfter ? 'Split On' : 'Before / After'}</span>
            </button>
          )}
        </div>

        {compareBeforeAfter && sourceImageUrl && (
          <div className="flex items-center gap-3 px-3 py-1.5 mb-3 bg-[#F7F5F1] dark:bg-[#15171D] rounded-xl border border-[#E3DFD7] dark:border-[#323644] text-[11px]">
            <span className="text-[#77717C] dark:text-[#ACADBB]">Original</span>
            <input
              type="range"
              min={5}
              max={95}
              value={splitPercent}
              onChange={e => setSplitPercent(Number(e.target.value))}
              aria-label="Export comparison slider"
              className="flex-1 accent-[#7852C5] dark:accent-[#A98CF2] cursor-pointer"
            />
            <span className="font-semibold text-[#7852C5] dark:text-[#A98CF2]">Artwork</span>
          </div>
        )}

        {/* Export Options */}
        <div className="flex flex-wrap items-center justify-between gap-3 py-3 px-4 bg-[#F7F5F1] dark:bg-[#15171D] border border-[#E3DFD7] dark:border-[#323644] rounded-xl mb-5">
          <label className="flex items-center gap-2.5 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={includeOutlines}
              onChange={e => setIncludeOutlines(e.target.checked)}
              className="w-4 h-4 rounded accent-[#7852C5] dark:accent-[#A98CF2] cursor-pointer"
            />
            <span>Include Border Lines / Outlines</span>
          </label>

          <label className="flex items-center gap-2.5 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={includeLegend}
              onChange={e => setIncludeLegend(e.target.checked)}
              className="w-4 h-4 rounded accent-[#7852C5] dark:accent-[#A98CF2] cursor-pointer"
            />
            <span>Include Palette Legend Footer</span>
          </label>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <button
            type="button"
            onClick={handleDownload}
            disabled={isGenerating}
            className="flex-1 min-h-[46px] py-3 px-5 rounded-xl font-bold text-sm bg-[#7852C5] hover:bg-[#6540B2] dark:bg-[#A98CF2] dark:hover:bg-[#9776EA] text-white dark:text-[#15171D] flex items-center justify-center gap-2 transition-all cursor-pointer shadow-md"
          >
            {downloadSuccess ? (
              <>
                <Check className="w-4 h-4 stroke-[3]" />
                <span>Downloaded High-Res PNG!</span>
              </>
            ) : (
              <>
                <Download className="w-4 h-4" />
                <span>Download High-Res PNG</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              sounds.playClick();
              onClose();
            }}
            className="min-h-[46px] py-3 px-5 rounded-xl font-semibold text-xs bg-[#F7F5F1] hover:bg-[#EFECE6] dark:bg-[#15171D] dark:hover:bg-[#1B1E27] border border-[#E3DFD7] dark:border-[#323644] transition-colors cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
