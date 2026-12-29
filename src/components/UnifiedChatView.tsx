import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookmarkPlus,
  ChevronDown,
  Eye,
  Loader2,
  RotateCw,
  Send,
  Trash2,
  Users,
} from 'lucide-react';
import {
  AiProviderConfig,
  AiProviderId,
  CooldownMap,
  EndpointOverrideMap,
  ProjectRecord,
  UnifiedMessage,
} from '../types';
import {
  formatCooldownRemaining,
  getProviderBadgeStyle,
  resolveProviderConfig,
} from '../utils/relayEngine';
import { ProviderIcon } from './ProviderIcon';
import { ModelPickerSheet } from './ModelPickerSheet';
import { PeekWebViewSheet } from './PeekWebViewSheet';

interface UnifiedChatViewProps {
  project: ProjectRecord;
  providersMap: Record<string, AiProviderConfig>;
  enabledProviders: AiProviderConfig[];
  activeProvider: AiProviderId;
  messages: UnifiedMessage[];
  draft: string;
  teamReplyEnabled: boolean;
  workingProviderId: AiProviderId | null;
  workingRoleLabel?: string | null;
  cooldowns: CooldownMap;
  endpointOverrides?: EndpointOverrideMap;
  now: number;
  onDraftChange: (value: string) => void;
  onSelectProvider: (providerId: AiProviderId) => void;
  onToggleTeamReply: () => void;
  onSendMessage: (prompt: string) => void;
  onRetryWithNextAi: (failedMessage: UnifiedMessage) => void;
  onSimulateLimitHit: () => void;
  onCaptureManualReply: (providerId: AiProviderId, content: string) => void;
  onSaveToContext: (title: string, content: string, providerId?: AiProviderId) => void;
  onDeleteMessage: (messageId: string) => void;
  onToast: (message: string) => void;
}

