import {
  AI_PROVIDERS,
  AiProviderConfig,
  AiProviderId,
  ChatMessage,
  ContextEntry,
  CooldownMap,
  DEFAULT_FALLBACK_ORDER,
  MAX_LRU_WEBVIEWS,
} from '../types';

export interface FormatHandoffParams {
  projectGoal: string;
  contextLog: ContextEntry[];
  recentTranscript: string;
  sourceProvider: AiProviderId;
  targetProvider: AiProviderId;
  providers?: Record<string, AiProviderConfig>;
}

export interface BuildTeamPromptParams {
  projectName: string;
  projectGoal: string;
  contextLog: ContextEntry[];
  roleName: string;
  roleInstruction: string;
  previousOutput: string;
  initialBrief: string;
}

export interface ValidationResult {
  valid: boolean;
  error?: string;
}

export type DisplayAccountStatus = 'connected' | 'not_signed_in' | 'cooldown';

export interface AccountStatusSummary {
  status: DisplayAccountStatus;
  label: string;
  remainingText?: string;
}

/**
 * Resolves display metadata for any built-in or custom provider.
 */
export function resolveProviderConfig(
  providerId: AiProviderId,
  providers: Record<string, AiProviderConfig> = AI_PROVIDERS,
): AiProviderConfig {
  return (
    providers[providerId] ??
    AI_PROVIDERS[providerId] ?? {
      id: providerId,
      name: providerId,
      shortName: providerId,
      url: 'https://example.com/',
      host: 'custom',
      tagline: 'Custom Web AI',
      isCustom: true,
    }
  );
}

/**
 * Maintains an LRU cache of mounted WebView provider IDs up to maxSize (default 5).
 * Most-recently-used ID sits at the end; oldest ID is evicted first.
 */
export function touchLruCache(
  current: AiProviderId[],
  activeId: AiProviderId,
  maxSize: number = MAX_LRU_WEBVIEWS,
): AiProviderId[] {
  const without = current.filter((id) => id !== activeId);
  const next = [...without, activeId];
  if (next.length <= maxSize) return next;
  return next.slice(next.length - maxSize);
}

/**
 * Checks if a provider is actively on cooldown at the given timestamp.
 */
export function isProviderOnCooldown(
  providerId: AiProviderId,
  cooldowns: CooldownMap,
  now: number = Date.now(),
): boolean {
  const entry = cooldowns[providerId];
  return Boolean(entry && entry.expiresAt > now);
}

/**
 * Ensures a project's fallback order includes every currently enabled AI ID
 * while preserving the user's preferred relative ordering.
 */
export function syncFallbackOrder(
  existingOrder: AiProviderId[],
  enabledIds: AiProviderId[],
): AiProviderId[] {
  const enabledSet = new Set(enabledIds);
  const kept = existingOrder.filter((id) => enabledSet.has(id));
  const keptSet = new Set(kept);
  const appended = enabledIds.filter((id) => !keptSet.has(id));
  return [...kept, ...appended];
}

/**
 * Selects the next available enabled AI provider following the fallback order,
 * wrapping around from the current provider and skipping any providers on cooldown.
 */
export function pickNextProvider(
  currentProvider: AiProviderId,
  fallbackOrder: AiProviderId[],
  cooldowns: CooldownMap,
  now: number = Date.now(),
  enabledIds?: AiProviderId[],
): AiProviderId | null {
  const baseOrder =
    fallbackOrder.length > 0 ? fallbackOrder : DEFAULT_FALLBACK_ORDER;
  const order = enabledIds ? syncFallbackOrder(baseOrder, enabledIds) : baseOrder;
  const startIdx = order.indexOf(currentProvider);
  const rotated =
    startIdx === -1
      ? order
      : [...order.slice(startIdx + 1), ...order.slice(0, startIdx)];

  for (const candidate of rotated) {
    if (
      candidate !== currentProvider &&
      !isProviderOnCooldown(candidate, cooldowns, now)
    ) {
      return candidate;
    }
  }
  return null;
}

