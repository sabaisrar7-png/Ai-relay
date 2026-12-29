import { useState } from 'react';
import { Check, Clock, Search, X } from 'lucide-react';
import { AiProviderConfig, AiProviderId, CooldownMap } from '../types';
import { formatCooldownRemaining, getProviderBadgeStyle } from '../utils/relayEngine';
import { ProviderIcon } from './ProviderIcon';

interface ModelPickerSheetProps {
  open: boolean;
  providers: AiProviderConfig[];
  activeProvider: AiProviderId;
  cooldowns: CooldownMap;
  now: number;
  onSelect: (providerId: AiProviderId) => void;
  onClose: () => void;
}

export function ModelPickerSheet({
  open,
  providers,
  activeProvider,
  cooldowns,
  now,
  onSelect,
  onClose,
}: ModelPickerSheetProps) {
  const [query, setQuery] = useState('');

  if (!open) return null;

  const filtered = providers.filter((p) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return p.name.toLowerCase().includes(q) || p.host.toLowerCase().includes(q);
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="model-picker-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg max-h-[75vh] flex flex-col rounded-t-2xl bg-[#17171D] border-t border-x border-[#282832] shadow-2xl shadow-black/80 overflow-hidden">
        <div className="flex justify-center pt-2.5 pb-1">
          <span className="w-10 h-1 rounded-full bg-[#3F3F4E]" aria-hidden="true" />
        </div>

        <div className="flex items-center justify-between gap-3 px-5 pb-3 border-b border-[#282832]">
          <div>
            <h2 id="model-picker-title" className="text-sm font-semibold text-white">
              Switch Model in Thread
            </h2>
            <p className="text-[11px] text-[#A1A1AA]">
              Conversation context carries over automatically.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close model switcher"
            className="inline-flex items-center justify-center w-8 h-8 rounded-md text-[#A1A1AA] hover:text-white hover:bg-[#23232C] cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="px-4 py-2.5 border-b border-[#282832]">
          <div className="relative">
            <Search
              className="w-3.5 h-3.5 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search enabled AIs..."
              aria-label="Search enabled AIs"
              className="w-full h-9 rounded-lg bg-[#0D0D10] border border-[#282832] pl-8 pr-3 text-xs text-white placeholder:text-[#71717A] focus:outline-none focus:border-[#E53935]"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-2.5 space-y-1">
          {filtered.map((provider) => {
            const isSelected = provider.id === activeProvider;
            const cd = cooldowns[provider.id];
            const isCooling = Boolean(cd && cd.expiresAt > now);

            return (
              <button
                key={provider.id}
                type="button"
                onClick={() => {
                  onSelect(provider.id);
                  onClose();
                }}
                className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[#211517] border-[#E53935]/50 text-white'
                    : 'border-transparent hover:bg-[#1F1F27] text-[#E4E4E7]'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${getProviderBadgeStyle(
                      provider.id,
                    )}`}
                  >
                    <ProviderIcon providerId={provider.id} className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold truncate">{provider.name}</div>
                    <div className="text-[11px] font-mono text-[#71717A] truncate">
                      {provider.host}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {isCooling && cd && (
                    <span className="inline-flex items-center gap-1 text-[11px] text-amber-400 tabular-nums">
                      <Clock className="w-3 h-3" aria-hidden="true" />
                      {formatCooldownRemaining(cd.expiresAt, now)}
                    </span>
                  )}
                  {isSelected && (
                    <Check className="w-4 h-4 text-[#E53935]" aria-hidden="true" />
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