export function UnifiedChatView({
  project,
  providersMap,
  enabledProviders,
  activeProvider,
  messages,
  draft,
  teamReplyEnabled,
  workingProviderId,
  workingRoleLabel,
  cooldowns,
  endpointOverrides,
  now,
  onDraftChange,
  onSelectProvider,
  onToggleTeamReply,
  onSendMessage,
  onRetryWithNextAi,
  onSimulateLimitHit,
  onCaptureManualReply,
  onSaveToContext,
  onDeleteMessage,
  onToast,
}: UnifiedChatViewProps) {
  const [modelSheetOpen, setModelSheetOpen] = useState(false);
  const [peekSheetOpen, setPeekSheetOpen] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const activeConfig = resolveProviderConfig(activeProvider, providersMap);
  const workingConfig = workingProviderId
    ? resolveProviderConfig(workingProviderId, providersMap)
    : null;
  const activeCooldown = cooldowns[activeProvider];
  const isActiveCooling = Boolean(activeCooldown && activeCooldown.expiresAt > now);
  const hasEndpoint = Boolean(endpointOverrides?.[activeProvider]?.baseUrl?.trim());

  const lastReplyForActive = (() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].kind === 'assistant' && messages[i].providerId === activeProvider) {
        return messages[i].content;
      }
    }
    return '';
  })();

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages.length, workingProviderId]);

  const handleSubmit = () => {
    const trimmed = draft.trim();
    if (!trimmed || workingProviderId) return;
    onSendMessage(trimmed);
    onDraftChange('');
    textareaRef.current?.focus();
  };

  return (
    <section
      data-testid="unified-chat-view"
      aria-label="All-in-One continuous chat thread"
      className="flex-1 flex flex-col min-h-0 bg-[#0D0D10]"
    >
      {/* Unified conversation timeline */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto px-4 sm:px-6 py-5"
      >
        <div className="max-w-3xl mx-auto space-y-4">
          {messages.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#282832] bg-[#17171D]/40 px-6 py-14 text-center">
              <div className="inline-flex items-center justify-center w-11 h-11 rounded-xl bg-[#17171D] border border-[#282832] mb-4">
                <ProviderIcon providerId={activeProvider} className="w-5 h-5 text-[#E53935]" />
              </div>
              <h2 className="text-base font-semibold text-white mb-1.5">
                Start a continuous thread for {project.name}
              </h2>
              <p className="text-sm text-[#A1A1AA] max-w-md mx-auto leading-relaxed">
                Ask any enabled model below. Switch models anytime using the selector pill—context carries over automatically inside this single timeline.
              </p>
            </div>
          ) : (
            messages.map((msg) => {
              if (msg.kind === 'system_divider') {
                return (
                  <div
                    key={msg.id}
                    className="flex items-center gap-3 py-1"
                    role="separator"
                  >
                    <div className="flex-1 h-px bg-[#282832]" />
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#A1A1AA] whitespace-nowrap">
                      <ArrowRight className="w-3 h-3 text-[#E53935]" aria-hidden="true" />
                      {msg.content}
                    </span>
                    <div className="flex-1 h-px bg-[#282832]" />
                  </div>
                );
              }

              if (msg.kind === 'user') {
                return (
                  <article
                    key={msg.id}
                    className="group rounded-2xl bg-[#1F1F27] border border-[#30303C] px-4 py-3.5 ml-4 sm:ml-14"
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className="text-xs font-medium text-[#D4D4D8]">
                        You ·{' '}
                        <time className="text-[#71717A] tabular-nums">
                          {new Date(msg.timestamp).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </time>
                      </span>
                      <button
                        type="button"
                        onClick={() => onDeleteMessage(msg.id)}
                        aria-label="Delete user message"
                        className="opacity-70 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100 text-[#71717A] hover:text-red-400 transition-opacity cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                    <p className="text-sm text-[#F5F5F7] leading-relaxed whitespace-pre-wrap">
                      {msg.content}
                    </p>
                  </article>
                );
              }

              const cfg = resolveProviderConfig(msg.providerId ?? activeProvider, providersMap);
              const badgeClasses = getProviderBadgeStyle(cfg.id);

              if (msg.kind === 'error') {
                return (
                  <article
                    key={msg.id}
                    className="rounded-2xl bg-[#1D1315] border border-[#E53935]/45 px-4 py-3.5 mr-2 sm:mr-14 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[11px] font-semibold ${badgeClasses}`}
                        >
                          <ProviderIcon providerId={cfg.id} className="w-3 h-3" />
                          {cfg.name}
                        </span>
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-red-300">
                          <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                          Limit Reached
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteMessage(msg.id)}
                        aria-label="Delete error message"
                        className="text-[#A1A1AA] hover:text-white cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>

                    <p className="text-sm text-[#E4E4E7] leading-relaxed">
                      {msg.content}
                    </p>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onRetryWithNextAi(msg)}
                        className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg bg-[#E53935] text-xs font-semibold text-white hover:bg-[#EF5350] transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <RotateCw className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Retry with Next AI in Chain</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPeekSheetOpen(true)}
                        className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#23232C] border border-[#343440] text-xs font-medium text-[#E4E4E7] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Peek Live WebView</span>
                      </button>
                    </div>
                  </article>
                );
              }

              return (
                <article
                  key={msg.id}
                  className="group rounded-2xl bg-[#17171D] border border-[#282832] px-4 py-3.5 mr-2 sm:mr-14"
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[11px] font-semibold shrink-0 whitespace-nowrap ${badgeClasses}`}
                      >
                        <ProviderIcon providerId={cfg.id} className="w-3 h-3 shrink-0" />
                        {cfg.name}
                      </span>
                      {msg.roleLabel && (
                        <span className="text-[11px] font-medium text-[#A1A1AA] truncate">
                          {msg.roleLabel}
                        </span>
                      )}
                      <time className="text-[11px] text-[#71717A] tabular-nums shrink-0 hidden sm:inline">
                        {new Date(msg.timestamp).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </time>
                    </div>

                    <div className="flex items-center gap-1 shrink-0 opacity-80 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                      <button
                        type="button"
                        onClick={() =>
                          onSaveToContext(`${cfg.name} reply`, msg.content, cfg.id)
                        }
                        aria-label={`Save ${cfg.name} reply to Context Log`}
                        className="inline-flex items-center gap-1 h-7 px-2 rounded text-[11px] font-medium text-[#A1A1AA] hover:text-white hover:bg-[#23232C] cursor-pointer whitespace-nowrap"
                      >
                        <BookmarkPlus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>Save</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteMessage(msg.id)}
                        aria-label="Delete AI message"
                        className="inline-flex items-center justify-center w-7 h-7 rounded text-[#A1A1AA] hover:text-red-400 hover:bg-[#23232C] cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                  <p className="text-sm text-[#E4E4E7] leading-relaxed whitespace-pre-wrap">
                    {msg.content}
                  </p>
                </article>
              );
            })
          )}

          {/* Live "Working in [AI Name]..." bridge indicator */}
          {workingConfig && (
            <div
              role="status"
              aria-live="polite"
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#17171D] border border-[#282832] px-4 py-3 mr-4 sm:mr-14"
            >
              <div className="flex items-center gap-2.5 text-sm text-[#E4E4E7]">
                <Loader2
                  className="w-4 h-4 text-[#E53935] animate-spin shrink-0"
                  aria-hidden="true"
                />
                <span>
                  Working in <strong className="text-white">{workingConfig.name}</strong>
                  {workingRoleLabel ? ` (${workingRoleLabel})` : ''}...
                </span>
              </div>
              <button
                type="button"
                onClick={() => setPeekSheetOpen(true)}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#23232C] border border-[#343440] text-xs font-medium text-white hover:border-[#52525E] cursor-pointer whitespace-nowrap"
              >
                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Peek Live WebView</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Message Input Bar with Model Switcher pill + Team Reply toggle */}
      <div className="border-t border-[#282832] bg-[#17171D] px-3 sm:px-6 py-3 shrink-0">
        <div className="max-w-3xl mx-auto space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {/* Compact Model Switcher pill */}
              <button
                type="button"
                onClick={() => setModelSheetOpen(true)}
                aria-label={`Switch active model, currently ${activeConfig.name}`}
                className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${getProviderBadgeStyle(
                  activeConfig.id,
                )}`}
              >
                <ProviderIcon providerId={activeConfig.id} className="w-3.5 h-3.5" />
                <span>{activeConfig.shortName}</span>
                {isActiveCooling && activeCooldown && (
                  <span className="text-[10px] font-mono tabular-nums opacity-90">
                    ({formatCooldownRemaining(activeCooldown.expiresAt, now)})
                  </span>
                )}
                <ChevronDown className="w-3.5 h-3.5 opacity-80" aria-hidden="true" />
              </button>

              {/* Team Reply toggle */}
              <button
                type="button"
                role="switch"
                aria-checked={teamReplyEnabled}
                onClick={onToggleTeamReply}
                className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  teamReplyEnabled
                    ? 'bg-[#E53935]/15 border-[#E53935]/60 text-red-200'
                    : 'bg-[#0D0D10] border-[#282832] text-[#A1A1AA] hover:text-white'
                }`}
              >
                <Users className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Team Reply</span>
              </button>

              {hasEndpoint && (
                <span className="text-[11px] font-mono text-emerald-400/90 hidden sm:inline">
                  Direct endpoint
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPeekSheetOpen(true)}
                className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-[#0D0D10] border border-[#282832] text-xs font-medium text-[#D4D4D8] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
              >
                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Peek WebView</span>
              </button>
              <button
                type="button"
                onClick={onSimulateLimitHit}
                aria-label={`Simulate limit hit on ${activeConfig.name}`}
                className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-[#0D0D10] border border-[#E53935]/35 text-xs font-medium text-red-300 hover:bg-[#E53935]/15 transition-colors cursor-pointer whitespace-nowrap"
              >
                <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Limit Hit</span>
              </button>
            </div>
          </div>

          <div className="flex items-end gap-2">
            <textarea
              ref={textareaRef}
              value={draft}
              onChange={(event) => onDraftChange(event.target.value)}
              onKeyDown={(event) => {
                if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
                  event.preventDefault();
                  handleSubmit();
                }
              }}
              rows={2}
              placeholder={
                teamReplyEnabled
                  ? `Send one prompt through your Team pipeline (${project.teamSteps.map((s) => s.roleName).join(' → ')})...`
                  : `Message ${activeConfig.name} in this shared thread... (Ctrl+Enter to send)`
              }
              aria-label="Unified All-in-One Chat composer"
              className="flex-1 min-h-[50px] max-h-40 resize-y rounded-xl bg-[#0D0D10] border border-[#282832] px-3.5 py-2.5 text-sm text-white placeholder:text-[#71717A] focus:outline-none focus:border-[#E53935] transition-colors"
            />
            <button
              type="button"
              onClick={handleSubmit}
              disabled={!draft.trim() || Boolean(workingProviderId)}
              aria-label="Send message to unified thread"
              className="inline-flex items-center justify-center gap-1.5 h-[50px] px-4 sm:px-5 rounded-xl bg-[#E53935] text-sm font-semibold text-white hover:bg-[#EF5350] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
              <span className="hidden sm:inline">Send</span>
            </button>
          </div>
        </div>
      </div>

      <ModelPickerSheet
        open={modelSheetOpen}
        providers={enabledProviders}
        activeProvider={activeProvider}
        cooldowns={cooldowns}
        now={now}
        onSelect={onSelectProvider}
        onClose={() => setModelSheetOpen(false)}
      />

      <PeekWebViewSheet
        open={peekSheetOpen}
        provider={workingConfig ?? activeConfig}
        lastExtractedReply={lastReplyForActive}
        onCaptureReply={(content) =>
          onCaptureManualReply(workingConfig?.id ?? activeProvider, content)
        }
        onClose={() => setPeekSheetOpen(false)}
        onToast={onToast}
      />
    </section>
  );
}
