import React, { useRef, useEffect, useState, useCallback, useMemo } from 'react';
import type { RegionData, ColorSwatch, ThemeMode } from '../types/game.ts';
import { ZoomIn, ZoomOut, Maximize2, Download, Eye, SplitSquareHorizontal } from 'lucide-react';
import { sounds } from '../services/soundEffects.ts';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  alpha: number;
  life: number;
  maxLife: number;
}

interface FloatingScore {
  id: number;
  text: string;
  x: number;
  y: number;
  color: string;
  alpha: number;
  life: number;
}

interface TouchRipple {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
  color: string;
}

interface PuzzleCanvasProps {
  width: number;
  height: number;
  regions: RegionData[];
  regionMap: Int32Array;
  boundaryMap: Uint8Array;
  palette: ColorSwatch[];
  selectedSwatch: ColorSwatch | null;
  hintRegionId: number | null;
  onRegionClick: (regionId: number, options?: { isBadgeHit?: boolean }) => void;
  lastFeedback: { message: string; type: 'correct' | 'compatible' | 'incorrect' } | null;
  onOpenExport?: () => void;
  onHoverRegionChange?: (regionId: number | null) => void;
  sourceImageUrl?: string | null;
  theme?: ThemeMode;
}

export const PuzzleCanvas: React.FC<PuzzleCanvasProps> = ({
  width,
  height,
  regions,
  regionMap,
  boundaryMap,
  selectedSwatch,
  hintRegionId,
  onRegionClick,
  lastFeedback,
  onOpenExport,
  onHoverRegionChange,
  sourceImageUrl,
  theme = 'dark',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Zoom, Pan & Responsive Base Fit
  const [scale, setScale] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [viewportSize, setViewportSize] = useState<{ w: number; h: number }>({ w: 800, h: 600 });

  // Before/After comparison state
  const [compareMode, setCompareMode] = useState<'off' | 'split' | 'original'>('off');
  const [splitPos, setSplitPos] = useState<number>(0.5);
  const sourceImgRef = useRef<HTMLImageElement | null>(null);

  // Hover & Flash Feedback State
  const [hoveredRegionId, setHoveredRegionId] = useState<number | null>(null);
  const [flashRegionId, setFlashRegionId] = useState<number | null>(null);

  const cursorPosRef = useRef<{ px: number; py: number } | null>(null);
  const particlesRef = useRef<Particle[]>([]);
  const floatersRef = useRef<FloatingScore[]>([]);
  const ripplesRef = useRef<TouchRipple[]>([]);
  const animFrameRef = useRef<number | null>(null);

  // Precompiled Path2D objects per region for crisp resolution-independent rendering
  const vectorPathMap = useMemo(() => {
    const map = new Map<number, Path2D>();
    for (const r of regions) {
      if (r.svgPath && typeof Path2D !== 'undefined') {
        try {
          map.set(r.id, new Path2D(r.svgPath));
        } catch {
          // Fallback handled below
        }
      }
    }
    return map;
  }, [regions]);

  const hasAllVectorPaths = useMemo(
    () => regions.length > 0 && vectorPathMap.size === regions.length,
    [regions.length, vectorPathMap.size]
  );

  // Fallback raster layers if any region lacks vector Path2D
  const boundaryCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fillCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Render scheduling: only animate continuously when particles/floaters/ripples/hint are active
  const needsContinuousAnimRef = useRef<boolean>(false);
  const drawFrameRef = useRef<(() => void) | null>(null);

  const scheduleRender = useCallback(() => {
    if (animFrameRef.current !== null) return;
    animFrameRef.current = requestAnimationFrame(() => {
      animFrameRef.current = null;
      drawFrameRef.current?.();
      if (needsContinuousAnimRef.current) {
        scheduleRender();
      }
    });
  }, []);

  // Load source image for Before/After comparison
  useEffect(() => {
    if (!sourceImageUrl) {
      sourceImgRef.current = null;
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      sourceImgRef.current = img;
      scheduleRender();
    };
    img.src = sourceImageUrl;
  }, [sourceImageUrl, scheduleRender]);

  // Reset view when puzzle dimensions change
  useEffect(() => {
    setScale(1);
    setPan({ x: 0, y: 0 });
  }, [width, height]);

  // Compute responsive fit scale so the entire artwork fits comfortably inside any viewport
  const baseFitScale = useMemo(() => {
    if (width <= 0 || height <= 0 || viewportSize.w <= 0 || viewportSize.h <= 0) return 1;
    const padX = viewportSize.w < 640 ? 24 : 56;
    const padY = viewportSize.h < 500 ? 28 : 56;
    const availW = Math.max(120, viewportSize.w - padX);
    const availH = Math.max(120, viewportSize.h - padY);
    return Math.min(availW / width, availH / height, 2.2);
  }, [width, height, viewportSize]);

  const effectiveScale = baseFitScale * scale;

  // Fallback bitmap preparation (only built when Path2D isn't used)
  useEffect(() => {
    if (hasAllVectorPaths || width === 0 || height === 0) return;

    const bCanvas = document.createElement('canvas');
    bCanvas.width = width;
    bCanvas.height = height;
    const bCtx = bCanvas.getContext('2d');
    if (bCtx) {
      const bImgData = bCtx.createImageData(width, height);
      for (let i = 0; i < width * height; i++) {
        if (boundaryMap[i] === 1) {
          const idx = i * 4;
          bImgData.data[idx] = 28;
          bImgData.data[idx + 1] = 26;
          bImgData.data[idx + 2] = 24;
          bImgData.data[idx + 3] = 255;
        }
      }
      bCtx.putImageData(bImgData, 0, 0);
      boundaryCanvasRef.current = bCanvas;
    }

    const fCanvas = document.createElement('canvas');
    fCanvas.width = width;
    fCanvas.height = height;
    const fCtx = fCanvas.getContext('2d');
    if (fCtx) {
      const regionColorMap = new Map<number, string>();
      for (const r of regions) {
        if (r.filledColorHex) regionColorMap.set(r.id, r.filledColorHex);
      }
      const fImgData = fCtx.createImageData(width, height);
      for (let i = 0; i < width * height; i++) {
        const filledHex = regionColorMap.get(regionMap[i]);
        const idx = i * 4;
        if (filledHex) {
          const cleanHex = filledHex.replace('#', '');
          fImgData.data[idx] = parseInt(cleanHex.substring(0, 2), 16) || 120;
          fImgData.data[idx + 1] = parseInt(cleanHex.substring(2, 4), 16) || 120;
          fImgData.data[idx + 2] = parseInt(cleanHex.substring(4, 6), 16) || 120;
          fImgData.data[idx + 3] = 255;
        } else {
          fImgData.data[idx] = 252;
          fImgData.data[idx + 1] = 250;
          fImgData.data[idx + 2] = 246;
          fImgData.data[idx + 3] = 255;
        }
      }
      fCtx.putImageData(fImgData, 0, 0);
      fillCanvasRef.current = fCanvas;
    }
    scheduleRender();
  }, [hasAllVectorPaths, width, height, regions, regionMap, boundaryMap, scheduleRender]);

  const prefersReducedMotion = useCallback(() => {
    return (
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  }, []);

  const spawnParticles = useCallback(
    (cx: number, cy: number, color: string) => {
      if (prefersReducedMotion()) return;
      const count = 14;
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
        const speed = Math.random() * 2.4 + 0.9;
        particlesRef.current.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          color,
          size: Math.random() * 2.5 + 1.8,
          alpha: 1,
          life: 0,
          maxLife: Math.random() * 14 + 16,
        });
      }
      scheduleRender();
    },
    [prefersReducedMotion, scheduleRender]
  );

  const spawnFloatingText = useCallback(
    (cx: number, cy: number, text: string, color: string) => {
      floatersRef.current.push({
        id: Date.now() + Math.random(),
        text,
        x: cx,
        y: cy - 10,
        color,
        alpha: 1,
        life: 0,
      });
      scheduleRender();
    },
    [scheduleRender]
  );

  const spawnRipple = useCallback(
    (cx: number, cy: number, color: string) => {
      if (prefersReducedMotion()) return;
      ripplesRef.current.push({
        x: cx,
        y: cy,
        radius: 4,
        maxRadius: 28,
        alpha: 0.85,
        color,
      });
      scheduleRender();
    },
    [prefersReducedMotion, scheduleRender]
  );

  const lastProcessedFeedbackRef = useRef<typeof lastFeedback>(null);
  useEffect(() => {
    if (!lastFeedback || lastFeedback === lastProcessedFeedbackRef.current) return;
    lastProcessedFeedbackRef.current = lastFeedback;

    if (lastFeedback.type === 'correct' && selectedSwatch) {
      const targetRegion = regions.find(r => r.filledColorHex === selectedSwatch.hex && r.isCorrect);
      if (targetRegion) {
        spawnParticles(targetRegion.centerX, targetRegion.centerY, selectedSwatch.hex);
        spawnFloatingText(targetRegion.centerX, targetRegion.centerY, '+100', '#4ADE80');
      }
    } else if (lastFeedback.type === 'compatible' && selectedSwatch) {
      const targetRegion = regions.find(r => r.filledColorHex === selectedSwatch.hex && r.isCorrect);
      if (targetRegion) {
        spawnParticles(targetRegion.centerX, targetRegion.centerY, selectedSwatch.hex);
        spawnFloatingText(targetRegion.centerX, targetRegion.centerY, '+40', '#E29D52');
      }
    }
  }, [lastFeedback, regions, selectedSwatch, spawnParticles, spawnFloatingText]);

  // Ref mirroring latest interactive props
  const renderPropsRef = useRef({
    regions,
    hoveredRegionId,
    hintRegionId,
    flashRegionId,
    selectedSwatch,
    effectiveScale,
    pan,
    compareMode,
    splitPos,
    theme,
  });
  renderPropsRef.current = {
    regions,
    hoveredRegionId,
    hintRegionId,
    flashRegionId,
    selectedSwatch,
    effectiveScale,
    pan,
    compareMode,
    splitPos,
    theme,
  };

  // Setup drawFrameRef and schedule redraw whenever display state changes
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || width === 0 || height === 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    drawFrameRef.current = () => {
      const {
        regions: curRegions,
        hoveredRegionId: curHoverId,
        hintRegionId: curHintId,
        flashRegionId: curFlashId,
        selectedSwatch: curSelectedSwatch,
        effectiveScale: curScale,
        pan: curPan,
        compareMode: curCompare,
        splitPos: curSplit,
        theme: curTheme,
      } = renderPropsRef.current;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cssW = canvas.width / dpr;
      const cssH = canvas.height / dpr;

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cssW, cssH);

      // Center artwork with responsive fit & pan/zoom
      const cx = cssW / 2;
      const cy = cssH / 2;
      ctx.translate(cx + curPan.x, cy + curPan.y);
      ctx.scale(curScale, curScale);
      ctx.translate(-width / 2, -height / 2);

      // Lightweight gallery elevation plate (avoids costly GPU shadowBlur per frame)
      ctx.fillStyle = curTheme === 'dark' ? 'rgba(0, 0, 0, 0.36)' : 'rgba(24, 24, 27, 0.12)';
      ctx.fillRect(3, 5, width, height);
      ctx.fillStyle = '#FCFAF6';
      ctx.fillRect(0, 0, width, height);

      const activeHoverRegion = curHoverId
        ? curRegions.find(r => r.id === curHoverId)
        : undefined;

      if (curCompare === 'original' && sourceImgRef.current) {
        ctx.drawImage(sourceImgRef.current, 0, 0, width, height);
      } else {
        // 1. Render Color-Blocked Regions (Crisp Vector Path2D or Fallback Bitmap)
        if (hasAllVectorPaths) {
          for (const r of curRegions) {
            const p = vectorPathMap.get(r.id);
            if (!p) continue;
            ctx.fillStyle = r.filledColorHex || '#FCFAF6';
            ctx.fill(p, 'evenodd');
          }

          // 2. Emerging Watercolor Hover Bloom strictly clipped to vector silhouette
          if (
            activeHoverRegion &&
            !activeHoverRegion.isCorrect &&
            cursorPosRef.current
          ) {
            const hoverPath = vectorPathMap.get(activeHoverRegion.id);
            if (hoverPath) {
              const { px, py } = cursorPosRef.current;
              const cleanHex = activeHoverRegion.targetColorHex.replace('#', '');
              const rv = parseInt(cleanHex.substring(0, 2), 16) || 120;
              const gv = parseInt(cleanHex.substring(2, 4), 16) || 120;
              const bv = parseInt(cleanHex.substring(4, 6), 16) || 120;

              const darkR = Math.max(0, Math.round(rv * 0.6));
              const darkG = Math.max(0, Math.round(gv * 0.6));
              const darkB = Math.max(0, Math.round(bv * 0.6));

              const isMatch =
                curSelectedSwatch &&
                curSelectedSwatch.hex.toLowerCase() === activeHoverRegion.targetColorHex.toLowerCase();
              const intensity = isMatch ? 1.0 : 0.9;

              const bw = Math.max(1, activeHoverRegion.bbox.maxX - activeHoverRegion.bbox.minX + 1);
              const bh = Math.max(1, activeHoverRegion.bbox.maxY - activeHoverRegion.bbox.minY + 1);
              const radius = Math.min(88, Math.max(46, Math.hypot(bw, bh) * 0.44));

              const grad = ctx.createRadialGradient(px, py, 0, px, py, radius);
              grad.addColorStop(0, `rgba(${darkR}, ${darkG}, ${darkB}, ${intensity * 0.96})`);
              grad.addColorStop(0.24, `rgba(${rv}, ${gv}, ${bv}, ${intensity * 0.9})`);
              grad.addColorStop(0.55, `rgba(${rv}, ${gv}, ${bv}, ${intensity * 0.46})`);
              grad.addColorStop(0.84, `rgba(${rv}, ${gv}, ${bv}, ${intensity * 0.14})`);
              grad.addColorStop(1, `rgba(${rv}, ${gv}, ${bv}, 0)`);

              ctx.save();
              ctx.clip(hoverPath, 'evenodd');
              ctx.fillStyle = grad;
              ctx.fillRect(
                activeHoverRegion.bbox.minX - 2,
                activeHoverRegion.bbox.minY - 2,
                bw + 4,
                bh + 4
              );
              ctx.restore();
            }
          }

          // 3. Crisp Anti-Aliased Vector Region Outlines
          ctx.save();
          ctx.lineJoin = 'round';
          ctx.lineCap = 'round';
          ctx.lineWidth = Math.max(0.75, 1.05 / Math.sqrt(curScale));
          for (const r of curRegions) {
            const p = vectorPathMap.get(r.id);
            if (!p) continue;
            ctx.strokeStyle = r.isCorrect ? 'rgba(24, 24, 27, 0.25)' : 'rgba(24, 24, 27, 0.75)';
            ctx.stroke(p);
          }
          ctx.restore();
        } else {
          if (fillCanvasRef.current) ctx.drawImage(fillCanvasRef.current, 0, 0);
          if (boundaryCanvasRef.current) ctx.drawImage(boundaryCanvasRef.current, 0, 0);
        }

        // Before/After Split Comparison Overlay
        if (curCompare === 'split' && sourceImgRef.current) {
          const splitX = width * curSplit;
          ctx.save();
          ctx.beginPath();
          ctx.rect(0, 0, splitX, height);
          ctx.clip();
          ctx.drawImage(sourceImgRef.current, 0, 0, width, height);
          ctx.restore();

          ctx.save();
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 2 / curScale;
          ctx.beginPath();
          ctx.moveTo(splitX, 0);
          ctx.lineTo(splitX, height);
          ctx.stroke();
          ctx.restore();
        }

        // 4. Cursor Color Bead Indicator (when hovering unfilled region)
        if (
          curCompare === 'off' &&
          activeHoverRegion &&
          !activeHoverRegion.isCorrect &&
          cursorPosRef.current
        ) {
          const { px, py } = cursorPosRef.current;
          const isMatch =
            curSelectedSwatch &&
            curSelectedSwatch.hex.toLowerCase() === activeHoverRegion.targetColorHex.toLowerCase();

          ctx.save();
          ctx.beginPath();
          ctx.arc(px, py, 4.2, 0, Math.PI * 2);
          ctx.fillStyle = activeHoverRegion.targetColorHex;
          ctx.fill();
          ctx.lineWidth = 1.4;
          ctx.strokeStyle = '#FFFFFF';
          ctx.stroke();

          if (isMatch) {
            ctx.beginPath();
            ctx.arc(px, py, 8, 0, Math.PI * 2);
            ctx.strokeStyle = '#A98CF2';
            ctx.lineWidth = 1.5;
            ctx.stroke();
          }
          ctx.restore();
        }

        // 5. Region Number Badges (collision-culled for clean legibility)
        if (curCompare !== 'original') {
          const sortedUnfilled = [...curRegions]
            .filter(r => !r.isCorrect)
            .sort((a, b) => b.pixelCount - a.pixelCount);

          const placedBadgePositions: { x: number; y: number }[] = [];
          const minBadgeDist = Math.max(13, 18 / Math.sqrt(Math.max(0.8, curScale)));

          for (const r of sortedUnfilled) {
            if (curCompare === 'split' && r.centerX < width * curSplit) continue;

            const isHovered = r.id === curHoverId;
            const isHint = r.id === curHintId;
            const isTargeted = isHovered || isHint || r.id === curFlashId;

            let collides = false;
            for (const pb of placedBadgePositions) {
              if (Math.hypot(pb.x - r.centerX, pb.y - r.centerY) < minBadgeDist) {
                collides = true;
                break;
              }
            }
            if (collides && !isTargeted) continue;

            placedBadgePositions.push({ x: r.centerX, y: r.centerY });

            if (isHint) {
              const pulse = (Math.sin(Date.now() / 160) + 1) / 2;
              ctx.save();
              ctx.beginPath();
              ctx.arc(r.centerX, r.centerY, 13 + pulse * 5, 0, Math.PI * 2);
              ctx.strokeStyle = `rgba(226, 157, 82, ${0.9 - pulse * 0.4})`;
              ctx.lineWidth = 2;
              ctx.stroke();
              ctx.restore();
            }

            let badgeBg = '#1E1D1B';
            let badgeText = '#F4F2ED';
            let badgeBorder = '#E2DDD2';

            if (isHint) {
              badgeBg = '#A98CF2';
              badgeText = '#15171D';
              badgeBorder = '#FFFFFF';
            } else if (isHovered) {
              badgeBg = r.targetColorHex;
              badgeBorder = '#FFFFFF';
              const cleanHex = r.targetColorHex.replace('#', '');
              const rv = parseInt(cleanHex.substring(0, 2), 16) || 128;
              const gv = parseInt(cleanHex.substring(2, 4), 16) || 128;
              const bv = parseInt(cleanHex.substring(4, 6), 16) || 128;
              const yiq = (rv * 299 + gv * 587 + bv * 114) / 1000;
              badgeText = yiq >= 135 ? '#111113' : '#FFFFFF';
            }

            const badgeRadius = isTargeted ? 11 : 9.2;
            ctx.save();
            ctx.beginPath();
            ctx.arc(r.centerX, r.centerY, badgeRadius, 0, Math.PI * 2);
            ctx.fillStyle = badgeBg;
            ctx.fill();
            ctx.lineWidth = isTargeted ? 1.5 : 1.1;
            ctx.strokeStyle = badgeBorder;
            ctx.stroke();

            ctx.fillStyle = badgeText;
            ctx.font = `700 ${isTargeted ? '10.5px' : '9px'} 'Plus Jakarta Sans', system-ui, sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(`${r.targetColorIndex + 1}`, r.centerX, r.centerY + 0.5);
            ctx.restore();
          }
        }
      }

      // 6. Touch Ripples, Particles & Floating Scores
      for (let i = ripplesRef.current.length - 1; i >= 0; i--) {
        const rip = ripplesRef.current[i];
        rip.radius += 1.8;
        rip.alpha *= 0.88;
        ctx.save();
        ctx.beginPath();
        ctx.arc(rip.x, rip.y, rip.radius, 0, Math.PI * 2);
        ctx.strokeStyle = rip.color;
        ctx.lineWidth = 2;
        ctx.globalAlpha = rip.alpha;
        ctx.stroke();
        ctx.restore();
        if (rip.alpha < 0.05 || rip.radius >= rip.maxRadius) ripplesRef.current.splice(i, 1);
      }

      for (let i = particlesRef.current.length - 1; i >= 0; i--) {
        const p = particlesRef.current[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vx *= 0.94;
        p.vy *= 0.94;
        p.life++;
        p.alpha = Math.max(0, 1 - p.life / p.maxLife);
        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        if (p.life >= p.maxLife) particlesRef.current.splice(i, 1);
      }

      for (let i = floatersRef.current.length - 1; i >= 0; i--) {
        const f = floatersRef.current[i];
        f.y -= 0.55;
        f.life++;
        f.alpha = Math.max(0, 1 - f.life / 36);
        ctx.save();
        ctx.globalAlpha = f.alpha;
        ctx.fillStyle = f.color;
        ctx.font = "bold 12px 'Plus Jakarta Sans', system-ui, sans-serif";
        ctx.textAlign = 'center';
        ctx.fillText(f.text, f.x, f.y);
        ctx.restore();
        if (f.life >= 36) floatersRef.current.splice(i, 1);
      }

      ctx.restore();

      needsContinuousAnimRef.current =
        ripplesRef.current.length > 0 ||
        particlesRef.current.length > 0 ||
        floatersRef.current.length > 0 ||
        (curHintId !== null && !prefersReducedMotion());
    };

    scheduleRender();
    return () => {
      if (animFrameRef.current !== null) {
        cancelAnimationFrame(animFrameRef.current);
        animFrameRef.current = null;
      }
    };
  }, [width, height, hasAllVectorPaths, vectorPathMap, scheduleRender, prefersReducedMotion]);

  // Trigger on-demand render whenever interactive props change
  useEffect(() => {
    scheduleRender();
  }, [
    regions,
    hoveredRegionId,
    hintRegionId,
    flashRegionId,
    selectedSwatch,
    effectiveScale,
    pan,
    compareMode,
    splitPos,
    theme,
    viewportSize,
    scheduleRender,
  ]);

  // Project client coordinates cleanly into image pixel space
  const getCanvasCoords = useCallback(
    (clientX: number, clientY: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return null;
      const rect = canvas.getBoundingClientRect();

      const cssX = clientX - rect.left;
      const cssY = clientY - rect.top;
      if (cssX < 0 || cssX > rect.width || cssY < 0 || cssY > rect.height) return null;

      const cx = rect.width / 2;
      const cy = rect.height / 2;

      const imgX = (cssX - (cx + pan.x)) / effectiveScale + width / 2;
      const imgY = (cssY - (cy + pan.y)) / effectiveScale + height / 2;

      const px = Math.floor(imgX);
      const py = Math.floor(imgY);

      if (px < 0 || px >= width || py < 0 || py >= height) return null;
      return { px, py, imgX, imgY };
    },
    [width, height, effectiveScale, pan]
  );

  const resolveTargetRegion = useCallback(
    (px: number, py: number): { id: number; isBadgeHit: boolean } | null => {
      for (const r of regions) {
        if (!r.isCorrect && Math.hypot(px - r.centerX, py - r.centerY) <= 15) {
          return { id: r.id, isBadgeHit: true };
        }
      }

      const pos = py * width + px;
      const directId = regionMap[pos];
      if (directId > 0) return { id: directId, isBadgeHit: false };

      const votes = new Map<number, number>();
      for (let rad = 1; rad <= 6; rad++) {
        for (let angle = 0; angle < Math.PI * 2; angle += Math.PI / 4) {
          const nx = Math.round(px + Math.cos(angle) * rad);
          const ny = Math.round(py + Math.sin(angle) * rad);
          if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
            const nId = regionMap[ny * width + nx];
            if (nId > 0) {
              const reg = regions.find(item => item.id === nId);
              let weight = 7 - rad;
              if (reg && !reg.isCorrect) {
                weight *= 2;
                if (selectedSwatch && reg.targetColorHex === selectedSwatch.hex) weight += 12;
              }
              votes.set(nId, (votes.get(nId) || 0) + weight);
            }
          }
        }
      }

      let bestId = 0;
      let maxWeight = 0;
      for (const [id, weight] of votes.entries()) {
        if (weight > maxWeight) {
          maxWeight = weight;
          bestId = id;
        }
      }
      return bestId > 0 ? { id: bestId, isBadgeHit: false } : null;
    },
    [regions, regionMap, width, height, selectedSwatch]
  );

  // Unified Pointer Gesture Controller (Tap + Pan + Multi-touch Pinch-Zoom)
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const gestureRef = useRef<{
    primaryPointerId: number | null;
    startX: number;
    startY: number;
    startTime: number;
    hasMoved: boolean;
    isMultiTouch: boolean;
    initialDistance: number;
    initialScale: number;
  }>({
    primaryPointerId: null,
    startX: 0,
    startY: 0,
    startTime: 0,
    hasMoved: false,
    isMultiTouch: false,
    initialDistance: 0,
    initialScale: 1,
  });

  const lastActionTimestampRef = useRef<number>(0);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointersRef.current.size === 1) {
      gestureRef.current = {
        primaryPointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        startTime: Date.now(),
        hasMoved: false,
        isMultiTouch: false,
        initialDistance: 0,
        initialScale: scale,
      };
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
    } else if (activePointersRef.current.size === 2) {
      gestureRef.current.isMultiTouch = true;
      gestureRef.current.hasMoved = true;
      const points = Array.from(activePointersRef.current.values());
      gestureRef.current.initialDistance = Math.hypot(points[1].x - points[0].x, points[1].y - points[0].y);
      gestureRef.current.initialScale = scale;
    } else {
      gestureRef.current.isMultiTouch = true;
      gestureRef.current.hasMoved = true;
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!activePointersRef.current.has(e.pointerId)) {
      if (e.pointerType === 'mouse' && compareMode === 'off') {
        const coords = getCanvasCoords(e.clientX, e.clientY);
        if (coords) {
          cursorPosRef.current = { px: coords.px, py: coords.py };
          const target = resolveTargetRegion(coords.px, coords.py);
          const targetId = target ? target.id : null;
          if (targetId !== hoveredRegionId) {
            setHoveredRegionId(targetId);
            onHoverRegionChange?.(targetId);
          }
          scheduleRender();
        } else if (cursorPosRef.current !== null || hoveredRegionId !== null) {
          cursorPosRef.current = null;
          if (hoveredRegionId !== null) {
            setHoveredRegionId(null);
            onHoverRegionChange?.(null);
          }
          scheduleRender();
        }
      }
      return;
    }

    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (gestureRef.current.isMultiTouch && activePointersRef.current.size >= 2) {
      const points = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(points[1].x - points[0].x, points[1].y - points[0].y);
      if (gestureRef.current.initialDistance > 0) {
        const factor = dist / gestureRef.current.initialDistance;
        setScale(Math.max(0.65, Math.min(3.5, gestureRef.current.initialScale * factor)));
      }
    } else if (activePointersRef.current.size === 1 && e.pointerId === gestureRef.current.primaryPointerId) {
      const dx = e.clientX - gestureRef.current.startX;
      const dy = e.clientY - gestureRef.current.startY;
      if (Math.hypot(dx, dy) > 8) {
        gestureRef.current.hasMoved = true;
        setPan(p => ({ x: p.x + dx * 0.85, y: p.y + dy * 0.85 }));
        gestureRef.current.startX = e.clientX;
        gestureRef.current.startY = e.clientY;
      }
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore
    }

    const wasPrimary = e.pointerId === gestureRef.current.primaryPointerId;
    const wasSingleTouch = !gestureRef.current.isMultiTouch && activePointersRef.current.size === 1;
    const didNotMove = !gestureRef.current.hasMoved;
    const duration = Date.now() - gestureRef.current.startTime;

    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size === 0) gestureRef.current.primaryPointerId = null;

    if (wasPrimary && wasSingleTouch && didNotMove && duration < 600 && compareMode === 'off') {
      const now = Date.now();
      if (now - lastActionTimestampRef.current >= 220) {
        lastActionTimestampRef.current = now;
        const coords = getCanvasCoords(gestureRef.current.startX, gestureRef.current.startY);
        if (coords) {
          const target = resolveTargetRegion(coords.px, coords.py);
          if (target && target.id > 0) {
            spawnRipple(coords.px, coords.py, '#E29D52');
            setFlashRegionId(target.id);
            setTimeout(() => setFlashRegionId(null), 220);
            onRegionClick(target.id, { isBadgeHit: target.isBadgeHit });
          }
        }
      }
    }
  };

  const handlePointerCancel = (e: React.PointerEvent<HTMLCanvasElement>) => {
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size === 0) {
      gestureRef.current.primaryPointerId = null;
      gestureRef.current.isMultiTouch = false;
      gestureRef.current.hasMoved = false;
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const zoomFactor = e.deltaY < 0 ? 1.12 : 0.89;
    setScale(s => Math.max(0.65, Math.min(3.5, s * zoomFactor)));
  };

  const handleResetView = () => {
    sounds.playClick();
    setScale(1);
    setPan({ x: 0, y: 0 });
  };

  // High-DPI ResizeObserver
  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const ro = new ResizeObserver(entries => {
      for (const entry of entries) {
        const { width: cWidth, height: cHeight } = entry.contentRect;
        if (cWidth > 0 && cHeight > 0) {
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          canvas.width = Math.round(cWidth * dpr);
          canvas.height = Math.round(cHeight * dpr);
          setViewportSize({ w: cWidth, h: cHeight });
          scheduleRender();
        }
      }
    });

    ro.observe(container);
    return () => ro.disconnect();
  }, [scheduleRender]);

  return (
    <div
      ref={containerRef}
      data-testid="puzzle-canvas-container"
      className="relative w-full h-full min-h-[260px] bg-[#EFECE6] dark:bg-[#15171D] overflow-hidden flex items-center justify-center select-none transition-colors"
    >
      <canvas
        ref={canvasRef}
        data-testid="puzzle-canvas"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        onWheel={handleWheel}
        onPointerLeave={() => {
          cursorPosRef.current = null;
          setHoveredRegionId(null);
          onHoverRegionChange?.(null);
          scheduleRender();
        }}
        onClick={e => {
          e.preventDefault();
          e.stopPropagation();
        }}
        onContextMenu={e => e.preventDefault()}
        className="w-full h-full cursor-crosshair touch-none block"
      />

      {/* Active Swatch HUD Indicator */}
      {selectedSwatch && (
        <div className="hidden sm:flex absolute top-3 left-3 z-20 pointer-events-none items-center gap-2 py-1.5 px-3 bg-white/95 dark:bg-[#232630]/95 border border-[#E3DFD7] dark:border-[#323644] rounded-xl text-xs shadow-sm">
          <div
            className="w-3.5 h-3.5 rounded-md border border-black/15 dark:border-white/20"
            style={{ backgroundColor: selectedSwatch.hex }}
          />
          <span className="text-[#77717C] dark:text-[#ACADBB]">
            Active: <strong className="text-[#24212B] dark:text-[#F8F8FA] font-semibold">{selectedSwatch.name}</strong>
          </span>
        </div>
      )}

      {/* Before / After Comparison Slider Bar */}
      {sourceImageUrl && compareMode === 'split' && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-3 px-3.5 py-2 rounded-xl bg-white/95 dark:bg-[#232630]/95 border border-[#E3DFD7] dark:border-[#323644] shadow-md text-xs">
          <span className="font-medium text-[#77717C] dark:text-[#ACADBB] whitespace-nowrap">Original</span>
          <input
            type="range"
            min={0.05}
            max={0.95}
            step={0.01}
            value={splitPos}
            onChange={e => setSplitPos(parseFloat(e.target.value))}
            aria-label="Before and after split slider"
            className="w-28 sm:w-40 accent-[#7852C5] dark:accent-[#A98CF2] cursor-pointer"
          />
          <span className="font-medium text-[#7852C5] dark:text-[#A98CF2] whitespace-nowrap">Artwork</span>
        </div>
      )}

      {/* Floating Viewport Controls (Touch-Friendly >= 40px) */}
      <div className="absolute bottom-3 right-3 z-20 flex items-center gap-1 bg-white/95 dark:bg-[#232630]/95 border border-[#E3DFD7] dark:border-[#323644] p-1 rounded-xl shadow-md">
        {sourceImageUrl && (
          <>
            <button
              type="button"
              onClick={() => {
                sounds.playClick();
                setCompareMode(m => (m === 'off' ? 'split' : m === 'split' ? 'original' : 'off'));
              }}
              className={`min-h-[40px] min-w-[40px] px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                compareMode !== 'off'
                  ? 'bg-[#7852C5] dark:bg-[#A98CF2] text-white dark:text-[#15171D]'
                  : 'text-[#77717C] dark:text-[#ACADBB] hover:text-[#24212B] dark:hover:text-[#F8F8FA] hover:bg-[#EFECE6] dark:hover:bg-[#1B1E27]'
              }`}
              aria-label="Compare Original Image"
              title="Compare Original vs. Color Block Artwork"
            >
              {compareMode === 'split' ? (
                <SplitSquareHorizontal className="w-4 h-4" />
              ) : (
                <Eye className="w-4 h-4" />
              )}
              <span className="hidden md:inline">
                {compareMode === 'off' ? 'Compare' : compareMode === 'split' ? 'Split' : 'Original'}
              </span>
            </button>
            <div className="w-[1px] h-5 bg-[#E3DFD7] dark:bg-[#323644] mx-0.5" />
          </>
        )}

        <button
          type="button"
          onClick={() => {
            sounds.playClick();
            setScale(s => Math.min(3.5, s * 1.18));
          }}
          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#77717C] dark:text-[#ACADBB] hover:text-[#24212B] dark:hover:text-[#F8F8FA] hover:bg-[#EFECE6] dark:hover:bg-[#1B1E27] cursor-pointer transition-colors"
          aria-label="Zoom In"
          title="Zoom In"
        >
          <ZoomIn className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => {
            sounds.playClick();
            setScale(s => Math.max(0.65, s * 0.85));
          }}
          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#77717C] dark:text-[#ACADBB] hover:text-[#24212B] dark:hover:text-[#F8F8FA] hover:bg-[#EFECE6] dark:hover:bg-[#1B1E27] cursor-pointer transition-colors"
          aria-label="Zoom Out"
          title="Zoom Out"
        >
          <ZoomOut className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={handleResetView}
          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#77717C] dark:text-[#ACADBB] hover:text-[#24212B] dark:hover:text-[#F8F8FA] hover:bg-[#EFECE6] dark:hover:bg-[#1B1E27] cursor-pointer transition-colors"
          aria-label="Reset View"
          title="Fit Artwork to View"
        >
          <Maximize2 className="w-4 h-4" />
        </button>

        {onOpenExport && (
          <>
            <div className="w-[1px] h-5 bg-[#E3DFD7] dark:bg-[#323644] mx-0.5" />
            <button
              type="button"
              onClick={() => {
                sounds.playClick();
                onOpenExport();
              }}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#7852C5] dark:text-[#A98CF2] hover:bg-[#EFECE6] dark:hover:bg-[#1B1E27] cursor-pointer transition-colors"
              aria-label="Export Artwork"
              title="Export High-Resolution Artwork"
            >
              <Download className="w-4 h-4" />
            </button>
          </>
        )}
      </div>
    </div>
  );
};
