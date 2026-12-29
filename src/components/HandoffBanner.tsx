import { ArrowRight, Check, ClipboardCopy, X } from 'lucide-react';
import { AiProviderConfig, HandoffBannerState } from '../types';
import { resolveProviderConfig } from '../utils/relayEngine';

interface HandoffBannerProps {
  banner: HandoffBannerState;
  providers: Record<string, AiProviderConfig>;
  onPasteAndContinue: () => void;
  onCopy: () => void;
  onDismiss: () => void;
}

export function HandoffBanner({
  banner,
  providers,
  onPasteAndContinue,
  onCopy,
  onDismiss,
}: HandoffBannerProps) {
  const from = resolveProviderConfig(banner.fromProvider, providers);
  const to = resolveProviderConfig(banner.toProvider, providers);

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="handoff-banner"
      className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-2.5 bg-[#1C1214] border-b border-[#DC2626]/40"
    >
      <div className="flex items-center gap-2.5 min-w-0 text-xs sm:text-sm">
        <span className="inline-flex items-center gap-1.5 font-semibold text-[#F4F4F5] whitespace-nowrap">
          {from.name}
          <ArrowRight className="w-3.5 h-3.5 text-[#EF4444]" aria-hidden="true" />
          {to.name}
        </span>
        <span className="text-[#52525B]" aria-hidden="true">
          ·
        </span>
        <span className="text-[#D4D4D8] truncate">
          {banner.mode === 'team' && banner.roleLabel
            ? `Team step ready for ${banner.roleLabel}`
            : 'Continuation prompt ready'}
          {banner.copiedToClipboard && (
            <span className="text-emerald-400 inline-flex items-center gap-1 ml-2">
              <Check className="w-3 h-3" aria-hidden="true" />
              Copied
            </span>
          )}
        </span>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onCopy}
          aria-label="Copy continuation prompt to clipboard"
          className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md bg-[#1C1C21] border border-[#2F2F37] text-xs font-medium text-[#E4E4E7] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ClipboardCopy className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Copy</span>
        </button>
        <button
          type="button"
          onClick={onPasteAndContinue}
          className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-md bg-[#DC2626] text-xs font-semibold text-white hover:bg-[#EF4444] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span>Paste & Continue</span>
        </button>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss handoff banner"
          className="inline-flex items-center justify-center w-8 h-8 rounded-md text-[#A1A1AA] hover:text-white hover:bg-[#26262C] transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
