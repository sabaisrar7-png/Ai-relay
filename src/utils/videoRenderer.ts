import { TextOverlayItem, VideoClipItem, VideoDocument } from '../types';
import {
  buildCanvasFilterString,
  findActiveClipAt,
  getActiveOverlaysAt,
} from './studioMath';

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawCoverSource(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  sourceWidth: number,
  sourceHeight: number,
  canvasWidth: number,
  canvasHeight: number,
): void {
  if (!sourceWidth || !sourceHeight) return;
  const srcAspect = sourceWidth / sourceHeight;
  const dstAspect = canvasWidth / canvasHeight;
  let drawW = canvasWidth;
  let drawH = canvasHeight;
  let offsetX = 0;
  let offsetY = 0;
  if (srcAspect > dstAspect) {
    drawH = canvasHeight;
    drawW = canvasHeight * srcAspect;
    offsetX = -(drawW - canvasWidth) / 2;
  } else {
    drawW = canvasWidth;
    drawH = canvasWidth / srcAspect;
    offsetY = -(drawH - canvasHeight) / 2;
  }
  ctx.drawImage(source, offsetX, offsetY, drawW, drawH);
}

/**
 * Generates crisp animated motion graphics for the built-in sample clip so users can
 * test scrubbing, splitting, filters, text overlays, and real MediaRecorder video export
 * without needing to upload files first.
 */
function drawSampleClipFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  clip: VideoClipItem,
  localSec: number,
): void {
  const t = localSec;
  const theme = clip.sampleTheme || 'showcase';

  // Rich animated gradient backdrop
  const bg = ctx.createLinearGradient(0, 0, width, height);
  if (theme === 'neon') {
    bg.addColorStop(0, '#09090b');
    bg.addColorStop(0.5, '#1e1b4b');
    bg.addColorStop(1, '#1d4ed8');
  } else if (theme === 'sunset') {
    bg.addColorStop(0, '#0f172a');
    bg.addColorStop(0.45, '#1e3a8a');
    bg.addColorStop(1, '#0284c7');
  } else {
    bg.addColorStop(0, '#09090b');
    bg.addColorStop(0.55, '#0f172a');
    bg.addColorStop(1, '#1e3a8a');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Subtle moving ambient light orbs
  const orb1X = width * (0.5 + 0.28 * Math.sin(t * 0.9));
  const orb1Y = height * (0.35 + 0.16 * Math.cos(t * 0.7));
  const rad1 = ctx.createRadialGradient(orb1X, orb1Y, 10, orb1X, orb1Y, Math.max(width, height) * 0.55);
  rad1.addColorStop(0, theme === 'neon' ? 'rgba(59,130,246,0.55)' : 'rgba(37,99,235,0.5)');
  rad1.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = rad1;
  ctx.fillRect(0, 0, width, height);

  const orb2X = width * (0.5 - 0.3 * Math.cos(t * 0.65));
  const orb2Y = height * (0.68 + 0.12 * Math.sin(t * 0.8));
  const rad2 = ctx.createRadialGradient(orb2X, orb2Y, 10, orb2X, orb2Y, Math.max(width, height) * 0.45);
  rad2.addColorStop(0, theme === 'sunset' ? 'rgba(14,165,233,0.42)' : 'rgba(56,189,248,0.34)');
  rad2.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = rad2;
  ctx.fillRect(0, 0, width, height);

  // Subtle geometric horizon grid lines for studio motion feel
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 1.5;
  const spacing = Math.max(44, Math.round(Math.min(width, height) / 11));
  const drift = (t * 28) % spacing;
  for (let x = -spacing; x < width + spacing; x += spacing) {
    ctx.beginPath();
    ctx.moveTo(x + drift, 0);
    ctx.lineTo(x + drift, height);
    ctx.stroke();
  }
  for (let y = -spacing; y < height + spacing; y += spacing) {
    ctx.beginPath();
    ctx.moveTo(0, y + drift);
    ctx.lineTo(width, y + drift);
    ctx.stroke();
  }
  ctx.restore();

  // Animated centerpiece bars representing rhythmic studio motion
  const barCount = 9;
  const barAreaW = Math.min(width * 0.62, 420);
  const gap = Math.round(barAreaW * 0.045);
  const barW = (barAreaW - gap * (barCount - 1)) / barCount;
  const baseY = height * 0.56;
  const startX = (width - barAreaW) / 2;

  ctx.save();
  for (let i = 0; i < barCount; i++) {
    const wave = 0.25 + 0.75 * Math.abs(Math.sin(t * 2.6 + i * 0.55));
    const h = Math.max(18, wave * Math.min(width, height) * 0.22);
    const x = startX + i * (barW + gap);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(59,130,246,0.9)' : 'rgba(244,244,245,0.86)';
    drawRoundedRect(ctx, x, baseY - h / 2, barW, h, barW / 2);
    ctx.fill();
  }
  ctx.restore();

  // Subtle corner frame caption (non-intrusive so center text overlays never collide)
  ctx.save();
  ctx.font = `600 ${Math.round(Math.min(width, height) * 0.028)}px "Plus Jakarta Sans", sans-serif`;
  ctx.fillStyle = 'rgba(255,255,255,0.48)';
  ctx.textAlign = 'left';
  ctx.fillText(clip.name.toUpperCase(), width * 0.06, height * 0.075);
  ctx.restore();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];
  const lines: string[] = [];
  let line = words[0];
  for (let i = 1; i < words.length; i++) {
    const test = `${line} ${words[i]}`;
    if (ctx.measureText(test).width > maxWidth) {
      lines.push(line);
      line = words[i];
    } else {
      line = test;
    }
  }
  lines.push(line);
  return lines;
}

