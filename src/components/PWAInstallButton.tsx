import { useState } from 'react';
import { Check, Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'card';
}

export function PWAInstallButton({ variant = 'compact' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (variant === 'card') {
    return (
      <>
        <div className="rounded-2xl bg-[#121217] border border-[#22222B] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-[#2563EB]/15 border border-[#2563EB]/35 text-[#60A5FA] flex items-center justify-center shrink-0">
              <Smartphone className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-white">
                Install as Android App
              </div>
              <p className="text-xs text-zinc-400">
                {isInstalled
                  ? 'Running in standalone app mode on your device.'
                  : 'Add AI Relay Studio to your home screen for full-screen launch and offline shell access.'}
              </p>
            </div>
          </div>

          {isInstalled ? (
            <span className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs font-medium text-emerald-400 shrink-0">
              <Check className="w-3.5 h-3.5" />
              Installed
            </span>
          ) : isInstallable ? (
            <button
              type="button"
              onClick={() => void install()}
              data-testid="install-app-btn"
              className="inline-flex items-center justify-center gap-1.5 h-9 px-4 rounded-lg bg-[#2563EB] hover:bg-[#3B82F6] text-xs font-semibold text-white cursor-pointer shrink-0 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Install App</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setShowGuide(true)}
              data-testid="install-guide-btn"
              className="inline-flex items-center justify-center gap-1.5 h-9 px-4 rounded-lg bg-[#2563EB] hover:bg-[#3B82F6] text-xs font-semibold text-white cursor-pointer shrink-0 transition-colors"
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>{isIOS ? 'Install on iOS' : isAndroid ? 'How to Install' : 'Install Guide'}</span>
            </button>
          )}
        </div>

        {showGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
            <div className="w-full max-w-sm rounded-2xl bg-[#121217] border border-[#22222B] p-5 space-y-4 shadow-2xl">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-white">
                  {isIOS ? 'Install on iPhone / iPad' : 'Install on Android'}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  aria-label="Close install instructions"
                  className="text-zinc-500 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              {isIOS ? (
                <ol className="text-sm text-zinc-300 space-y-2 list-decimal list-inside leading-relaxed">
                  <li>Tap the <strong>Share</strong> button in Safari.</li>
                  <li>Scroll down and tap <strong>Add to Home Screen</strong>.</li>
                  <li>Tap <strong>Add</strong> to launch full-screen.</li>
                </ol>
              ) : (
                <ol className="text-sm text-zinc-300 space-y-2 list-decimal list-inside leading-relaxed">
                  <li>Open this page in <strong>Chrome</strong> on Android.</li>
                  <li>Tap the <strong>three-dot menu</strong> in the top right.</li>
                  <li>Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.</li>
                  <li>Launch <strong>AI Relay</strong> from your app drawer with no browser bar.</li>
                </ol>
              )}
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="w-full h-10 rounded-xl bg-[#2563EB] hover:bg-[#3B82F6] text-sm font-semibold text-white cursor-pointer"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  // Compact header button (only shown when native prompt fires or on mobile)
  if (isInstalled || !isInstallable) {
    return null;
  }

  return (
    <button
      type="button"
      onClick={() => void install()}
      data-testid="header-install-btn"
      className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#2563EB] hover:bg-[#3B82F6] text-xs font-semibold text-white cursor-pointer transition-colors whitespace-nowrap"
    >
      <Download className="w-3.5 h-3.5" />
      <span>Install</span>
    </button>
  );
}
