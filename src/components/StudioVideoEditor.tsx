import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Copy,
  Download,
  Film,
  Loader2,
  Music,
  Pause,
  Play,
  Plus,
  Redo2,
  Scissors,
  SkipBack,
  SkipForward,
  Sliders,
  Sparkles,
  Trash2,
  Type,
  Undo2,
  Upload,
  X,
} from 'lucide-react';
import {
  AspectRatio,
  SampleClipTheme,
  SelectedTimelineItem,
  TextOverlayItem,
  TextPresetStyle,
  VideoClipItem,
  VideoDocument,
} from '../types';
import {
  FILTER_PRESETS,
  TEXT_PRESETS,
  createOverlaysFromLines,
  extractCaptionLines,
  findActiveClipAt,
  formatTimecode,
  getCanvasDimensions,
  getClipEffectiveDuration,
  getTotalTimelineDuration,
  splitClipAtPlayhead,
} from '../utils/studioMath';
import { RenderMediaCache, renderFrameToCanvas } from '../utils/videoRenderer';
import { streamProviderReply } from '../utils/aiClient';

type LeftPanelTab = 'media' | 'text' | 'filters' | 'audio' | 'ai';

interface StudioVideoEditorProps {
  doc: VideoDocument;
  onChangeDoc: (next: VideoDocument | ((prev: VideoDocument) => VideoDocument)) => void;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  geminiReady: boolean;
}

const ASPECT_OPTIONS: Array<{ id: AspectRatio; label: string }> = [
  { id: '9:16', label: '9:16 Vertical' },
  { id: '16:9', label: '16:9 Wide' },
  { id: '1:1', label: '1:1 Square' },
];

const SAMPLE_COLORS = ['#2563EB', '#0284C7', '#4F46E5', '#0D9488'];
const SAMPLE_THEMES: SampleClipTheme[] = ['showcase', 'neon', 'sunset'];

function pickSupportedRecorderMime(): { mimeType: string; extension: string } {
  const candidates = [
    { mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', extension: 'mp4' },
    { mimeType: 'video/webm;codecs=vp9,opus', extension: 'webm' },
    { mimeType: 'video/webm;codecs=vp8,opus', extension: 'webm' },
    { mimeType: 'video/webm', extension: 'webm' },
  ];
  if (typeof MediaRecorder === 'undefined') {
    return { mimeType: '', extension: 'webm' };
  }
  for (const c of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(c.mimeType)) return c;
    } catch {
      // ignore
    }
  }
  return { mimeType: '', extension: 'webm' };
}

