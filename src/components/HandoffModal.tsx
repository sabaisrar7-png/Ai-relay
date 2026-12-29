import { useMemo, useState } from 'react';
import {
  ArrowRight,
  ClipboardPaste,
  Clock,
  RefreshCw,
  X,
} from 'lucide-react';
import {
  AiProviderConfig,
  AiProviderId,
  CooldownMap,
  ProjectRecord,
} from '../types';
import {
  formatCooldownRemaining,
  formatHandoffPrompt,
  isProviderOnCooldown,
  pickNextProvider,
  resolveProviderConfig,
  syncFallbackOrder,
} from '../utils/relayEngine';
import { ProviderIcon } from './ProviderIcon';

interface HandoffModalProps {
  open: boolean;
  providers: Record<string, AiProviderConfig>;
  enabledIds: AiProviderId[];
  sourceProvider: AiProviderId;
  project: ProjectRecord;
  initialTranscript: string;
  cooldowns: CooldownMap;
  defaultCooldownHours: number;
  now: number;
  onClose: () => void;
  onConfirm: (payload: {
    targetProvider: AiProviderId;
    prompt: string;
    markSourceCooldown: boolean;
    transcript: string;
  }) => void;
  onToast: (message: string) => void;
}

export function HandoffModal({
  open,
  providers,
  enabledIds,
  sourceProvider,
  project,
  initialTranscript,
  cooldowns,
  defaultCooldownHours,
  now,
  onClose,
  onConfirm,
  onToast,
}: HandoffModalProps) {
  const [transcript, setTranscript] = useState(initialTranscript);
  const [markSourceCooldown, setMarkSourceCooldown] = useState(true);
  const [manualTarget, setManualTarget] = useState<AiProviderId | null>(null);

  const syncedOrder = useMemo(
    () => syncFallbackOrder(project.fallbackOrder, enabledIds),
    [project.fallbackOrder, enabledIds],
  );

  const autoTarget = useMemo(
    () =>
      pickNextProvider(
        sourceProvider,
        syncedOrder,
        cooldowns,
        now,
        enabledIds,
      ),
    [sourceProvider, syncedOrder, cooldowns, now, enabledIds],
  );

  const targetProvider = manualTarget ?? autoTarget;
  const sourceConfig = resolveProviderConfig(sourceProvider, providers);

  const skippedProviders = useMemo(
    () =>
      syncedOrder.filter(
        (id) => id !== sourceProvider && isProviderOnCooldown(id, cooldowns, now),
      ),
    [syncedOrder, sourceProvider, cooldowns, now],
  );

  const packagedPrompt = useMemo(() => {
    const dest = targetProvider ?? sourceProvider;
    return formatHandoffPrompt({
      projectGoal: project.goal,
      contextLog: project.contextLog,
      recentTranscript: transcript,
      sourceProvider,
      targetProvider: dest,
      providers,
    });
  }, [
    project.goal,
    project.contextLog,
    transcript,
    sourceProvider,
    targetProvider,
    providers,
  ]);

  if (!open) return null;

  const handlePasteTranscript = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        onToast('Clipboard is empty.');
        return;
      }
      setTranscript(text.trim());
      onToast('Pasted transcript from clipboard.');
    } catch {
      onToast('Clipboard blocked by browser. Paste directly into the box below.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="handoff-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl bg-[#17171D] border border-[#282832] shadow-2xl shadow-black/60 overflow-hidden">
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-[#282832]">
          <div>
            <h2
              id="handoff-modal-title"
              className="text-base font-semibold text-white"
            >
              Auto Handoff from {sourceConfig.name}
            </h2>
            <p className="text-xs text-[#A1A1AA] mt-0.5">
              Packages your project goal, saved checkpoints, and recent chat into a continuation prompt.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close handoff dialog"
            className="inline-flex items-center justify-center w-8 h-8 rounded-md text-[#A1A1AA] hover:text-white hover:bg-[#23232C] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {/* Routing preview across all enabled AIs */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#D4D4D8]">
                Target AI ({syncedOrder.length} enabled in fallback order)
              </span>
              {skippedProviders.length > 0 && (
                <span className="inline-flex items-center gap-1 text-xs text-amber-400 tabular-nums">
                  <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                  Skipping{' '}
                  {skippedProviders
                    .map((id) => resolveProviderConfig(id, providers).shortName)
                    .join(', ')}{' '}
                  (cooldown)
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-48 overflow-y-auto pr-1">
              {syncedOrder.map((providerId, index) => {
                const cfg = resolveProviderConfig(providerId, providers);
                const isSource = providerId === sourceProvider;
                const cd = cooldowns[providerId];
                const isCooling = Boolean(cd && cd.expiresAt > now);
                const isSelected = targetProvider === providerId && !isSource;

                return (
                  <button
                    key={providerId}
                    type="button"
                    disabled={isSource}
                    onClick={() => setManualTarget(providerId)}
                    className={`flex flex-col items-start gap-1 px-3 py-2 rounded-lg border text-left transition-colors ${
                      isSource
                        ? 'bg-[#0D0D10]/50 border-[#282832] opacity-45 cursor-not-allowed'
                        : isSelected
                          ? 'bg-[#E53935]/12 border-[#E53935] text-white cursor-pointer'
                          : 'bg-[#1F1F27] border-[#282832] text-[#D4D4D8] hover:border-[#3F3F4E] cursor-pointer'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 w-full">
                      <ProviderIcon providerId={providerId} className="w-3.5 h-3.5 shrink-0" />
                      <span className="text-xs font-semibold truncate">
                        {index + 1}. {cfg.shortName}
                      </span>
                    </div>
                    <span className="text-[11px] text-[#A1A1AA] tabular-nums">
                      {isSource
                        ? 'Current (limit)'
                        : isCooling && cd
                          ? `CD ${formatCooldownRemaining(cd.expiresAt, now)}`
                          : isSelected
                            ? 'Selected next'
                            : 'Available'}
                    </span>
                  </button>
                );
              })}
            </div>

            {!targetProvider && (
              <p className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-lg px-3 py-2">
                All other enabled AI tabs are on cooldown. Pick one above to override, or clear a timer in Settings.
              </p>
            )}
          </div>

          {/* Extracted recent chat fallback box */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="handoff-transcript-input"
                className="text-xs font-medium text-[#D4D4D8]"
              >
                Extracted Recent Conversation
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setTranscript(initialTranscript)}
                  className="inline-flex items-center gap-1 text-xs text-[#A1A1AA] hover:text-white transition-colors cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" aria-hidden="true" />
                  Re-extract
                </button>
                <button
                  type="button"
                  onClick={handlePasteTranscript}
                  className="inline-flex items-center gap-1 text-xs text-[#D4D4D8] hover:text-white transition-colors cursor-pointer"
                >
                  <ClipboardPaste className="w-3 h-3" aria-hidden="true" />
                  Paste clipboard
                </button>
              </div>
            </div>
            <textarea
              id="handoff-transcript-input"
              value={transcript}
              onChange={(event) => setTranscript(event.target.value)}
              rows={4}
              placeholder="If a site blocks DOM extraction, paste the last few messages here..."
              className="w-full rounded-lg bg-[#0D0D10] border border-[#282832] px-3 py-2.5 text-xs font-mono text-[#E4E4E7] placeholder:text-[#71717A] focus:outline-none focus:border-[#E53935]"
            />
          </div>

          {/* Cooldown option */}
          <label className="flex items-center gap-2.5 text-xs text-[#D4D4D8] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={markSourceCooldown}
              onChange={(event) => setMarkSourceCooldown(event.target.checked)}
              className="w-4 h-4 rounded accent-[#E53935]"
            />
            <span>
              Mark <strong className="text-white">{sourceConfig.name}</strong> on cooldown for{' '}
              {defaultCooldownHours} {defaultCooldownHours === 1 ? 'hour' : 'hours'} so future handoffs skip it
            </span>
          </label>

          {/* Packaged prompt preview */}
          <div className="space-y-1.5">
            <span className="text-xs font-medium text-[#D4D4D8]">
              Continuation Prompt Preview
            </span>
            <pre className="w-full max-h-40 overflow-y-auto whitespace-pre-wrap rounded-lg bg-[#0D0D10] border border-[#282832] px-3 py-2.5 text-xs font-mono text-[#A1A1AA] leading-relaxed">
              {packagedPrompt}
            </pre>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 px-5 py-3.5 border-t border-[#282832] bg-[#121217]">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-4 rounded-lg text-xs font-medium text-[#D4D4D8] hover:text-white hover:bg-[#1F1F27] transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!targetProvider}
            onClick={() => {
              if (!targetProvider) return;
              onConfirm({
                targetProvider,
                prompt: packagedPrompt,
                markSourceCooldown,
                transcript,
              });
            }}
            className="inline-flex items-center gap-2 h-9 px-4 rounded-lg bg-[#E53935] text-xs font-semibold text-white hover:bg-[#EF5350] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <span>
              {targetProvider
                ? `Copy & Switch to ${resolveProviderConfig(targetProvider, providers).name}`
                : 'Select Target AI'}
            </span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
