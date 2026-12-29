import { useCallback, useEffect, useRef, useState } from 'react';
import { Film, MessageSquare, Settings, Users } from 'lucide-react';
import {
  ChatMessage,
  ConnectionMap,
  EndpointConfig,
  EndpointMap,
  PROVIDER_MAP,
  ProviderId,
  StudioTab,
  VideoDocument,
} from './types';
import {
  createEmptyVideoDocument,
  createOverlaysFromLines,
  extractCaptionLines,
  getTotalTimelineDuration,
  isProviderReady,
  pickNextReadyProvider,
} from './utils/studioMath';
import {
  StreamChatMessage,
  fetchServerHealth,
  streamProviderReply,
  testProviderConnection,
} from './utils/aiClient';
import { StudioChatView } from './components/StudioChatView';
import { StudioTeamView } from './components/StudioTeamView';
import { StudioVideoEditor } from './components/StudioVideoEditor';
import { StudioSettingsView } from './components/StudioSettingsView';
import { OfflineIndicator } from './components/OfflineIndicator';

const STORAGE_KEY = 'ai-relay-studio-v1';

interface StoredStudio {
  endpoints: EndpointMap;
  activeProvider: ProviderId;
}

function loadStored(): StoredStudio {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { endpoints: {}, activeProvider: 'gemini' };
    const parsed = JSON.parse(raw) as Partial<StoredStudio>;
    return {
      endpoints: parsed.endpoints || {},
      activeProvider: parsed.activeProvider || 'gemini',
    };
  } catch {
    return { endpoints: {}, activeProvider: 'gemini' };
  }
}

const RAIL_ITEMS: Array<{ id: StudioTab; label: string; Icon: typeof MessageSquare }> = [
  { id: 'chat', label: 'Chat', Icon: MessageSquare },
  { id: 'team', label: 'Team', Icon: Users },
  { id: 'video', label: 'Video', Icon: Film },
  { id: 'settings', label: 'Settings', Icon: Settings },
];