function drawTextOverlay(
  ctx: CanvasRenderingContext2D,
  overlay: TextOverlayItem,
  width: number,
  height: number,
  isSelected: boolean,
): void {
  const scaleFactor = Math.min(width, height) / 720;
  const fontSize = Math.max(18, Math.round(overlay.fontSize * scaleFactor));
  const x = (overlay.xPercent / 100) * width;
  const y = (overlay.yPercent / 100) * height;
  const maxWidth = width * 0.86;

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, overlay.opacity ?? 1));
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const weight =
    overlay.style === 'viral_hook' ? '800' : overlay.style === 'neon_title' ? '700' : '600';
  ctx.font = `${weight} ${fontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;

  const displayText =
    overlay.style === 'viral_hook' || overlay.style === 'neon_title'
      ? overlay.text.toUpperCase()
      : overlay.text;
  const lines = wrapTextLines(ctx, displayText, maxWidth);
  const lineH = fontSize * 1.24;
  const totalH = lines.length * lineH;
  const widest = Math.max(...lines.map((l) => ctx.measureText(l).width), 40);

  if (overlay.style === 'subtitle') {
    const padX = fontSize * 0.55;
    const padY = fontSize * 0.34;
    ctx.fillStyle = 'rgba(0,0,0,0.72)';
    drawRoundedRect(
      ctx,
      x - widest / 2 - padX,
      y - totalH / 2 - padY,
      widest + padX * 2,
      totalH + padY * 2,
      fontSize * 0.28,
    );
    ctx.fill();
  }

  lines.forEach((line, idx) => {
    const ly = y - totalH / 2 + idx * lineH + lineH / 2;
    if (overlay.style === 'viral_hook') {
      ctx.lineWidth = Math.max(5, Math.round(fontSize * 0.16));
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#09090B';
      ctx.strokeText(line, x, ly);
      ctx.shadowColor = 'rgba(37,99,235,0.75)';
      ctx.shadowBlur = 18;
      ctx.fillStyle = overlay.color || '#FFFFFF';
      ctx.fillText(line, x, ly);
    } else if (overlay.style === 'neon_title') {
      ctx.shadowColor = 'rgba(59,130,246,0.95)';
      ctx.shadowBlur = 24;
      ctx.fillStyle = overlay.color || '#93C5FD';
      ctx.fillText(line, x, ly);
      ctx.shadowBlur = 10;
      ctx.fillText(line, x, ly);
    } else {
      ctx.fillStyle = overlay.color || '#F4F4F5';
      ctx.fillText(line, x, ly);
    }
  });

  if (isSelected) {
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#3B82F6';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    const boxPad = 14 * scaleFactor;
    drawRoundedRect(
      ctx,
      x - widest / 2 - boxPad,
      y - totalH / 2 - boxPad,
      widest + boxPad * 2,
      totalH + boxPad * 2,
      10,
    );
    ctx.stroke();
  }

  ctx.restore();
}

export interface RenderMediaCache {
  videos: Map<string, HTMLVideoElement>;
  images: Map<string, HTMLImageElement>;
}

export function renderFrameToCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  doc: VideoDocument,
  playheadSec: number,
  cache: RenderMediaCache,
  selectedTextId: string | null = null,
): void {
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = '#09090B';
  ctx.fillRect(0, 0, width, height);

  const hit = findActiveClipAt(doc.clips, playheadSec);
  if (!hit) {
    // Empty canvas subtle frame
    return;
  }

  const { clip, localMediaSec } = hit;
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, clip.opacity ?? 1));
  ctx.filter = buildCanvasFilterString(doc.filters);

  // Transform around center (scale & rotation)
  ctx.translate(width / 2, height / 2);
  if (clip.rotation) {
    ctx.rotate((clip.rotation * Math.PI) / 180);
  }
  const scale = Math.max(0.5, Math.min(2.5, clip.scale || 1));
  ctx.scale(scale, scale);
  ctx.translate(-width / 2, -height / 2);

  if (clip.kind === 'sample') {
    drawSampleClipFrame(ctx, width, height, clip, localMediaSec);
  } else if (clip.kind === 'image' && clip.sourceUrl) {
    const img = cache.images.get(clip.sourceUrl);
    if (img && img.complete && img.naturalWidth > 0) {
      drawCoverSource(ctx, img, img.naturalWidth, img.naturalHeight, width, height);
    }
  } else if (clip.kind === 'video' && clip.sourceUrl) {
    const vid = cache.videos.get(clip.sourceUrl);
    if (vid && vid.readyState >= 2 && vid.videoWidth > 0) {
      drawCoverSource(ctx, vid, vid.videoWidth, vid.videoHeight, width, height);
    } else {
      ctx.fillStyle = '#18181B';
      ctx.fillRect(0, 0, width, height);
    }
  }

  ctx.restore();

  // Render active timed text overlays on top without video color filter
  const activeOverlays = getActiveOverlaysAt(doc.overlays, playheadSec);
  for (const overlay of activeOverlays) {
    drawTextOverlay(ctx, overlay, width, height, overlay.id === selectedTextId);
  }
}
