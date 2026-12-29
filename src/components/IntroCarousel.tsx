import { useState } from 'react';
import { ArrowLeft, ArrowRight, Layers, ShieldAlert, Users } from 'lucide-react';
import { ProviderIcon } from './ProviderIcon';

interface IntroCarouselProps {
  onComplete: () => void;
  onSkipToMenu?: () => void;
}

interface SlideItem {
  id: string;
  title: string;
  subtitle: string;
  detail: string;
}

const SLIDES: SlideItem[] = [
  {
    id: 'one-hub',
    title: 'All Your AIs, One Hub',
    subtitle: 'Gemini, ChatGPT, Claude, DeepSeek, Grok, Meta Muse & more.',
    detail:
      'Use your regular web accounts inside lazy-loaded persistent tabs (LRU cache of 5 active WebViews) with zero API keys. Add any custom web AI anytime.',
  },
  {
    id: 'team-relay',
    title: 'Work Together as a Team',
    subtitle: 'Shared Projects and role-based Team Relay Mode.',
    detail:
      'Assign each AI a dedicated role—Planner, Builder, and Reviewer—and pass outputs forward through a shared project context log.',
  },
  {
    id: 'limit-handoff',
    title: 'Never Stop at a Limit',
    subtitle: 'One-tap Handoff when a message cap hits.',
    detail:
      'Capture your recent chat context, skip any AI marked on cooldown, and move seamlessly into the next provider so the job finishes without repeating yourself.',
  },
];

