import { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Layers,
  Plus,
  Search,
  X,
} from 'lucide-react';
import {
  AccountLoginMap,
  AiProviderConfig,
  AiProviderId,
  CooldownMap,
  MAX_LRU_WEBVIEWS,
} from '../types';
import { getAccountStatus } from '../utils/relayEngine';
import { ProviderIcon } from './ProviderIcon';
import { AddCustomAiForm } from './AddCustomAiForm';

interface AllAisDrawerProps {
  open: boolean;
  providers: AiProviderConfig[];
  activeProvider: AiProviderId;
  lruCachedIds: AiProviderId[];
  accounts: AccountLoginMap;
  cooldowns: CooldownMap;
  now: number;
  onClose: () => void;
  onSelectProvider: (providerId: AiProviderId) => void;
  onAddCustomAi: (name: string, url: string, host: string) => void;
}

export function AllAisDrawer({
  open,
  providers,
  activeProvider,
  lruCachedIds,
  accounts,
  cooldowns,
  now,
  onClose,
  onSelectProvider,
  onAddCustomAi,
}: AllAisDrawerProps) {
  const [query, setQuery] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);

  if (!open) return null;

  const filtered = providers.filter((p) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      p.name.toLowerCase().includes(q) ||
      p.host.toLowerCase().includes(q) ||
      p.tagline.toLowerCase().includes(q)
    );
  });

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="all-ais-drawer-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <aside className="w-full max-w-sm h-full flex flex-col bg-[#17171D] border-l border-[#282832] shadow-2xl shadow-black/70">
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[#282832]">
          <div>
            <h2 id="all-ais-drawer-title" className="text-base font-semibold text-white">
              All AIs ({providers.length})
            </h2>
            <p className="inline-flex items-center gap-1.5 text-[11px] text-[#A1A1AA] mt-0.5 tabular-nums">
              <Layers className="w-3 h-3 text-[#E53935]" aria-hidden="true" />
              LRU cache: {lruCachedIds.length} / {MAX_LRU_WEBVIEWS} WebViews active in RAM
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close All AIs drawer"
            className="inline-flex items-center justify-center w-8 h-8 rounded-md text-[#A1A1AA] hover:text-white hover:bg-[#23232C] cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="px-4 py-3 border-b border-[#282832] space-y-2.5">
          <div className="relative">
            <Search
              className="w-3.5 h-3.5 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Filter AIs by name or domain..."
              aria-label="Filter AI list"
              className="w-full h-9 rounded-lg bg-[#0D0D10] border border-[#282832] pl-8 pr-3 text-xs text-white placeholder:text-[#71717A] focus:outline-none focus:border-[#E53935]"
            />
          </div>

          {!showAddForm ? (
            <button
              type="button"
              onClick={() => setShowAddForm(true)}
              className="w-full inline-flex items-center justify-center gap-1.5 h-8 rounded-lg bg-[#23232C] border border-[#343440] text-xs font-medium text-white hover:border-[#52525E] transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Add Custom AI</span>
            </button>
          ) : (
            <AddCustomAiForm
              compact
              onAdd={(name, url, host) => {
                onAddCustomAi(name, url, host);
                setShowAddForm(false);
              }}
              onCancel={() => setShowAddForm(false)}
            />
          )}
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-3 space-y-1">
          {filtered.length === 0 ? (
            <p className="text-xs text-[#71717A] text-center py-8">
              No matching AI found for &ldquo;{query}&rdquo;.
            </p>
          ) : (
            filtered.map((provider) => {
              const isActive = provider.id === activeProvider;
              const isWarm = lruCachedIds.includes(provider.id);
              const info = getAccountStatus(
                provider.id,
                accounts[provider.id] === 'connected',
                cooldowns,
                now,
              );

              return (
                <button
                  key={provider.id}
                  type="button"
                  onClick={() => {
                    onSelectProvider(provider.id);
                    onClose();
                  }}
                  className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#211517] border-[#E53935]/60 text-white'
                      : 'bg-transparent border-transparent hover:bg-[#1F1F27] text-[#E4E4E7]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                        isActive
                          ? 'bg-[#E53935]/15 text-[#E53935]'
                          : 'bg-[#0D0D10] text-[#A1A1AA]'
                      }`}
                    >
                      <ProviderIcon providerId={provider.id} className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold truncate">
                        {provider.name}
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px] text-[#71717A] truncate">
                        <span className="font-mono truncate">{provider.host}</span>
                        <span aria-hidden="true">·</span>
                        <span className={isWarm ? 'text-emerald-400/90' : 'text-[#71717A]'}>
                          {isWarm ? 'Warm' : 'Lazy'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="shrink-0">
                    {info.status === 'cooldown' ? (
                      <span className="inline-flex items-center gap-1 text-[11px] text-amber-400 tabular-nums">
                        <Clock className="w-3 h-3" aria-hidden="true" />
                        {info.remainingText}
                      </span>
                    ) : info.status === 'not_signed_in' ? (
                      <AlertCircle
                        className="w-4 h-4 text-red-400"
                        aria-label="Not signed in"
                      />
                    ) : (
                      <CheckCircle2
                        className="w-4 h-4 text-emerald-400"
                        aria-label="Connected"
                      />
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>
    </div>
  );
}
