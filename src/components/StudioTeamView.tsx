import { useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Film,
  Loader2,
  Play,
} from 'lucide-react';
import {
  EndpointMap,
  PROVIDERS,
  ProviderId,
  TeamPresetId,
  TeamStep,
} from '../types';
import { createTeamPresetSteps, isProviderReady } from '../utils/studioMath';
import { streamProviderReply } from '../utils/aiClient';
import { ProviderIcon } from './ProviderIcon';

interface StudioTeamViewProps {
  endpoints: EndpointMap;
  geminiReady: boolean;
  onSendToVideoEditor: (finalOutput: string) => void;
}

const PRESETS: Array<{ id: TeamPresetId; label: string }> = [
  { id: 'video', label: 'Video Script Team' },
  { id: 'code', label: 'Code & Fix Team' },
  { id: 'custom', label: 'Custom' },
];

export function StudioTeamView({
  endpoints,
  geminiReady,
  onSendToVideoEditor,
}: StudioTeamViewProps) {
  const [preset, setPreset] = useState<TeamPresetId>('video');
  const [steps, setSteps] = useState<TeamStep[]>(() => createTeamPresetSteps('video'));
  const [brief, setBrief] = useState('');
  const [isRunning, setIsRunning] = useState(false);
  const [copied, setCopied] = useState(false);

  const finalOutput = steps[2]?.output || steps.filter((s) => s.output).at(-1)?.output || '';

  const handleSelectPreset = (nextPreset: TeamPresetId) => {
    if (isRunning) return;
    setPreset(nextPreset);
    setSteps(createTeamPresetSteps(nextPreset));
  };

  const updateStep = (idx: number, patch: Partial<TeamStep>) => {
    setSteps((prev) => prev.map((s, i) => (i === idx ? { ...s, ...patch } : s)));
  };

  const handleRunTeam = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const cleaned = brief.trim();
    if (!cleaned || isRunning) return;

    setIsRunning(true);
    setSteps((prev) =>
      prev.map((s) => ({ ...s, status: 'idle', output: '', error: undefined })),
    );

    let prevText = '';
    for (let i = 0; i < steps.length; i++) {
      const step = steps[i];
      updateStep(i, { status: 'running', output: '', error: undefined });

      const userPrompt =
        i === 0
          ? `Task: ${cleaned}\n\nYour Role: ${step.role}\nInstructions: ${step.instruction}`
          : `Original Task: ${cleaned}\n\nPrevious Step Output:\n${prevText}\n\nYour Role: ${step.role}\nInstructions: ${step.instruction}\n\nBuild directly on the previous output.`;

      let buffer = '';
      const result = await streamProviderReply({
        providerId: step.providerId,
        messages: [{ role: 'user', content: userPrompt }],
        systemInstruction: `You are executing Step ${i + 1} (${step.role}) inside a 3-step creative pipeline in AI Relay Studio. Be clear, direct, and concise.`,
        endpoint: endpoints[step.providerId],
        onDelta: (chunk) => {
          buffer += chunk;
          updateStep(i, { output: buffer });
        },
      });

      if (!result.ok) {
        updateStep(i, {
          status: 'error',
          error: result.error || 'Step failed. Check Settings → Connections.',
        });
        break;
      }

      prevText = result.text;
      updateStep(i, { status: 'done', output: result.text });
    }

    setIsRunning(false);
  };

  const handleCopyFinal = async () => {
    if (!finalOutput) return;
    try {
      await navigator.clipboard.writeText(finalOutput);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[#09090B]">
      {/* Minimal Header */}
      <div className="min-h-12 px-4 sm:px-5 py-2 border-b border-[#1F1F26] flex flex-wrap items-center justify-between gap-2 shrink-0">
        <span className="text-sm font-semibold text-white tracking-tight">
          Work Together
        </span>
        <div className="flex items-center gap-1.5 overflow-x-auto max-w-full">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => handleSelectPreset(p.id)}
              className={`h-7 px-3 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                preset === p.id
                  ? 'bg-[#2563EB] text-white'
                  : 'bg-[#121217] border border-[#22222B] text-zinc-300 hover:text-white'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* Centered Pipeline Workspace */}
      <div className="flex-1 overflow-y-auto px-5 py-8">
        <div className="max-w-5xl mx-auto space-y-6">
          <div className="text-center space-y-1.5">
            <h1 className="text-2xl font-semibold tracking-tight text-white">
              3-Step AI Pipeline
            </h1>
            <p className="text-sm text-zinc-400">
              Each step passes its output directly to the next model in sequence.
            </p>
          </div>

          {/* 3 Connected Step Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto_1fr_auto_1fr] gap-3 items-stretch">
            {steps.map((step, idx) => {
              const ready = isProviderReady(step.providerId, endpoints, geminiReady);
              return (
                <div key={step.id} className="contents">
                  <div
                    className={`rounded-2xl bg-[#121217] border p-4 flex flex-col gap-3 transition-colors ${
                      step.status === 'running'
                        ? 'border-[#3B82F6]'
                        : step.status === 'done'
                          ? 'border-emerald-500/40'
                          : step.status === 'error'
                            ? 'border-rose-500/50'
                            : 'border-[#22222B]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-mono uppercase tracking-wider text-zinc-500">
                        {step.title}
                      </span>
                      {step.status === 'running' && (
                        <Loader2 className="w-3.5 h-3.5 text-[#3B82F6] animate-spin" />
                      )}
                      {step.status === 'done' && (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                      )}
                    </div>

                    <input
                      type="text"
                      value={step.role}
                      disabled={isRunning}
                      onChange={(e) => updateStep(idx, { role: e.target.value })}
                      aria-label={`${step.title} role`}
                      className="h-9 rounded-lg bg-[#09090B] border border-[#22222B] px-3 text-sm font-semibold text-white focus:outline-none focus:border-[#3B82F6] disabled:opacity-60"
                    />

                    <div className="flex items-center gap-2">
                      <ProviderIcon providerId={step.providerId} className="w-4 h-4 shrink-0" />
                      <select
                        value={step.providerId}
                        disabled={isRunning}
                        onChange={(e) =>
                          updateStep(idx, { providerId: e.target.value as ProviderId })
                        }
                        aria-label={`${step.title} AI model`}
                        className="flex-1 h-8 rounded-lg bg-[#09090B] border border-[#22222B] px-2.5 text-xs text-zinc-200 focus:outline-none focus:border-[#3B82F6] disabled:opacity-60"
                      >
                        {PROVIDERS.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <textarea
                      rows={4}
                      value={step.instruction}
                      disabled={isRunning}
                      onChange={(e) => updateStep(idx, { instruction: e.target.value })}
                      aria-label={`${step.title} instructions`}
                      className="w-full rounded-lg bg-[#09090B] border border-[#22222B] px-2.5 py-2 text-xs text-zinc-400 leading-relaxed focus:outline-none focus:border-[#3B82F6] resize-none disabled:opacity-60"
                    />

                    {!ready && (
                      <span className="text-[11px] text-amber-300">
                        Not configured — add API key in Settings.
                      </span>
                    )}

                    {step.error && (
                      <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-lg px-2.5 py-1.5">
                        {step.error}
                      </p>
                    )}

                    {step.output && (
                      <div className="max-h-36 overflow-y-auto rounded-lg bg-[#09090B] border border-[#1F1F26] p-2.5 text-xs text-zinc-300 leading-relaxed whitespace-pre-wrap">
                        {step.output}
                      </div>
                    )}
                  </div>

                  {idx < steps.length - 1 && (
                    <div className="hidden lg:flex items-center justify-center text-zinc-600">
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Final Output Card */}
          {finalOutput && (
            <div className="rounded-2xl bg-[#121217] border border-[#22222B] p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-white">Final Output</h2>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyFinal()}
                    className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#09090B] border border-[#22222B] text-xs font-medium text-zinc-200 hover:text-white cursor-pointer"
                  >
                    {copied ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Copy
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => onSendToVideoEditor(finalOutput)}
                    className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#2563EB] text-xs font-semibold text-white hover:bg-[#3B82F6] cursor-pointer"
                  >
                    <Film className="w-3.5 h-3.5" />
                    <span>Send to Video Editor</span>
                  </button>
                </div>
              </div>
              <pre className="whitespace-pre-wrap text-sm text-zinc-200 leading-relaxed font-sans max-h-64 overflow-y-auto">
                {finalOutput}
              </pre>
            </div>
          )}
        </div>
      </div>

      {/* Simple Bottom Run Bar */}
      <div className="px-5 py-4 border-t border-[#1F1F26] bg-[#0B0B0E] shrink-0">
        <form onSubmit={handleRunTeam} className="max-w-3xl mx-auto flex items-center gap-2.5">
          <input
            type="text"
            value={brief}
            onChange={(e) => setBrief(e.target.value)}
            placeholder={
              preset === 'video'
                ? 'Describe your video topic (e.g. 15s product teaser for a dark minimalist app)…'
                : preset === 'code'
                  ? 'Describe what to build and review…'
                  : 'Enter your project task for the team…'
            }
            aria-label="Team task input"
            className="flex-1 h-11 rounded-xl bg-[#121217] border border-[#22222B] px-4 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#3B82F6]"
          />
          <button
            type="submit"
            disabled={isRunning || !brief.trim()}
            data-testid="run-team-btn"
            className="inline-flex items-center gap-2 h-11 px-5 rounded-xl bg-[#2563EB] text-sm font-semibold text-white hover:bg-[#3B82F6] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
          >
            {isRunning ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Play className="w-3.5 h-3.5 fill-current" />
            )}
            <span>{isRunning ? 'Running…' : 'Run Team'}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
