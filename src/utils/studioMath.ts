import {
  AspectRatio,
  EndpointMap,
  FilterAdjustments,
  FilterPreset,
  PROVIDERS,
  ProviderId,
  TeamPresetId,
  TeamStep,
  TextOverlayItem,
  TextPresetStyle,
  VideoClipItem,
  VideoDocument,
} from '../types';

export const FILTER_PRESETS: Array<{
  id: FilterPreset;
  label: string;
  cssFilter: string;
  swatchGradient: string;
}> = [
  {
    id: 'normal',
    label: 'Normal',
    cssFilter: '',
    swatchGradient: 'linear-gradient(135deg, #3b82f6 0%, #8b5cf6 50%, #ec4899 100%)',
  },
  {
    id: 'cinema',
    label: 'Cinema',
    cssFilter: 'contrast(1.18) saturate(0.84) sepia(0.14)',
    swatchGradient: 'linear-gradient(135deg, #0f766e 0%, #1e293b 50%, #d97706 100%)',
  },
  {
    id: 'warm',
    label: 'Warm',
    cssFilter: 'sepia(0.28) saturate(1.22) brightness(1.04)',
    swatchGradient: 'linear-gradient(135deg, #ea580c 0%, #f59e0b 60%, #fde68a 100%)',
  },
  {
    id: 'cool',
    label: 'Cool',
    cssFilter: 'hue-rotate(14deg) saturate(0.95) contrast(1.06)',
    swatchGradient: 'linear-gradient(135deg, #0284c7 0%, #38bdf8 55%, #818cf8 100%)',
  },
  {
    id: 'contrast',
    label: 'High Contrast',
    cssFilter: 'contrast(1.42) saturate(1.15)',
    swatchGradient: 'linear-gradient(135deg, #09090b 0%, #2563eb 55%, #f4f4f5 100%)',
  },
  {
    id: 'bw',
    label: 'B&W',
    cssFilter: 'grayscale(1) contrast(1.2)',
    swatchGradient: 'linear-gradient(135deg, #18181b 0%, #71717a 55%, #f4f4f5 100%)',
  },
];

export const TEXT_PRESETS: Array<{
  style: TextPresetStyle;
  label: string;
  defaultText: string;
  color: string;
  fontSize: number;
  yPercent: number;
  previewClass: string;
}> = [
  {
    style: 'viral_hook',
    label: 'Bold Viral Hook',
    defaultText: 'WAIT FOR THE END',
    color: '#FFFFFF',
    fontSize: 44,
    yPercent: 26,
    previewClass: 'font-extrabold tracking-tight uppercase text-white drop-shadow-[0_2px_8px_rgba(37,99,235,0.85)]',
  },
  {
    style: 'subtitle',
    label: 'Clean Subtitle',
    defaultText: 'Add clear captions right here',
    color: '#F4F4F5',
    fontSize: 28,
    yPercent: 80,
    previewClass: 'font-semibold text-zinc-100 bg-black/75 px-2.5 py-0.5 rounded',
  },
  {
    style: 'neon_title',
    label: 'Neon Title',
    defaultText: 'STUDIO MODE',
    color: '#93C5FD',
    fontSize: 40,
    yPercent: 50,
    previewClass: 'font-bold tracking-wider uppercase text-blue-300 drop-shadow-[0_0_12px_rgba(59,130,246,0.95)]',
  },
];

export function createEmptyVideoDocument(): VideoDocument {
  return {
    title: 'Untitled Video',
    aspectRatio: '9:16',
    clips: [],
    overlays: [],
    audio: null,
    filters: {
      preset: 'normal',
      brightness: 100,
      contrast: 100,
      saturation: 100,
    },
  };
}

export function getCanvasDimensions(aspectRatio: AspectRatio): { width: number; height: number } {
  if (aspectRatio === '16:9') return { width: 1280, height: 720 };
  if (aspectRatio === '1:1') return { width: 900, height: 900 };
  return { width: 720, height: 1280 };
}

export function getClipEffectiveDuration(clip: VideoClipItem): number {
  const span = Math.max(0.2, clip.trimEndSec - clip.trimStartSec);
  const speed = Math.max(0.5, Math.min(2, clip.speed || 1));
  return Number((span / speed).toFixed(2));
}

