import { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  Clock,
  FolderOpen,
  Play,
  Plus,
  RotateCcw,
  Settings,
  UserCheck,
  X,
} from 'lucide-react';
import {
  AccountLoginMap,
  AiProviderConfig,
  AiProviderId,
  CooldownMap,
  ProjectRecord,
} from '../types';
import {
  getAccountStatus,
  resolveProviderConfig,
  validateProjectInput,
} from '../utils/relayEngine';
import { ProviderIcon } from './ProviderIcon';

interface MainMenuProps {
  providers: Record<string, AiProviderConfig>;
  enabledIds: AiProviderId[];
  projects: ProjectRecord[];
  activeProject: ProjectRecord;
  accounts: AccountLoginMap;
  cooldowns: CooldownMap;
  now: number;
  onSelectProject: (projectId: string) => void;
  onCreateProject: (name: string, goal: string) => void;
  onStartWorkspace: () => void;
  onOpenSettings: () => void;
  onOpenAccountLogins: () => void;
  onReplayIntro: () => void;
}

export function MainMenu({
  providers,
  enabledIds,
  projects,
  activeProject,
  accounts,
  cooldowns,
  now,
  onSelectProject,
  onCreateProject,
  onStartWorkspace,
  onOpenSettings,
  onOpenAccountLogins,
  onReplayIntro,
}: MainMenuProps) {
  const [showQuickCreate, setShowQuickCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [newGoal, setNewGoal] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const missingLogins = enabledIds.filter(
    (pid) => accounts[pid] !== 'connected',
  ).length;

  const handleQuickCreate = (event: React.FormEvent) => {
    event.preventDefault();
    const check = validateProjectInput(newName, newGoal);
    if (!check.valid) {
      setFormError(check.error ?? 'Invalid project details.');
      return;
    }
    onCreateProject(newName.trim(), newGoal.trim());
    setNewName('');
    setNewGoal('');
    setFormError(null);
    setShowQuickCreate(false);
  };

  return (
    <div className="min-h-dvh flex flex-col bg-[#0D0D10] text-[#F5F5F7] stage-enter">
      {/* Top Header with horizontally scrollable live status row for all enabled AIs */}
      <header className="px-4 sm:px-8 pt-6 pb-4 shrink-0">
        <div className="max-w-4xl mx-auto space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#E53935] flex items-center justify-center shrink-0">
                <Play className="w-4 h-4 text-white fill-white ml-0.5" aria-hidden="true" />
              </div>
              <h1 className="text-xl font-bold tracking-tight text-white whitespace-nowrap">
                AI Relay Hub
              </h1>
            </div>
            <span className="text-xs text-[#A1A1AA] tabular-nums whitespace-nowrap">
              {enabledIds.length} active {enabledIds.length === 1 ? 'AI' : 'AIs'}
            </span>
          </div>

          {/* Horizontally scrollable live status strip */}
          <div
            className="flex items-center gap-2 overflow-x-auto pb-1.5"
            aria-label="Account connection statuses for enabled AIs"
          >
            {enabledIds.map((pid) => {
              const cfg = resolveProviderConfig(pid, providers);
              const info = getAccountStatus(
                pid,
                accounts[pid] === 'connected',
                cooldowns,
                now,
              );
              return (
                <div
                  key={pid}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#17171D] border border-[#282832] text-xs whitespace-nowrap shrink-0"
                >
                  <ProviderIcon
                    providerId={pid}
                    className="w-3.5 h-3.5 text-[#A1A1AA] shrink-0"
                  />
                  <span className="font-medium text-white">{cfg.shortName}</span>
                  <span className="text-[#3F3F46]" aria-hidden="true">
                    ·
                  </span>
                  {info.status === 'connected' && (
                    <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      Connected
                    </span>
                  )}
                  {info.status === 'not_signed_in' && (
                    <span className="inline-flex items-center gap-1 text-red-400 font-medium">
                      <AlertCircle className="w-3.5 h-3.5" aria-hidden="true" />
                      Not Signed In
                    </span>
                  )}
                  {info.status === 'cooldown' && (
                    <span className="inline-flex items-center gap-1 text-amber-400 font-medium tabular-nums">
                      <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                      {info.remainingText}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </header>

      {/* Main centered Home Hub */}
      <main className="flex-1 flex flex-col items-center justify-center px-6 py-6">
        <div className="w-full max-w-md space-y-6">
          {/* Active Project Picker Card */}
          <section
            aria-label="Active project picker"
            className="rounded-2xl bg-[#17171D] border border-[#282832] p-5 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-medium text-[#A1A1AA]">
                <FolderOpen className="w-4 h-4 text-[#E53935]" aria-hidden="true" />
                <span>Active Project</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowQuickCreate((prev) => !prev);
                  setFormError(null);
                }}
                aria-label={showQuickCreate ? 'Close new project form' : 'Create new project'}
                className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-[#23232C] border border-[#343440] text-white hover:border-[#52525E] transition-colors cursor-pointer"
              >
                {showQuickCreate ? (
                  <X className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Plus className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
            </div>

            {!showQuickCreate ? (
              <>
                <div className="relative">
                  <select
                    value={activeProject.id}
                    onChange={(event) => onSelectProject(event.target.value)}
                    aria-label="Select active project"
                    className="w-full h-11 appearance-none rounded-xl bg-[#0D0D10] border border-[#282832] pl-3.5 pr-10 text-sm font-semibold text-white focus:outline-none focus:border-[#E53935] cursor-pointer"
                  >
                    {projects.map((proj) => (
                      <option key={proj.id} value={proj.id}>
                        {proj.name} ({proj.contextLog.length} saved)
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    className="w-4 h-4 text-[#A1A1AA] pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                </div>
                <p className="text-xs text-[#A1A1AA] leading-relaxed line-clamp-2">
                  {activeProject.goal}
                </p>
              </>
            ) : (
              <form onSubmit={handleQuickCreate} className="space-y-2.5">
                <input
                  type="text"
                  value={newName}
                  onChange={(event) => setNewName(event.target.value)}
                  placeholder="Project name (e.g., Launch Deck)"
                  aria-label="New project name"
                  className="w-full h-10 rounded-lg bg-[#0D0D10] border border-[#282832] px-3 text-sm text-white placeholder:text-[#71717A] focus:outline-none focus:border-[#E53935]"
                />
                <textarea
                  rows={2}
                  value={newGoal}
                  onChange={(event) => setNewGoal(event.target.value)}
                  placeholder="Goal or rules shared across all active AIs..."
                  aria-label="New project goal"
                  className="w-full rounded-lg bg-[#0D0D10] border border-[#282832] px-3 py-2 text-xs text-white placeholder:text-[#71717A] focus:outline-none focus:border-[#E53935]"
                />
                {formError && (
                  <p className="text-xs text-red-400" role="alert">
                    {formError}
                  </p>
                )}
                <button
                  type="submit"
                  className="w-full h-10 rounded-lg bg-[#E53935] text-xs font-semibold text-white hover:bg-[#EF5350] transition-colors cursor-pointer"
                >
                  Create & Select Project
                </button>
              </form>
            )}
          </section>

          {/* Centered bold primary action buttons */}
          <div className="space-y-3">
            <button
              type="button"
              onClick={onStartWorkspace}
              className="w-full inline-flex items-center justify-center gap-2.5 h-14 rounded-2xl bg-[#E53935] text-base font-bold tracking-wide text-white hover:bg-[#EF5350] active:scale-[0.99] transition-all cursor-pointer shadow-lg shadow-[#E53935]/20"
            >
              <Play className="w-5 h-5 fill-white" aria-hidden="true" />
              <span>START APP</span>
            </button>

            <button
              type="button"
              onClick={onOpenSettings}
              className="w-full inline-flex items-center justify-center gap-2.5 h-12 rounded-xl bg-[#17171D] border border-[#282832] text-sm font-semibold tracking-wide text-[#F5F5F7] hover:bg-[#1F1F27] hover:border-[#3A3A47] transition-colors cursor-pointer"
            >
              <Settings className="w-4 h-4 text-[#A1A1AA]" aria-hidden="true" />
              <span>SETTINGS</span>
            </button>

            <button
              type="button"
              onClick={onOpenAccountLogins}
              className={`w-full inline-flex items-center justify-center gap-2.5 h-12 rounded-xl border text-sm font-semibold tracking-wide transition-colors cursor-pointer ${
                missingLogins > 0
                  ? 'bg-[#211517] border-[#E53935]/50 text-red-200 hover:border-[#E53935]'
                  : 'bg-[#17171D] border-[#282832] text-[#D4D4D8] hover:bg-[#1F1F27] hover:text-white'
              }`}
            >
              <UserCheck className="w-4 h-4" aria-hidden="true" />
              <span>
                ACCOUNT LOGINS
                {missingLogins > 0 ? ` (${missingLogins} needed)` : ''}
              </span>
            </button>
          </div>
        </div>
      </main>

      {/* Footer link */}
      <footer className="px-6 py-6 text-center shrink-0">
        <button
          type="button"
          onClick={onReplayIntro}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#A1A1AA] hover:text-white transition-colors cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Replay App Intro</span>
        </button>
      </footer>
    </div>
  );
}
