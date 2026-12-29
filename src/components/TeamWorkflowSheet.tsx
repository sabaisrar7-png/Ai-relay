import { useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  Radio,
  Send,
  Workflow,
  X,
} from 'lucide-react';
import {
  AiProviderConfig,
  AiProviderId,
  ProjectRecord,
  TeamStepConfig,
} from '../types';
import { resolveProviderConfig } from '../utils/relayEngine';
import { ProviderIcon } from './ProviderIcon';

interface TeamWorkflowSheetProps {
  open: boolean;
  providers: Record<string, AiProviderConfig>;
  enabledIds: AiProviderId[];
  project: ProjectRecord;
  activeProvider: AiProviderId;
  activeStepIndex: number;
  onClose: () => void;
  onUpdateStep: (stepIndex: number, patch: Partial<TeamStepConfig>) => void;
  onStartStep: (stepIndex: number, initialBrief: string) => void;
  onPassOutputToNext: (currentStepIndex: number) => void;
  onBroadcastSingle: (providerId: AiProviderId, prompt: string) => void;
  onBroadcastAll: (prompt: string) => void;
}

export function TeamWorkflowSheet({
  open,
  providers,
  enabledIds,
  project,
  activeProvider,
  activeStepIndex,
  onClose,
  onUpdateStep,
  onStartStep,
  onPassOutputToNext,
  onBroadcastSingle,
  onBroadcastAll,
}: TeamWorkflowSheetProps) {
  const [sheetTab, setSheetTab] = useState<'pipeline' | 'broadcast'>('pipeline');
  const [initialBrief, setInitialBrief] = useState('');
  const [broadcastText, setBroadcastText] = useState('');

  if (!open) return null;

  const isLastStep = activeStepIndex >= project.teamSteps.length - 1;
  const nextStep = !isLastStep ? project.teamSteps[activeStepIndex + 1] : null;
  const activeConfig = resolveProviderConfig(activeProvider, providers);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="team-sheet-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-3xl max-h-[82vh] flex flex-col rounded-t-2xl bg-[#17171D] border-t border-x border-[#282832] shadow-2xl shadow-black/80 overflow-hidden">
        {/* Grab handle */}
        <div className="flex justify-center pt-2.5 pb-1">
          <span className="w-10 h-1 rounded-full bg-[#3F3F4E]" aria-hidden="true" />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 px-5 pb-3 border-b border-[#282832]">
          <div className="flex items-center gap-3 min-w-0">
            <h2
              id="team-sheet-title"
              className="text-base font-semibold text-white whitespace-nowrap"
            >
              Team Workflow
            </h2>
            <div
              className="inline-flex items-center gap-1 p-0.5 rounded-md bg-[#0D0D10] border border-[#282832]"
              role="tablist"
              aria-label="Team workflow modes"
            >
              <button
                type="button"
                role="tab"
                aria-selected={sheetTab === 'pipeline'}
                onClick={() => setSheetTab('pipeline')}
                className={`inline-flex items-center gap-1.5 h-7 px-3 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  sheetTab === 'pipeline'
                    ? 'bg-[#282832] text-white'
                    : 'text-[#A1A1AA] hover:text-white'
                }`}
              >
                <Workflow className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Relay Pipeline</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={sheetTab === 'broadcast'}
                onClick={() => setSheetTab('broadcast')}
                className={`inline-flex items-center gap-1.5 h-7 px-3 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  sheetTab === 'broadcast'
                    ? 'bg-[#282832] text-white'
                    : 'text-[#A1A1AA] hover:text-white'
                }`}
              >
                <Radio className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Broadcast Pad</span>
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Collapse team workflow sheet"
            className="inline-flex items-center gap-1 h-8 px-2.5 rounded-md text-xs text-[#A1A1AA] hover:text-white hover:bg-[#23232C] transition-colors cursor-pointer"
          >
            <ChevronDown className="w-4 h-4" aria-hidden="true" />
            <span className="hidden sm:inline">Close</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {sheetTab === 'pipeline' ? (
            <div className="space-y-4">
              {/* Role pipeline grid with ALL enabled AIs in picker */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {project.teamSteps.map((step, index) => {
                  const isCurrent = index === activeStepIndex;
                  const stepCfg = resolveProviderConfig(step.providerId, providers);
                  const selectableIds = enabledIds.includes(step.providerId)
                    ? enabledIds
                    : [step.providerId, ...enabledIds];

                  return (
                    <div
                      key={step.id}
                      className={`rounded-xl p-3.5 border space-y-2.5 transition-colors ${
                        isCurrent
                          ? 'bg-[#211517] border-[#E53935]/60'
                          : 'bg-[#0D0D10] border-[#282832]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-mono text-[#A1A1AA] tabular-nums">
                          Step {index + 1}
                        </span>
                        {isCurrent && (
                          <span className="text-[11px] font-medium text-[#E53935]">
                            Active
                          </span>
                        )}
                      </div>

                      <input
                        type="text"
                        value={step.roleName}
                        onChange={(event) =>
                          onUpdateStep(index, { roleName: event.target.value })
                        }
                        aria-label={`Step ${index + 1} role name`}
                        className="w-full h-8 rounded-md bg-[#17171D] border border-[#282832] px-2.5 text-xs font-semibold text-white focus:outline-none focus:border-[#E53935]"
                      />

                      <select
                        value={step.providerId}
                        onChange={(event) =>
                          onUpdateStep(index, {
                            providerId: event.target.value,
                          })
                        }
                        aria-label={`Step ${index + 1} assigned AI`}
                        className="w-full h-8 rounded-md bg-[#17171D] border border-[#282832] px-2 text-xs text-[#E4E4E7] focus:outline-none focus:border-[#E53935]"
                      >
                        {selectableIds.map((pid) => (
                          <option key={pid} value={pid}>
                            {resolveProviderConfig(pid, providers).name}
                          </option>
                        ))}
                      </select>

                      <textarea
                        rows={2}
                        value={step.instruction}
                        onChange={(event) =>
                          onUpdateStep(index, { instruction: event.target.value })
                        }
                        aria-label={`Step ${index + 1} instructions`}
                        className="w-full rounded-md bg-[#17171D] border border-[#282832] px-2.5 py-1.5 text-[11px] text-[#A1A1AA] leading-relaxed focus:outline-none focus:border-[#E53935]"
                      />

                      <button
                        type="button"
                        onClick={() => onStartStep(index, initialBrief)}
                        className="w-full h-8 rounded-md bg-[#23232C] border border-[#343440] text-xs font-medium text-white hover:border-[#52525E] transition-colors cursor-pointer"
                      >
                        Load into {stepCfg.shortName}
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Brief input */}
              <div className="space-y-1.5">
                <label
                  htmlFor="team-initial-brief"
                  className="text-xs font-medium text-[#D4D4D8]"
                >
                  Task Brief for Step 1 (optional when continuing an active thread)
                </label>
                <textarea
                  id="team-initial-brief"
                  rows={2}
                  value={initialBrief}
                  onChange={(event) => setInitialBrief(event.target.value)}
                  placeholder="Describe what the team should plan, build, and review..."
                  className="w-full rounded-lg bg-[#0D0D10] border border-[#282832] px-3 py-2 text-xs text-white placeholder:text-[#71717A] focus:outline-none focus:border-[#E53935]"
                />
              </div>

              {/* Primary pipeline action */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#282832]">
                <span className="text-xs text-[#A1A1AA]">
                  Grabs latest output from{' '}
                  <strong className="text-white">{activeConfig.name}</strong>,
                  saves it to the Context Log, and prepares the next role.
                </span>
                <button
                  type="button"
                  onClick={() => onPassOutputToNext(activeStepIndex)}
                  className="inline-flex items-center gap-2 h-9 px-4 rounded-lg bg-[#E53935] text-xs font-semibold text-white hover:bg-[#EF5350] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>
                    {nextStep
                      ? `Pass Output to Next AI (${nextStep.roleName})`
                      : 'Restart Pipeline from Step 1'}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <label
                  htmlFor="broadcast-pad-input"
                  className="block text-xs font-medium text-[#D4D4D8] mb-1.5"
                >
                  Broadcast Prompt Pad
                </label>
                <textarea
                  id="broadcast-pad-input"
                  rows={4}
                  value={broadcastText}
                  onChange={(event) => setBroadcastText(event.target.value)}
                  placeholder="Write one prompt to jump across any enabled AI quickly..."
                  className="w-full rounded-xl bg-[#0D0D10] border border-[#282832] px-3.5 py-3 text-sm text-white placeholder:text-[#71717A] focus:outline-none focus:border-[#E53935]"
                />
              </div>

              <div className="space-y-3">
                <div className="flex items-center gap-2 overflow-x-auto pb-1">
                  {enabledIds.map((pid) => {
                    const cfg = resolveProviderConfig(pid, providers);
                    return (
                      <button
                        key={pid}
                        type="button"
                        disabled={!broadcastText.trim()}
                        onClick={() => onBroadcastSingle(pid, broadcastText)}
                        className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-[#23232C] border border-[#343440] text-xs font-medium text-[#E4E4E7] hover:text-white hover:border-[#52525E] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <ProviderIcon providerId={pid} className="w-3.5 h-3.5" />
                        <span>{cfg.shortName}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center justify-end gap-2">
                  {broadcastText && (
                    <button
                      type="button"
                      onClick={() => setBroadcastText('')}
                      aria-label="Clear broadcast prompt"
                      className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-[#A1A1AA] hover:text-white hover:bg-[#23232C] cursor-pointer"
                    >
                      <X className="w-4 h-4" aria-hidden="true" />
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={!broadcastText.trim()}
                    onClick={() => {
                      onBroadcastAll(broadcastText);
                      setBroadcastText('');
                    }}
                    className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-[#E53935] text-xs font-semibold text-white hover:bg-[#EF5350] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Queue to All {enabledIds.length} Enabled AIs</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
