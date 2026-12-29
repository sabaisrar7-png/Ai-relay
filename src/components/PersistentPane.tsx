import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookmarkPlus,
  ClipboardPaste,
  Clock,
  ExternalLink,
  MessageSquarePlus,
  Send,
  Trash2,
} from 'lucide-react';
import {
  AiProviderConfig,
  AiProviderId,
  ChatMessage,
  CooldownState,
} from '../types';
import { formatCooldownRemaining } from '../utils/relayEngine';
import { ProviderIcon } from './ProviderIcon';

interface PersistentPaneProps {
  providerId: AiProviderId;
  providerConfig: AiProviderConfig;
  active: boolean;
  projectName: string;
  messages: ChatMessage[];
  draft: string;
  cooldown?: CooldownState;
  desktopSiteEnabled?: boolean;
  now: number;
  reloadCount: number;
  onDraftChange: (value: string) => void;
  onAddMessage: (role: 'user' | 'assistant', content: string) => void;
  onDeleteMessage: (messageId: string) => void;
  onSaveToContext: (title: string, content: string) => void;
  onSetCooldown: (hours: number | null) => void;
  onLimitHit: () => void;
  onToast: (message: string) => void;
}

export function PersistentPane({
  providerId,
  providerConfig,
  active,
  projectName,
  messages,
  draft,
  cooldown,
  desktopSiteEnabled = false,
  now,
  reloadCount,
  onDraftChange,
  onAddMessage,
  onDeleteMessage,
  onSaveToContext,
  onSetCooldown,
  onLimitHit,
  onToast,
}: PersistentPaneProps) {
  const provider = providerConfig;
  const isCoolingDown = Boolean(cooldown && cooldown.expiresAt > now);
  const [composerRole, setComposerRole] = useState<'user' | 'assistant'>('user');
  const [cooldownMenuOpen, setCooldownMenuOpen] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (active && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [active, messages.length, reloadCount]);

  useEffect(() => {
    if (!cooldownMenuOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setCooldownMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [cooldownMenuOpen]);

  const handleSend = () => {
    const trimmed = draft.trim();
    if (!trimmed) return;
    onAddMessage(composerRole, trimmed);
    onDraftChange('');
    setComposerRole('user');
    textareaRef.current?.focus();
  };

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        onToast('Clipboard is empty.');
        return;
      }
      onDraftChange(draft ? `${draft}\n\n${text}` : text);
      textareaRef.current?.focus();
      onToast(`Pasted into ${provider.name} composer.`);
    } catch {
      onToast('Clipboard read blocked by browser. Use Ctrl+V / Cmd+V directly.');
      textareaRef.current?.focus();
    }
  };

  return (
    <section
      data-testid={`pane-${providerId}`}
      data-visible={active ? 'true' : 'false'}
      aria-label={`${provider.name} persistent workspace`}
      className={`${
        active ? 'flex' : 'hidden'
      } flex-1 flex-col min-h-0 bg-[#09090B]`}
    >
      {/* Compact pane sub-header */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-2.5 bg-[#131316] border-b border-[#26262C]">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="flex items-center justify-center w-7 h-7 rounded-md bg-[#1C1C21] text-[#F4F4F5] shrink-0">
            <ProviderIcon providerId={providerId} className="w-4 h-4" />
          </span>
          <div className="flex items-center gap-2 min-w-0 text-sm">
            <span className="font-semibold text-[#F4F4F5] whitespace-nowrap">
              {provider.name}
            </span>
            <span className="text-[#52525B]" aria-hidden="true">
              ·
            </span>
            <span className="font-mono text-xs text-[#A1A1AA] truncate">
              {provider.host}
            </span>
            {desktopSiteEnabled && (
              <>
                <span className="text-[#52525B] hidden md:inline" aria-hidden="true">
                  ·
                </span>
                <span className="text-xs text-[#D4D4D8] hidden md:inline whitespace-nowrap shrink-0">
                  Desktop Site
                </span>
              </>
            )}
            {isCoolingDown && cooldown && (
              <>
                <span className="text-[#52525B] hidden sm:inline" aria-hidden="true">
                  ·
                </span>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-400 tabular-nums whitespace-nowrap shrink-0">
                  <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                  Cooldown {formatCooldownRemaining(cooldown.expiresAt, now)}
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setCooldownMenuOpen((prev) => !prev)}
              aria-expanded={cooldownMenuOpen}
              aria-label={`Manage cooldown for ${provider.name}`}
              className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-md text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isCoolingDown
                  ? 'border-amber-500/40 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20'
                  : 'border-[#26262C] bg-[#1C1C21] text-[#D4D4D8] hover:text-white hover:border-[#3F3F46]'
              }`}
            >
              <Clock className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isCoolingDown ? 'Cooldown' : 'Mark Cooldown'}</span>
            </button>
            {cooldownMenuOpen && (
              <div
                role="menu"
                className="absolute right-0 mt-1.5 w-44 rounded-lg bg-[#1C1C21] border border-[#2F2F37] py-1 z-30 shadow-xl shadow-black/50"
              >
                {[1, 3, 6].map((hours) => (
                  <button
                    key={hours}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onSetCooldown(hours);
                      setCooldownMenuOpen(false);
                    }}
                    className="w-full text-left px-3 py-2 text-xs text-[#F4F4F5] hover:bg-[#27272E] transition-colors cursor-pointer"
                  >
                    Cooldown for {hours} {hours === 1 ? 'hour' : 'hours'}
                  </button>
                ))}
                {isCoolingDown && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onSetCooldown(null);
                      setCooldownMenuOpen(false);
                    }}
                    className="w-full text-left px-3 py-2 text-xs text-emerald-400 hover:bg-[#27272E] border-t border-[#26262C] mt-1 pt-2 transition-colors cursor-pointer"
                  >
                    Clear cooldown now
                  </button>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onLimitHit}
            aria-label={`Limit hit on ${provider.name}, trigger handoff`}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md text-xs font-medium border border-[#DC2626]/40 bg-[#DC2626]/10 text-red-300 hover:bg-[#DC2626]/20 hover:text-red-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Limit Hit</span>
          </button>

          <a
            href={provider.url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Open real ${provider.name} web app in a new tab`}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md text-xs font-medium border border-[#26262C] bg-[#1C1C21] text-[#D4D4D8] hover:text-white hover:border-[#3F3F46] transition-colors whitespace-nowrap shrink-0"
          >
            <span>Open Live</span>
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          </a>
        </div>
      </div>

      {/* Persistent thread area */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto px-4 sm:px-6 py-5"
      >
        <div className="max-w-3xl mx-auto space-y-5">
          {messages.length === 0 ? (
            <div className="flex flex-col items-center justify-center text-center py-16 px-4 border border-dashed border-[#26262C] rounded-xl bg-[#131316]/50">
              <span className="flex items-center justify-center w-11 h-11 rounded-lg bg-[#1C1C21] text-[#A1A1AA] mb-4">
                <MessageSquarePlus className="w-5 h-5" aria-hidden="true" />
              </span>
              <h2 className="text-base font-semibold text-[#F4F4F5] mb-1.5">
                {provider.name} thread is ready
              </h2>
              <p className="text-sm text-[#A1A1AA] max-w-md mb-5 leading-relaxed">
                Start drafting prompts for <span className="text-[#F4F4F5] font-medium">{projectName}</span>,
                or log a reply pasted from{' '}
                <span className="font-mono text-xs text-[#D4D4D8]">{provider.host}</span>.
                Switching tabs keeps this workspace and draft alive.
              </p>
              <a
                href={provider.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 h-9 px-4 rounded-md bg-[#1C1C21] border border-[#2F2F37] text-xs font-medium text-[#F4F4F5] hover:border-[#52525B] transition-colors"
              >
                <span>Open {provider.name} in browser</span>
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              </a>
            </div>
          ) : (
            messages.map((message) => {
              const isUser = message.role === 'user';
              return (
                <article
                  key={message.id}
                  className={`group rounded-xl px-4 py-3.5 border transition-colors ${
                    isUser
                      ? 'bg-[#131316] border-[#26262C] ml-0 sm:ml-10'
                      : 'bg-[#18181D] border-[#26262C] mr-0 sm:mr-10'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2 text-xs text-[#A1A1AA]">
                      <span className="font-medium text-[#F4F4F5]">
                        {isUser ? 'You' : provider.name}
                      </span>
                      <span aria-hidden="true">·</span>
                      <time className="tabular-nums">
                        {new Date(message.timestamp).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </time>
                    </div>
                    <div className="flex items-center gap-1 opacity-80 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                      <button
                        type="button"
                        onClick={() =>
                          onSaveToContext(
                            `${provider.name} note`,
                            message.content,
                          )
                        }
                        aria-label={`Save this ${provider.name} message to Shared Context Log`}
                        className="inline-flex items-center gap-1 h-7 px-2 rounded text-[11px] font-medium text-[#A1A1AA] hover:text-white hover:bg-[#26262C] transition-colors cursor-pointer"
                      >
                        <BookmarkPlus className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Save</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteMessage(message.id)}
                        aria-label="Delete message from thread"
                        className="inline-flex items-center justify-center w-7 h-7 rounded text-[#A1A1AA] hover:text-red-400 hover:bg-[#26262C] transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                  <p className="text-sm text-[#E4E4E7] leading-relaxed whitespace-pre-wrap">
                    {message.content}
                  </p>
                </article>
              );
            })
          )}
        </div>
      </div>

      {/* Persistent draft composer */}
      <div className="border-t border-[#26262C] bg-[#131316] px-4 sm:px-6 py-3">
        <div className="max-w-3xl mx-auto">
          <div className="flex items-center justify-between gap-2 mb-2">
            <div
              className="inline-flex items-center gap-1 p-0.5 rounded-md bg-[#09090B] border border-[#26262C]"
              role="group"
              aria-label="Message entry type"
            >
              <button
                type="button"
                onClick={() => setComposerRole('user')}
                className={`h-7 px-2.5 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  composerRole === 'user'
                    ? 'bg-[#26262C] text-[#F4F4F5]'
                    : 'text-[#A1A1AA] hover:text-[#F4F4F5]'
                }`}
              >
                My Prompt
              </button>
              <button
                type="button"
                onClick={() => setComposerRole('assistant')}
                className={`h-7 px-2.5 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  composerRole === 'assistant'
                    ? 'bg-[#26262C] text-[#F4F4F5]'
                    : 'text-[#A1A1AA] hover:text-[#F4F4F5]'
                }`}
              >
                Log {provider.name} Reply
              </button>
            </div>
            <span className="text-xs text-[#71717A] hidden sm:inline">
              Drafts persist automatically across tab switches
            </span>
          </div>

          <div className="flex items-end gap-2">
            <textarea
              ref={textareaRef}
              value={draft}
              onChange={(event) => onDraftChange(event.target.value)}
              onKeyDown={(event) => {
                if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
                  event.preventDefault();
                  handleSend();
                }
              }}
              rows={2}
              placeholder={
                composerRole === 'user'
                  ? `Draft a prompt for ${provider.name}... (Ctrl+Enter to log)`
                  : `Paste ${provider.name}'s latest response so Handoff can extract it...`
              }
              aria-label={`${provider.name} prompt composer`}
              className="flex-1 min-h-[54px] max-h-40 resize-y rounded-lg bg-[#09090B] border border-[#26262C] px-3.5 py-2.5 text-sm text-[#F4F4F5] placeholder:text-[#71717A] focus:outline-none focus:border-[#DC2626] transition-colors"
            />
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handlePaste}
                aria-label={`Paste clipboard into ${provider.name} composer`}
                className="inline-flex items-center justify-center gap-1.5 h-9 sm:h-10 px-3 rounded-lg bg-[#1C1C21] border border-[#26262C] text-xs font-medium text-[#D4D4D8] hover:text-white hover:border-[#3F3F46] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ClipboardPaste className="w-4 h-4" aria-hidden="true" />
                <span className="hidden sm:inline">Paste</span>
              </button>
              <button
                type="button"
                onClick={handleSend}
                disabled={!draft.trim()}
                aria-label={
                  composerRole === 'user'
                    ? `Add prompt to ${provider.name} thread`
                    : `Save ${provider.name} reply to thread`
                }
                className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-lg bg-[#E53935] text-white text-xs font-semibold hover:bg-[#EF5350] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Send</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
