export type AiProviderId = string;

export type AppStage =
  | 'intro'
  | 'select_ais'
  | 'login'
  | 'menu'
  | 'workspace'
  | 'settings';

export type CooldownDurationHours = 1 | 3 | 5;

export interface AiProviderConfig {
  id: AiProviderId;
  name: string;
  shortName: string;
  url: string;
  host: string;
  tagline: string;
  isCustom?: boolean;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
}

export interface ContextEntry {
  id: string;
  title: string;
  content: string;
  sourceProvider: AiProviderId | 'manual';
  createdAt: number;
}

export interface TeamStepConfig {
  id: string;
  roleName: string;
  providerId: AiProviderId;
  instruction: string;
}

export interface ProjectRecord {
  id: string;
  name: string;
  goal: string;
  contextLog: ContextEntry[];
  fallbackOrder: AiProviderId[];
  teamSteps: TeamStepConfig[];
  createdAt: number;
  updatedAt: number;
}

export interface CooldownState {
  expiresAt: number;
  reason?: string;
}

export type CooldownMap = Record<AiProviderId, CooldownState | undefined>;

export type AccountLoginStatus = 'connected' | 'not_signed_in';

export type AccountLoginMap = Record<AiProviderId, AccountLoginStatus | undefined>;

export type DesktopSiteMap = Record<AiProviderId, boolean | undefined>;

export type WorkspaceMode = 'unified' | 'tabs';

export type UnifiedMessageKind = 'user' | 'assistant' | 'system_divider' | 'error';

export interface UnifiedMessage {
  id: string;
  kind: UnifiedMessageKind;
  content: string;
  providerId?: AiProviderId;
  roleLabel?: string;
  timestamp: number;
  failed?: boolean;
  retryPrompt?: string;
  viaBridge?: 'webview_bridge' | 'direct_endpoint' | 'manual_capture';
}

export type UnifiedThreadMap = Record<string, UnifiedMessage[] | undefined>;

export interface ProviderEndpointConfig {
  baseUrl: string;
  apiKey?: string;
  model: string;
}

export type EndpointOverrideMap = Record<AiProviderId, ProviderEndpointConfig | undefined>;

export interface AppSettings {
  defaultCooldownHours: CooldownDurationHours;
  autoCopyHandoff: boolean;
  desktopSite: DesktopSiteMap;
  endpointOverrides?: EndpointOverrideMap;
}

export type ThreadMap = Record<string, Record<AiProviderId, ChatMessage[] | undefined>>;

export type DraftMap = Record<AiProviderId, string | undefined>;

export interface HandoffBannerState {
  id: string;
  fromProvider: AiProviderId;
  toProvider: AiProviderId;
  prompt: string;
  mode: 'limit' | 'team';
  roleLabel?: string;
  copiedToClipboard: boolean;
}

export const MAX_LRU_WEBVIEWS = 5;

export const BUILT_IN_PROVIDERS: AiProviderConfig[] = [
  {
    id: 'gemini',
    name: 'Gemini',
    shortName: 'Gemini',
    url: 'https://gemini.google.com/',
    host: 'gemini.google.com',
    tagline: 'Google AI Workspace',
  },
  {
    id: 'chatgpt',
    name: 'ChatGPT',
    shortName: 'ChatGPT',
    url: 'https://chatgpt.com/',
    host: 'chatgpt.com',
    tagline: 'OpenAI Web Workspace',
  },
  {
    id: 'claude',
    name: 'Claude',
    shortName: 'Claude',
    url: 'https://claude.ai/',
    host: 'claude.ai',
    tagline: 'Anthropic Web Workspace',
  },
  {
    id: 'deepseek',
    name: 'DeepSeek',
    shortName: 'DeepSeek',
    url: 'https://chat.deepseek.com/',
    host: 'chat.deepseek.com',
    tagline: 'DeepSeek Chat',
  },
  {
    id: 'grok',
    name: 'Grok',
    shortName: 'Grok',
    url: 'https://grok.com/',
    host: 'grok.com',
    tagline: 'xAI Web Workspace',
  },
  {
    id: 'perplexity',
    name: 'Perplexity',
    shortName: 'Perplexity',
    url: 'https://www.perplexity.ai/',
    host: 'perplexity.ai',
    tagline: 'Answer Engine',
  },
  {
    id: 'qwen',
    name: 'Qwen',
    shortName: 'Qwen',
    url: 'https://chat.qwen.ai/',
    host: 'chat.qwen.ai',
    tagline: 'Qwen Chat',
  },
  {
    id: 'kimi',
    name: 'Kimi',
    shortName: 'Kimi',
    url: 'https://kimi.ai/',
    host: 'kimi.ai',
    tagline: 'Moonshot AI',
  },
  {
    id: 'mistral',
    name: 'Mistral Vibe',
    shortName: 'Mistral',
    url: 'https://chat.mistral.ai/',
    host: 'chat.mistral.ai',
    tagline: 'Mistral Chat',
  },
  {
    id: 'copilot',
    name: 'Microsoft Copilot',
    shortName: 'Copilot',
    url: 'https://copilot.microsoft.com/',
    host: 'copilot.microsoft.com',
    tagline: 'Microsoft AI',
  },
  {
    id: 'meta_ai',
    name: 'Meta AI',
    shortName: 'Meta AI',
    url: 'https://www.meta.ai/',
    host: 'meta.ai',
    tagline: 'Meta Assistant',
  },
  {
    id: 'meta_muse',
    name: 'Meta Muse',
    shortName: 'Muse',
    url: 'https://muse.ai/',
    host: 'muse.ai',
    tagline: 'Meta Muse Workspace',
  },
];

export const AI_PROVIDERS: Record<string, AiProviderConfig> = Object.fromEntries(
  BUILT_IN_PROVIDERS.map((provider) => [provider.id, provider]),
);

export const DEFAULT_ENABLED_PROVIDER_IDS: AiProviderId[] = BUILT_IN_PROVIDERS.map(
  (p) => p.id,
);

export const DEFAULT_FALLBACK_ORDER: AiProviderId[] = [
  'chatgpt',
  'claude',
  'gemini',
  'deepseek',
  'grok',
  'perplexity',
  'qwen',
  'kimi',
  'mistral',
  'copilot',
  'meta_ai',
  'meta_muse',
];

export const PROVIDER_LIST: AiProviderId[] = DEFAULT_ENABLED_PROVIDER_IDS;
