import { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  ShieldCheck,
} from 'lucide-react';
import {
  AccountLoginMap,
  AiProviderConfig,
  AiProviderId,
} from '../types';
import { resolveProviderConfig } from '../utils/relayEngine';
import { ProviderIcon } from './ProviderIcon';

interface LoginWizardProps {
  providers: Record<string, AiProviderConfig>;
  enabledIds: AiProviderId[];
  accounts: AccountLoginMap;
  singleProvider?: AiProviderId | null;
  onMarkSignedIn: (providerId: AiProviderId) => void;
  onMarkSkipped: (providerId: AiProviderId) => void;
  onFinish: () => void;
  onCancel?: () => void;
}

export function LoginWizard({
  providers,
  enabledIds,
  accounts,
  singleProvider = null,
  onMarkSignedIn,
  onMarkSkipped,
  onFinish,
  onCancel,
}: LoginWizardProps) {
  const sequence: AiProviderId[] = singleProvider
    ? [singleProvider]
    : enabledIds.length > 0
      ? enabledIds
      : ['gemini'];
  const [stepIdx, setStepIdx] = useState(0);
  const [completed, setCompleted] = useState(false);

  const currentProviderId = sequence[Math.min(stepIdx, sequence.length - 1)];
  const provider = resolveProviderConfig(currentProviderId, providers);
  const progressPercent = completed
    ? 100
    : Math.round(((stepIdx + 1) / sequence.length) * 100);

  const connectedCount = sequence.filter(
    (pid) => accounts[pid] === 'connected',
  ).length;

  const advance = () => {
    if (singleProvider) {
      onFinish();
      return;
    }
    if (stepIdx < sequence.length - 1) {
      setStepIdx((prev) => prev + 1);
    } else {
      setCompleted(true);
    }
  };

  if (completed) {
    const allConnected = connectedCount === sequence.length;
    return (
      <div className="min-h-dvh flex flex-col items-center justify-center bg-[#0D0D10] text-[#F5F5F7] px-6 py-10 stage-enter">
        <div className="w-full max-w-md rounded-2xl bg-[#17171D] border border-[#282832] p-7 text-center">
          <div className="w-14 h-14 rounded-2xl bg-emerald-500/12 border border-emerald-500/30 flex items-center justify-center mx-auto mb-5">
            {allConnected ? (
              <CheckCircle2 className="w-7 h-7 text-emerald-400" aria-hidden="true" />
            ) : (
              <ShieldCheck className="w-7 h-7 text-[#E53935]" aria-hidden="true" />
            )}
          </div>
          <h1 className="text-2xl font-bold text-white mb-2">
            {allConnected ? 'All Accounts Connected!' : 'Setup Saved'}
          </h1>
          <p className="text-sm text-[#A1A1AA] mb-6 leading-relaxed">
            {allConnected
              ? `All ${sequence.length} selected AI accounts are ready inside your hub.`
              : `${connectedCount} of ${sequence.length} accounts connected. You can sign in to skipped accounts anytime from the Main Menu or Settings.`}
          </p>

          <div className="max-h-64 overflow-y-auto divide-y divide-[#282832] rounded-xl bg-[#0D0D10] border border-[#282832] mb-6 text-left">
            {sequence.map((pid) => {
              const cfg = resolveProviderConfig(pid, providers);
              const isConnected = accounts[pid] === 'connected';
              return (
                <div
                  key={pid}
                  className="flex items-center justify-between px-4 py-2.5 text-sm"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <ProviderIcon providerId={pid} className="w-4 h-4 text-[#D4D4D8] shrink-0" />
                    <span className="font-medium text-white truncate">{cfg.name}</span>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1.5 text-xs font-medium shrink-0 ${
                      isConnected ? 'text-emerald-400' : 'text-red-400'
                    }`}
                  >
                    {isConnected ? (
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <AlertCircle className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    {isConnected ? 'Connected' : 'Not Signed In'}
                  </span>
                </div>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onFinish}
            className="w-full inline-flex items-center justify-center gap-2 h-12 rounded-xl bg-[#E53935] text-sm font-semibold text-white hover:bg-[#EF5350] transition-colors cursor-pointer"
          >
            <span>Go to Main Menu</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh flex flex-col bg-[#0D0D10] text-[#F5F5F7] stage-enter">
      {/* Top Progress Bar */}
      <header className="bg-[#17171D] border-b border-[#282832] shrink-0">
        <div className="flex items-center justify-between gap-3 px-4 sm:px-6 h-14">
          <div className="flex items-center gap-3 min-w-0">
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                aria-label="Cancel login wizard and return"
                className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-[#A1A1AA] hover:text-white hover:bg-[#23232C] transition-colors shrink-0 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
            <div className="min-w-0">
              <h1 className="text-sm font-semibold text-white truncate">
                {singleProvider
                  ? `Reconnect ${provider.name}`
                  : `Account ${stepIdx + 1} of ${sequence.length}: Sign in to ${provider.name}`}
              </h1>
              <p className="text-[11px] font-mono text-[#A1A1AA] truncate">
                {provider.url}
              </p>
            </div>
          </div>

          {!singleProvider && (
            <button
              type="button"
              onClick={() => setCompleted(true)}
              className="text-xs font-medium text-[#A1A1AA] hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Finish setup
            </button>
          )}
        </div>
        <div className="h-1 w-full bg-[#24242E]">
          <div
            className="h-full bg-[#E53935] transition-all duration-300"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </header>

      {/* Embedded WebView Login Canvas */}
      <main className="flex-1 flex flex-col items-center justify-center px-6 py-8">
        <div className="w-full max-w-xl rounded-2xl bg-[#17171D] border border-[#282832] p-6 sm:p-8 text-center">
          <div className="w-16 h-16 rounded-2xl bg-[#0D0D10] border border-[#282832] flex items-center justify-center mx-auto mb-5">
            <ProviderIcon providerId={currentProviderId} className="w-8 h-8 text-[#E53935]" />
          </div>

          <h2 className="text-xl font-bold text-white mb-2">
            Sign in to {provider.name}
          </h2>
          <p className="text-sm text-[#A1A1AA] leading-relaxed max-w-md mx-auto mb-6">
            In the native Android app, this panel hosts a persistent WebView pointed straight at{' '}
            <span className="font-mono text-xs text-[#E4E4E7]">{provider.host}</span> with
            cookies flushed automatically. Open {provider.name} below to sign in, then confirm.
          </p>

          <a
            href={provider.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-xl bg-[#23232C] border border-[#343440] text-sm font-medium text-white hover:border-[#52525E] transition-colors mb-4"
          >
            <span>Open {provider.name} Login</span>
            <ExternalLink className="w-4 h-4" aria-hidden="true" />
          </a>

          <p className="text-xs text-[#71717A]">
            Cleaned User-Agent removes <span className="font-mono">; wv</span> and{' '}
            <span className="font-mono">Version/x.x</span> so logins succeed inside Android WebView.
          </p>
        </div>
      </main>

      {/* Bottom Action Bar */}
      <footer className="bg-[#17171D] border-t border-[#282832] px-4 sm:px-6 py-4 shrink-0">
        <div className="max-w-xl mx-auto flex flex-col sm:flex-row items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              onMarkSkipped(currentProviderId);
              advance();
            }}
            className="w-full sm:w-auto h-12 px-5 rounded-xl text-sm font-medium text-[#A1A1AA] hover:text-white hover:bg-[#23232C] transition-colors cursor-pointer whitespace-nowrap"
          >
            Skip for now
          </button>

          <button
            type="button"
            onClick={() => {
              onMarkSignedIn(currentProviderId);
              advance();
            }}
            className="w-full sm:flex-1 inline-flex items-center justify-center gap-2 h-12 px-6 rounded-xl bg-[#E53935] text-sm font-semibold text-white hover:bg-[#EF5350] transition-colors cursor-pointer whitespace-nowrap"
          >
            <span>
              {singleProvider
                ? "I'm Signed In — Save"
                : stepIdx < sequence.length - 1
                  ? "I'm Signed In → Next"
                  : "I'm Signed In — Finish"}
            </span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </footer>
    </div>
  );
}
