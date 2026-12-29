import { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ClipboardCopy,
  Clock,
  FolderPlus,
  Plus,
  Trash2,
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
  resolveProviderConfig,
  syncFallbackOrder,
  validateProjectInput,
} from '../utils/relayEngine';
import { ProviderIcon } from './ProviderIcon';

interface ProjectDrawerProps {
  open: boolean;
  providers: Record<string, AiProviderConfig>;
  enabledIds: AiProviderId[];
  projects: ProjectRecord[];
  activeProject: ProjectRecord;
  cooldowns: CooldownMap;
  now: number;
  onClose: () => void;
  onSelectProject: (projectId: string) => void;
  onCreateProject: (name: string, goal: string) => void;
  onUpdateGoal: (projectId: string, goal: string) => void;
  onDeleteProject: (projectId: string) => void;
  onAddContext: (title: string, content: string) => void;
  onDeleteContext: (entryId: string) => void;
  onReorderFallback: (providerId: AiProviderId, direction: -1 | 1) => void;
  onSetCooldown: (providerId: AiProviderId, hours: number | null) => void;
  onCopyText: (text: string, label: string) => void;
}

export function ProjectDrawer({
  open,
  providers,
  enabledIds,
  projects,
  activeProject,
  cooldowns,
  now,
  onClose,
  onSelectProject,
  onCreateProject,
  onDeleteProject,
  onUpdateGoal,
  onAddContext,
  onDeleteContext,
  onReorderFallback,
  onSetCooldown,
  onCopyText,
}: ProjectDrawerProps) {
  const [goalDraft, setGoalDraft] = useState(activeProject.goal);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newGoal, setNewGoal] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const [ctxTitle, setCtxTitle] = useState('');
  const [ctxContent, setCtxContent] = useState('');
  const [ctxError, setCtxError] = useState<string | null>(null);

  useEffect(() => {
    setGoalDraft(activeProject.goal);
  }, [activeProject.id, activeProject.goal]);

  if (!open) return null;

  const syncedOrder = syncFallbackOrder(activeProject.fallbackOrder, enabledIds);

  const handleCreateSubmit = (event: React.FormEvent) => {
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
    setShowCreateForm(false);
  };

  const handleAddContextSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!ctxTitle.trim() || !ctxContent.trim()) {
      setCtxError('Add both a checkpoint title and content.');
      return;
    }
    onAddContext(ctxTitle.trim(), ctxContent.trim());
    setCtxTitle('');
    setCtxContent('');
    setCtxError(null);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="project-drawer-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <aside className="w-full max-w-md h-full flex flex-col bg-[#17171D] border-l border-[#282832] shadow-2xl shadow-black/70">
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[#282832]">
          <div>
            <h2
              id="project-drawer-title"
              className="text-base font-semibold text-white"
            >
              Project Workspace
            </h2>
            <p className="text-xs text-[#A1A1AA] mt-0.5">
              Saved locally in browser storage
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close project workspace drawer"
            className="inline-flex items-center justify-center w-8 h-8 rounded-md text-[#A1A1AA] hover:text-white hover:bg-[#23232C] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-6">
          {/* Projects switcher */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-[#D4D4D8]">
                Projects ({projects.length})
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowCreateForm((prev) => !prev);
                  setFormError(null);
                }}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#E53935] hover:text-red-300 transition-colors cursor-pointer"
              >
                <FolderPlus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{showCreateForm ? 'Cancel' : 'New Project'}</span>
              </button>
            </div>

            {showCreateForm && (
              <form
                onSubmit={handleCreateSubmit}
                className="rounded-lg bg-[#0D0D10] border border-[#282832] p-3.5 space-y-2.5"
              >
                <div>
                  <label
                    htmlFor="new-project-name"
                    className="block text-xs text-[#A1A1AA] mb-1"
                  >
                    Project Name
                  </label>
                  <input
                    id="new-project-name"
                    type="text"
                    value={newName}
                    onChange={(event) => setNewName(event.target.value)}
                    placeholder="e.g., API Migration"
                    className="w-full h-9 rounded-md bg-[#17171D] border border-[#282832] px-3 text-sm text-white placeholder:text-[#71717A] focus:outline-none focus:border-[#E53935]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="new-project-goal"
                    className="block text-xs text-[#A1A1AA] mb-1"
                  >
                    Project Goal & Rules
                  </label>
                  <textarea
                    id="new-project-goal"
                    rows={2}
                    value={newGoal}
                    onChange={(event) => setNewGoal(event.target.value)}
                    placeholder="Define what all active AIs should stay aligned on..."
                    className="w-full rounded-md bg-[#17171D] border border-[#282832] px-3 py-2 text-xs text-white placeholder:text-[#71717A] focus:outline-none focus:border-[#E53935]"
                  />
                </div>
                {formError && (
                  <p className="text-xs text-red-400" role="alert">
                    {formError}
                  </p>
                )}
                <button
                  type="submit"
                  className="w-full h-9 rounded-md bg-[#E53935] text-xs font-semibold text-white hover:bg-[#EF5350] transition-colors cursor-pointer"
                >
                  Create Project
                </button>
              </form>
            )}

            <div className="divide-y divide-[#282832] border border-[#282832] rounded-lg overflow-hidden bg-[#0D0D10]">
              {projects.map((proj) => {
                const isActive = proj.id === activeProject.id;
                return (
                  <div
                    key={proj.id}
                    className={`flex items-center justify-between gap-2 px-3 py-2.5 transition-colors ${
                      isActive ? 'bg-[#211517]' : 'hover:bg-[#17171D]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectProject(proj.id)}
                      className="flex-1 text-left min-w-0 cursor-pointer"
                    >
                      <div
                        className={`text-sm font-medium truncate ${
                          isActive ? 'text-white' : 'text-[#D4D4D8]'
                        }`}
                      >
                        {proj.name}
                      </div>
                      <div className="text-[11px] text-[#71717A] tabular-nums">
                        {proj.contextLog.length}{' '}
                        {proj.contextLog.length === 1 ? 'checkpoint' : 'checkpoints'}
                      </div>
                    </button>
                    {projects.length > 1 && (
                      <button
                        type="button"
                        onClick={() => onDeleteProject(proj.id)}
                        aria-label={`Delete project ${proj.name}`}
                        className="inline-flex items-center justify-center w-8 h-8 rounded-md text-[#71717A] hover:text-red-400 hover:bg-[#23232C] transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Goal & rules */}
          <section className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="active-project-goal"
                className="text-xs font-semibold text-[#D4D4D8]"
              >
                Project Goal / Rules
              </label>
              {goalDraft !== activeProject.goal && (
                <button
                  type="button"
                  onClick={() => onUpdateGoal(activeProject.id, goalDraft)}
                  className="text-xs font-medium text-[#E53935] hover:text-red-300 cursor-pointer"
                >
                  Save changes
                </button>
              )}
            </div>
            <textarea
              id="active-project-goal"
              rows={3}
              value={goalDraft}
              onChange={(event) => setGoalDraft(event.target.value)}
              onBlur={() => {
                if (goalDraft.trim() && goalDraft !== activeProject.goal) {
                  onUpdateGoal(activeProject.id, goalDraft.trim());
                }
              }}
              className="w-full rounded-lg bg-[#0D0D10] border border-[#282832] px-3 py-2.5 text-xs text-[#E4E4E7] leading-relaxed focus:outline-none focus:border-[#E53935]"
            />
          </section>

          {/* Fallback order across all enabled AIs */}
          <section className="space-y-2.5">
            <div>
              <h3 className="text-xs font-semibold text-[#D4D4D8]">
                Preferred Fallback Order ({syncedOrder.length})
              </h3>
              <p className="text-[11px] text-[#71717A] mt-0.5">
                Handoff walks this sequence and skips any AI on cooldown.
              </p>
            </div>
            <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
              {syncedOrder.map((providerId, idx) => {
                const cfg = resolveProviderConfig(providerId, providers);
                const cd = cooldowns[providerId];
                const isCooling = Boolean(cd && cd.expiresAt > now);
                return (
                  <div
                    key={providerId}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#0D0D10] border border-[#282832]"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-xs font-mono text-[#71717A] tabular-nums w-5 shrink-0">
                        {idx + 1}.
                      </span>
                      <ProviderIcon providerId={providerId} className="w-3.5 h-3.5 text-[#D4D4D8] shrink-0" />
                      <span className="text-xs font-medium text-white truncate">
                        {cfg.name}
                      </span>
                      {isCooling && cd && (
                        <span className="inline-flex items-center gap-1 text-[11px] text-amber-400 tabular-nums shrink-0">
                          <Clock className="w-3 h-3" aria-hidden="true" />
                          {formatCooldownRemaining(cd.expiresAt, now)}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onSetCooldown(providerId, isCooling ? null : 3)}
                        className="h-7 px-2 rounded text-[11px] font-medium text-[#A1A1AA] hover:text-white hover:bg-[#1F1F27] transition-colors cursor-pointer"
                      >
                        {isCooling ? 'Clear' : '3h CD'}
                      </button>
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => onReorderFallback(providerId, -1)}
                        aria-label={`Move ${cfg.name} up in fallback order`}
                        className="inline-flex items-center justify-center w-7 h-7 rounded text-[#A1A1AA] hover:text-white hover:bg-[#1F1F27] disabled:opacity-25 disabled:cursor-not-allowed cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === syncedOrder.length - 1}
                        onClick={() => onReorderFallback(providerId, 1)}
                        aria-label={`Move ${cfg.name} down in fallback order`}
                        className="inline-flex items-center justify-center w-7 h-7 rounded text-[#A1A1AA] hover:text-white hover:bg-[#1F1F27] disabled:opacity-25 disabled:cursor-not-allowed cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Shared Context Log */}
          <section className="space-y-3">
            <h3 className="text-xs font-semibold text-[#D4D4D8]">
              Shared Context Log ({activeProject.contextLog.length})
            </h3>

            <form onSubmit={handleAddContextSubmit} className="space-y-2">
              <input
                type="text"
                value={ctxTitle}
                onChange={(event) => setCtxTitle(event.target.value)}
                placeholder="Checkpoint title (e.g., Auth Flow)"
                aria-label="New context checkpoint title"
                className="w-full h-9 rounded-md bg-[#0D0D10] border border-[#282832] px-3 text-xs text-white placeholder:text-[#71717A] focus:outline-none focus:border-[#E53935]"
              />
              <textarea
                rows={2}
                value={ctxContent}
                onChange={(event) => setCtxContent(event.target.value)}
                placeholder="Key snippet, decision, or progress checkpoint..."
                aria-label="New context checkpoint content"
                className="w-full rounded-md bg-[#0D0D10] border border-[#282832] px-3 py-2 text-xs text-white placeholder:text-[#71717A] focus:outline-none focus:border-[#E53935]"
              />
              {ctxError && (
                <p className="text-xs text-red-400" role="alert">
                  {ctxError}
                </p>
              )}
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 w-full h-8 rounded-md bg-[#23232C] border border-[#343440] text-xs font-medium text-white hover:border-[#52525E] transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Add Checkpoint</span>
              </button>
            </form>

            {activeProject.contextLog.length === 0 ? (
              <p className="text-xs text-[#71717A] py-4 text-center border border-dashed border-[#282832] rounded-lg">
                No checkpoints saved yet. Save a reply from any tab or add one above.
              </p>
            ) : (
              <div className="space-y-2">
                {activeProject.contextLog
                  .slice()
                  .reverse()
                  .map((entry) => (
                    <div
                      key={entry.id}
                      className="rounded-lg bg-[#0D0D10] border border-[#282832] p-3 space-y-1.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h4 className="text-xs font-semibold text-white truncate">
                            {entry.title}
                          </h4>
                          <div className="text-[11px] text-[#71717A]">
                            {entry.sourceProvider === 'manual'
                              ? 'Manual'
                              : resolveProviderConfig(entry.sourceProvider, providers).name}{' '}
                            ·{' '}
                            <span className="tabular-nums">
                              {new Date(entry.createdAt).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => onCopyText(entry.content, entry.title)}
                            aria-label={`Copy checkpoint ${entry.title}`}
                            className="inline-flex items-center justify-center w-7 h-7 rounded text-[#A1A1AA] hover:text-white hover:bg-[#1F1F27] cursor-pointer"
                          >
                            <ClipboardCopy className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteContext(entry.id)}
                            aria-label={`Delete checkpoint ${entry.title}`}
                            className="inline-flex items-center justify-center w-7 h-7 rounded text-[#A1A1AA] hover:text-red-400 hover:bg-[#1F1F27] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                      <p className="text-xs text-[#A1A1AA] leading-relaxed whitespace-pre-wrap">
                        {entry.content}
                      </p>
                    </div>
                  ))}
              </div>
            )}
          </section>
        </div>
      </aside>
    </div>
  );
}