export function StudioVideoEditor({
  doc,
  onChangeDoc,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
  geminiReady,
}: StudioVideoEditorProps) {
  const [leftTab, setLeftTab] = useState<LeftPanelTab>('media');
  const [mobilePanel, setMobilePanel] = useState<'none' | 'tools' | 'inspect'>('none');
  const [playhead, setPlayhead] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [zoomPxPerSec, setZoomPxPerSec] = useState(72);
  const [selected, setSelected] = useState<SelectedTimelineItem>(null);
  const [exportState, setExportState] = useState<{
    active: boolean;
    progress: number;
    error?: string;
    doneName?: string;
  }>({ active: false, progress: 0 });

  // AI Helper state
  const [aiTopic, setAiTopic] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState('');
  const [aiMode, setAiMode] = useState<'hook' | 'captions' | 'cuts'>('captions');
  const [aiError, setAiError] = useState<string | null>(null);

  // Canvas & media element caches
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cacheRef = useRef<RenderMediaCache>({
    videos: new Map(),
    images: new Map(),
  });
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const mediaInputRef = useRef<HTMLInputElement>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);
  const timelineTrackRef = useRef<HTMLDivElement>(null);
  const draggingPlayheadRef = useRef(false);
  const draggingTextRef = useRef<{ id: string; startX: number; startY: number; origX: number; origY: number } | null>(null);
  const trimDragRef = useRef<{
    clipId: string;
    edge: 'left' | 'right';
    startX: number;
    origStart: number;
    origEnd: number;
    duration: number;
    speed: number;
  } | null>(null);

  const dims = useMemo(() => getCanvasDimensions(doc.aspectRatio), [doc.aspectRatio]);
  const totalDuration = useMemo(() => getTotalTimelineDuration(doc.clips), [doc.clips]);
  const activeClipInfo = useMemo(() => findActiveClipAt(doc.clips, playhead), [doc.clips, playhead]);

  const selectedClip = useMemo(() => {
    if (selected?.kind !== 'clip') return null;
    return doc.clips.find((c) => c.id === selected.id) ?? null;
  }, [doc.clips, selected]);

  const selectedText = useMemo(() => {
    if (selected?.kind !== 'text') return null;
    return doc.overlays.find((o) => o.id === selected.id) ?? null;
  }, [doc.overlays, selected]);

  // Keep media elements cached for all imported clips
  useEffect(() => {
    const cache = cacheRef.current;
    for (const clip of doc.clips) {
      if (!clip.sourceUrl) continue;
      if (clip.kind === 'image' && !cache.images.has(clip.sourceUrl)) {
        const img = new Image();
        img.src = clip.sourceUrl;
        img.onload = () => {
          const ctx = canvasRef.current?.getContext('2d');
          if (ctx) {
            renderFrameToCanvas(
              ctx,
              dims.width,
              dims.height,
              doc,
              playhead,
              cache,
              selected?.kind === 'text' ? selected.id : null,
            );
          }
        };
        cache.images.set(clip.sourceUrl, img);
      } else if (clip.kind === 'video' && !cache.videos.has(clip.sourceUrl)) {
        const vid = document.createElement('video');
        vid.src = clip.sourceUrl;
        vid.crossOrigin = 'anonymous';
        vid.playsInline = true;
        vid.preload = 'auto';
        vid.muted = false;
        cache.videos.set(clip.sourceUrl, vid);
      }
    }
  }, [doc, dims.width, dims.height, playhead, selected]);

  // Keep audio element synced to doc.audio
  useEffect(() => {
    if (!doc.audio?.sourceUrl) {
      if (audioElRef.current) {
        audioElRef.current.pause();
        audioElRef.current = null;
      }
      return;
    }
    if (!audioElRef.current || audioElRef.current.src !== doc.audio.sourceUrl) {
      const el = new Audio(doc.audio.sourceUrl);
      el.preload = 'auto';
      audioElRef.current = el;
    }
    audioElRef.current.volume = Math.max(0, Math.min(1, doc.audio.volume));
  }, [doc.audio]);

  // Render current frame to preview canvas whenever state changes
  const paint = useCallback(
    (timeSec: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      renderFrameToCanvas(
        ctx,
        dims.width,
        dims.height,
        doc,
        timeSec,
        cacheRef.current,
        selected?.kind === 'text' ? selected.id : null,
      );
    },
    [dims.width, dims.height, doc, selected],
  );

  useEffect(() => {
    paint(playhead);
  }, [paint, playhead]);

  // Sync HTML5 video seek when paused/scrubbing
  useEffect(() => {
    if (isPlaying || exportState.active) return;
    if (!activeClipInfo || activeClipInfo.clip.kind !== 'video' || !activeClipInfo.clip.sourceUrl) {
      return;
    }
    const vid = cacheRef.current.videos.get(activeClipInfo.clip.sourceUrl);
    if (!vid) return;
    vid.pause();
    if (Math.abs(vid.currentTime - activeClipInfo.localMediaSec) > 0.08) {
      vid.currentTime = activeClipInfo.localMediaSec;
      vid.onseeked = () => paint(playhead);
    }
  }, [activeClipInfo, isPlaying, exportState.active, paint, playhead]);

  // Playback loop via requestAnimationFrame
  useEffect(() => {
    if (!isPlaying || exportState.active) return;
    if (totalDuration <= 0) {
      setIsPlaying(false);
      return;
    }

    let rafId = 0;
    let lastTs = performance.now();
    let currentTime = playhead >= totalDuration - 0.02 ? 0 : playhead;

    const aud = audioElRef.current;
    if (aud && doc.audio) {
      aud.currentTime = Math.min(aud.duration || 9999, currentTime);
      aud.volume = Math.max(0, Math.min(1, doc.audio.volume));
      void aud.play().catch(() => undefined);
    }

    const tick = (ts: number) => {
      const dt = Math.min(0.1, (ts - lastTs) / 1000);
      lastTs = ts;
      currentTime += dt;

      if (currentTime >= totalDuration) {
        setPlayhead(0);
        setIsPlaying(false);
        aud?.pause();
        cacheRef.current.videos.forEach((v) => v.pause());
        return;
      }

      const active = findActiveClipAt(doc.clips, currentTime);
      cacheRef.current.videos.forEach((vid, url) => {
        if (active && active.clip.kind === 'video' && active.clip.sourceUrl === url) {
          vid.volume = Math.max(0, Math.min(1, active.clip.volume));
          vid.playbackRate = Math.max(0.5, Math.min(2, active.clip.speed || 1));
          if (Math.abs(vid.currentTime - active.localMediaSec) > 0.25) {
            vid.currentTime = active.localMediaSec;
          }
          if (vid.paused) void vid.play().catch(() => undefined);
        } else if (!vid.paused) {
          vid.pause();
        }
      });

      setPlayhead(currentTime);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      aud?.pause();
      cacheRef.current.videos.forEach((v) => v.pause());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying, exportState.active, totalDuration, doc.clips]);

  // Global mouse move/up handlers for timeline playhead scrub & trim handles
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (draggingPlayheadRef.current && timelineTrackRef.current) {
        const rect = timelineTrackRef.current.getBoundingClientRect();
        const x = e.clientX - rect.left + timelineTrackRef.current.scrollLeft - 84;
        const sec = Math.max(0, Math.min(totalDuration || 10, x / zoomPxPerSec));
        setPlayhead(sec);
      }
      if (trimDragRef.current) {
        const info = trimDragRef.current;
        const deltaSec = ((e.clientX - info.startX) / zoomPxPerSec) * info.speed;
        onChangeDoc({
          ...doc,
          clips: doc.clips.map((c) => {
            if (c.id !== info.clipId) return c;
            if (info.edge === 'left') {
              const nextStart = Math.max(0, Math.min(info.origEnd - 0.3, info.origStart + deltaSec));
              return { ...c, trimStartSec: Number(nextStart.toFixed(2)) };
            }
            const nextEnd = Math.min(info.duration, Math.max(info.origStart + 0.3, info.origEnd + deltaSec));
            return { ...c, trimEndSec: Number(nextEnd.toFixed(2)) };
          }),
        });
      }
    };
    const onUp = () => {
      draggingPlayheadRef.current = false;
      trimDragRef.current = null;
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [doc, onChangeDoc, totalDuration, zoomPxPerSec]);

  // Add Sample Clip (zero upload required)
  const handleLoadSampleClip = () => {
    const idx = doc.clips.length;
    const clip: VideoClipItem = {
      id: `sample-${Date.now()}-${idx}`,
      name: idx === 0 ? 'Studio Demo' : `Scene ${idx + 1}`,
      kind: 'sample',
      sampleTheme: SAMPLE_THEMES[idx % SAMPLE_THEMES.length],
      color: SAMPLE_COLORS[idx % SAMPLE_COLORS.length],
      durationSec: 6.0,
      trimStartSec: 0,
      trimEndSec: 6.0,
      speed: 1,
      scale: 1,
      rotation: 0,
      opacity: 1,
      volume: 1,
    };
    onChangeDoc({ ...doc, clips: [...doc.clips, clip] });
    setSelected({ kind: 'clip', id: clip.id });
    setPlayhead(totalDuration);
  };

  // Real File Import (video / photo)
  const handleImportMedia = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;

    files.forEach((file, idx) => {
      const url = URL.createObjectURL(file);
      const cleanName = file.name.replace(/\.[^.]+$/, '').slice(0, 20);
      if (file.type.startsWith('image/')) {
        const clip: VideoClipItem = {
          id: `img-${Date.now()}-${idx}`,
          name: cleanName,
          kind: 'image',
          sourceUrl: url,
          color: '#7C3AED',
          durationSec: 5.0,
          trimStartSec: 0,
          trimEndSec: 5.0,
          speed: 1,
          scale: 1,
          rotation: 0,
          opacity: 1,
          volume: 1,
        };
        onChangeDoc((prev) => ({ ...prev, clips: [...prev.clips, clip] }));
        setSelected({ kind: 'clip', id: clip.id });
      } else {
        const probe = document.createElement('video');
        probe.preload = 'metadata';
        probe.src = url;
        probe.onloadedmetadata = () => {
          const dur = Number.isFinite(probe.duration) && probe.duration > 0.4 ? Number(probe.duration.toFixed(2)) : 6.0;
          const clip: VideoClipItem = {
            id: `vid-${Date.now()}-${idx}`,
            name: cleanName,
            kind: 'video',
            sourceUrl: url,
            color: '#2563EB',
            durationSec: dur,
            trimStartSec: 0,
            trimEndSec: dur,
            speed: 1,
            scale: 1,
            rotation: 0,
            opacity: 1,
            volume: 1,
          };
          onChangeDoc((prev) => ({ ...prev, clips: [...prev.clips, clip] }));
          setSelected({ kind: 'clip', id: clip.id });
        };
      }
    });
    e.target.value = '';
  };

  // Real Audio Import
  const handleImportAudio = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    const probe = new Audio(url);
    probe.onloadedmetadata = () => {
      onChangeDoc({
        ...doc,
        audio: {
          id: `aud-${Date.now()}`,
          name: file.name.replace(/\.[^.]+$/, '').slice(0, 26),
          sourceUrl: url,
          volume: 0.75,
          durationSec: Number.isFinite(probe.duration) ? probe.duration : 10,
        },
      });
    };
    probe.onerror = () => {
      onChangeDoc({
        ...doc,
        audio: {
          id: `aud-${Date.now()}`,
          name: file.name.slice(0, 26),
          sourceUrl: url,
          volume: 0.75,
          durationSec: 10,
        },
      });
    };
    e.target.value = '';
  };

  // Add Text Preset
  const handleAddTextPreset = (style: TextPresetStyle) => {
    const preset = TEXT_PRESETS.find((p) => p.style === style)!;
    const start = Number(Math.min(playhead, Math.max(0, totalDuration - 1)).toFixed(2));
    const end = Number(Math.min(Math.max(totalDuration, start + 3), start + 3.5).toFixed(2));
    const item: TextOverlayItem = {
      id: `txt-${Date.now()}`,
      text: preset.defaultText,
      style,
      color: preset.color,
      fontSize: preset.fontSize,
      xPercent: 50,
      yPercent: preset.yPercent,
      startSec: start,
      endSec: end,
      opacity: 1,
    };
    onChangeDoc({ ...doc, overlays: [...doc.overlays, item] });
    setSelected({ kind: 'text', id: item.id });
  };

  // Timeline toolbar operations
  const handleSplit = () => {
    const { clips, createdId } = splitClipAtPlayhead(doc.clips, playhead);
    if (!createdId) return;
    onChangeDoc({ ...doc, clips });
    setSelected({ kind: 'clip', id: createdId });
  };

  const handleDuplicate = () => {
    if (selected?.kind === 'clip') {
      const idx = doc.clips.findIndex((c) => c.id === selected.id);
      if (idx === -1) return;
      const copy: VideoClipItem = {
        ...doc.clips[idx],
        id: `clip-${Date.now()}`,
        name: `${doc.clips[idx].name} copy`,
      };
      const next = [...doc.clips];
      next.splice(idx + 1, 0, copy);
      onChangeDoc({ ...doc, clips: next });
      setSelected({ kind: 'clip', id: copy.id });
    } else if (selected?.kind === 'text') {
      const item = doc.overlays.find((o) => o.id === selected.id);
      if (!item) return;
      const copy: TextOverlayItem = { ...item, id: `txt-${Date.now()}` };
      onChangeDoc({ ...doc, overlays: [...doc.overlays, copy] });
      setSelected({ kind: 'text', id: copy.id });
    }
  };

  const handleDeleteSelected = () => {
    if (!selected) return;
    if (selected.kind === 'clip') {
      onChangeDoc({ ...doc, clips: doc.clips.filter((c) => c.id !== selected.id) });
    } else {
      onChangeDoc({ ...doc, overlays: doc.overlays.filter((o) => o.id !== selected.id) });
    }
    setSelected(null);
  };

  // Drag selected text directly on canvas preview
  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * 100;
    const py = ((e.clientY - rect.top) / rect.height) * 100;
    const activeTexts = doc.overlays.filter((o) => playhead >= o.startSec && playhead <= o.endSec);
    // Find nearest overlay under pointer
    let hit: TextOverlayItem | null = null;
    for (let i = activeTexts.length - 1; i >= 0; i--) {
      const o = activeTexts[i];
      if (Math.abs(o.xPercent - px) < 28 && Math.abs(o.yPercent - py) < 12) {
        hit = o;
        break;
      }
    }
    if (hit) {
      setSelected({ kind: 'text', id: hit.id });
      draggingTextRef.current = {
        id: hit.id,
        startX: e.clientX,
        startY: e.clientY,
        origX: hit.xPercent,
        origY: hit.yPercent,
      };
      (e.currentTarget as HTMLCanvasElement).setPointerCapture(e.pointerId);
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = draggingTextRef.current;
    const canvas = canvasRef.current;
    if (!drag || !canvas) return;
    const rect = canvas.getBoundingClientRect();
    const dxPct = ((e.clientX - drag.startX) / rect.width) * 100;
    const dyPct = ((e.clientY - drag.startY) / rect.height) * 100;
    const nextX = Math.max(8, Math.min(92, drag.origX + dxPct));
    const nextY = Math.max(8, Math.min(92, drag.origY + dyPct));
    onChangeDoc({
      ...doc,
      overlays: doc.overlays.map((o) =>
        o.id === drag.id
          ? { ...o, xPercent: Number(nextX.toFixed(1)), yPercent: Number(nextY.toFixed(1)) }
          : o,
      ),
    });
  };

  const handleCanvasPointerUp = () => {
    draggingTextRef.current = null;
  };

  // Real Gemini AI Helper inside Video Editor
  const handleRunAiHelper = async (mode: 'hook' | 'captions' | 'cuts') => {
    setAiMode(mode);
    setAiError(null);
    setAiResult('');
    setAiLoading(true);
    const topic = aiTopic.trim() || doc.title || 'creative short video';
    const dur = Math.max(4, totalDuration || 10);
    const prompt =
      mode === 'hook'
        ? `Write 1 punchy viral video hook line (max 8 words) for a ${doc.aspectRatio} video about: "${topic}". Return only the hook line.`
        : mode === 'captions'
          ? `Write 4 short on-screen caption beats for a ${dur.toFixed(0)}-second ${doc.aspectRatio} video about: "${topic}". Return only the 4 lines, one per line, max 7 words each.`
          : `Give 3 concise editing cut suggestions with timestamps across 0:00–${dur.toFixed(0)}s for a ${doc.aspectRatio} video about: "${topic}".`;

    let buf = '';
    const res = await streamProviderReply({
      providerId: 'gemini',
      messages: [{ role: 'user', content: prompt }],
      systemInstruction: 'You are a concise short-form video editor assistant.',
      onDelta: (chunk) => {
        buf += chunk;
        setAiResult(buf);
      },
    });
    setAiLoading(false);
    if (!res.ok) {
      setAiError(res.error || 'Could not reach Gemini.');
    } else {
      setAiResult(res.text.trim());
    }
  };

  const handleAddAiToTimeline = () => {
    const lines = extractCaptionLines(aiResult, aiMode === 'hook' ? 1 : 5);
    if (lines.length === 0) return;
    const overlays = createOverlaysFromLines(lines, totalDuration || 8);
    onChangeDoc({ ...doc, overlays: [...doc.overlays, ...overlays] });
    setSelected({ kind: 'text', id: overlays[0].id });
  };

  // Real Browser Video Export using Canvas captureStream + MediaRecorder
  const handleExportVideo = async () => {
    if (doc.clips.length === 0 || exportState.active) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (typeof MediaRecorder === 'undefined' || typeof canvas.captureStream !== 'function') {
      setExportState({
        active: false,
        progress: 0,
        error: 'Your browser does not support MediaRecorder video export. Please use Chrome or Edge.',
      });
      return;
    }

    setIsPlaying(false);
    setExportState({ active: true, progress: 0 });

    const { mimeType, extension } = pickSupportedRecorderMime();
    const exportCanvas = document.createElement('canvas');
    exportCanvas.width = dims.width;
    exportCanvas.height = dims.height;
    const exportCtx = exportCanvas.getContext('2d');
    if (!exportCtx) {
      setExportState({ active: false, progress: 0, error: 'Canvas export context failed.' });
      return;
    }

    const stream = exportCanvas.captureStream(30);
    let audioCtx: AudioContext | null = null;
    let exportAudio: HTMLAudioElement | null = null;

    if (doc.audio?.sourceUrl) {
      try {
        audioCtx = new AudioContext();
        exportAudio = new Audio(doc.audio.sourceUrl);
        exportAudio.volume = Math.max(0, Math.min(1, doc.audio.volume));
        const src = audioCtx.createMediaElementSource(exportAudio);
        const dest = audioCtx.createMediaStreamDestination();
        src.connect(dest);
        dest.stream.getAudioTracks().forEach((track) => stream.addTrack(track));
        void exportAudio.play().catch(() => undefined);
      } catch {
        // export silently without music track if browser blocks Web Audio
      }
    }

    const chunks: BlobPart[] = [];
    const recorder = new MediaRecorder(
      stream,
      mimeType ? { mimeType, videoBitsPerSecond: 4_500_000 } : undefined,
    );
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    const donePromise = new Promise<void>((resolve) => {
      recorder.onstop = () => resolve();
    });

    recorder.start(100);
    const totalMs = Math.max(500, totalDuration * 1000);
    const startTs = performance.now();

    await new Promise<void>((resolve) => {
      const step = () => {
        const elapsedMs = performance.now() - startTs;
        const tSec = Math.min(totalDuration, elapsedMs / 1000);

        const active = findActiveClipAt(doc.clips, tSec);
        if (active && active.clip.kind === 'video' && active.clip.sourceUrl) {
          const vid = cacheRef.current.videos.get(active.clip.sourceUrl);
          if (vid) {
            if (Math.abs(vid.currentTime - active.localMediaSec) > 0.2) {
              vid.currentTime = active.localMediaSec;
            }
            if (vid.paused) void vid.play().catch(() => undefined);
          }
        }

        renderFrameToCanvas(
          exportCtx,
          dims.width,
          dims.height,
          doc,
          tSec,
          cacheRef.current,
          null,
        );
        setExportState({
          active: true,
          progress: Math.min(99, Math.round((elapsedMs / totalMs) * 100)),
        });

        if (elapsedMs >= totalMs) {
          resolve();
        } else {
          requestAnimationFrame(step);
        }
      };
      requestAnimationFrame(step);
    });

    recorder.stop();
    await donePromise;
    exportAudio?.pause();
    await audioCtx?.close().catch(() => undefined);
    cacheRef.current.videos.forEach((v) => v.pause());

    const blob = new Blob(chunks, { type: mimeType || 'video/webm' });
    const fileName = `${(doc.title || 'studio-video').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.${extension}`;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);

    setExportState({ active: false, progress: 100, doneName: fileName });
    setTimeout(() => setExportState({ active: false, progress: 0 }), 3500);
  };

  const timelineWidthPx = Math.max(600, Math.ceil((Math.max(totalDuration, 8) + 2) * zoomPxPerSec));

  // Build clip positions for timeline rendering
  const clipBlocks = useMemo(() => {
    let cursor = 0;
    return doc.clips.map((clip) => {
      const eff = getClipEffectiveDuration(clip);
      const start = cursor;
      cursor += eff;
      return { clip, start, duration: eff };
    });
  }, [doc.clips]);

  const rulerTicks = useMemo(() => {
    const end = Math.max(Math.ceil(totalDuration) + 2, 10);
    const step = zoomPxPerSec < 50 ? 2 : 1;
    const out: number[] = [];
    for (let s = 0; s <= end; s += step) out.push(s);
    return out;
  }, [totalDuration, zoomPxPerSec]);

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[#09090B] overflow-hidden">
      {/* Hidden pickers */}
      <input
        ref={mediaInputRef}
        type="file"
        accept="video/*,image/*"
        multiple
        className="hidden"
        onChange={handleImportMedia}
      />
      <input
        ref={audioInputRef}
        type="file"
        accept="audio/*"
        className="hidden"
        onChange={handleImportAudio}
      />

      {/* TOP BAR (responsive on Android phones) */}
      <header className="min-h-12 px-3 sm:px-4 py-1.5 bg-[#0B0B0E] border-b border-[#1F1F26] flex items-center justify-between gap-2 shrink-0">
        <input
          type="text"
          value={doc.title}
          onChange={(e) => onChangeDoc({ ...doc, title: e.target.value })}
          aria-label="Video project title"
          className="bg-transparent text-sm font-semibold text-white w-28 sm:w-44 lg:w-56 truncate focus:outline-none focus:bg-[#121217] rounded px-1.5 py-1"
        />

        <div className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-[#121217] border border-[#22222B] overflow-x-auto max-w-[46vw] sm:max-w-none">
          {ASPECT_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChangeDoc({ ...doc, aspectRatio: opt.id })}
              className={`h-7 px-2 sm:px-2.5 rounded-md text-[11px] sm:text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                doc.aspectRatio === opt.id
                  ? 'bg-[#2563EB]/25 text-[#93C5FD]'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              {opt.id === '9:16' ? (
                <>
                  <span className="sm:hidden">9:16</span>
                  <span className="hidden sm:inline">{opt.label}</span>
                </>
              ) : opt.id === '16:9' ? (
                <>
                  <span className="sm:hidden">16:9</span>
                  <span className="hidden sm:inline">{opt.label}</span>
                </>
              ) : (
                <>
                  <span className="sm:hidden">1:1</span>
                  <span className="hidden sm:inline">{opt.label}</span>
                </>
              )}
            </button>
          ))}
        </div>

        <button
          type="button"
          disabled={doc.clips.length === 0 || exportState.active}
          onClick={() => void handleExportVideo()}
          data-testid="export-video-btn"
          className="inline-flex items-center gap-1.5 h-8 px-2.5 sm:px-3.5 rounded-lg bg-[#2563EB] text-xs font-semibold text-white hover:bg-[#3B82F6] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
        >
          {exportState.active ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span className="tabular-nums">{exportState.progress}%</span>
            </>
          ) : (
            <>
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Export Video</span>
              <span className="sm:hidden">Export</span>
            </>
          )}
        </button>
      </header>

      {/* Export toast feedback */}
      {(exportState.doneName || exportState.error) && (
        <div
          className={`px-4 py-1.5 text-xs border-b flex items-center justify-between ${
            exportState.error
              ? 'bg-rose-950/60 border-rose-500/30 text-rose-200'
              : 'bg-emerald-950/60 border-emerald-500/30 text-emerald-200'
          }`}
        >
          <span>
            {exportState.error
              ? exportState.error
              : `Downloaded ${exportState.doneName}`}
          </span>
          <button
            type="button"
            onClick={() => setExportState({ active: false, progress: 0 })}
            className="cursor-pointer opacity-75 hover:opacity-100"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* MIDDLE WORKSPACE (3 columns on lg+, overlay sheets on phones) */}
      <div className="flex-1 min-h-0 flex overflow-hidden relative">
        {/* LEFT PANEL (240px on lg+, slide-over drawer on mobile) */}
        <aside
          className={`${
            mobilePanel === 'tools'
              ? 'flex absolute inset-y-0 left-0 z-30 shadow-2xl shadow-black/80'
              : 'hidden'
          } lg:flex lg:static w-[260px] lg:w-[240px] shrink-0 bg-[#121217] border-r border-[#22222B] flex-col min-h-0`}
        >
          <div className="grid grid-cols-5 border-b border-[#22222B] shrink-0">
            {[
              { id: 'media' as const, label: 'Media', Icon: Film },
              { id: 'text' as const, label: 'Text', Icon: Type },
              { id: 'filters' as const, label: 'Filters', Icon: Sliders },
              { id: 'audio' as const, label: 'Audio', Icon: Music },
              { id: 'ai' as const, label: 'AI', Icon: Sparkles },
            ].map(({ id, label, Icon }) => {
              const active = leftTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  data-testid={`video-tab-${id}`}
                  onClick={() => setLeftTab(id)}
                  className={`py-2.5 flex flex-col items-center gap-1 text-[10px] font-medium border-b-2 transition-colors cursor-pointer ${
                    active
                      ? 'border-[#3B82F6] text-white bg-[#18181F]'
                      : 'border-transparent text-zinc-400 hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
            {leftTab === 'media' && (
              <>
                <button
                  type="button"
                  onClick={() => mediaInputRef.current?.click()}
                  className="w-full h-24 rounded-xl border border-dashed border-[#343442] hover:border-[#3B82F6] bg-[#09090B] flex flex-col items-center justify-center gap-2 text-xs font-medium text-zinc-200 hover:text-white cursor-pointer transition-colors"
                >
                  <Upload className="w-5 h-5 text-[#3B82F6]" />
                  <span>+ Import Video / Photo</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    handleLoadSampleClip();
                    setMobilePanel('none');
                  }}
                  data-testid="load-sample-clip-btn"
                  className="w-full h-10 rounded-xl bg-[#1C1C24] border border-[#2C2C38] hover:border-[#3B82F6]/60 text-xs font-semibold text-white cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5 text-[#3B82F6]" />
                  <span>Load Sample Clip</span>
                </button>

                {doc.clips.length > 0 && (
                  <div className="pt-2 space-y-1.5">
                    <span className="text-[11px] font-medium text-zinc-500">
                      In Timeline ({doc.clips.length})
                    </span>
                    {doc.clips.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setSelected({ kind: 'clip', id: c.id })}
                        className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg border text-left text-xs cursor-pointer ${
                          selected?.kind === 'clip' && selected.id === c.id
                            ? 'bg-[#0F172A] border-[#3B82F6]/75 text-white'
                            : 'bg-[#09090B] border-[#22222B] text-zinc-300 hover:text-white'
                        }`}
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-sm shrink-0"
                          style={{ background: c.color }}
                        />
                        <span className="truncate flex-1">{c.name}</span>
                        <span className="font-mono text-[10px] text-zinc-500 tabular-nums">
                          {getClipEffectiveDuration(c).toFixed(1)}s
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}

            {leftTab === 'text' && (
              <div className="space-y-2.5">
                <p className="text-[11px] text-zinc-400">
                  Tap a style to add it at the playhead. Drag text right on the preview.
                </p>
                {TEXT_PRESETS.map((preset) => (
                  <button
                    key={preset.style}
                    type="button"
                    data-testid={`add-text-${preset.style}`}
                    onClick={() => handleAddTextPreset(preset.style)}
                    className="w-full h-16 rounded-xl bg-[#09090B] border border-[#22222B] hover:border-[#3B82F6] flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors px-2"
                  >
                    <span className={`text-sm ${preset.previewClass}`}>
                      {preset.label}
                    </span>
                  </button>
                ))}
              </div>
            )}

            {leftTab === 'filters' && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-2">
                  {FILTER_PRESETS.map((f) => {
                    const active = doc.filters.preset === f.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        data-testid={`filter-preset-${f.id}`}
                        onClick={() =>
                          onChangeDoc({
                            ...doc,
                            filters: { ...doc.filters, preset: f.id },
                          })
                        }
                        className={`rounded-xl overflow-hidden border text-left cursor-pointer transition-colors ${
                          active ? 'border-[#3B82F6]' : 'border-[#22222B] hover:border-[#3A3A48]'
                        }`}
                      >
                        <div
                          className="h-12 w-full"
                          style={{
                            background: f.swatchGradient,
                            filter: f.cssFilter || undefined,
                          }}
                        />
                        <div className="px-2 py-1.5 text-[11px] font-medium text-zinc-200 bg-[#09090B]">
                          {f.label}
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="space-y-3 pt-2 border-t border-[#22222B]">
                  {[
                    { key: 'brightness' as const, label: 'Brightness', min: 50, max: 150 },
                    { key: 'contrast' as const, label: 'Contrast', min: 50, max: 150 },
                    { key: 'saturation' as const, label: 'Saturation', min: 0, max: 200 },
                  ].map((s) => (
                    <label key={s.key} className="block space-y-1.5">
                      <div className="flex justify-between text-[11px] text-zinc-400">
                        <span>{s.label}</span>
                        <span className="font-mono tabular-nums text-zinc-200">
                          {doc.filters[s.key]}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={s.min}
                        max={s.max}
                        value={doc.filters[s.key]}
                        onChange={(e) =>
                          onChangeDoc({
                            ...doc,
                            filters: { ...doc.filters, [s.key]: Number(e.target.value) },
                          })
                        }
                        className="studio-slider w-full"
                      />
                    </label>
                  ))}
                </div>
              </div>
            )}

            {leftTab === 'audio' && (
              <div className="space-y-4">
                <button
                  type="button"
                  onClick={() => audioInputRef.current?.click()}
                  className="w-full h-12 rounded-xl border border-dashed border-[#343442] hover:border-[#3B82F6] bg-[#09090B] flex items-center justify-center gap-2 text-xs font-medium text-zinc-200 cursor-pointer"
                >
                  <Music className="w-4 h-4 text-[#3B82F6]" />
                  <span>+ Add Music / Voiceover</span>
                </button>

                {doc.audio && (
                  <div className="rounded-lg bg-[#09090B] border border-[#22222B] p-2.5 flex items-center justify-between gap-2">
                    <span className="text-xs text-zinc-200 truncate">{doc.audio.name}</span>
                    <button
                      type="button"
                      onClick={() => onChangeDoc({ ...doc, audio: null })}
                      aria-label="Remove audio track"
                      className="text-zinc-500 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                <div className="space-y-3 pt-2 border-t border-[#22222B]">
                  <label className="block space-y-1.5">
                    <div className="flex justify-between text-[11px] text-zinc-400">
                      <span>Clip Volume</span>
                      <span className="font-mono tabular-nums text-zinc-200">
                        {Math.round(((selectedClip ?? doc.clips[0])?.volume ?? 1) * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      disabled={doc.clips.length === 0}
                      value={Math.round(((selectedClip ?? doc.clips[0])?.volume ?? 1) * 100)}
                      onChange={(e) => {
                        const targetId = (selectedClip ?? doc.clips[0])?.id;
                        if (!targetId) return;
                        onChangeDoc({
                          ...doc,
                          clips: doc.clips.map((c) =>
                            c.id === targetId ? { ...c, volume: Number(e.target.value) / 100 } : c,
                          ),
                        });
                      }}
                      className="studio-slider w-full disabled:opacity-40"
                    />
                  </label>

                  <label className="block space-y-1.5">
                    <div className="flex justify-between text-[11px] text-zinc-400">
                      <span>Music Volume</span>
                      <span className="font-mono tabular-nums text-zinc-200">
                        {Math.round((doc.audio?.volume ?? 0.75) * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      disabled={!doc.audio}
                      value={Math.round((doc.audio?.volume ?? 0.75) * 100)}
                      onChange={(e) => {
                        if (!doc.audio) return;
                        onChangeDoc({
                          ...doc,
                          audio: { ...doc.audio, volume: Number(e.target.value) / 100 },
                        });
                      }}
                      className="studio-slider w-full disabled:opacity-40"
                    />
                  </label>
                </div>
              </div>
            )}

            {leftTab === 'ai' && (
              <div className="space-y-3">
                <input
                  type="text"
                  value={aiTopic}
                  onChange={(e) => setAiTopic(e.target.value)}
                  placeholder="Topic (e.g. morning coffee reel)"
                  aria-label="AI video topic"
                  className="w-full h-9 rounded-lg bg-[#09090B] border border-[#22222B] px-2.5 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#3B82F6]"
                />

                <div className="space-y-1.5">
                  <button
                    type="button"
                    disabled={aiLoading}
                    onClick={() => void handleRunAiHelper('hook')}
                    className="w-full h-9 rounded-lg bg-[#1A1A22] border border-[#2A2A36] hover:border-[#3B82F6] text-xs font-medium text-white cursor-pointer disabled:opacity-40"
                  >
                    Write Viral Hook
                  </button>
                  <button
                    type="button"
                    disabled={aiLoading}
                    onClick={() => void handleRunAiHelper('captions')}
                    className="w-full h-9 rounded-lg bg-[#1A1A22] border border-[#2A2A36] hover:border-[#3B82F6] text-xs font-medium text-white cursor-pointer disabled:opacity-40"
                  >
                    Generate Captions
                  </button>
                  <button
                    type="button"
                    disabled={aiLoading}
                    onClick={() => void handleRunAiHelper('cuts')}
                    className="w-full h-9 rounded-lg bg-[#1A1A22] border border-[#2A2A36] hover:border-[#3B82F6] text-xs font-medium text-white cursor-pointer disabled:opacity-40"
                  >
                    Suggest Cuts
                  </button>
                </div>

                {!geminiReady && (
                  <p className="text-[11px] text-amber-300">
                    Gemini server key is not configured.
                  </p>
                )}

                {aiLoading && (
                  <div className="flex items-center gap-2 text-xs text-zinc-400">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#3B82F6]" />
                    <span>Asking Gemini…</span>
                  </div>
                )}

                {aiError && (
                  <p className="text-[11px] text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-lg p-2">
                    {aiError}
                  </p>
                )}

                {aiResult && (
                  <div className="space-y-2">
                    <textarea
                      rows={5}
                      value={aiResult}
                      onChange={(e) => setAiResult(e.target.value)}
                      className="w-full rounded-lg bg-[#09090B] border border-[#22222B] p-2.5 text-xs text-zinc-200 leading-relaxed focus:outline-none focus:border-[#3B82F6]"
                    />
                    {aiMode !== 'cuts' && (
                      <button
                        type="button"
                        onClick={handleAddAiToTimeline}
                        className="w-full h-9 rounded-lg bg-[#2563EB] text-xs font-semibold text-white hover:bg-[#3B82F6] cursor-pointer"
                      >
                        Add to Timeline
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
          <div className="lg:hidden p-2.5 border-t border-[#22222B]">
            <button
              type="button"
              onClick={() => setMobilePanel('none')}
              className="w-full h-8 rounded-lg bg-[#1A1A22] text-xs font-medium text-zinc-200 cursor-pointer"
            >
              Done
            </button>
          </div>
        </aside>

        {/* CENTER STAGE (flex-1) */}
        <section className="flex-1 min-w-0 flex flex-col items-center justify-center p-4 bg-[#09090B] relative overflow-hidden">
          <div className="flex-1 min-h-0 w-full flex items-center justify-center">
            <div className="relative h-full max-h-[calc(100vh-330px)] flex items-center justify-center">
              <canvas
                ref={canvasRef}
                width={dims.width}
                height={dims.height}
                onPointerDown={handleCanvasPointerDown}
                onPointerMove={handleCanvasPointerMove}
                onPointerUp={handleCanvasPointerUp}
                data-testid="video-preview-canvas"
                className="max-h-full max-w-full rounded-xl border border-[#22222B] bg-black shadow-2xl shadow-black/70 cursor-move"
                style={{
                  aspectRatio: `${dims.width} / ${dims.height}`,
                }}
              />
              {doc.clips.length === 0 && (
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-6 gap-2">
                  <Film className="w-8 h-8 text-zinc-600" />
                  <p className="text-xs font-medium text-zinc-400">
                    Add a clip or click <span className="text-white">Load Sample Clip</span>
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Transport Controls */}
          <div className="h-11 mt-3 flex items-center justify-center gap-2 sm:gap-3 shrink-0 w-full">
            <button
              type="button"
              onClick={() => setMobilePanel((p) => (p === 'tools' ? 'none' : 'tools'))}
              className="lg:hidden h-8 px-2.5 rounded-lg bg-[#121217] border border-[#22222B] text-xs font-medium text-zinc-200 cursor-pointer"
            >
              Tools
            </button>
            <button
              type="button"
              onClick={() => setPlayhead((t) => Math.max(0, t - 2))}
              aria-label="Skip back 2 seconds"
              className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-zinc-400 hover:text-white hover:bg-[#16161D] cursor-pointer"
            >
              <SkipBack className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={doc.clips.length === 0}
              onClick={() => setIsPlaying((p) => !p)}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              data-testid="video-play-btn"
              className="w-9 h-9 rounded-full inline-flex items-center justify-center bg-[#2563EB] text-white hover:bg-[#3B82F6] disabled:opacity-35 cursor-pointer"
            >
              {isPlaying ? (
                <Pause className="w-4 h-4" />
              ) : (
                <Play className="w-4 h-4 fill-current ml-0.5" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setPlayhead((t) => Math.min(totalDuration, t + 2))}
              aria-label="Skip forward 2 seconds"
              className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-zinc-400 hover:text-white hover:bg-[#16161D] cursor-pointer"
            >
              <SkipForward className="w-4 h-4" />
            </button>
            <span
              data-testid="video-timecode"
              className="font-mono text-[11px] sm:text-xs text-zinc-300 tabular-nums whitespace-nowrap"
            >
              {formatTimecode(playhead)}
              <span className="hidden sm:inline"> / {formatTimecode(totalDuration)}</span>
            </span>
            <button
              type="button"
              onClick={() => setMobilePanel((p) => (p === 'inspect' ? 'none' : 'inspect'))}
              className="lg:hidden h-8 px-2.5 rounded-lg bg-[#121217] border border-[#22222B] text-xs font-medium text-zinc-200 cursor-pointer"
            >
              Edit
            </button>
          </div>
        </section>

        {/* RIGHT INSPECTOR (240px on lg+, slide-over drawer on mobile) */}
        <aside
          className={`${
            mobilePanel === 'inspect'
              ? 'flex absolute inset-y-0 right-0 z-30 shadow-2xl shadow-black/80'
              : 'hidden'
          } lg:flex lg:static w-[260px] lg:w-[240px] shrink-0 bg-[#121217] border-l border-[#22222B] p-4 overflow-y-auto flex-col gap-4`}
        >
          {selectedClip && (
            <>
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold text-white truncate">
                  {selectedClip.name}
                </h2>
                <button
                  type="button"
                  onClick={handleDeleteSelected}
                  aria-label="Delete clip"
                  className="text-zinc-500 hover:text-rose-400 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="space-y-3">
                <label className="block space-y-1">
                  <div className="flex justify-between text-[11px] text-zinc-400">
                    <span>Trim Start</span>
                    <span className="font-mono text-zinc-200 tabular-nums">
                      {selectedClip.trimStartSec.toFixed(1)}s
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(0.2, selectedClip.trimEndSec - 0.3)}
                    step={0.1}
                    value={selectedClip.trimStartSec}
                    onChange={(e) =>
                      onChangeDoc({
                        ...doc,
                        clips: doc.clips.map((c) =>
                          c.id === selectedClip.id ? { ...c, trimStartSec: Number(e.target.value) } : c,
                        ),
                      })
                    }
                    className="studio-slider w-full"
                  />
                </label>

                <label className="block space-y-1">
                  <div className="flex justify-between text-[11px] text-zinc-400">
                    <span>Trim End</span>
                    <span className="font-mono text-zinc-200 tabular-nums">
                      {selectedClip.trimEndSec.toFixed(1)}s
                    </span>
                  </div>
                  <input
                    type="range"
                    min={selectedClip.trimStartSec + 0.3}
                    max={selectedClip.durationSec}
                    step={0.1}
                    value={selectedClip.trimEndSec}
                    onChange={(e) =>
                      onChangeDoc({
                        ...doc,
                        clips: doc.clips.map((c) =>
                          c.id === selectedClip.id ? { ...c, trimEndSec: Number(e.target.value) } : c,
                        ),
                      })
                    }
                    className="studio-slider w-full"
                  />
                </label>

                <label className="block space-y-1">
                  <div className="flex justify-between text-[11px] text-zinc-400">
                    <span>Speed</span>
                    <span className="font-mono text-zinc-200 tabular-nums">
                      {selectedClip.speed.toFixed(1)}x
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.5}
                    max={2}
                    step={0.1}
                    value={selectedClip.speed}
                    onChange={(e) =>
                      onChangeDoc({
                        ...doc,
                        clips: doc.clips.map((c) =>
                          c.id === selectedClip.id ? { ...c, speed: Number(e.target.value) } : c,
                        ),
                      })
                    }
                    className="studio-slider w-full"
                  />
                </label>

                <label className="block space-y-1">
                  <div className="flex justify-between text-[11px] text-zinc-400">
                    <span>Scale / Zoom</span>
                    <span className="font-mono text-zinc-200 tabular-nums">
                      {Math.round(selectedClip.scale * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.5}
                    max={2}
                    step={0.05}
                    value={selectedClip.scale}
                    onChange={(e) =>
                      onChangeDoc({
                        ...doc,
                        clips: doc.clips.map((c) =>
                          c.id === selectedClip.id ? { ...c, scale: Number(e.target.value) } : c,
                        ),
                      })
                    }
                    className="studio-slider w-full"
                  />
                </label>

                <label className="block space-y-1">
                  <div className="flex justify-between text-[11px] text-zinc-400">
                    <span>Rotate</span>
                    <span className="font-mono text-zinc-200 tabular-nums">
                      {selectedClip.rotation}°
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={360}
                    step={15}
                    value={selectedClip.rotation}
                    onChange={(e) =>
                      onChangeDoc({
                        ...doc,
                        clips: doc.clips.map((c) =>
                          c.id === selectedClip.id ? { ...c, rotation: Number(e.target.value) } : c,
                        ),
                      })
                    }
                    className="studio-slider w-full"
                  />
                </label>

                <label className="block space-y-1">
                  <div className="flex justify-between text-[11px] text-zinc-400">
                    <span>Opacity</span>
                    <span className="font-mono text-zinc-200 tabular-nums">
                      {Math.round(selectedClip.opacity * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.1}
                    max={1}
                    step={0.05}
                    value={selectedClip.opacity}
                    onChange={(e) =>
                      onChangeDoc({
                        ...doc,
                        clips: doc.clips.map((c) =>
                          c.id === selectedClip.id ? { ...c, opacity: Number(e.target.value) } : c,
                        ),
                      })
                    }
                    className="studio-slider w-full"
                  />
                </label>
              </div>
            </>
          )}

          {selectedText && (
            <>
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold text-white">Text Layer</h2>
                <button
                  type="button"
                  onClick={handleDeleteSelected}
                  aria-label="Delete text layer"
                  className="text-zinc-500 hover:text-rose-400 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="space-y-3">
                <label className="block space-y-1">
                  <span className="text-[11px] text-zinc-400">Content</span>
                  <textarea
                    rows={2}
                    value={selectedText.text}
                    onChange={(e) =>
                      onChangeDoc({
                        ...doc,
                        overlays: doc.overlays.map((o) =>
                          o.id === selectedText.id ? { ...o, text: e.target.value } : o,
                        ),
                      })
                    }
                    className="w-full rounded-lg bg-[#09090B] border border-[#22222B] p-2 text-xs text-white focus:outline-none focus:border-[#3B82F6]"
                  />
                </label>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-zinc-400">Color</span>
                  <input
                    type="color"
                    value={selectedText.color}
                    onChange={(e) =>
                      onChangeDoc({
                        ...doc,
                        overlays: doc.overlays.map((o) =>
                          o.id === selectedText.id ? { ...o, color: e.target.value } : o,
                        ),
                      })
                    }
                    className="w-9 h-7 rounded bg-transparent border border-[#22222B] cursor-pointer"
                  />
                </div>

                <label className="block space-y-1">
                  <div className="flex justify-between text-[11px] text-zinc-400">
                    <span>Size</span>
                    <span className="font-mono text-zinc-200 tabular-nums">
                      {selectedText.fontSize}px
                    </span>
                  </div>
                  <input
                    type="range"
                    min={18}
                    max={72}
                    value={selectedText.fontSize}
                    onChange={(e) =>
                      onChangeDoc({
                        ...doc,
                        overlays: doc.overlays.map((o) =>
                          o.id === selectedText.id ? { ...o, fontSize: Number(e.target.value) } : o,
                        ),
                      })
                    }
                    className="studio-slider w-full"
                  />
                </label>

                <label className="block space-y-1">
                  <div className="flex justify-between text-[11px] text-zinc-400">
                    <span>Vertical Position</span>
                    <span className="font-mono text-zinc-200 tabular-nums">
                      {Math.round(selectedText.yPercent)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={90}
                    value={selectedText.yPercent}
                    onChange={(e) =>
                      onChangeDoc({
                        ...doc,
                        overlays: doc.overlays.map((o) =>
                          o.id === selectedText.id ? { ...o, yPercent: Number(e.target.value) } : o,
                        ),
                      })
                    }
                    className="studio-slider w-full"
                  />
                </label>

                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-1">
                    <span className="text-[10px] text-zinc-400">Start (s)</span>
                    <input
                      type="number"
                      min={0}
                      step={0.1}
                      value={selectedText.startSec}
                      onChange={(e) =>
                        onChangeDoc({
                          ...doc,
                          overlays: doc.overlays.map((o) =>
                            o.id === selectedText.id ? { ...o, startSec: Math.max(0, Number(e.target.value)) } : o,
                          ),
                        })
                      }
                      className="w-full h-8 rounded bg-[#09090B] border border-[#22222B] px-2 text-xs font-mono text-white"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[10px] text-zinc-400">End (s)</span>
                    <input
                      type="number"
                      min={0.2}
                      step={0.1}
                      value={selectedText.endSec}
                      onChange={(e) =>
                        onChangeDoc({
                          ...doc,
                          overlays: doc.overlays.map((o) =>
                            o.id === selectedText.id ? { ...o, endSec: Math.max(o.startSec + 0.2, Number(e.target.value)) } : o,
                          ),
                        })
                      }
                      className="w-full h-8 rounded bg-[#09090B] border border-[#22222B] px-2 text-xs font-mono text-white"
                    />
                  </label>
                </div>
              </div>
            </>
          )}

          {!selectedClip && !selectedText && (
            <div className="flex-1 flex items-center justify-center text-center text-xs text-zinc-500 leading-relaxed">
              Select a clip or text block on the timeline to edit its properties.
            </div>
          )}
          <button
            type="button"
            onClick={() => setMobilePanel('none')}
            className="lg:hidden mt-auto w-full h-8 rounded-lg bg-[#1A1A22] text-xs font-medium text-zinc-200 cursor-pointer"
          >
            Done
          </button>
        </aside>
      </div>

      {/* BOTTOM TIMELINE (200px) */}
      <footer className="h-[200px] shrink-0 bg-[#0B0B0E] border-t border-[#1F1F26] flex flex-col">
        {/* Compact Timeline Toolbar */}
        <div className="h-9 px-3 sm:px-4 border-b border-[#1F1F26] flex items-center justify-between gap-2 shrink-0 overflow-x-auto">
          <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
            <button
              type="button"
              disabled={doc.clips.length === 0}
              onClick={handleSplit}
              aria-label="Split"
              className="inline-flex items-center gap-1 h-7 px-2 sm:px-2.5 rounded-md text-xs text-zinc-300 hover:text-white hover:bg-[#1A1A22] disabled:opacity-35 cursor-pointer whitespace-nowrap"
            >
              <Scissors className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Split</span>
            </button>
            <button
              type="button"
              disabled={!selected}
              onClick={handleDuplicate}
              aria-label="Duplicate"
              className="inline-flex items-center gap-1 h-7 px-2 sm:px-2.5 rounded-md text-xs text-zinc-300 hover:text-white hover:bg-[#1A1A22] disabled:opacity-35 cursor-pointer whitespace-nowrap"
            >
              <Copy className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Duplicate</span>
            </button>
            <button
              type="button"
              disabled={!selected}
              onClick={handleDeleteSelected}
              aria-label="Delete"
              className="inline-flex items-center gap-1 h-7 px-2 sm:px-2.5 rounded-md text-xs text-zinc-300 hover:text-rose-400 hover:bg-[#1A1A22] disabled:opacity-35 cursor-pointer whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Delete</span>
            </button>

            <span className="w-px h-4 bg-[#22222B] mx-1" />

            <button
              type="button"
              disabled={!canUndo}
              onClick={onUndo}
              aria-label="Undo"
              className="w-7 h-7 rounded-md inline-flex items-center justify-center text-zinc-400 hover:text-white hover:bg-[#1A1A22] disabled:opacity-30 cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={!canRedo}
              onClick={onRedo}
              aria-label="Redo"
              className="w-7 h-7 rounded-md inline-flex items-center justify-center text-zinc-400 hover:text-white hover:bg-[#1A1A22] disabled:opacity-30 cursor-pointer"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </div>

          <label className="flex items-center gap-2 text-[11px] text-zinc-500 shrink-0">
            <span className="hidden sm:inline">Zoom</span>
            <input
              type="range"
              min={36}
              max={150}
              value={zoomPxPerSec}
              onChange={(e) => setZoomPxPerSec(Number(e.target.value))}
              className="studio-slider w-20 sm:w-24"
            />
          </label>
        </div>

        {/* Multi-Track Scrollable Area */}
        <div
          ref={timelineTrackRef}
          className="flex-1 overflow-x-auto overflow-y-hidden relative select-none"
        >
          {doc.clips.length === 0 ? (
            <div className="h-full flex items-center justify-center px-6">
              <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-zinc-400">
                <span className="px-2.5 py-1 rounded-lg bg-[#121217] border border-[#22222B] text-zinc-200">
                  1. Add a clip or Load Sample
                </span>
                <span className="text-zinc-600">→</span>
                <span className="px-2.5 py-1 rounded-lg bg-[#121217] border border-[#22222B]">
                  2. Split, style, or add AI captions
                </span>
                <span className="text-zinc-600">→</span>
                <span className="px-2.5 py-1 rounded-lg bg-[#121217] border border-[#22222B]">
                  3. Click Export
                </span>
              </div>
            </div>
          ) : (
            <div className="relative h-full" style={{ width: timelineWidthPx + 84 }}>
              {/* Ruler Row */}
              <div
                className="h-7 border-b border-[#1F1F26] flex items-end relative cursor-pointer"
                onPointerDown={(e) => {
                  draggingPlayheadRef.current = true;
                  const rect = e.currentTarget.getBoundingClientRect();
                  const x = e.clientX - rect.left - 84;
                  setPlayhead(Math.max(0, Math.min(totalDuration, x / zoomPxPerSec)));
                }}
              >
                <div className="w-[84px] shrink-0 text-[10px] font-mono text-zinc-600 pl-3 pb-1 sticky left-0 bg-[#0B0B0E] z-10">
                  TIME
                </div>
                <div className="relative flex-1 h-full">
                  {rulerTicks.map((sec) => (
                    <div
                      key={sec}
                      className="absolute bottom-0 flex flex-col items-start"
                      style={{ left: sec * zoomPxPerSec }}
                    >
                      <span
                        className={`text-[10px] font-mono text-zinc-500 tabular-nums leading-none mb-0.5 ${
                          sec === 0 ? 'pl-2' : 'pl-1'
                        }`}
                      >
                        {sec}s
                      </span>
                      <span className="w-px h-1.5 bg-[#2A2A35]" />
                    </div>
                  ))}
                </div>
              </div>

              {/* Track 1: Video / Image */}
              <div className="h-[52px] flex items-center border-b border-[#18181F]">
                <div className="w-[84px] shrink-0 text-[11px] font-medium text-zinc-400 pl-3 sticky left-0 bg-[#0B0B0E] z-10 h-full flex items-center border-r border-[#1F1F26]">
                  Video
                </div>
                <div className="relative flex-1 h-full">
                  {clipBlocks.map(({ clip, start, duration }) => {
                    const isSel = selected?.kind === 'clip' && selected.id === clip.id;
                    return (
                      <div
                        key={clip.id}
                        onClick={() => setSelected({ kind: 'clip', id: clip.id })}
                        style={{
                          left: start * zoomPxPerSec,
                          width: Math.max(36, duration * zoomPxPerSec - 2),
                          backgroundColor: `${clip.color}33`,
                          borderColor: isSel ? '#3B82F6' : `${clip.color}99`,
                        }}
                        className="absolute top-2 bottom-2 rounded-lg border flex items-center px-3 overflow-hidden cursor-pointer"
                      >
                        {/* Left Trim Handle */}
                        <div
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            setSelected({ kind: 'clip', id: clip.id });
                            trimDragRef.current = {
                              clipId: clip.id,
                              edge: 'left',
                              startX: e.clientX,
                              origStart: clip.trimStartSec,
                              origEnd: clip.trimEndSec,
                              duration: clip.durationSec,
                              speed: clip.speed,
                            };
                          }}
                          className="absolute left-0 top-0 bottom-0 w-2 cursor-ew-resize bg-white/10 hover:bg-[#3B82F6]"
                        />
                        <span className="text-[11px] font-semibold text-white truncate px-1">
                          {clip.name}
                        </span>
                        {/* Right Trim Handle */}
                        <div
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            setSelected({ kind: 'clip', id: clip.id });
                            trimDragRef.current = {
                              clipId: clip.id,
                              edge: 'right',
                              startX: e.clientX,
                              origStart: clip.trimStartSec,
                              origEnd: clip.trimEndSec,
                              duration: clip.durationSec,
                              speed: clip.speed,
                            };
                          }}
                          className="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize bg-white/10 hover:bg-[#3B82F6]"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Track 2: Text Overlays */}
              <div className="h-[40px] flex items-center border-b border-[#18181F]">
                <div className="w-[84px] shrink-0 text-[11px] font-medium text-zinc-400 pl-3 sticky left-0 bg-[#0B0B0E] z-10 h-full flex items-center border-r border-[#1F1F26]">
                  Text
                </div>
                <div className="relative flex-1 h-full">
                  {doc.overlays.map((o) => {
                    const isSel = selected?.kind === 'text' && selected.id === o.id;
                    return (
                      <div
                        key={o.id}
                        onClick={() => setSelected({ kind: 'text', id: o.id })}
                        style={{
                          left: o.startSec * zoomPxPerSec,
                          width: Math.max(40, (o.endSec - o.startSec) * zoomPxPerSec - 2),
                        }}
                        className={`absolute top-1.5 bottom-1.5 rounded-md border px-2 flex items-center text-[10px] font-medium truncate cursor-pointer ${
                          isSel
                            ? 'bg-sky-500/30 border-[#3B82F6] text-white'
                            : 'bg-sky-500/15 border-sky-400/50 text-sky-100'
                        }`}
                      >
                        {o.text}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Track 3: Audio */}
              <div className="h-[36px] flex items-center">
                <div className="w-[84px] shrink-0 text-[11px] font-medium text-zinc-400 pl-3 sticky left-0 bg-[#0B0B0E] z-10 h-full flex items-center border-r border-[#1F1F26]">
                  Audio
                </div>
                <div className="relative flex-1 h-full">
                  {doc.audio && (
                    <div
                      style={{
                        left: 0,
                        width: Math.max(
                          60,
                          Math.min(totalDuration || 8, doc.audio.durationSec) * zoomPxPerSec,
                        ),
                      }}
                      className="absolute top-1.5 bottom-1.5 rounded-md bg-emerald-500/18 border border-emerald-400/50 px-2 flex items-center text-[10px] font-medium text-emerald-200 truncate"
                    >
                      {doc.audio.name} · {Math.round(doc.audio.volume * 100)}%
                    </div>
                  )}
                </div>
              </div>

              {/* Draggable Blue Playhead Needle */}
              <div
                className="pointer-events-none absolute top-0 bottom-0 z-20"
                style={{ left: 84 + playhead * zoomPxPerSec }}
              >
                <div className="w-2.5 h-2.5 -ml-[4px] rounded-full bg-[#3B82F6] border-[1.5px] border-white shadow" />
                <div className="w-[2px] h-full bg-[#3B82F6]" />
              </div>
            </div>
          )}
        </div>
      </footer>
    </div>
  );
}