/**
 * Formats remaining cooldown duration cleanly using tabular-friendly units.
 */
export function formatCooldownRemaining(
  expiresAt: number,
  now: number = Date.now(),
): string {
  const diffMs = expiresAt - now;
  if (diffMs <= 0) return 'Ready';
  const totalMinutes = Math.ceil(diffMs / 60_000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours > 0 && minutes > 0) return `${hours}h ${minutes}m`;
  if (hours > 0) return `${hours}h`;
  return `${minutes}m`;
}

/**
 * Reorders a provider up (-1) or down (+1) inside the fallback order list.
 */
export function reorderFallbackOrder(
  order: AiProviderId[],
  providerId: AiProviderId,
  direction: -1 | 1,
): AiProviderId[] {
  const idx = order.indexOf(providerId);
  if (idx === -1) return [...order];
  const targetIdx = idx + direction;
  if (targetIdx < 0 || targetIdx >= order.length) return [...order];
  const next = [...order];
  const [moved] = next.splice(idx, 1);
  next.splice(targetIdx, 0, moved);
  return next;
}

/**
 * Extracts a concise, readable recent transcript from a chat message list.
 */
export function extractTranscriptFromMessages(
  messages: ChatMessage[],
  maxMessages: number = 6,
): string {
  if (!messages.length) return '';
  const slice = messages.slice(-maxMessages);
  return slice
    .map((m) => {
      const speaker = m.role === 'user' ? 'User' : 'Assistant';
      return `${speaker}: ${m.content.trim()}`;
    })
    .join('\n\n');
}

/**
 * Returns the latest assistant output from a thread (used by Team Relay Mode).
 */
export function extractLatestAssistantOutput(messages: ChatMessage[]): string {
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].role === 'assistant' && messages[i].content.trim()) {
      return messages[i].content.trim();
    }
  }
  const last = messages[messages.length - 1];
  return last ? last.content.trim() : '';
}

/**
 * Formats the exact continuation prompt required for Limit Reached -> Auto Handoff.
 */
export function formatHandoffPrompt(params: FormatHandoffParams): string {
  const { projectGoal, contextLog, recentTranscript, sourceProvider, providers } = params;
  const sourceName = resolveProviderConfig(sourceProvider, providers).name;
  const cleanGoal = projectGoal.trim() || 'Continue the active project seamlessly.';

  const contextSummary =
    contextLog.length > 0
      ? contextLog
          .slice(-5)
          .map((entry) => `- ${entry.title}: ${entry.content.trim()}`)
          .join('\n')
      : 'No saved checkpoints yet.';

  const transcriptBlock = recentTranscript.trim()
    ? recentTranscript.trim()
    : `(No recent transcript captured from ${sourceName}.)`;

  return [
    `You are taking over an active project because the previous AI (${sourceName}) hit its limit.`,
    `Project Goal: ${cleanGoal}.`,
    `Work done so far:\n${contextSummary}\n\nRecent conversation:\n${transcriptBlock}.`,
    `Pick up seamlessly from the exact last point without repeating earlier work.`,
  ].join('\n\n');
}

/**
 * Builds the structured prompt for a step in Team Relay Mode.
 */
export function buildTeamStepPrompt(params: BuildTeamPromptParams): string {
  const {
    projectName,
    projectGoal,
    contextLog,
    roleName,
    roleInstruction,
    previousOutput,
    initialBrief,
  } = params;

  const lines: string[] = [
    `Team Relay — Project: ${projectName}`,
    `Your Role: ${roleName}`,
    `Role Instructions: ${roleInstruction.trim() || 'Contribute your best work for this stage.'}`,
    `Project Goal: ${projectGoal.trim() || 'Deliver a cohesive solution.'}`,
  ];

  if (contextLog.length > 0) {
    const recentLog = contextLog
      .slice(-3)
      .map((e) => `- ${e.title}: ${e.content.trim().slice(0, 260)}`)
      .join('\n');
    lines.push(`Shared Context Log:\n${recentLog}`);
  }

  if (previousOutput.trim()) {
    lines.push(`Previous AI Output:\n${previousOutput.trim()}`);
    lines.push('Build directly on the output above according to your role.');
  } else if (initialBrief.trim()) {
    lines.push(`Task Brief:\n${initialBrief.trim()}`);
  }

  return lines.join('\n\n');
}