export function IntroCarousel({ onComplete, onSkipToMenu }: IntroCarouselProps) {
  const [slideIndex, setSlideIndex] = useState(0);
  const current = SLIDES[slideIndex];
  const isLast = slideIndex === SLIDES.length - 1;

  return (
    <div className="min-h-dvh flex flex-col bg-[#0D0D10] text-[#F5F5F7] stage-enter">
      {/* Top quiet header */}
      <header className="flex items-center justify-between px-6 sm:px-10 h-16 shrink-0">
        <span className="text-base font-bold tracking-tight text-white">
          AI Relay Hub
        </span>
        {onSkipToMenu ? (
          <button
            type="button"
            onClick={onSkipToMenu}
            className="text-xs font-medium text-[#A1A1AA] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
          >
            Back to Main Menu
          </button>
        ) : (
          <button
            type="button"
            onClick={onComplete}
            className="text-xs font-medium text-[#A1A1AA] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
          >
            Skip intro
          </button>
        )}
      </header>

      {/* Main slide canvas */}
      <main className="flex-1 flex flex-col items-center justify-center px-6 py-8">
        <div className="w-full max-w-2xl">
          {/* Slide visual anchor */}
          <div className="mb-8 flex items-center justify-center">
            {slideIndex === 0 && (
              <div className="grid grid-cols-3 gap-3 sm:gap-4 w-full max-w-md">
                {([
                  { id: 'gemini', label: 'Gemini' },
                  { id: 'chatgpt', label: 'ChatGPT' },
                  { id: 'claude', label: 'Claude' },
                ] as const).map((item, idx) => (
                  <div
                    key={item.id}
                    className={`flex flex-col items-center justify-center gap-2.5 py-6 px-3 rounded-2xl border transition-colors ${
                      idx === 1
                        ? 'bg-[#1D1517] border-[#E53935]/50 text-white'
                        : 'bg-[#17171D] border-[#282832] text-[#D4D4D8]'
                    }`}
                  >
                    <ProviderIcon
                      providerId={item.id}
                      className={`w-7 h-7 ${idx === 1 ? 'text-[#E53935]' : 'text-[#A1A1AA]'}`}
                    />
                    <span className="text-xs font-semibold">{item.label}</span>
                  </div>
                ))}
              </div>
            )}

            {slideIndex === 1 && (
              <div className="flex flex-col sm:flex-row items-center justify-center gap-3 w-full max-w-lg">
                {[
                  { role: 'Planner', provider: 'Gemini' },
                  { role: 'Builder', provider: 'Claude' },
                  { role: 'Reviewer', provider: 'ChatGPT' },
                ].map((item, idx) => (
                  <div key={item.role} className="flex items-center gap-3 w-full sm:w-auto">
                    <div className="flex-1 sm:w-36 rounded-2xl bg-[#17171D] border border-[#282832] px-4 py-4 text-center">
                      <Users className="w-5 h-5 text-[#E53935] mx-auto mb-2" aria-hidden="true" />
                      <div className="text-xs font-semibold text-white">{item.role}</div>
                      <div className="text-[11px] text-[#A1A1AA] mt-0.5">{item.provider}</div>
                    </div>
                    {idx < 2 && (
                      <ArrowRight
                        className="w-4 h-4 text-[#52525B] shrink-0 hidden sm:block"
                        aria-hidden="true"
                      />
                    )}
                  </div>
                ))}
              </div>
            )}

            {slideIndex === 2 && (
              <div className="flex items-center justify-center gap-4 w-full max-w-md rounded-2xl bg-[#17171D] border border-[#282832] px-6 py-6">
                <div className="flex flex-col items-center gap-1.5 text-[#A1A1AA]">
                  <ShieldAlert className="w-6 h-6 text-[#E53935]" aria-hidden="true" />
                  <span className="text-xs font-medium text-white">Limit Hit</span>
                </div>
                <ArrowRight className="w-5 h-5 text-[#E53935] shrink-0" aria-hidden="true" />
                <div className="flex flex-col items-center gap-1.5 text-[#A1A1AA]">
                  <Layers className="w-6 h-6 text-white" aria-hidden="true" />
                  <span className="text-xs font-medium text-white">Context Packaged</span>
                </div>
                <ArrowRight className="w-5 h-5 text-[#E53935] shrink-0" aria-hidden="true" />
                <div className="flex flex-col items-center gap-1.5 text-[#A1A1AA]">
                  <ProviderIcon providerId="claude" className="w-6 h-6 text-emerald-400" />
                  <span className="text-xs font-medium text-white">Continues</span>
                </div>
              </div>
            )}
          </div>

          {/* Slide copy */}
          <div className="text-center max-w-xl mx-auto">
            <h1
              className="text-3xl sm:text-4xl font-bold tracking-tight text-white mb-3"
              style={{ textWrap: 'balance' }}
            >
              {current.title}
            </h1>
            <p className="text-base sm:text-lg text-[#E4E4E7] font-medium mb-3">
              {current.subtitle}
            </p>
            <p className="text-sm text-[#A1A1AA] leading-relaxed max-w-lg mx-auto">
              {current.detail}
            </p>
          </div>

          {/* Slide dots */}
          <div
            className="flex items-center justify-center gap-2 mt-10"
            role="tablist"
            aria-label="Onboarding slides"
          >
            {SLIDES.map((slide, idx) => (
              <button
                key={slide.id}
                type="button"
                role="tab"
                aria-selected={idx === slideIndex}
                aria-label={`Slide ${idx + 1}: ${slide.title}`}
                onClick={() => setSlideIndex(idx)}
                className={`h-2 rounded-full transition-all cursor-pointer ${
                  idx === slideIndex
                    ? 'w-7 bg-[#E53935]'
                    : 'w-2 bg-[#343440] hover:bg-[#52525E]'
                }`}
              />
            ))}
          </div>
        </div>
      </main>

      {/* Bottom action controls */}
      <footer className="px-6 sm:px-10 py-6 shrink-0">
        <div className="max-w-md mx-auto flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setSlideIndex((prev) => Math.max(0, prev - 1))}
            disabled={slideIndex === 0}
            className="inline-flex items-center justify-center gap-1.5 h-12 px-4 rounded-xl border border-[#282832] bg-[#17171D] text-sm font-medium text-[#D4D4D8] hover:text-white disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Back</span>
          </button>

          {isLast ? (
            <button
              type="button"
              onClick={onComplete}
              className="flex-1 inline-flex items-center justify-center gap-2 h-12 px-6 rounded-xl bg-[#E53935] text-sm font-semibold text-white hover:bg-[#EF5350] transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>Set Up Accounts</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setSlideIndex((prev) => Math.min(SLIDES.length - 1, prev + 1))}
              className="flex-1 inline-flex items-center justify-center gap-2 h-12 px-6 rounded-xl bg-[#E53935] text-sm font-semibold text-white hover:bg-[#EF5350] transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>Next</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </footer>
    </div>
  );
}
