import { useState } from 'react';
import { CheckCircle2, Eye, EyeOff, Loader2, XCircle } from 'lucide-react';
import {
  ConnectionMap,
  EndpointConfig,
  EndpointMap,
  PROVIDERS,
  ProviderId,
} from '../types';
import { ProviderIcon } from './ProviderIcon';
import { PWAInstallButton } from './PWAInstallButton';

interface StudioSettingsViewProps {
  endpoints: EndpointMap;
  connections: ConnectionMap;
  geminiReady: boolean;
  onSaveEndpoint: (id: ProviderId, cfg: EndpointConfig | null) => void;
  onTestConnection: (id: ProviderId, draft?: EndpointConfig) => void;
}

export function StudioSettingsView({
  endpoints,
  connections,
  geminiReady,
  onSaveEndpoint,
  onTestConnection,
}: StudioSettingsViewProps) {
  const [drafts, setDrafts] = useState<Partial<Record<ProviderId, EndpointConfig>>>({});
  const [showKey, setShowKey] = useState<Partial<Record<ProviderId, boolean>>>({});

  const getDraft = (id: ProviderId): EndpointConfig => {
    if (drafts[id]) return drafts[id]!;
    if (endpoints[id]) return endpoints[id]!;
    const meta = PROVIDERS.find((p) => p.id === id)!;
    return {
      baseUrl: meta.defaultBaseUrl,
      apiKey: '',
      model: meta.defaultModel,
    };
  };

  const setField = (id: ProviderId, field: keyof EndpointConfig, val: string) => {
    setDrafts((prev) => ({
      ...prev,
      [id]: { ...getDraft(id), [field]: val },
    }));
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[#09090B]">
      <div className="h-12 px-5 border-b border-[#1F1F26] flex items-center shrink-0">
        <span className="text-sm font-semibold text-white tracking-tight">
          Settings
        </span>
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-8">
        <div className="max-w-3xl mx-auto space-y-6">
          <div className="space-y-1">
            <h1 className="text-xl font-semibold tracking-tight text-white">
              Connections &amp; Models
            </h1>
            <p className="text-sm text-zinc-400">
              Gemini works out of the box. Add an API key below to connect ChatGPT, Claude, DeepSeek, Grok, or Qwen.
            </p>
          </div>

          <PWAInstallButton variant="card" />

          <div className="space-y-3">
            {PROVIDERS.map((provider) => {
              const isGemini = provider.id === 'gemini';
              const saved = endpoints[provider.id];
              const draft = getDraft(provider.id);
              const conn = connections[provider.id];
              const isTesting = conn?.status === 'testing';
              const isConnected = conn?.status === 'connected';
              const isError = conn?.status === 'error';

              return (
                <div
                  key={provider.id}
                  data-testid={`settings-provider-${provider.id}`}
                  className="rounded-2xl bg-[#121217] border border-[#22222B] p-4 space-y-3.5"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${provider.accentClass}`}
                      >
                        <ProviderIcon providerId={provider.id} className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-white">
                            {provider.name}
                          </span>
                          {isGemini && (
                            <span className="text-[10px] font-medium text-sky-300 bg-sky-500/12 border border-sky-500/30 px-1.5 py-0.5 rounded">
                              Built-in
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-zinc-500 font-mono truncate">
                          {isGemini
                            ? geminiReady
                              ? 'Built-in model · Test to verify'
                              : 'Built-in model · server setup needed'
                            : saved?.model || provider.defaultModel}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      {isConnected && (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Connected{conn?.latencyMs ? ` (${conn.latencyMs}ms)` : ''}
                        </span>
                      )}
                      {isError && (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-rose-400">
                          <XCircle className="w-3.5 h-3.5" />
                          Error
                        </span>
                      )}
                      {!isConnected && !isError && !isTesting && (
                        <span className="text-xs text-zinc-500">
                          {isGemini
                            ? geminiReady
                              ? 'Untested'
                              : 'Not configured'
                            : saved?.apiKey
                              ? 'Saved'
                              : 'Not configured'}
                        </span>
                      )}

                      <button
                        type="button"
                        disabled={isTesting}
                        data-testid={`test-btn-${provider.id}`}
                        onClick={() =>
                          onTestConnection(provider.id, isGemini ? undefined : draft)
                        }
                        className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#09090B] border border-[#22222B] hover:border-[#3A3A48] text-xs font-medium text-white disabled:opacity-50 cursor-pointer"
                      >
                        {isTesting && <Loader2 className="w-3 h-3 animate-spin" />}
                        <span>Test</span>
                      </button>
                    </div>
                  </div>

                  {isError && conn?.message && (
                    <p className="text-xs text-rose-300 font-mono bg-rose-500/10 border border-rose-500/25 rounded-lg px-3 py-2">
                      {conn.message}
                    </p>
                  )}

                  {!isGemini && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                      <div className="space-y-1">
                        <label className="block text-[11px] text-zinc-400">
                          API Key
                        </label>
                        <div className="relative">
                          <input
                            type={showKey[provider.id] ? 'text' : 'password'}
                            value={draft.apiKey}
                            onChange={(e) => setField(provider.id, 'apiKey', e.target.value)}
                            placeholder="sk-..."
                            className="w-full h-9 rounded-lg bg-[#09090B] border border-[#22222B] pl-3 pr-8 text-xs font-mono text-white placeholder:text-zinc-600 focus:outline-none focus:border-[#3B82F6]"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setShowKey((p) => ({ ...p, [provider.id]: !p[provider.id] }))
                            }
                            aria-label="Toggle key visibility"
                            className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-200 cursor-pointer"
                          >
                            {showKey[provider.id] ? (
                              <EyeOff className="w-3.5 h-3.5" />
                            ) : (
                              <Eye className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <label className="block text-[11px] text-zinc-400">
                          Base URL (optional)
                        </label>
                        <input
                          type="url"
                          value={draft.baseUrl}
                          onChange={(e) => setField(provider.id, 'baseUrl', e.target.value)}
                          placeholder={provider.defaultBaseUrl}
                          className="w-full h-9 rounded-lg bg-[#09090B] border border-[#22222B] px-3 text-xs font-mono text-white placeholder:text-zinc-600 focus:outline-none focus:border-[#3B82F6]"
                        />
                      </div>

                      <div className="sm:col-span-2 flex flex-col sm:flex-row sm:items-end gap-2.5">
                        <div className="flex-1 space-y-1">
                          <label className="block text-[11px] text-zinc-400">
                            Model
                          </label>
                          <input
                            type="text"
                            value={draft.model}
                            onChange={(e) => setField(provider.id, 'model', e.target.value)}
                            placeholder={provider.defaultModel}
                            className="w-full h-9 rounded-lg bg-[#09090B] border border-[#22222B] px-3 text-xs font-mono text-white placeholder:text-zinc-600 focus:outline-none focus:border-[#3B82F6]"
                          />
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              onSaveEndpoint(provider.id, {
                                baseUrl: draft.baseUrl.trim() || provider.defaultBaseUrl,
                                apiKey: draft.apiKey.trim(),
                                model: draft.model.trim() || provider.defaultModel,
                              })
                            }
                            className="h-9 px-5 rounded-lg bg-[#2563EB] text-xs font-semibold text-white hover:bg-[#3B82F6] cursor-pointer"
                          >
                            Save
                          </button>
                          {saved && (
                            <button
                              type="button"
                              onClick={() => {
                                onSaveEndpoint(provider.id, null);
                                setDrafts((p) => {
                                  const next = { ...p };
                                  delete next[provider.id];
                                  return next;
                                });
                              }}
                              className="h-9 px-3 rounded-lg bg-[#09090B] border border-[#22222B] text-xs text-zinc-400 hover:text-white cursor-pointer"
                            >
                              Clear
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