export function App() {
  const initialRef = useRef<StoredStudio | null>(null);
  if (!initialRef.current) initialRef.current = loadStored();

  const [activeTab, setActiveTab] = useState<StudioTab>('chat');
  const [activeProvider, setActiveProvider] = useState<ProviderId>(
    initialRef.current.activeProvider,
  );
  const [endpoints, setEndpoints] = useState<EndpointMap>(initialRef.current.endpoints);
  const [connections, setConnections] = useState<ConnectionMap>({});
  const [geminiReady, setGeminiReady] = useState(true);

  // Fresh blank Chat state
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  // Fresh blank Video Editor with Undo/Redo history
  const [videoHistory, setVideoHistory] = useState<{
    past: VideoDocument[];
    present: VideoDocument;
    future: VideoDocument[];
  }>({
    past: [],
    present: createEmptyVideoDocument(),
    future: [],
  });

  useEffect(() => {
    void fetchServerHealth().then((h) => {
      setGeminiReady(h.geminiConfigured);
    });
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ endpoints, activeProvider }),
      );
    } catch {
      // ignore storage errors
    }
  }, [endpoints, activeProvider]);

  const handleVideoChange = useCallback(
    (next: VideoDocument | ((prev: VideoDocument) => VideoDocument)) => {
      setVideoHistory((prev) => {
        const resolved = typeof next === 'function' ? next(prev.present) : next;
        return {
          past: [...prev.past.slice(-24), prev.present],
          present: resolved,
          future: [],
        };
      });
    },
    [],
  );

  const handleUndoVideo = useCallback(() => {
    setVideoHistory((prev) => {
      if (prev.past.length === 0) return prev;
      const previous = prev.past[prev.past.length - 1];
      return {
        past: prev.past.slice(0, -1),
        present: previous,
        future: [prev.present, ...prev.future],
      };
    });
  }, []);

  const handleRedoVideo = useCallback(() => {
    setVideoHistory((prev) => {
      if (prev.future.length === 0) return prev;
      const next = prev.future[0];
      return {
        past: [...prev.past, prev.present],
        present: next,
        future: prev.future.slice(1),
      };
    });
  }, []);

  const handleTestConnection = useCallback(
    async (id: ProviderId, draft?: EndpointConfig) => {
      setConnections((prev) => ({ ...prev, [id]: { status: 'testing' } }));
      const result = await testProviderConnection(
        id,
        id === 'gemini' ? undefined : draft ?? endpoints[id],
      );
      setConnections((prev) => ({
        ...prev,
        [id]: {
          status: result.ok ? 'connected' : 'error',
          latencyMs: result.latencyMs,
          message: result.ok ? result.message : result.error,
        },
      }));
    },
    [endpoints],
  );

  const handleSaveEndpoint = useCallback((id: ProviderId, cfg: EndpointConfig | null) => {
    setEndpoints((prev) => {
      const next = { ...prev };
      if (cfg) next[id] = cfg;
      else delete next[id];
      return next;
    });
    setConnections((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  }, []);

  const handleStopStreaming = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsStreaming(false);
  }, []);

  const streamChatTurn = useCallback(
    async (providerId: ProviderId, prompt: string, previousHistory: ChatMessage[]) => {
      const lastAssistant = [...previousHistory]
        .reverse()
        .find((m) => m.role === 'assistant' && m.providerId);

      const newMessages: ChatMessage[] = [];
      if (lastAssistant?.providerId && lastAssistant.providerId !== providerId) {
        newMessages.push({
          id: `div-${Date.now()}`,
          role: 'divider',
          content: `Switched from ${PROVIDER_MAP[lastAssistant.providerId].name} to ${PROVIDER_MAP[providerId].name}`,
          timestamp: Date.now(),
        });
      }

      const apiHistory: StreamChatMessage[] = previousHistory
        .filter((m) => (m.role === 'user' || m.role === 'assistant') && m.content.trim())
        .slice(-14)
        .map((m) => ({
          role: m.role === 'user' ? 'user' : 'assistant',
          content: m.content,
          providerName: m.providerId ? PROVIDER_MAP[m.providerId].name : undefined,
        }));
      apiHistory.push({ role: 'user', content: prompt });

      const replyId = `asst-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      newMessages.push({
        id: replyId,
        role: 'assistant',
        providerId,
        content: '',
        streaming: true,
        timestamp: Date.now(),
      });

      setMessages((prev) => [...prev, ...newMessages]);
      setIsStreaming(true);

      const controller = new AbortController();
      abortRef.current = controller;

      const result = await streamProviderReply({
        providerId,
        messages: apiHistory,
        systemInstruction: `You are ${PROVIDER_MAP[providerId].name} inside AI Relay Studio. Give clear, concise, helpful answers.`,
        endpoint: endpoints[providerId],
        signal: controller.signal,
        onDelta: (chunk) => {
          setMessages((prev) =>
            prev.map((m) => (m.id === replyId ? { ...m, content: m.content + chunk } : m)),
          );
        },
      });

      if (abortRef.current === controller) abortRef.current = null;
      setIsStreaming(false);

      if (result.ok) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === replyId ? { ...m, content: result.text, streaming: false } : m,
          ),
        );
        setConnections((prev) => ({
          ...prev,
          [providerId]: { status: 'connected' },
        }));
      } else {
        setMessages((prev) => {
          const withoutEmpty = prev.filter((m) => m.id !== replyId);
          return [
            ...withoutEmpty,
            {
              id: `err-${Date.now()}`,
              role: 'error',
              providerId,
              statusCode: result.statusCode,
              content: result.error || 'Could not generate a reply.',
              retryPrompt: prompt,
              timestamp: Date.now(),
            },
          ];
        });
      }
    },
    [endpoints],
  );

  const handleSendMessage = useCallback(
    (prompt: string) => {
      const userMsg: ChatMessage = {
        id: `usr-${Date.now()}`,
        role: 'user',
        content: prompt,
        timestamp: Date.now(),
      };
      const nextHistory = [...messages, userMsg];
      setMessages(nextHistory);
      void streamChatTurn(activeProvider, prompt, messages);
    },
    [activeProvider, messages, streamChatTurn],
  );

  const handleContinueWithNextAi = useCallback(
    (failedMsg: ChatMessage) => {
      const failedId = failedMsg.providerId || activeProvider;
      const nextId = pickNextReadyProvider(failedId, endpoints, geminiReady);
      if (!nextId) {
        setActiveTab('settings');
        return;
      }
      setActiveProvider(nextId);
      const retryPrompt =
        failedMsg.retryPrompt || 'Continue our conversation from the last message.';
      void streamChatTurn(nextId, retryPrompt, messages);
    },
    [activeProvider, endpoints, geminiReady, messages, streamChatTurn],
  );

  const handleSendTeamToVideo = useCallback(
    (finalOutput: string) => {
      const lines = extractCaptionLines(finalOutput, 5);
      const current = videoHistory.present;
      const dur = getTotalTimelineDuration(current.clips);
      const overlays = createOverlaysFromLines(
        lines.length > 0 ? lines : [finalOutput.slice(0, 60)],
        dur || 8,
      );
      handleVideoChange({
        ...current,
        overlays: [...current.overlays, ...overlays],
      });
      setActiveTab('video');
    },
    [handleVideoChange, videoHistory.present],
  );

  return (
    <div className="h-dvh w-full flex flex-col md:flex-row bg-[#09090B] text-[#F4F4F5] overflow-hidden">
      {/* Slim Dark Left Icon Rail (tablet & desktop) */}
      <nav
        aria-label="Primary navigation"
        className="hidden md:flex w-[68px] shrink-0 bg-[#0B0B0E] border-r border-[#1F1F26] flex-col items-center py-4 gap-3"
      >
        <div
          className="w-9 h-9 rounded-xl bg-[#2563EB] text-white font-bold text-xs flex items-center justify-center mb-3 select-none shadow-sm shadow-blue-950/60"
          title="AI Relay Studio"
        >
          AR
        </div>

        <div className="flex flex-col items-center gap-2 flex-1 w-full">
          {RAIL_ITEMS.map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <div key={id} className="relative w-full flex justify-center">
                {active && (
                  <span className="absolute left-0 top-2.5 bottom-2.5 w-[3px] rounded-r-full bg-[#3B82F6]" />
                )}
                <button
                  type="button"
                  onClick={() => setActiveTab(id)}
                  title={label}
                  aria-label={label}
                  aria-current={active ? 'page' : undefined}
                  data-testid={`nav-${id}`}
                  className={`group w-11 h-11 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#2563EB]/20 text-[#60A5FA]'
                      : 'text-zinc-500 hover:text-zinc-200 hover:bg-[#16161C]'
                  }`}
                >
                  <Icon className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>
      </nav>

      {/* Main Active Studio Surface */}
      <main className="flex-1 min-w-0 flex flex-col overflow-hidden">
        {activeTab === 'chat' && (
          <StudioChatView
            messages={messages}
            activeProvider={activeProvider}
            endpoints={endpoints}
            connections={connections}
            geminiReady={geminiReady}
            isStreaming={isStreaming}
            onSelectProvider={setActiveProvider}
            onSendMessage={handleSendMessage}
            onContinueWithNextAi={handleContinueWithNextAi}
            onStopStreaming={handleStopStreaming}
            onNewChat={() => {
              handleStopStreaming();
              setMessages([]);
            }}
            onOpenSettings={() => setActiveTab('settings')}
          />
        )}

        {activeTab === 'team' && (
          <StudioTeamView
            endpoints={endpoints}
            geminiReady={geminiReady}
            onSendToVideoEditor={handleSendTeamToVideo}
          />
        )}

        {activeTab === 'video' && (
          <StudioVideoEditor
            doc={videoHistory.present}
            onChangeDoc={handleVideoChange}
            onUndo={handleUndoVideo}
            onRedo={handleRedoVideo}
            canUndo={videoHistory.past.length > 0}
            canRedo={videoHistory.future.length > 0}
            geminiReady={geminiReady}
          />
        )}

        {activeTab === 'settings' && (
          <StudioSettingsView
            endpoints={endpoints}
            connections={connections}
            geminiReady={geminiReady}
            onSaveEndpoint={handleSaveEndpoint}
            onTestConnection={(id, draft) => void handleTestConnection(id, draft)}
          />
        )}
      </main>

      {/* Android-style Bottom Navigation Bar (phones < md) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden shrink-0 bg-[#0B0B0E] border-t border-[#1F1F26] grid grid-cols-4 px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
      >
        {RAIL_ITEMS.map(({ id, label, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              aria-current={active ? 'page' : undefined}
              data-testid={`mobile-nav-${id}`}
              className={`flex flex-col items-center justify-center gap-1 py-1.5 rounded-xl text-[11px] font-medium transition-colors cursor-pointer ${
                active ? 'text-[#60A5FA]' : 'text-zinc-500'
              }`}
            >
              <span
                className={`px-3 py-1 rounded-full transition-colors ${
                  active ? 'bg-[#2563EB]/20' : ''
                }`}
              >
                <Icon className="w-5 h-5" aria-hidden="true" />
              </span>
              <span>{label}</span>
            </button>
          );
        })}
      </nav>

      <OfflineIndicator />
    </div>
  );
}

export default App;