/**
 * Strips Android WebView identifiers ("; wv" and "Version/x.x") while preserving
 * the device's Chrome version so AI web apps render cleanly without blocking sign-in.
 */
export function cleanAndroidUserAgent(rawUserAgent: string): string {
  return rawUserAgent
    .replace(/;\s*wv\b/gi, '')
    .replace(/\bVersion\/\d+(?:\.\d+)*\s*/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * Validates project creation or edit form inputs.
 */
export function validateProjectInput(name: string, goal: string): ValidationResult {
  const trimmedName = name.trim();
  const trimmedGoal = goal.trim();
  if (!trimmedName) {
    return { valid: false, error: 'Project name is required.' };
  }
  if (trimmedName.length > 60) {
    return { valid: false, error: 'Project name must be 60 characters or fewer.' };
  }
  if (!trimmedGoal) {
    return { valid: false, error: 'Add a short project goal or rule set.' };
  }
  return { valid: true };
}

/**
 * Normalizes and validates a custom AI web URL (prepends https:// when omitted).
 */
export function validateCustomAiInput(
  name: string,
  rawUrl: string,
): { valid: boolean; error?: string; normalizedUrl?: string; host?: string } {
  const trimmedName = name.trim();
  const trimmedUrl = rawUrl.trim();
  if (!trimmedName) {
    return { valid: false, error: 'Enter a display name for the AI.' };
  }
  if (trimmedName.length > 32) {
    return { valid: false, error: 'Name must be 32 characters or fewer.' };
  }
  if (!trimmedUrl) {
    return { valid: false, error: 'Enter a valid web URL (e.g. https://you.com).' };
  }

  const withScheme = /^https?:\/\//i.test(trimmedUrl)
    ? trimmedUrl
    : `https://${trimmedUrl}`;

  try {
    const parsed = new URL(withScheme);
    if (!['https:', 'http:'].includes(parsed.protocol) || !parsed.hostname.includes('.')) {
      return { valid: false, error: 'Enter a valid web URL with a domain name.' };
    }
    return {
      valid: true,
      normalizedUrl: parsed.toString(),
      host: parsed.hostname.replace(/^www\./, ''),
    };
  } catch {
    return { valid: false, error: 'Enter a valid web URL (e.g. https://you.com).' };
  }
}

/**
 * Resolves the unified visual status for an AI account across the Main Menu,
 * Settings screen, and Workspace tabs. Cooldown takes precedence over connected.
 */
export function getAccountStatus(
  providerId: AiProviderId,
  signedIn: boolean,
  cooldowns: CooldownMap,
  now: number = Date.now(),
): AccountStatusSummary {
  const cd = cooldowns[providerId];
  if (cd && cd.expiresAt > now) {
    const remainingText = formatCooldownRemaining(cd.expiresAt, now);
    return {
      status: 'cooldown',
      label: `Cooldown ${remainingText}`,
      remainingText,
    };
  }
  if (!signedIn) {
    return {
      status: 'not_signed_in',
      label: 'Not Signed In',
    };
  }
  return {
    status: 'connected',
    label: 'Connected',
  };
}

/**
 * Packages the Project Goal, saved checkpoints, and rolling recent messages
 * from the unified All-in-One Chat thread so switching models keeps full continuity.
 */
export function buildUnifiedCarryOverPrompt(params: {
  projectGoal: string;
  contextLog: ContextEntry[];
  recentMessages: Array<{
    kind: string;
    content: string;
    providerId?: AiProviderId;
  }>;
  userPrompt: string;
  previousProvider?: AiProviderId;
  targetProvider: AiProviderId;
  providers?: Record<string, AiProviderConfig>;
}): string {
  const {
    projectGoal,
    contextLog,
    recentMessages,
    userPrompt,
    previousProvider,
    targetProvider,
    providers,
  } = params;

  const targetName = resolveProviderConfig(targetProvider, providers).name;
  const rolling = recentMessages
    .filter((m) => m.kind === 'user' || m.kind === 'assistant')
    .slice(-6)
    .map((m) => {
      if (m.kind === 'user') return `User: ${m.content.trim()}`;
      const label = m.providerId
        ? resolveProviderConfig(m.providerId, providers).name
        : 'AI';
      return `${label}: ${m.content.trim()}`;
    })
    .join('\n\n');

  const parts: string[] = [];
  if (previousProvider && previousProvider !== targetProvider) {
    const prevName = resolveProviderConfig(previousProvider, providers).name;
    parts.push(
      `[Context Carry-Over: Continuing seamlessly from ${prevName} to ${targetName}]`,
    );
  }
  parts.push(`Project Goal: ${projectGoal.trim() || 'Continue the active project.'}`);
  if (contextLog.length > 0) {
    parts.push(
      `Key Context:\n${contextLog
        .slice(-3)
        .map((e) => `- ${e.title}: ${e.content.trim()}`)
        .join('\n')}`,
    );
  }
  if (rolling) {
    parts.push(`Recent Thread:\n${rolling}`);
  }
  parts.push(`Latest Request:\n${userPrompt.trim()}`);
  return parts.join('\n\n');
}

/**
 * Generates consistent accessible dark-mode tint classes per AI provider badge.
 */
export function getProviderBadgeStyle(providerId: AiProviderId): string {
  switch (providerId) {
    case 'chatgpt':
      return 'text-emerald-300 bg-emerald-500/12 border-emerald-500/30';
    case 'claude':
      return 'text-amber-300 bg-amber-500/12 border-amber-500/30';
    case 'gemini':
      return 'text-sky-300 bg-sky-500/12 border-sky-500/30';
    case 'deepseek':
      return 'text-indigo-300 bg-indigo-500/12 border-indigo-500/30';
    case 'grok':
      return 'text-zinc-200 bg-zinc-500/15 border-zinc-400/30';
    case 'perplexity':
      return 'text-teal-300 bg-teal-500/12 border-teal-500/30';
    case 'qwen':
      return 'text-violet-300 bg-violet-500/12 border-violet-500/30';
    case 'kimi':
      return 'text-cyan-300 bg-cyan-500/12 border-cyan-500/30';
    case 'mistral':
      return 'text-orange-300 bg-orange-500/12 border-orange-500/30';
    case 'copilot':
      return 'text-blue-300 bg-blue-500/12 border-blue-500/30';
    case 'meta_ai':
    case 'meta_muse':
      return 'text-rose-300 bg-rose-500/12 border-rose-500/30';
    default:
      return 'text-red-300 bg-[#E53935]/12 border-[#E53935]/35';
  }
}

/**
 * Generates a realistic, concise WebView Bridge response preview when running
 * locally without external API keys. Users can always replace or pull real replies
 * via "Peek Live WebView" -> "Capture Last Reply into Thread".
 */
export function buildBridgeStatusReply(
  providerName: string,
  userPrompt: string,
  roleLabel?: string,
  previousProviderName?: string,
): string {
  const snippet = userPrompt.trim().slice(0, 110);
  const rolePrefix = roleLabel ? `[${roleLabel}] ` : '';
  const carryNote = previousProviderName
    ? `Picked up the thread seamlessly from ${previousProviderName} with your project goal and recent messages attached. `
    : '';
  return `${rolePrefix}${carryNote}Prepared in ${providerName} WebView bridge for "${snippet}${userPrompt.trim().length > 110 ? '…' : ''}".\n\nOpen "Peek Live WebView" below if you need to clear a login/CAPTCHA or capture the latest rendered reply straight into this thread.`;
}