export function getTotalTimelineDuration(clips: VideoClipItem[]): number {
  return Number(
    clips.reduce((sum, clip) => sum + getClipEffectiveDuration(clip), 0).toFixed(2),
  );
}

export function findActiveClipAt(
  clips: VideoClipItem[],
  timeSec: number,
): { clip: VideoClipItem; index: number; localMediaSec: number; startOnTimeline: number } | null {
  let cursor = 0;
  for (let i = 0; i < clips.length; i++) {
    const clip = clips[i];
    const eff = getClipEffectiveDuration(clip);
    if (timeSec >= cursor && (timeSec < cursor + eff || i === clips.length - 1)) {
      const elapsed = Math.max(0, Math.min(eff, timeSec - cursor));
      const localMediaSec = Math.min(
        clip.trimEndSec,
        clip.trimStartSec + elapsed * Math.max(0.5, clip.speed),
      );
      return { clip, index: i, localMediaSec, startOnTimeline: cursor };
    }
    cursor += eff;
  }
  return null;
}

export function getActiveOverlaysAt(
  overlays: TextOverlayItem[],
  timeSec: number,
): TextOverlayItem[] {
  return overlays.filter((o) => timeSec >= o.startSec && timeSec <= o.endSec);
}

export function splitClipAtPlayhead(
  clips: VideoClipItem[],
  playheadSec: number,
): { clips: VideoClipItem[]; createdId: string | null } {
  const hit = findActiveClipAt(clips, playheadSec);
  if (!hit) return { clips, createdId: null };
  const { clip, index, localMediaSec } = hit;
  if (localMediaSec <= clip.trimStartSec + 0.2 || localMediaSec >= clip.trimEndSec - 0.2) {
    return { clips, createdId: null };
  }
  const secondId = `clip-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const left: VideoClipItem = {
    ...clip,
    trimEndSec: Number(localMediaSec.toFixed(2)),
  };
  const right: VideoClipItem = {
    ...clip,
    id: secondId,
    name: `${clip.name} (2)`,
    trimStartSec: Number(localMediaSec.toFixed(2)),
  };
  const next = [...clips];
  next.splice(index, 1, left, right);
  return { clips: next, createdId: secondId };
}

export function buildCanvasFilterString(filters: FilterAdjustments): string {
  const presetObj = FILTER_PRESETS.find((f) => f.id === filters.preset);
  const parts: string[] = [];
  if (presetObj?.cssFilter) parts.push(presetObj.cssFilter);
  if (filters.brightness !== 100) parts.push(`brightness(${filters.brightness / 100})`);
  if (filters.contrast !== 100) parts.push(`contrast(${filters.contrast / 100})`);
  if (filters.saturation !== 100) parts.push(`saturate(${filters.saturation / 100})`);
  return parts.length > 0 ? parts.join(' ') : 'none';
}

export function formatTimecode(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const tenths = Math.floor((safe % 1) * 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

export function isProviderReady(
  providerId: ProviderId,
  endpoints: EndpointMap,
  geminiServerConfigured: boolean,
): boolean {
  if (providerId === 'gemini') return geminiServerConfigured;
  const ep = endpoints[providerId];
  return Boolean(ep?.baseUrl?.trim() && ep?.apiKey?.trim() && ep?.model?.trim());
}

export function pickNextReadyProvider(
  currentId: ProviderId,
  endpoints: EndpointMap,
  geminiServerConfigured: boolean,
  excludeIds: ProviderId[] = [],
): ProviderId | null {
  const ids = PROVIDERS.map((p) => p.id);
  const idx = ids.indexOf(currentId);
  const rotated = idx === -1 ? ids : [...ids.slice(idx + 1), ...ids.slice(0, idx)];
  const blocked = new Set([currentId, ...excludeIds]);
  for (const id of rotated) {
    if (blocked.has(id)) continue;
    if (isProviderReady(id, endpoints, geminiServerConfigured)) return id;
  }
  return null;
}

export function createTeamPresetSteps(preset: TeamPresetId): TeamStep[] {
  if (preset === 'code') {
    return [
      {
        id: 'step-1',
        title: 'Step 1',
        role: 'Architect',
        providerId: 'gemini',
        instruction: 'Outline the clean structure, data flow, and edge cases.',
        status: 'idle',
        output: '',
      },
      {
        id: 'step-2',
        title: 'Step 2',
        role: 'Builder',
        providerId: 'gemini',
        instruction: 'Write clean, runnable code following the plan above.',
        status: 'idle',
        output: '',
      },
      {
        id: 'step-3',
        title: 'Step 3',
        role: 'Fixer',
        providerId: 'gemini',
        instruction: 'Spot bugs or edge cases and present the final polished version.',
        status: 'idle',
        output: '',
      },
    ];
  }
  if (preset === 'custom') {
    return [
      {
        id: 'step-1',
        title: 'Step 1',
        role: 'Plan',
        providerId: 'gemini',
        instruction: 'Analyze the goal and create a concise action plan.',
        status: 'idle',
        output: '',
      },
      {
        id: 'step-2',
        title: 'Step 2',
        role: 'Draft',
        providerId: 'gemini',
        instruction: 'Produce a complete first draft from the plan.',
        status: 'idle',
        output: '',
      },
      {
        id: 'step-3',
        title: 'Step 3',
        role: 'Polish',
        providerId: 'gemini',
        instruction: 'Refine tone, clarity, and structure into a final deliverable.',
        status: 'idle',
        output: '',
      },
    ];
  }
  // Default: Video Script Team
  return [
    {
      id: 'step-1',
      title: 'Step 1',
      role: 'Hook & Plan',
      providerId: 'gemini',
      instruction: 'Create a scroll-stopping hook and crisp beat-by-beat outline.',
      status: 'idle',
      output: '',
    },
    {
      id: 'step-2',
      title: 'Step 2',
      role: 'Write Script',
      providerId: 'gemini',
      instruction: 'Draft punchy spoken lines and short on-screen caption beats.',
      status: 'idle',
      output: '',
    },
    {
      id: 'step-3',
      title: 'Step 3',
      role: 'Polish Captions',
      providerId: 'gemini',
      instruction: 'Return 3–5 tight on-screen caption lines ready to drop straight onto a video timeline (one per line, max 8 words each).',
      status: 'idle',
      output: '',
    },
  ];
}

export function extractCaptionLines(text: string, maxLines: number = 6): string[] {
  return text
    .split('\n')
    .map((line) =>
      line
        .replace(/^[\d.)\-*•#>\s]+/, '')
        .replace(/^["'`]+|["'`]+$/g, '')
        .trim(),
    )
    .filter((line) => line.length >= 3 && line.length <= 72)
    .slice(0, maxLines);
}

