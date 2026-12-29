import { useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Plus } from 'lucide-react';
import { AiProviderConfig, AiProviderId } from '../types';
import { ProviderIcon } from './ProviderIcon';
import { AddCustomAiForm } from './AddCustomAiForm';

interface SelectAisScreenProps {
  allProviders: AiProviderConfig[];
  enabledIds: AiProviderId[];
  onToggleProvider: (providerId: AiProviderId) => void;
  onSelectAll: () => void;
  onAddCustomAi: (name: string, url: string, host: string) => void;
  onContinue: () => void;
  onBack: () => void;
}

export function SelectAisScreen({
  allProviders,
  enabledIds,
  onToggleProvider,
  onSelectAll,
  onAddCustomAi,
  onContinue,
  onBack,
}: SelectAisScreenProps) {
  const [showAddForm, setShowAddForm] = useState(false);

  return (
    <div className="min-h-dvh flex flex-col bg-[#0D0D10] text-[#F5F5F7] stage-enter">
      <header className="flex items-center justify-between gap-3 px-4 sm:px-6 h-14 bg-[#17171D] border-b border-[#282832] shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to onboarding intro"
            className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-[#A1A1AA] hover:text-white hover:bg-[#23232C] transition-colors shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          </button>
          <div className="min-w-0">
            <h1 className="text-sm font-bold text-white truncate">Select Active AIs</h1>
            <p className="text-[11px] text-[#A1A1AA] tabular-nums">
              {enabledIds.length} of {allProviders.length} selected
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onSelectAll}
            className="h-8 px-3 rounded-lg text-xs font-medium text-[#D4D4D8] hover:text-white hover:bg-[#23232C] transition-colors cursor-pointer whitespace-nowrap"
          >
            Select all
          </button>
          <button
            type="button"
            onClick={() => setShowAddForm((prev) => !prev)}
            className="inline-flex items-center gap-1 h-8 px-3 rounded-lg bg-[#23232C] border border-[#343440] text-xs font-medium text-white hover:border-[#52525E] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Custom AI</span>
          </button>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto px-4 sm:px-6 py-6">
        <div className="max-w-3xl mx-auto space-y-5">
          <div className="text-center sm:text-left">
            <h2 className="text-xl sm:text-2xl font-bold text-white">
              Choose the AIs you want in your hub
            </h2>
            <p className="text-sm text-[#A1A1AA] mt-1">
              All major web chatbots are enabled by default. Uncheck any you don&apos;t use—the Login Wizard will walk through every selected account.
            </p>
          </div>

          {showAddForm && (
            <AddCustomAiForm
              onAdd={(name, url, host) => {
                onAddCustomAi(name, url, host);
                setShowAddForm(false);
              }}
              onCancel={() => setShowAddForm(false)}
            />
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {allProviders.map((provider) => {
              const checked = enabledIds.includes(provider.id);
              return (
                <button
                  key={provider.id}
                  type="button"
                  role="checkbox"
                  aria-checked={checked}
                  onClick={() => onToggleProvider(provider.id)}
                  className={`flex items-center justify-between gap-3 p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                    checked
                      ? 'bg-[#1B1517] border-[#E53935]/60 text-white'
                      : 'bg-[#17171D] border-[#282832] text-[#A1A1AA] hover:border-[#3A3A47]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                        checked ? 'bg-[#E53935]/15 text-[#E53935]' : 'bg-[#0D0D10] text-[#71717A]'
                      }`}
                    >
                      <ProviderIcon providerId={provider.id} className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold truncate">
                        {provider.name}
                      </div>
                      <div className="text-[11px] font-mono text-[#71717A] truncate">
                        {provider.host}
                      </div>
                    </div>
                  </div>

                  <span
                    className={`w-5 h-5 rounded-md flex items-center justify-center border shrink-0 transition-colors ${
                      checked
                        ? 'bg-[#E53935] border-[#E53935] text-white'
                        : 'bg-[#0D0D10] border-[#3F3F4E]'
                    }`}
                  >
                    {checked && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </main>

      <footer className="bg-[#17171D] border-t border-[#282832] px-4 sm:px-6 py-4 shrink-0">
        <div className="max-w-3xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
          <span className="text-xs text-[#A1A1AA] tabular-nums">
            {enabledIds.length === 0
              ? 'Select at least 1 AI to continue.'
              : `Next: step through logging into ${enabledIds.length} ${enabledIds.length === 1 ? 'AI' : 'AIs'}.`}
          </span>
          <button
            type="button"
            disabled={enabledIds.length === 0}
            onClick={onContinue}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 h-11 px-6 rounded-xl bg-[#E53935] text-sm font-semibold text-white hover:bg-[#EF5350] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
          >
            <span>Continue to Account Logins</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </footer>
    </div>
  );
}
