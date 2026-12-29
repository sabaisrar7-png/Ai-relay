import { useState } from 'react';
import { ClipboardCopy, Download, FileCode2, X } from 'lucide-react';
import { ANDROID_SOURCE_FILES } from '../data/androidSource';

interface AndroidSourceSheetProps {
  open: boolean;
  onClose: () => void;
  onCopyText: (text: string, label: string) => void;
  onToast: (message: string) => void;
}

export function AndroidSourceSheet({
  open,
  onClose,
  onCopyText,
  onToast,
}: AndroidSourceSheetProps) {
  const [selectedIndex, setSelectedIndex] = useState(0);

  if (!open) return null;

  const activeFile = ANDROID_SOURCE_FILES[selectedIndex];

  const handleDownloadBundle = () => {
    const markdown = [
      '# AI Relay Hub — Native Android (Kotlin + Jetpack Compose)',
      '',
      'Drop these files into an Android Studio Empty Activity (Compose) project with DataStore Preferences and kotlinx-serialization-json dependencies.',
      '',
      ...ANDROID_SOURCE_FILES.flatMap((file) => [
        `## \`${file.path}\``,
        '',
        `\`\`\`${file.language}`,
        file.code,
        '```',
        '',
      ]),
    ].join('\n');

    const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'ai-relay-hub-android-kotlin.md';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    onToast('Downloaded Android Kotlin source bundle.');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="android-source-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-4xl max-h-[88vh] flex flex-col rounded-2xl bg-[#131316] border border-[#26262C] shadow-2xl shadow-black/70 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-[#26262C]">
          <div className="flex items-center gap-2.5 min-w-0">
            <FileCode2 className="w-5 h-5 text-[#EF4444] shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h2
                id="android-source-title"
                className="text-base font-semibold text-[#F4F4F5] truncate"
              >
                Android Kotlin & Jetpack Compose Source
              </h2>
              <p className="text-xs text-[#A1A1AA] truncate">
                Web preview simulates WebViews (browsers block cross-origin AI iframes). Export these files to Android Studio for native WebView hosting.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleDownloadBundle}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md bg-[#1C1C21] border border-[#2F2F37] text-xs font-medium text-[#F4F4F5] hover:border-[#52525B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Download All</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Android source export"
              className="inline-flex items-center justify-center w-8 h-8 rounded-md text-[#A1A1AA] hover:text-white hover:bg-[#26262C] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* File tabs */}
        <div className="flex items-center gap-1 px-4 py-2 bg-[#0F0F12] border-b border-[#26262C] overflow-x-auto">
          {ANDROID_SOURCE_FILES.map((file, index) => (
            <button
              key={file.path}
              type="button"
              onClick={() => setSelectedIndex(index)}
              className={`h-8 px-3 rounded-md text-xs font-mono transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                index === selectedIndex
                  ? 'bg-[#26262C] text-white'
                  : 'text-[#A1A1AA] hover:text-[#F4F4F5]'
              }`}
            >
              {file.label}
            </button>
          ))}
        </div>

        {/* File meta + copy */}
        <div className="flex items-center justify-between gap-2 px-5 py-2 bg-[#131316] border-b border-[#26262C]">
          <span className="font-mono text-[11px] text-[#71717A] truncate">
            {activeFile.path}
          </span>
          <button
            type="button"
            onClick={() => onCopyText(activeFile.code, activeFile.label)}
            className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded text-xs font-medium text-[#E4E4E7] hover:text-white hover:bg-[#26262C] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ClipboardCopy className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Copy file</span>
          </button>
        </div>

        {/* Code viewport */}
        <div className="flex-1 overflow-auto bg-[#09090B] p-5">
          <pre className="text-xs font-mono text-[#E4E4E7] leading-relaxed">
            <code>{activeFile.code}</code>
          </pre>
        </div>
      </div>
    </div>
  );
}
