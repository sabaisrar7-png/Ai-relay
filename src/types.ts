export type StudioTab = 'chat' | 'team' | 'video' | 'settings';

export type ProviderId = 'gemini' | 'chatgpt' | 'claude' | 'deepseek' | 'grok' | 'qwen';

export interface ProviderMeta {
  id: ProviderId;
  name: string;
  builtIn?: boolean;
  defaultBaseUrl: string;
  defaultModel: string;
  accentClass: string;
}

export const PROVIDERS: ProviderMeta[] = [
  {
    id: 'gemini',
    name: 'Gemini',
    builtIn: true,
    defaultBaseUrl: '',
    defaultModel: 'gemini-helium',
    accentClass: 'text-sky-300 bg-sky-500/12 border-sky-500/30',
  },
  {
    id: 'chatgpt',
    name: 'ChatGPT',
    defaultBaseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    accentClass: 'text-emerald-300 bg-emerald-500/12 border-emerald-500/30',
  },
  {
    id: 'claude',
    name: 'Claude',
    defaultBaseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'anthropic/claude-3.5-sonnet',
    accentClass: 'text-amber-300 bg-amber-500/12 border-amber-500/30',
  },
  {
    id: 'deepseek',
    name: 'DeepSeek',
    defaultBaseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-chat',
    accentClass: 'text-indigo-300 bg-indigo-500/12 border-indigo-500/30',
  },
  {
    id: 'grok',
    name: 'Grok',
    defaultBaseUrl: 'https://api.x.ai/v1',
    defaultModel: 'grok-2-latest',
    accentClass: 'text-zinc-200 bg-zinc-500/15 border-zinc-400/30',
  },
  {
    id: 'qwen',
    name: 'Qwen',
    defaultBaseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'qwen/qwen-2.5-72b-instruct',
    accentClass: 'text-violet-300 bg-violet-500/12 border-violet-500/30',
  },
];

export const PROVIDER_MAP: Record<ProviderId, ProviderMeta> = Object.fromEntries(
  PROVIDERS.map((p) => [p.id, p]),
) as Record<ProviderId, ProviderMeta>;

export interface EndpointConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
}

export type EndpointMap = Partial<Record<ProviderId, EndpointConfig>>;

export interface ConnectionResult {
  status: 'connected' | 'error' | 'testing' | 'untested' | 'unconfigured';
  latencyMs?: number;
  message?: string;
}

export type ConnectionMap = Partial<Record<ProviderId, ConnectionResult>>;

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'divider' | 'error';
  content: string;
  providerId?: ProviderId;
  streaming?: boolean;
  statusCode?: number;
  retryPrompt?: string;
  timestamp: number;
}

export type TeamPresetId = 'video' | 'code' | 'custom';

export interface TeamStep {
  id: string;
  title: string;
  role: string;
  providerId: ProviderId;
  instruction: string;
  status: 'idle' | 'running' | 'done' | 'error';
  output: string;
  error?: string;
}

export type AspectRatio = '9:16' | '16:9' | '1:1';

export type FilterPreset = 'normal' | 'cinema' | 'warm' | 'cool' | 'contrast' | 'bw';

export type TextPresetStyle = 'viral_hook' | 'subtitle' | 'neon_title';

export type SampleClipTheme = 'showcase' | 'neon' | 'sunset';

export interface VideoClipItem {
  id: string;
  name: string;
  kind: 'video' | 'image' | 'sample';
  sourceUrl?: string;
  sampleTheme?: SampleClipTheme;
  color: string;
  durationSec: number;
  trimStartSec: number;
  trimEndSec: number;
  speed: number;
  scale: number;
  rotation: number;
  opacity: number;
  volume: number;
}

export interface TextOverlayItem {
  id: string;
  text: string;
  style: TextPresetStyle;
  color: string;
  fontSize: number;
  xPercent: number; // 0..100 horizontal center
  yPercent: number; // 0..100 vertical center
  startSec: number;
  endSec: number;
  opacity: number;
}

export interface AudioTrackItem {
  id: string;
  name: string;
  sourceUrl?: string;
  volume: number;
  durationSec: number;
}

export interface FilterAdjustments {
  preset: FilterPreset;
  brightness: number; // 50..150
  contrast: number;   // 50..150
  saturation: number; // 0..200
}

export interface VideoDocument {
  title: string;
  aspectRatio: AspectRatio;
  clips: VideoClipItem[];
  overlays: TextOverlayItem[];
  audio: AudioTrackItem | null;
  filters: FilterAdjustments;
}

export type SelectedTimelineItem =
  | { kind: 'clip'; id: string }
  | { kind: 'text'; id: string }
  | null;
