import { useState } from 'react';
import {
  ArrowDownToLine,
  ClipboardPaste,
  ExternalLink,
  X,
} from 'lucide-react';
import { AiProviderConfig } from '../types';
import { getProviderBadgeStyle } from '../utils/relayEngine';
import { ProviderIcon } from './ProviderIcon';

interface PeekWebViewSheetProps {
  open: boolean;
  provider: AiProviderConfig;
  lastExtractedReply: string;
  onCaptureReply: (content: string) => void;
  onClose: () => void;
  onToast: (message: string) => void;
}

export function PeekWebViewSheet({
  open,
  provider,
  lastExtractedReply,
  onCaptureReply,
  onClose,
  onToast,
}: PeekWebViewSheetProps) {
  const [replyDraft, setReplyDraft] = useState(lastExtractedReply);

  if (!open) return null;

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        onToast('Clipboard is empty.');
        return;
      }
      setReplyDraft(text.trim());
      onToast('Pasted reply from clipboard.');
    } catch {
      onToast('Clipboard blocked. Paste directly into the box below.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="peek-webview-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl max-h-[85vh] flex flex-col rounded-t-2xl bg-[#17171D] border-t border-x border-[#282832] shadow-2xl shadow-black/80 overflow-hidden">
        <div className="flex justify-center pt-2.5 pb-1">
          <span className="w-10 h-1 rounded-full bg-[#3F3F4E]" aria-hidden="true" />
        </div>

        <div className="flex items-center justify-between gap-3 px-5 pb-3 border-b border-[#282832]">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${getProviderBadgeStyle(
                provider.id,
              )}`}
            >
              <ProviderIcon providerId={provider.id} className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2 id="peek-webview-title" className="text-sm font-semibold text-white truncate">
                Peek Live WebView — {provider.name}
              </h2>
              <p className="text-[11px] font-mono text-[#A1A1AA] truncate">
                {provider.url}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Peek Live WebView sheet"
            className="inline-flex items-center justify-center w-8 h-8 rounded-md text-[#A1A1AA] hover:text-white hover:bg-[#23232C] cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          <div className="rounded-xl bg-[#0D0D10] border border-[#282832] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="text-xs font-semibold text-white">
                Need to complete a CAPTCHA or login?
              </div>
              <p className="text-xs text-[#A1A1AA] leading-relaxed">
                On Android, interact directly with the live WebView right here. In this browser preview, launch {provider.name} in a new tab, copy its latest reply, and pull it back below.
              </p>
            </div>
            <a
              href={provider.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#23232C] border border-[#343440] text-xs font-medium text-white hover:border-[#52525E] whitespace-nowrap shrink-0"
            >
              <span>Open {provider.shortName}</span>
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="peek-capture-input"
                className="text-xs font-medium text-[#D4D4D8]"
              >
                Captured / Latest Reply from {provider.name}
              </label>
              <button
                type="button"
                onClick={handlePaste}
                className="inline-flex items-center gap-1 text-xs text-[#D4D4D8] hover:text-white cursor-pointer"
              >
                <ClipboardPaste className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Paste clipboard</span>
              </button>
            </div>
            <textarea
              id="peek-capture-input"
              rows={5}
              value={replyDraft}
              onChange={(event) => setReplyDraft(event.target.value)}
              placeholder={`Paste or edit the latest response from ${provider.name}...`}
              className="w-full rounded-xl bg-[#0D0D10] border border-[#282832] px-3.5 py-3 text-sm text-white placeholder:text-[#71717A] focus:outline-none focus:border-[#E53935]"
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-[#282832] bg-[#121217]">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-4 rounded-lg text-xs font-medium text-[#D4D4D8] hover:text-white hover:bg-[#1F1F27] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!replyDraft.trim()}
            onClick={() => {
              onCaptureReply(replyDraft.trim());
              onClose();
            }}
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-[#E53935] text-xs font-semibold text-white hover:bg-[#EF5350] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <ArrowDownToLine className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Capture Last Reply into Thread</span>
          </button>
        </div>
      </div>
    </div>
  );
}