export function createOverlaysFromLines(
  lines: string[],
  totalDurationSec: number,
): TextOverlayItem[] {
  const usable = lines.filter((l) => l.trim().length > 0);
  if (usable.length === 0) return [];
  const total = Math.max(4, totalDurationSec);
  const slot = total / usable.length;
  return usable.map((line, i) => ({
    id: `txt-${Date.now()}-${i}`,
    text: line.trim(),
    style: i === 0 ? 'viral_hook' : 'subtitle',
    color: i === 0 ? '#FFFFFF' : '#F4F4F5',
    fontSize: i === 0 ? 40 : 28,
    xPercent: 50,
    yPercent: i === 0 ? 28 : 80,
    startSec: Number((i * slot).toFixed(2)),
    endSec: Number(((i + 1) * slot).toFixed(2)),
    opacity: 1,
  }));
}

export interface ParsedSegment {
  type: 'text' | 'code';
  content: string;
  language?: string;
}

export function parseMarkdownSegments(text: string): ParsedSegment[] {
  if (!text.includes('```')) return [{ type: 'text', content: text }];
  const out: ParsedSegment[] = [];
  const regex = /```([a-zA-Z0-9_+-]*)\n?([\s\S]*?)```/g;
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    if (match.index > last) {
      const before = text.slice(last, match.index);
      if (before.trim()) out.push({ type: 'text', content: before });
    }
    out.push({
      type: 'code',
      language: (match[1] || 'text').toLowerCase(),
      content: match[2].replace(/\n$/, ''),
    });
    last = regex.lastIndex;
  }
  if (last < text.length) {
    const after = text.slice(last);
    if (after.trim()) out.push({ type: 'text', content: after });
  }
  return out.length > 0 ? out : [{ type: 'text', content: text }];
}
