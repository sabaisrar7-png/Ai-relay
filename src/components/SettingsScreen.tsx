import { useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CheckCircle2,
  Clock,
  FileCode2,
  LogOut,
  Monitor,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import {
  AccountLoginMap,
  AiProviderConfig,
  AiProviderId,
  AppSettings,
  CooldownDurationHours,
  CooldownMap,
  ProjectRecord,
  ProviderEndpointConfig,
} from '../types';
import {
  getAccountStatus,
  resolveProviderConfig,
  syncFallbackOrder,
  validateProjectInput,
} from '../utils/relayEngine';
import { ProviderIcon } from './ProviderIcon';
import { AddCustomAiForm } from './AddCustomAiForm';

interface SettingsScreenProps {
  allProviders: AiProviderConfig[];
  providersMap: Record<string, AiProviderConfig>;
  enabledIds: AiProviderId[];
  projects: ProjectRecord[];
  activeProject: ProjectRecord;
  accounts: AccountLoginMap;
  cooldowns: CooldownMap;
  settings: AppSettings;
  now: number;
  onBack: () => void;
  onToggleProviderEnabled: (providerId: AiProviderId) => void;
  onAddCustomAi: (name: string, url: string, host: string) => void;
  onDeleteCustomAi: (providerId: AiProviderId) => void;
  onReconnectProvider: (providerId: AiProviderId) => void;
  onSignOutProvider: (providerId: AiProviderId) => void;
  onToggleDesktopSite: (providerId: AiProviderId) => void;
  onSaveEndpointOverride: (
    providerId: AiProviderId,
    config: ProviderEndpointConfig | null,
  ) => void;
  onReorderFallback: (providerId: AiProviderId, direction: -1 | 1) => void;
  onSetDefaultCooldown: (hours: CooldownDurationHours) => void;
  onToggleAutoCopy: () => void;
  onCreateProject: (name: string, goal: string) => void;
  onUpdateGoal: (projectId: string, goal: string) => void;
  onDeleteProject: (projectId: string) => void;
  onOpenAndroidSource: () => void;
  onResetIntroAndWizard: () => void;
}

export function SettingsScreen({
  allProviders,
  providersMap,
  enabledIds,
  projects,
  activeProject,
  accounts,
  cooldowns,
  settings,
  now,
  onBack,
  onToggleProviderEnabled,
  onAddCustomAi,
  onDeleteCustomAi,
  onReconnectProvider,
  onSignOutProvider,
  onToggleDesktopSite,
  onSaveEndpointOverride,
  onReorderFallback,
  onSetDefaultCooldown,
  onToggleAutoCopy,
  onCreateProject,
  onUpdateGoal,
  onDeleteProject,
  onOpenAndroidSource,
  onResetIntroAndWizard,
}: SettingsScreenProps) {
  const [newName, setNewName] = useState('');
  const [newGoal, setNewGoal] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [goalDrafts, setGoalDrafts] = useState<Record<string, string>>({});
  const [showAddCustom, setShowAddCustom] = useState(false);
  const [openEndpointId, setOpenEndpointId] = useState<AiProviderId | null>(null);
  const [epBaseUrl, setEpBaseUrl] = useState('');
  const [epKey, setEpKey] = useState('');
  const [epModel, setEpModel] = useState('');

  const syncedOrder = syncFallbackOrder(activeProject.fallbackOrder, enabledIds);

  const handleCreateProject = (event: React.FormEvent) => {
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
  };

  return (
    <div className="min-h-dvh flex flex-col bg-[#0D0D10] text-[#F5F5F7] stage-enter">
      {/* Top Bar */}
      <header className="sticky top-0 z-20 flex items-center justify-between gap-3 px-4 sm:px-6 h-14 bg-[#17171D]/95 backdrop-blur border-b border-[#282832] shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to Main Menu"
            className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-[#D4D4D8] hover:text-white hover:bg-[#23232C] transition-colors shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          </button>
          <h1 className="text-base font-bold text-white truncate">Settings</h1>
        </div>
        <button
          type="button"
          onClick={onOpenAndroidSource}
          className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#23232C] border border-[#343440] text-xs font-medium text-[#E4E4E7] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <FileCode2 className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Android Code</span>
        </button>
      </header>

      <main className="flex-1 overflow-y-auto px-4 sm:px-6 py-6">
        <div className="max-w-3xl mx-auto space-y-8 pb-12">
          {/* Account Logins Hub */}
          <section className="space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-white">
                  Account Logins Hub ({enabledIds.length} active)
                </h2>
                <p className="text-xs text-[#A1A1AA] mt-0.5">
                  Enable or disable AIs, add custom web chatbots, toggle Desktop Site, and reconnect sessions.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddCustom((prev) => !prev)}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#23232C] border border-[#343440] text-xs font-medium text-white hover:border-[#52525E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Add Custom AI</span>
              </button>
            </div>

            {showAddCustom && (
              <AddCustomAiForm
                onAdd={(name, url, host) => {
                  onAddCustomAi(name, url, host);
                  setShowAddCustom(false);
                }}
                onCancel={() => setShowAddCustom(false)}
              />
            )}

            <div className="grid grid-cols-1 gap-2.5">
              {allProviders.map((provider) => {
                const isEnabled = enabledIds.includes(provider.id);
                const info = getAccountStatus(
                  provider.id,
                  accounts[provider.id] === 'connected',
                  cooldowns,
                  now,
                );
                const desktopEnabled = Boolean(settings.desktopSite[provider.id]);
                const existingEp = settings.endpointOverrides?.[provider.id];
                const isEpOpen = openEndpointId === provider.id;

                return (
                  <div
                    key={provider.id}
                    className={`rounded-2xl border p-4 space-y-3 transition-colors ${
                      isEnabled
                        ? 'bg-[#17171D] border-[#282832]'
                        : 'bg-[#121216] border-[#22222A] opacity-70'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-[#0D0D10] border border-[#282832] flex items-center justify-center shrink-0">
                          <ProviderIcon providerId={provider.id} className="w-5 h-5 text-white" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-semibold text-white">
                              {provider.name}
                            </span>
                            <span className="text-[#3F3F46]" aria-hidden="true">
                              ·
                            </span>
                            {!isEnabled ? (
                              <span className="text-xs text-[#71717A]">Disabled</span>
                            ) : info.status === 'connected' ? (
                              <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400">
                                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                                Connected
                              </span>
                            ) : info.status === 'cooldown' ? (
                              <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-400 tabular-nums">
                                <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                                {info.label}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-xs font-medium text-red-400">
                                <AlertCircle className="w-3.5 h-3.5" aria-hidden="true" />
                                Not Signed In
                              </span>
                            )}
                            {existingEp?.baseUrl && (
                              <span className="text-[11px] font-mono text-emerald-300/90">
                                · Endpoint set
                              </span>
                            )}
                          </div>
                          <p className="text-xs font-mono text-[#71717A] mt-0.5 truncate">
                            {provider.url}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            if (isEpOpen) {
                              setOpenEndpointId(null);
                            } else {
                              setOpenEndpointId(provider.id);
                              setEpBaseUrl(existingEp?.baseUrl ?? '');
                              setEpKey(existingEp?.apiKey ?? '');
                              setEpModel(existingEp?.model ?? '');
                            }
                          }}
                          className={`h-8 px-2.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                            existingEp?.baseUrl
                              ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300'
                              : 'bg-[#0D0D10] border-[#282832] text-[#A1A1AA] hover:text-white'
                          }`}
                        >
                          Endpoint
                        </button>

                        <button
                          type="button"
                          role="switch"
                          aria-checked={isEnabled}
                          onClick={() => onToggleProviderEnabled(provider.id)}
                          className={`h-8 px-2.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                            isEnabled
                              ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300'
                              : 'bg-[#0D0D10] border-[#282832] text-[#A1A1AA] hover:text-white'
                          }`}
                        >
                          {isEnabled ? 'Enabled' : 'Enable'}
                        </button>

                        <button
                          type="button"
                          role="switch"
                          aria-checked={desktopEnabled}
                          onClick={() => onToggleDesktopSite(provider.id)}
                          className={`inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            desktopEnabled
                              ? 'bg-[#E53935]/12 border-[#E53935]/60 text-red-200'
                              : 'bg-[#0D0D10] border-[#282832] text-[#A1A1AA] hover:text-white'
                          }`}
                        >
                          <Monitor className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Desktop</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onReconnectProvider(provider.id)}
                          className="h-8 px-2.5 rounded-lg bg-[#23232C] border border-[#343440] text-xs font-medium text-white hover:border-[#52525E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Log In
                        </button>

                        <button
                          type="button"
                          onClick={() => onSignOutProvider(provider.id)}
                          aria-label={`Sign out and clear cookies for ${provider.name}`}
                          className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-[#0D0D10] border border-[#282832] text-[#A1A1AA] hover:text-red-400 hover:border-red-500/40 transition-colors cursor-pointer"
                        >
                          <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>

                        {provider.isCustom && (
                          <button
                            type="button"
                            onClick={() => onDeleteCustomAi(provider.id)}
                            aria-label={`Remove custom AI ${provider.name}`}
                            className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-[#0D0D10] border border-[#282832] text-[#A1A1AA] hover:text-red-400 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>

                    {isEpOpen && (
                      <div className="pt-3 border-t border-[#282832] space-y-2.5">
                        <p className="text-[11px] text-[#A1A1AA]">
                          Optional OpenAI-compatible proxy/endpoint override for {provider.name}. Leave blank to use the zero-key WebView Bridge.
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <input
                            type="text"
                            value={epBaseUrl}
                            onChange={(e) => setEpBaseUrl(e.target.value)}
                            placeholder="Base URL (https://.../v1)"
                            aria-label={`${provider.name} endpoint base URL`}
                            className="h-9 rounded-lg bg-[#0D0D10] border border-[#282832] px-3 text-xs font-mono text-white placeholder:text-[#71717A] focus:outline-none focus:border-[#E53935]"
                          />
                          <input
                            type="password"
                            value={epKey}
                            onChange={(e) => setEpKey(e.target.value)}
                            placeholder="Token / Key (optional)"
                            aria-label={`${provider.name} endpoint token`}
                            className="h-9 rounded-lg bg-[#0D0D10] border border-[#282832] px-3 text-xs font-mono text-white placeholder:text-[#71717A] focus:outline-none focus:border-[#E53935]"
                          />
                          <input
                            type="text"
                            value={epModel}
                            onChange={(e) => setEpModel(e.target.value)}
                            placeholder="Model ID"
                            aria-label={`${provider.name} endpoint model`}
                            className="h-9 rounded-lg bg-[#0D0D10] border border-[#282832] px-3 text-xs font-mono text-white placeholder:text-[#71717A] focus:outline-none focus:border-[#E53935]"
                          />
                        </div>
                        <div className="flex items-center justify-end gap-2">
                          {existingEp?.baseUrl && (
                            <button
                              type="button"
                              onClick={() => {
                                onSaveEndpointOverride(provider.id, null);
                                setOpenEndpointId(null);
                              }}
                              className="h-8 px-3 rounded-lg text-xs font-medium text-red-300 hover:bg-[#23232C] cursor-pointer"
                            >
                              Clear override
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              if (!epBaseUrl.trim()) {
                                onSaveEndpointOverride(provider.id, null);
                              } else {
                                onSaveEndpointOverride(provider.id, {
                                  baseUrl: epBaseUrl.trim(),
                                  apiKey: epKey.trim() || undefined,
                                  model: epModel.trim() || provider.id,
                                });
                              }
                              setOpenEndpointId(null);
                            }}
                            className="h-8 px-3.5 rounded-lg bg-[#E53935] text-xs font-semibold text-white hover:bg-[#EF5350] cursor-pointer"
                          >
                            Save Endpoint
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Failover Settings */}
          <section className="space-y-3">
            <div>
              <h2 className="text-base font-semibold text-white">Failover Settings</h2>
              <p className="text-xs text-[#A1A1AA] mt-0.5">
                Configure handoff routing priority across all {enabledIds.length} enabled AIs, cooldown duration, and clipboard automation.
              </p>
            </div>
            <div className="rounded-2xl bg-[#17171D] border border-[#282832] divide-y divide-[#282832]">
              {/* Priority Chain */}
              <div className="p-4 space-y-2.5">
                <span className="text-xs font-semibold text-[#E4E4E7]">
                  Fallback Priority Chain ({activeProject.name})
                </span>
                <div className="max-h-80 overflow-y-auto space-y-1.5 pr-1">
                  {syncedOrder.map((providerId, idx) => {
                    const cfg = resolveProviderConfig(providerId, providersMap);
                    return (
                      <div
                        key={providerId}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#0D0D10] border border-[#282832]"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="text-xs font-mono text-[#71717A] tabular-nums w-5 shrink-0">
                            {idx + 1}.
                          </span>
                          <ProviderIcon providerId={providerId} className="w-4 h-4 text-[#D4D4D8] shrink-0" />
                          <span className="text-sm font-medium text-white truncate">
                            {cfg.name}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => onReorderFallback(providerId, -1)}
                            aria-label={`Move ${cfg.name} up`}
                            className="inline-flex items-center justify-center w-8 h-8 rounded text-[#A1A1AA] hover:text-white hover:bg-[#1F1F27] disabled:opacity-25 disabled:cursor-not-allowed cursor-pointer"
                          >
                            <ArrowUp className="w-4 h-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === syncedOrder.length - 1}
                            onClick={() => onReorderFallback(providerId, 1)}
                            aria-label={`Move ${cfg.name} down`}
                            className="inline-flex items-center justify-center w-8 h-8 rounded text-[#A1A1AA] hover:text-white hover:bg-[#1F1F27] disabled:opacity-25 disabled:cursor-not-allowed cursor-pointer"
                          >
                            <ArrowDown className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Default Cooldown Duration */}
              <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-medium text-white">
                    Default Cooldown Duration
                  </div>
                  <div className="text-xs text-[#A1A1AA]">
                    Applied when marking a rate-limited AI during Handoff.
                  </div>
                </div>
                <div
                  className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#0D0D10] border border-[#282832] self-start sm:self-auto"
                  role="group"
                  aria-label="Default cooldown duration"
                >
                  {([1, 3, 5] as const).map((hours) => (
                    <button
                      key={hours}
                      type="button"
                      onClick={() => onSetDefaultCooldown(hours)}
                      className={`h-8 px-3.5 rounded-md text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                        settings.defaultCooldownHours === hours
                          ? 'bg-[#E53935] text-white'
                          : 'text-[#A1A1AA] hover:text-white'
                      }`}
                    >
                      {hours}h
                    </button>
                  ))}
                </div>
              </div>

              {/* Auto-Copy Handoff toggle */}
              <div className="p-4 flex items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-medium text-white">
                    Auto-Copy Handoff Prompt
                  </div>
                  <div className="text-xs text-[#A1A1AA]">
                    Automatically copy the continuation prompt to your clipboard on switch.
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.autoCopyHandoff}
                  aria-label="Toggle auto-copy handoff prompt"
                  onClick={onToggleAutoCopy}
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors shrink-0 cursor-pointer ${
                    settings.autoCopyHandoff ? 'bg-[#E53935]' : 'bg-[#2C2C38]'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                      settings.autoCopyHandoff ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            </div>
          </section>

          {/* Project & App Management */}
          <section className="space-y-3">
            <div>
              <h2 className="text-base font-semibold text-white">
                Project & App Management
              </h2>
              <p className="text-xs text-[#A1A1AA] mt-0.5">
                Create or remove projects, edit shared goals, or reset first-time setup.
              </p>
            </div>

            <div className="rounded-2xl bg-[#17171D] border border-[#282832] p-4 space-y-4">
              <form onSubmit={handleCreateProject} className="space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    value={newName}
                    onChange={(event) => setNewName(event.target.value)}
                    placeholder="New project name..."
                    aria-label="Settings new project name"
                    className="h-10 rounded-lg bg-[#0D0D10] border border-[#282832] px-3 text-sm text-white placeholder:text-[#71717A] focus:outline-none focus:border-[#E53935]"
                  />
                  <input
                    type="text"
                    value={newGoal}
                    onChange={(event) => setNewGoal(event.target.value)}
                    placeholder="Short project goal..."
                    aria-label="Settings new project goal"
                    className="h-10 rounded-lg bg-[#0D0D10] border border-[#282832] px-3 text-sm text-white placeholder:text-[#71717A] focus:outline-none focus:border-[#E53935]"
                  />
                </div>
                {formError && (
                  <p className="text-xs text-red-400" role="alert">
                    {formError}
                  </p>
                )}
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-1.5 h-9 px-4 rounded-lg bg-[#23232C] border border-[#343440] text-xs font-medium text-white hover:border-[#52525E] transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Add Project</span>
                </button>
              </form>

              <div className="divide-y divide-[#282832] border-t border-[#282832] pt-2">
                {projects.map((proj) => {
                  const goalVal = goalDrafts[proj.id] ?? proj.goal;
                  return (
                    <div key={proj.id} className="py-3 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-white">
                          {proj.name}
                        </span>
                        {projects.length > 1 && (
                          <button
                            type="button"
                            onClick={() => onDeleteProject(proj.id)}
                            aria-label={`Delete project ${proj.name}`}
                            className="inline-flex items-center justify-center w-8 h-8 rounded-md text-[#71717A] hover:text-red-400 hover:bg-[#23232C] cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                      <textarea
                        rows={2}
                        value={goalVal}
                        onChange={(event) =>
                          setGoalDrafts((prev) => ({
                            ...prev,
                            [proj.id]: event.target.value,
                          }))
                        }
                        onBlur={() => {
                          if (goalVal.trim() && goalVal !== proj.goal) {
                            onUpdateGoal(proj.id, goalVal.trim());
                          }
                        }}
                        aria-label={`Goal for project ${proj.name}`}
                        className="w-full rounded-lg bg-[#0D0D10] border border-[#282832] px-3 py-2 text-xs text-[#D4D4D8] focus:outline-none focus:border-[#E53935]"
                      />
                    </div>
                  );
                })}
              </div>

              <div className="pt-3 border-t border-[#282832] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-medium text-white">
                    Reset Intro & Re-run Login Wizard
                  </div>
                  <div className="text-xs text-[#A1A1AA]">
                    Restarts onboarding slides, AI selection, and account logins.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onResetIntroAndWizard}
                  className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-xl bg-[#211517] border border-[#E53935]/50 text-xs font-semibold text-red-200 hover:bg-[#E53935] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Reset Intro & Wizard</span>
                </button>
              </div>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
