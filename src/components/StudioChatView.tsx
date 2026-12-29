import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  ArrowUp,
  Check,
  ChevronDown,
  Copy,
  Square,
  SquarePen,
} from 'lucide-react';
import {
  ChatMessage,
  ConnectionMap,
  EndpointMap,
  PROVIDERS,
  PROVIDER_MAP,
  ProviderId,
} from '../types';
import {
  isProviderReady,
  parseMarkdownSegments,
} from '../utils/studioMath';
import { ProviderIcon } from './ProviderIcon';
import { PWAInstallButton } from './PWAInstallButton';

interface StudioChatViewProps {
  messages: ChatMessage[];
  activeProvider: ProviderId;
  endpoints: EndpointMap;
  connections: ConnectionMap;
  geminiReady: boolean;
  isStreaming: boolean;
  onSelectProvider: (id: ProviderId) => void;
  onSendMessage: (prompt: string) => void;
  onContinueWithNextAi: (failedMessage: ChatMessage) => void;
  onStopStreaming: () => void;
  onNewChat: () => void;
  onOpenSettings: () => void;
}

export function StudioChatView({
  messages,
  activeProvider,
  endpoints,
  connections,
  geminiReady,
  isStreaming,
  onSelectProvider,
  onSendMessage,
  onContinueWithNextAi,
  onStopStreaming,
  onNewChat,
  onOpenSettings,
}: StudioChatViewProps) {
  const [input, setInput] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const pickerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, messages[messages.length - 1]?.content]);

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setPickerOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  const currentMeta = PROVIDER_MAP[activeProvider];

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const cleaned = input.trim();
    if (!cleaned || isStreaming) return;
    setInput('');
    onSendMessage(cleaned);
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1500);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[#09090B]">
      {/* Subtle minimal top strip */}
      <div className="h-12 px-4 sm:px-5 border-b border-[#1F1F26] flex items-center justify-between gap-2 shrink-0">
        <span className="text-sm font-semibold text-white tracking-tight">
          AI Relay Studio
        </span>
        <div className="flex items-center gap-2">
          <PWAInstallButton variant="compact" />
          {messages.length > 0 && (
            <button
              type="button"
              onClick={onNewChat}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium text-zinc-300 hover:text-white hover:bg-[#16161C] border border-transparent hover:border-[#22222B] transition-colors cursor-pointer"
            >
              <SquarePen className="w-3.5 h-3.5" aria-hidden="true" />
              <span>New Chat</span>
            </button>
          )}
        </div>
      </div>

      {/* Centered Reading Column */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-6">
        <div className="max-w-3xl mx-auto py-8 space-y-6">
          {messages.length === 0 ? (
            <div className="min-h-[52vh] flex flex-col items-center justify-center text-center space-y-3">
              <div className="w-11 h-11 rounded-2xl bg-[#121217] border border-[#22222B] flex items-center justify-center text-[#3B82F6]">
                <ProviderIcon providerId={activeProvider} className="w-5 h-5" />
              </div>
              <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">
                What are we creating today?
              </h1>
              <p className="text-sm text-zinc-400 max-w-md leading-relaxed">
                Start chatting live with {currentMeta.name}. Switch models anytime from the bottom input box while keeping your full conversation history.
              </p>
            </div>
          ) : (
            messages.map((msg) => {
              if (msg.role === 'divider') {
                return (
                  <div key={msg.id} className="flex items-center gap-3 py-1">
                    <div className="h-px flex-1 bg-[#1F1F26]" />
                    <span className="text-[11px] font-medium text-zinc-400 whitespace-nowrap">
                      {msg.content}
                    </span>
                    <div className="h-px flex-1 bg-[#1F1F26]" />
                  </div>
                );
              }

              if (msg.role === 'user') {
                return (
                  <div key={msg.id} className="flex justify-end">
                    <div className="max-w-[82%] rounded-2xl rounded-br-sm bg-[#1A1A22] border border-[#262630] px-4 py-3 text-[14px] text-zinc-100 leading-relaxed whitespace-pre-wrap">
                      {msg.content}
                    </div>
                  </div>
                );
              }

              const meta = msg.providerId ? PROVIDER_MAP[msg.providerId] : currentMeta;

              if (msg.role === 'error') {
                return (
                  <div
                    key={msg.id}
                    className="rounded-xl bg-[#0F172A] border border-[#3B82F6]/40 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <AlertCircle className="w-4 h-4 text-[#60A5FA] shrink-0 mt-0.5" aria-hidden="true" />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-blue-200">
                          {meta.name} {msg.statusCode ? `(${msg.statusCode})` : 'error'}
                        </div>
                        <p className="text-xs text-blue-100/80 mt-0.5 leading-relaxed">
                          {msg.content}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={isStreaming}
                        onClick={() => onContinueWithNextAi(msg)}
                        className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#2563EB] text-xs font-semibold text-white hover:bg-[#3B82F6] disabled:opacity-40 cursor-pointer whitespace-nowrap"
                      >
                        <span>Continue with Next AI</span>
                        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={onOpenSettings}
                        className="h-8 px-2.5 rounded-lg bg-[#121217] border border-[#262630] text-xs font-medium text-zinc-300 hover:text-white cursor-pointer"
                      >
                        Settings
                      </button>
                    </div>
                  </div>
                );
              }

              const segments = parseMarkdownSegments(msg.content);

              return (
                <article key={msg.id} className="flex items-start gap-3.5">
                  <span
                    className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 mt-0.5 ${meta.accentClass}`}
                  >
                    <ProviderIcon providerId={meta.id} className="w-3.5 h-3.5" />
                  </span>
                  <div className="flex-1 min-w-0 space-y-2.5">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-zinc-200">
                        {meta.name}
                      </span>
                      {!msg.streaming && msg.content && (
                        <button
                          type="button"
                          onClick={() => void handleCopy(msg.id, msg.content)}
                          aria-label="Copy reply"
                          className="text-zinc-500 hover:text-zinc-200 transition-colors cursor-pointer"
                        >
                          {copiedId === msg.id ? (
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}
                    </div>

                    <div className="space-y-3 text-[15px] text-zinc-200 leading-7">
                      {msg.streaming && !msg.content && (
                        <span className="inline-flex items-center gap-1.5 text-xs text-zinc-400">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#3B82F6] animate-pulse" />
                          Thinking…
                        </span>
                      )}
                      {segments.map((seg, i) => {
                        if (seg.type === 'text') {
                          return (
                            <p key={i} className="whitespace-pre-wrap">
                              {seg.content}
                              {msg.streaming && i === segments.length - 1 && (
                                <span className="inline-block w-1.5 h-4 bg-[#3B82F6] ml-0.5 align-middle animate-pulse" />
                              )}
                            </p>
                          );
                        }
                        const blockId = `${msg.id}-c${i}`;
                        return (
                          <div
                            key={i}
                            className="rounded-xl bg-[#0D0D12] border border-[#22222B] overflow-hidden"
                          >
                            <div className="flex items-center justify-between px-3.5 py-2 bg-[#121217] border-b border-[#22222B]">
                              <span className="font-mono text-[11px] text-zinc-400 uppercase">
                                {seg.language || 'code'}
                              </span>
                              <button
                                type="button"
                                onClick={() => void handleCopy(blockId, seg.content)}
                                className="inline-flex items-center gap-1 text-[11px] text-zinc-400 hover:text-white cursor-pointer"
                              >
                                {copiedId === blockId ? (
                                  <>
                                    <Check className="w-3 h-3 text-emerald-400" />
                                    Copied
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3 h-3" />
                                    Copy
                                  </>
                                )}
                              </button>
                            </div>
                            <pre className="p-4 overflow-x-auto text-[13px] font-mono text-zinc-200 leading-6">
                              {seg.content}
                            </pre>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </article>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>
      </div>

      {/* Floating Bottom Input Box */}
      <div className="px-4 sm:px-6 pb-5 pt-2 shrink-0">
        <form
          onSubmit={handleSubmit}
          className="max-w-3xl mx-auto rounded-2xl bg-[#121217] border border-[#22222B] focus-within:border-[#3A3A48] p-2.5 shadow-xl shadow-black/50 space-y-2"
        >
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSubmit();
              }
            }}
            rows={2}
            placeholder={`Message ${currentMeta.name}…`}
            aria-label={`Message ${currentMeta.name}`}
            className="w-full resize-none bg-transparent px-2 pt-1 text-sm text-white placeholder:text-zinc-500 focus:outline-none leading-relaxed max-h-40"
          />

          <div className="flex items-center justify-between gap-2 px-1">
            {/* Compact Model Switcher Pill */}
            <div className="relative" ref={pickerRef}>
              <button
                type="button"
                onClick={() => setPickerOpen((o) => !o)}
                data-testid="chat-model-pill"
                className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-[#0B0B0E] border border-[#22222B] hover:border-[#3A3A48] text-xs font-medium text-zinc-100 cursor-pointer"
              >
                <ProviderIcon providerId={activeProvider} className="w-3.5 h-3.5" />
                <span>{currentMeta.name}</span>
                <ChevronDown className="w-3.5 h-3.5 text-zinc-400" />
              </button>

              {pickerOpen && (
                <div className="absolute bottom-10 left-0 w-56 rounded-xl bg-[#121217] border border-[#22222B] shadow-2xl shadow-black/80 p-1.5 z-30">
                  {PROVIDERS.map((p) => {
                    const ready = isProviderReady(p.id, endpoints, geminiReady);
                    const tested = connections[p.id]?.status === 'connected';
                    const active = p.id === activeProvider;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          onSelectProvider(p.id);
                          setPickerOpen(false);
                        }}
                        className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs cursor-pointer transition-colors ${
                          active
                            ? 'bg-[#1E1E28] text-white'
                            : 'text-zinc-300 hover:bg-[#191921]'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2 font-medium">
                          <ProviderIcon providerId={p.id} className="w-3.5 h-3.5" />
                          <span>{p.name}</span>
                        </span>
                        <span
                          className={`text-[10px] ${
                            tested
                              ? 'text-emerald-400'
                              : ready
                                ? 'text-sky-300'
                                : 'text-zinc-500'
                          }`}
                        >
                          {tested
                            ? 'Connected'
                            : p.id === 'gemini'
                              ? geminiReady
                                ? 'Built-in'
                                : 'Setup'
                              : ready
                                ? 'Saved'
                                : 'Setup'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {isStreaming ? (
              <button
                type="button"
                onClick={onStopStreaming}
                aria-label="Stop"
                className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-[#1E1E26] border border-[#3B82F6] text-white hover:bg-[#2563EB] cursor-pointer"
              >
                <Square className="w-3 h-3 fill-current" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={!input.trim()}
                aria-label="Send message"
                data-testid="chat-send-btn"
                className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-[#2563EB] text-white hover:bg-[#3B82F6] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
              >
                <ArrowUp className="w-4 h-4" />
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
