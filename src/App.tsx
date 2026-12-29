import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowRightLeft,
  Clock,
  FileCode2,
  FolderOpen,
  Globe,
  LayoutGrid,
  MessageSquare,
  RefreshCw,
  Users,
} from 'lucide-react';
import {
  AccountLoginMap,
  AiProviderConfig,
  AiProviderId,
  AppSettings,
  AppStage,
  BUILT_IN_PROVIDERS,
  CooldownDurationHours,
  CooldownMap,
  DEFAULT_ENABLED_PROVIDER_IDS,
  DEFAULT_FALLBACK_ORDER,
  DraftMap,
  HandoffBannerState,
  MAX_LRU_WEBVIEWS,
  ProjectRecord,
  ProviderEndpointConfig,
  TeamStepConfig,
  ThreadMap,
  UnifiedMessage,
  UnifiedThreadMap,
  WorkspaceMode,
} from './types';
import {
  SEED_PROJECTS,
  SEED_THREADS,
  SEED_UNIFIED_THREADS,
  createDefaultTeamSteps,
} from './data/seedData';
import {
  buildBridgeStatusReply,
  buildTeamStepPrompt,
  buildUnifiedCarryOverPrompt,
  extractLatestAssistantOutput,
  extractTranscriptFromMessages,
  formatCooldownRemaining,
  isProviderOnCooldown,
  pickNextProvider,
  reorderFallbackOrder,
  resolveProviderConfig,
  syncFallbackOrder,
  touchLruCache,
} from './utils/relayEngine';
import { IntroCarousel } from './components/IntroCarousel';
import { SelectAisScreen } from './components/SelectAisScreen';
import { LoginWizard } from './components/LoginWizard';
import { MainMenu } from './components/MainMenu';
import { SettingsScreen } from './components/SettingsScreen';
import { ProviderIcon } from './components/ProviderIcon';
import { PersistentPane } from './components/PersistentPane';
import { UnifiedChatView } from './components/UnifiedChatView';
import { HandoffBanner } from './components/HandoffBanner';
import { HandoffModal } from './components/HandoffModal';
import { ProjectDrawer } from './components/ProjectDrawer';
import { AllAisDrawer } from './components/AllAisDrawer';
import { TeamWorkflowSheet } from './components/TeamWorkflowSheet';
import { AndroidSourceSheet } from './components/AndroidSourceSheet';

const STORAGE_KEY = 'ai-relay-hub-state-v4';

interface PersistedState {
  onboardingComplete: boolean;
  customProviders: AiProviderConfig[];
  enabledProviderIds: AiProviderId[];
  projects: ProjectRecord[];
  activeProjectId: string;
  activeProvider: AiProviderId;
  workspaceMode: WorkspaceMode;
  unifiedThreads: UnifiedThreadMap;
  threads: ThreadMap;
  drafts: DraftMap;
  cooldowns: CooldownMap;
  accounts: AccountLoginMap;
  settings: AppSettings;
}

const DEFAULT_SETTINGS: AppSettings = {
  defaultCooldownHours: 3,
  autoCopyHandoff: true,
  desktopSite: {},
  endpointOverrides: {},
};

function loadPersistedState(): PersistedState {
  const fallback: PersistedState = {
    onboardingComplete: false,
    customProviders: [],
    enabledProviderIds: [...DEFAULT_ENABLED_PROVIDER_IDS],
    projects: SEED_PROJECTS,
    activeProjectId: SEED_PROJECTS[0].id,
    activeProvider: 'chatgpt',
    workspaceMode: 'unified',
    unifiedThreads: SEED_UNIFIED_THREADS,
    threads: SEED_THREADS,
    drafts: {},
    cooldowns: {},
    accounts: {},
    settings: DEFAULT_SETTINGS,
  };

  if (typeof window === 'undefined') return fallback;

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    if (!Array.isArray(parsed.projects) || parsed.projects.length === 0) {
      return fallback;
    }
    const enabled =
      Array.isArray(parsed.enabledProviderIds) && parsed.enabledProviderIds.length > 0
        ? parsed.enabledProviderIds
        : [...DEFAULT_ENABLED_PROVIDER_IDS];
    return {
      onboardingComplete: Boolean(parsed.onboardingComplete),
      customProviders: Array.isArray(parsed.customProviders)
        ? parsed.customProviders
        : [],
      enabledProviderIds: enabled,
      projects: parsed.projects,
      activeProjectId:
        parsed.activeProjectId &&
        parsed.projects.some((p) => p.id === parsed.activeProjectId)
          ? parsed.activeProjectId
          : parsed.projects[0].id,
      activeProvider:
        parsed.activeProvider && enabled.includes(parsed.activeProvider)
          ? parsed.activeProvider
          : enabled[0],
      workspaceMode: parsed.workspaceMode === 'tabs' ? 'tabs' : 'unified',
      unifiedThreads: parsed.unifiedThreads ?? SEED_UNIFIED_THREADS,
      threads: parsed.threads ?? SEED_THREADS,
      drafts: parsed.drafts ?? {},
      cooldowns: parsed.cooldowns ?? {},
      accounts: parsed.accounts ?? {},
      settings: {
        defaultCooldownHours:
          parsed.settings?.defaultCooldownHours === 1 ||
          parsed.settings?.defaultCooldownHours === 3 ||
          parsed.settings?.defaultCooldownHours === 5
            ? parsed.settings.defaultCooldownHours
            : 3,
        autoCopyHandoff:
          typeof parsed.settings?.autoCopyHandoff === 'boolean'
            ? parsed.settings.autoCopyHandoff
            : true,
        desktopSite: parsed.settings?.desktopSite ?? {},
        endpointOverrides: parsed.settings?.endpointOverrides ?? {},
      },
    };
  } catch {
    return fallback;
  }
}

function getInitialStage(onboardingComplete: boolean): AppStage {
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') return 'workspace';
    if (params.get('stage') === 'menu') return 'menu';
    if (params.get('stage') === 'select_ais') return 'select_ais';
    if (params.get('stage') === 'settings') return 'settings';
  }
  return onboardingComplete ? 'menu' : 'intro';
}

function getInitialWorkspaceMode(saved: WorkspaceMode): WorkspaceMode {
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    if (params.get('mode') === 'tabs') return 'tabs';
    if (params.get('mode') === 'unified') return 'unified';
  }
  return saved;
}

export default function App() {
  const [initial] = useState<PersistedState>(() => loadPersistedState());

  const [stage, setStage] = useState<AppStage>(() =>
    getInitialStage(initial.onboardingComplete),
  );
  const [onboardingComplete, setOnboardingComplete] = useState<boolean>(
    initial.onboardingComplete,
  );
  const [loginReturnStage, setLoginReturnStage] = useState<AppStage>('menu');
  const [singleLoginProvider, setSingleLoginProvider] =
    useState<AiProviderId | null>(null);
  const [replayingIntro, setReplayingIntro] = useState(false);

  const [workspaceMode, setWorkspaceMode] = useState<WorkspaceMode>(() =>
    getInitialWorkspaceMode(initial.workspaceMode),
  );
  const [customProviders, setCustomProviders] = useState<AiProviderConfig[]>(
    initial.customProviders,
  );
  const [enabledProviderIds, setEnabledProviderIds] = useState<AiProviderId[]>(
    initial.enabledProviderIds,
  );
  const [projects, setProjects] = useState<ProjectRecord[]>(initial.projects);
  const [activeProjectId, setActiveProjectId] = useState<string>(initial.activeProjectId);
  const [activeProvider, setActiveProvider] = useState<AiProviderId>(initial.activeProvider);
  const [lruCachedIds, setLruCachedIds] = useState<AiProviderId[]>(() =>
    touchLruCache([], initial.activeProvider, MAX_LRU_WEBVIEWS),
  );

  const [unifiedThreads, setUnifiedThreads] = useState<UnifiedThreadMap>(
    initial.unifiedThreads,
  );
  const [unifiedDraft, setUnifiedDraft] = useState('');
  const [teamReplyEnabled, setTeamReplyEnabled] = useState(false);
  const [workingProviderId, setWorkingProviderId] = useState<AiProviderId | null>(null);
  const [workingRoleLabel, setWorkingRoleLabel] = useState<string | null>(null);

  const [threads, setThreads] = useState<ThreadMap>(initial.threads);
  const [drafts, setDrafts] = useState<DraftMap>(initial.drafts);
  const [cooldowns, setCooldowns] = useState<CooldownMap>(initial.cooldowns);
  const [accounts, setAccounts] = useState<AccountLoginMap>(initial.accounts);
  const [settings, setSettings] = useState<AppSettings>(initial.settings);

  const [reloadCounts, setReloadCounts] = useState<Record<string, number>>({});
  const [now, setNow] = useState<number>(() => Date.now());
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  const [projectDrawerOpen, setProjectDrawerOpen] = useState(false);
  const [allAisDrawerOpen, setAllAisDrawerOpen] = useState(false);
  const [teamSheetOpen, setTeamSheetOpen] = useState(false);
  const [androidSheetOpen, setAndroidSheetOpen] = useState(false);
  const [handoffModalOpen, setHandoffModalOpen] = useState(false);
  const [handoffBanner, setHandoffBanner] = useState<HandoffBannerState | null>(null);
  const [activeTeamStep, setActiveTeamStep] = useState(0);
  const [toast, setToast] = useState<string | null>(null);

  const toastTimerRef = useRef<number | null>(null);

  const allProviders = useMemo(
    () => [...BUILT_IN_PROVIDERS, ...customProviders],
    [customProviders],
  );

  const providersMap = useMemo<Record<string, AiProviderConfig>>(
    () => Object.fromEntries(allProviders.map((p) => [p.id, p])),
    [allProviders],
  );

  const enabledProviders = useMemo(
    () =>
      enabledProviderIds
        .map((id) => providersMap[id])
        .filter((cfg): cfg is AiProviderConfig => Boolean(cfg)),
    [enabledProviderIds, providersMap],
  );

  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId) ?? projects[0],
    [projects, activeProjectId],
  );

  const syncedFallbackOrder = useMemo(
    () => syncFallbackOrder(activeProject.fallbackOrder, enabledProviderIds),
    [activeProject.fallbackOrder, enabledProviderIds],
  );

  const currentUnifiedMessages = useMemo(
    () => unifiedThreads[activeProject.id] ?? [],
    [unifiedThreads, activeProject.id],
  );

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 2800);
  }, []);

  const appendUnifiedMessages = useCallback(
    (projectId: string, newItems: UnifiedMessage[]) => {
      setUnifiedThreads((prev) => ({
        ...prev,
        [projectId]: [...(prev[projectId] ?? []), ...newItems],
      }));
    },
    [],
  );

  const selectProvider = useCallback(
    (providerId: AiProviderId, recordDivider = false) => {
      setActiveProvider((prev) => {
        if (recordDivider && prev !== providerId && workspaceMode === 'unified') {
          const fromName = resolveProviderConfig(prev, providersMap).name;
          const toName = resolveProviderConfig(providerId, providersMap).name;
          appendUnifiedMessages(activeProject.id, [
            {
              id: `div-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              kind: 'system_divider',
              content: `Switched from ${fromName} to ${toName}`,
              timestamp: Date.now(),
            },
          ]);
        }
        return providerId;
      });
      setLruCachedIds((prev) => touchLruCache(prev, providerId, MAX_LRU_WEBVIEWS));
    },
    [activeProject.id, appendUnifiedMessages, providersMap, workspaceMode],
  );

  useEffect(() => {
    const payload: PersistedState = {
      onboardingComplete,
      customProviders,
      enabledProviderIds,
      projects,
      activeProjectId,
      activeProvider,
      workspaceMode,
      unifiedThreads,
      threads,
      drafts,
      cooldowns,
      accounts,
      settings,
    };
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors silently.
    }
  }, [
    onboardingComplete,
    customProviders,
    enabledProviderIds,
    projects,
    activeProjectId,
    activeProvider,
    workspaceMode,
    unifiedThreads,
    threads,
    drafts,
    cooldowns,
    accounts,
    settings,
  ]);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const handleResize = () => {
      const ratio = vv.height / window.innerHeight;
      setKeyboardOpen(ratio < 0.72);
    };
    vv.addEventListener('resize', handleResize);
    return () => vv.removeEventListener('resize', handleResize);
  }, []);

  const copyToClipboard = useCallback(
    async (text: string, label: string): Promise<boolean> => {
      try {
        await navigator.clipboard.writeText(text);
        showToast(`Copied ${label}.`);
        return true;
      } catch {
        showToast('Clipboard unavailable. Select and copy manually.');
        return false;
      }
    },
    [showToast],
  );

  // Dispatch one prompt via optional OpenAI-compatible endpoint OR zero-key WebView Bridge
  const dispatchToProvider = useCallback(
    async (
      providerId: AiProviderId,
      prompt: string,
      roleLabel?: string,
      previousProvider?: AiProviderId,
    ): Promise<{ content: string; via: 'webview_bridge' | 'direct_endpoint'; error?: string }> => {
      const cfg = resolveProviderConfig(providerId, providersMap);
      const override = settings.endpointOverrides?.[providerId];

      if (override?.baseUrl?.trim()) {
        const packaged = buildUnifiedCarryOverPrompt({
          projectGoal: activeProject.goal,
          contextLog: activeProject.contextLog,
          recentMessages: currentUnifiedMessages,
          userPrompt: prompt,
          previousProvider,
          targetProvider: providerId,
          providers: providersMap,
        });
        try {
          const endpointUrl = override.baseUrl.replace(/\/+$/, '') + '/chat/completions';
          const headers: Record<string, string> = { 'Content-Type': 'application/json' };
          if (override.apiKey) {
            headers.Authorization = `Bearer ${override.apiKey}`;
          }
          const resp = await fetch(endpointUrl, {
            method: 'POST',
            headers,
            body: JSON.stringify({
              model: override.model || providerId,
              messages: [{ role: 'user', content: packaged }],
            }),
          });
          if (!resp.ok) {
            throw new Error(`Endpoint returned HTTP ${resp.status}`);
          }
          const data = (await resp.json()) as {
            choices?: Array<{ message?: { content?: string } }>;
          };
          const reply = data.choices?.[0]?.message?.content?.trim();
          if (reply) {
            return { content: reply, via: 'direct_endpoint' };
          }
          throw new Error('Empty response from endpoint.');
        } catch (err) {
          return {
            content: '',
            via: 'direct_endpoint',
            error:
              err instanceof Error
                ? `${cfg.name} endpoint error: ${err.message}`
                : `${cfg.name} endpoint failed.`,
          };
        }
      }

      // Simulated background WebView Bridge turnaround
      await new Promise((resolve) => window.setTimeout(resolve, 650));
      const prevName =
        previousProvider && previousProvider !== providerId
          ? resolveProviderConfig(previousProvider, providersMap).name
          : undefined;
      return {
        content: buildBridgeStatusReply(cfg.name, prompt, roleLabel, prevName),
        via: 'webview_bridge',
      };
    },
    [
      activeProject.contextLog,
      activeProject.goal,
      currentUnifiedMessages,
      providersMap,
      settings.endpointOverrides,
    ],
  );

  // Send message inside "All-in-One Chat" (single model or Team Reply pipeline)
  const handleUnifiedSend = useCallback(
    async (prompt: string) => {
      const projectId = activeProject.id;
      appendUnifiedMessages(projectId, [
        {
          id: `u-${Date.now()}`,
          kind: 'user',
          content: prompt,
          timestamp: Date.now(),
        },
      ]);

      if (teamReplyEnabled) {
        let prevProvider: AiProviderId | undefined;
        let carryText = prompt;
        for (const step of activeProject.teamSteps) {
          const targetId = enabledProviderIds.includes(step.providerId)
            ? step.providerId
            : activeProvider;
          setWorkingProviderId(targetId);
          setWorkingRoleLabel(step.roleName);
          selectProvider(targetId, Boolean(prevProvider && prevProvider !== targetId));

          const result = await dispatchToProvider(
            targetId,
            `${step.instruction}\n\n${carryText}`,
            step.roleName,
            prevProvider,
          );

          if (result.error) {
            appendUnifiedMessages(projectId, [
              {
                id: `uerr-${Date.now()}-${step.id}`,
                kind: 'error',
                providerId: targetId,
                content: result.error,
                failed: true,
                retryPrompt: prompt,
                timestamp: Date.now(),
              },
            ]);
            break;
          }

          appendUnifiedMessages(projectId, [
            {
              id: `ua-${Date.now()}-${step.id}`,
              kind: 'assistant',
              providerId: targetId,
              roleLabel: step.roleName,
              content: result.content,
              viaBridge: result.via,
              timestamp: Date.now(),
            },
          ]);
          carryText = result.content;
          prevProvider = targetId;
        }
        setWorkingProviderId(null);
        setWorkingRoleLabel(null);
        return;
      }

      setWorkingProviderId(activeProvider);
      setWorkingRoleLabel(null);
      const lastAssistant = [...currentUnifiedMessages]
        .reverse()
        .find((m) => m.kind === 'assistant' && m.providerId);
      const prevProvider = lastAssistant?.providerId;
      const result = await dispatchToProvider(
        activeProvider,
        prompt,
        undefined,
        prevProvider,
      );
      setWorkingProviderId(null);

      if (result.error) {
        appendUnifiedMessages(projectId, [
          {
            id: `uerr-${Date.now()}`,
            kind: 'error',
            providerId: activeProvider,
            content: result.error,
            failed: true,
            retryPrompt: prompt,
            timestamp: Date.now(),
          },
        ]);
        return;
      }

      appendUnifiedMessages(projectId, [
        {
          id: `ua-${Date.now()}`,
          kind: 'assistant',
          providerId: activeProvider,
          content: result.content,
          viaBridge: result.via,
          timestamp: Date.now(),
        },
      ]);
    },
    [
      activeProject.id,
      activeProject.teamSteps,
      activeProvider,
      appendUnifiedMessages,
      currentUnifiedMessages,
      dispatchToProvider,
      enabledProviderIds,
      selectProvider,
      teamReplyEnabled,
    ],
  );

  // 1-tap "Retry with Next AI in Chain" right on a failed/limit bubble
  const handleRetryWithNextAi = useCallback(
    async (failedMessage: UnifiedMessage) => {
      const failedProvider = failedMessage.providerId ?? activeProvider;
      const nextProvider = pickNextProvider(
        failedProvider,
        syncedFallbackOrder,
        cooldowns,
        Date.now(),
        enabledProviderIds,
      );

      if (!nextProvider) {
        showToast('All other enabled AIs are currently on cooldown.');
        return;
      }

      setCooldowns((prev) => ({
        ...prev,
        [failedProvider]: {
          expiresAt: Date.now() + settings.defaultCooldownHours * 3_600_000,
        },
      }));
      setNow(Date.now());

      const fromName = resolveProviderConfig(failedProvider, providersMap).name;
      const toName = resolveProviderConfig(nextProvider, providersMap).name;

      appendUnifiedMessages(activeProject.id, [
        {
          id: `div-${Date.now()}`,
          kind: 'system_divider',
          content: `Switched from ${fromName} to ${toName}`,
          timestamp: Date.now(),
        },
      ]);

      selectProvider(nextProvider);
      setWorkingProviderId(nextProvider);
      setWorkingRoleLabel('Auto Failover');

      const promptToRetry =
        failedMessage.retryPrompt || 'Continue seamlessly from the last point.';
      const result = await dispatchToProvider(
        nextProvider,
        promptToRetry,
        undefined,
        failedProvider,
      );
      setWorkingProviderId(null);
      setWorkingRoleLabel(null);

      appendUnifiedMessages(activeProject.id, [
        {
          id: `ua-retry-${Date.now()}`,
          kind: 'assistant',
          providerId: nextProvider,
          content: result.error
            ? `Failed over to ${toName}, but hit an error: ${result.error}`
            : result.content,
          viaBridge: result.via,
          timestamp: Date.now(),
        },
      ]);
      showToast(`Retried with ${toName}.`);
    },
    [
      activeProject.id,
      activeProvider,
      appendUnifiedMessages,
      cooldowns,
      dispatchToProvider,
      enabledProviderIds,
      providersMap,
      selectProvider,
      settings.defaultCooldownHours,
      showToast,
      syncedFallbackOrder,
    ],
  );

  const handleSimulateLimitHit = useCallback(() => {
    const cfg = resolveProviderConfig(activeProvider, providersMap);
    const lastUser = [...currentUnifiedMessages]
      .reverse()
      .find((m) => m.kind === 'user');
    appendUnifiedMessages(activeProject.id, [
      {
        id: `uerr-sim-${Date.now()}`,
        kind: 'error',
        providerId: activeProvider,
        content: `${cfg.name} hit its message limit. Tap below to continue seamlessly with the next available AI in your fallback chain.`,
        failed: true,
        retryPrompt:
          lastUser?.content ?? 'Continue the active project from the exact last point.',
        timestamp: Date.now(),
      },
    ]);
  }, [activeProject.id, activeProvider, appendUnifiedMessages, currentUnifiedMessages, providersMap]);

  const handleCaptureManualReply = useCallback(
    (providerId: AiProviderId, content: string) => {
      appendUnifiedMessages(activeProject.id, [
        {
          id: `ua-cap-${Date.now()}`,
          kind: 'assistant',
          providerId,
          content,
          viaBridge: 'manual_capture',
          timestamp: Date.now(),
        },
      ]);
      setWorkingProviderId(null);
      setWorkingRoleLabel(null);
      showToast(
        `Captured ${resolveProviderConfig(providerId, providersMap).name} reply into thread.`,
      );
    },
    [activeProject.id, appendUnifiedMessages, providersMap, showToast],
  );

  const handleToggleProviderEnabled = useCallback(
    (providerId: AiProviderId) => {
      setEnabledProviderIds((prev) => {
        if (prev.includes(providerId)) {
          if (prev.length <= 1) {
            showToast('Keep at least 1 AI enabled.');
            return prev;
          }
          const next = prev.filter((id) => id !== providerId);
          if (activeProvider === providerId) selectProvider(next[0]);
          setLruCachedIds((lru) => lru.filter((id) => id !== providerId));
          return next;
        }
        return [...prev, providerId];
      });
    },
    [activeProvider, selectProvider, showToast],
  );

  const handleAddCustomAi = useCallback(
    (name: string, url: string, host: string) => {
      const id = `custom_${Date.now()}`;
      const newProvider: AiProviderConfig = {
        id,
        name,
        shortName: name.length > 14 ? `${name.slice(0, 12)}…` : name,
        url,
        host,
        tagline: 'Custom Web AI',
        isCustom: true,
      };
      setCustomProviders((prev) => [...prev, newProvider]);
      setEnabledProviderIds((prev) => [...prev, id]);
      setAccounts((prev) => ({ ...prev, [id]: 'not_signed_in' }));
      setProjects((prev) =>
        prev.map((proj) => ({
          ...proj,
          fallbackOrder: [...proj.fallbackOrder, id],
        })),
      );
      showToast(`Added custom AI "${name}".`);
    },
    [showToast],
  );

  const handleDeleteCustomAi = useCallback(
    (providerId: AiProviderId) => {
      setCustomProviders((prev) => prev.filter((p) => p.id !== providerId));
      setEnabledProviderIds((prev) => {
        const next = prev.filter((id) => id !== providerId);
        if (next.length === 0) return ['gemini'];
        if (activeProvider === providerId) selectProvider(next[0]);
        return next;
      });
      setLruCachedIds((prev) => prev.filter((id) => id !== providerId));
      setProjects((prev) =>
        prev.map((proj) => ({
          ...proj,
          fallbackOrder: proj.fallbackOrder.filter((id) => id !== providerId),
        })),
      );
      showToast('Removed custom AI.');
    },
    [activeProvider, selectProvider, showToast],
  );

  const getThread = useCallback(
    (projectId: string, providerId: AiProviderId) =>
      threads[projectId]?.[providerId] ?? [],
    [threads],
  );

  const handleAddMessage = useCallback(
    (providerId: AiProviderId, role: 'user' | 'assistant', content: string) => {
      const message = {
        id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        role,
        content,
        timestamp: Date.now(),
      };
      setThreads((prev) => {
        const projThreads = prev[activeProject.id] ?? {};
        return {
          ...prev,
          [activeProject.id]: {
            ...projThreads,
            [providerId]: [...(projThreads[providerId] ?? []), message],
          },
        };
      });
    },
    [activeProject.id],
  );

  const handleDeleteMessage = useCallback(
    (providerId: AiProviderId, messageId: string) => {
      setThreads((prev) => {
        const projThreads = prev[activeProject.id];
        if (!projThreads) return prev;
        return {
          ...prev,
          [activeProject.id]: {
            ...projThreads,
            [providerId]: (projThreads[providerId] ?? []).filter(
              (m) => m.id !== messageId,
            ),
          },
        };
      });
    },
    [activeProject.id],
  );

  const handleSetCooldown = useCallback(
    (providerId: AiProviderId, hours: number | null) => {
      const cfg = resolveProviderConfig(providerId, providersMap);
      setCooldowns((prev) => {
        if (hours === null) {
          const next = { ...prev };
          delete next[providerId];
          return next;
        }
        return {
          ...prev,
          [providerId]: {
            expiresAt: Date.now() + hours * 3_600_000,
          },
        };
      });
      setNow(Date.now());
      showToast(
        hours === null
          ? `${cfg.name} cooldown cleared.`
          : `${cfg.name} marked on cooldown for ${hours}h.`,
      );
    },
    [providersMap, showToast],
  );

  const handleSaveToContext = useCallback(
    (title: string, content: string, sourceProvider: AiProviderId | 'manual') => {
      const entry = {
        id: `ctx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title,
        content,
        sourceProvider,
        createdAt: Date.now(),
      };
      setProjects((prev) =>
        prev.map((p) =>
          p.id === activeProject.id
            ? {
                ...p,
                contextLog: [...p.contextLog, entry],
                updatedAt: Date.now(),
              }
            : p,
        ),
      );
      showToast(`Saved "${title}" to Context Log.`);
    },
    [activeProject.id, showToast],
  );

  const handleDeleteContext = useCallback(
    (entryId: string) => {
      setProjects((prev) =>
        prev.map((p) =>
          p.id === activeProject.id
            ? {
                ...p,
                contextLog: p.contextLog.filter((e) => e.id !== entryId),
                updatedAt: Date.now(),
              }
            : p,
        ),
      );
    },
    [activeProject.id],
  );

  const handleCreateProject = useCallback(
    (name: string, goal: string) => {
      const id = `proj-${Date.now()}`;
      const newProject: ProjectRecord = {
        id,
        name,
        goal,
        contextLog: [],
        fallbackOrder: syncFallbackOrder(DEFAULT_FALLBACK_ORDER, enabledProviderIds),
        teamSteps: createDefaultTeamSteps(),
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      setProjects((prev) => [newProject, ...prev]);
      setThreads((prev) => ({ ...prev, [id]: {} }));
      setUnifiedThreads((prev) => ({ ...prev, [id]: [] }));
      setActiveProjectId(id);
      setActiveTeamStep(0);
      showToast(`Created project "${name}".`);
    },
    [enabledProviderIds, showToast],
  );

  const handleUpdateGoal = useCallback(
    (projectId: string, goal: string) => {
      setProjects((prev) =>
        prev.map((p) =>
          p.id === projectId ? { ...p, goal, updatedAt: Date.now() } : p,
        ),
      );
      showToast('Updated project goal.');
    },
    [showToast],
  );

  const handleDeleteProject = useCallback(
    (projectId: string) => {
      setProjects((prev) => {
        if (prev.length <= 1) return prev;
        const remaining = prev.filter((p) => p.id !== projectId);
        if (activeProjectId === projectId) {
          setActiveProjectId(remaining[0].id);
        }
        return remaining;
      });
      showToast('Deleted project.');
    },
    [activeProjectId, showToast],
  );

  const handleReorderFallback = useCallback(
    (providerId: AiProviderId, direction: -1 | 1) => {
      setProjects((prev) =>
        prev.map((p) =>
          p.id === activeProject.id
            ? {
                ...p,
                fallbackOrder: reorderFallbackOrder(
                  syncFallbackOrder(p.fallbackOrder, enabledProviderIds),
                  providerId,
                  direction,
                ),
                updatedAt: Date.now(),
              }
            : p,
        ),
      );
    },
    [activeProject.id, enabledProviderIds],
  );

  const handleUpdateTeamStep = useCallback(
    (stepIndex: number, patch: Partial<TeamStepConfig>) => {
      setProjects((prev) =>
        prev.map((p) => {
          if (p.id !== activeProject.id) return p;
          const nextSteps = p.teamSteps.map((step, idx) =>
            idx === stepIndex ? { ...step, ...patch } : step,
          );
          return { ...p, teamSteps: nextSteps, updatedAt: Date.now() };
        }),
      );
    },
    [activeProject.id],
  );

  const handleStartTeamStep = useCallback(
    async (stepIndex: number, initialBrief: string) => {
      const step = activeProject.teamSteps[stepIndex];
      if (!step) return;
      const previousStep = stepIndex > 0 ? activeProject.teamSteps[stepIndex - 1] : null;
      const previousOutput = previousStep
        ? extractLatestAssistantOutput(
            getThread(activeProject.id, previousStep.providerId),
          )
        : '';

      const prompt = buildTeamStepPrompt({
        projectName: activeProject.name,
        projectGoal: activeProject.goal,
        contextLog: activeProject.contextLog,
        roleName: step.roleName,
        roleInstruction: step.instruction,
        previousOutput,
        initialBrief,
      });

      const copied = settings.autoCopyHandoff
        ? await copyToClipboard(prompt, `${step.roleName} prompt`)
        : false;
      setActiveTeamStep(stepIndex);
      selectProvider(step.providerId);
      setHandoffBanner({
        id: `banner-${Date.now()}`,
        fromProvider: activeProvider,
        toProvider: step.providerId,
        prompt,
        mode: 'team',
        roleLabel: step.roleName,
        copiedToClipboard: copied,
      });
      setTeamSheetOpen(false);
    },
    [
      activeProject,
      activeProvider,
      copyToClipboard,
      getThread,
      selectProvider,
      settings.autoCopyHandoff,
    ],
  );

  const handlePassOutputToNext = useCallback(
    async (currentStepIndex: number) => {
      const currentStep = activeProject.teamSteps[currentStepIndex];
      const nextStepIndex =
        currentStepIndex >= activeProject.teamSteps.length - 1
          ? 0
          : currentStepIndex + 1;
      const nextStep = activeProject.teamSteps[nextStepIndex];
      if (!currentStep || !nextStep) return;

      const output = extractLatestAssistantOutput(
        getThread(activeProject.id, activeProvider),
      );
      if (output) {
        handleSaveToContext(`${currentStep.roleName} Output`, output, activeProvider);
      }

      const prompt = buildTeamStepPrompt({
        projectName: activeProject.name,
        projectGoal: activeProject.goal,
        contextLog: activeProject.contextLog,
        roleName: nextStep.roleName,
        roleInstruction: nextStep.instruction,
        previousOutput: output,
        initialBrief: '',
      });

      const copied = settings.autoCopyHandoff
        ? await copyToClipboard(prompt, `${nextStep.roleName} handoff`)
        : false;
      setActiveTeamStep(nextStepIndex);
      selectProvider(nextStep.providerId);
      setHandoffBanner({
        id: `banner-${Date.now()}`,
        fromProvider: activeProvider,
        toProvider: nextStep.providerId,
        prompt,
        mode: 'team',
        roleLabel: nextStep.roleName,
        copiedToClipboard: copied,
      });
      setTeamSheetOpen(false);
    },
    [
      activeProject,
      activeProvider,
      copyToClipboard,
      getThread,
      handleSaveToContext,
      selectProvider,
      settings.autoCopyHandoff,
    ],
  );

  const handleBroadcastSingle = useCallback(
    (providerId: AiProviderId, prompt: string) => {
      const cfg = resolveProviderConfig(providerId, providersMap);
      setDrafts((prev) => ({ ...prev, [providerId]: prompt }));
      selectProvider(providerId);
      setWorkspaceMode('tabs');
      setTeamSheetOpen(false);
      showToast(`Prompt loaded into ${cfg.name}.`);
    },
    [providersMap, selectProvider, showToast],
  );

  const handleBroadcastAll = useCallback(
    (prompt: string) => {
      setDrafts((prev) => {
        const next = { ...prev };
        for (const id of enabledProviderIds) next[id] = prompt;
        return next;
      });
      setTeamSheetOpen(false);
      showToast(`Prompt queued into all ${enabledProviderIds.length} enabled AIs.`);
    },
    [enabledProviderIds, showToast],
  );

  const handleConfirmHandoff = useCallback(
    async (payload: {
      targetProvider: AiProviderId;
      prompt: string;
      markSourceCooldown: boolean;
      transcript: string;
    }) => {
      const source = activeProvider;
      const targetCfg = resolveProviderConfig(payload.targetProvider, providersMap);
      if (payload.markSourceCooldown) {
        setCooldowns((prev) => ({
          ...prev,
          [source]: {
            expiresAt: Date.now() + settings.defaultCooldownHours * 3_600_000,
          },
        }));
        setNow(Date.now());
      }
      const copied = settings.autoCopyHandoff
        ? await copyToClipboard(payload.prompt, `handoff for ${targetCfg.name}`)
        : false;
      setHandoffModalOpen(false);
      selectProvider(payload.targetProvider, true);
      setHandoffBanner({
        id: `banner-${Date.now()}`,
        fromProvider: source,
        toProvider: payload.targetProvider,
        prompt: payload.prompt,
        mode: 'limit',
        copiedToClipboard: copied,
      });
    },
    [
      activeProvider,
      copyToClipboard,
      providersMap,
      selectProvider,
      settings.autoCopyHandoff,
      settings.defaultCooldownHours,
    ],
  );

  const handlePasteAndContinue = useCallback(() => {
    if (!handoffBanner) return;
    const cfg = resolveProviderConfig(handoffBanner.toProvider, providersMap);
    if (workspaceMode === 'unified') {
      setUnifiedDraft(handoffBanner.prompt);
    } else {
      setDrafts((prev) => ({
        ...prev,
        [handoffBanner.toProvider]: handoffBanner.prompt,
      }));
    }
    selectProvider(handoffBanner.toProvider);
    setHandoffBanner(null);
    showToast(`Continuation prompt inserted into ${cfg.name}.`);
  }, [handoffBanner, providersMap, selectProvider, showToast, workspaceMode]);

  const activeTranscript = useMemo(
    () => extractTranscriptFromMessages(getThread(activeProject.id, activeProvider), 6),
    [activeProject.id, activeProvider, getThread],
  );

  const mountedProviderIds = useMemo(() => {
    const ids = lruCachedIds.includes(activeProvider)
      ? lruCachedIds
      : touchLruCache(lruCachedIds, activeProvider, MAX_LRU_WEBVIEWS);
    return ids.filter((id) => Boolean(providersMap[id]));
  }, [lruCachedIds, activeProvider, providersMap]);

  const toastNode = toast ? (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed bottom-20 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-lg bg-[#1F1F27] border border-[#3A3A47] text-xs font-medium text-[#F5F5F7] shadow-xl shadow-black/60 whitespace-nowrap"
    >
      {toast}
    </div>
  ) : null;

  // STAGE 1A: 3-Slide Onboarding Carousel
  if (stage === 'intro') {
    return (
      <>
        <IntroCarousel
          onComplete={() => {
            setReplayingIntro(false);
            setStage('select_ais');
          }}
          onSkipToMenu={
            replayingIntro
              ? () => {
                  setReplayingIntro(false);
                  setStage('menu');
                }
              : undefined
          }
        />
        {toastNode}
      </>
    );
  }

  // STAGE 1B: Select Active AIs Checklist
  if (stage === 'select_ais') {
    return (
      <>
        <SelectAisScreen
          allProviders={allProviders}
          enabledIds={enabledProviderIds}
          onToggleProvider={handleToggleProviderEnabled}
          onSelectAll={() => setEnabledProviderIds(allProviders.map((p) => p.id))}
          onAddCustomAi={handleAddCustomAi}
          onContinue={() => {
            setSingleLoginProvider(null);
            setLoginReturnStage('menu');
            setStage('login');
          }}
          onBack={() => setStage('intro')}
        />
        {toastNode}
      </>
    );
  }

  // STAGE 1C: Guided Login Wizard for every selected AI
  if (stage === 'login') {
    return (
      <>
        <LoginWizard
          providers={providersMap}
          enabledIds={enabledProviderIds}
          accounts={accounts}
          singleProvider={singleLoginProvider}
          onMarkSignedIn={(pid) => {
            const cfg = resolveProviderConfig(pid, providersMap);
            setAccounts((prev) => ({ ...prev, [pid]: 'connected' }));
            showToast(`${cfg.name} marked Connected.`);
          }}
          onMarkSkipped={(pid) => {
            setAccounts((prev) => ({ ...prev, [pid]: 'not_signed_in' }));
          }}
          onFinish={() => {
            setOnboardingComplete(true);
            setSingleLoginProvider(null);
            setStage(loginReturnStage);
          }}
          onCancel={
            onboardingComplete
              ? () => {
                  setSingleLoginProvider(null);
                  setStage(loginReturnStage);
                }
              : undefined
          }
        />
        {toastNode}
      </>
    );
  }

  // STAGE 2: Main Menu Screen
  if (stage === 'menu') {
    return (
      <>
        <MainMenu
          providers={providersMap}
          enabledIds={enabledProviderIds}
          projects={projects}
          activeProject={activeProject}
          accounts={accounts}
          cooldowns={cooldowns}
          now={now}
          onSelectProject={(projectId) => {
            setActiveProjectId(projectId);
            setActiveTeamStep(0);
          }}
          onCreateProject={handleCreateProject}
          onStartWorkspace={() => setStage('workspace')}
          onOpenSettings={() => setStage('settings')}
          onOpenAccountLogins={() => {
            setSingleLoginProvider(null);
            setLoginReturnStage('menu');
            setStage('login');
          }}
          onReplayIntro={() => {
            setReplayingIntro(true);
            setStage('intro');
          }}
        />
        {toastNode}
      </>
    );
  }

  // STAGE 3B: Settings Screen
  if (stage === 'settings') {
    return (
      <>
        <SettingsScreen
          allProviders={allProviders}
          providersMap={providersMap}
          enabledIds={enabledProviderIds}
          projects={projects}
          activeProject={activeProject}
          accounts={accounts}
          cooldowns={cooldowns}
          settings={settings}
          now={now}
          onBack={() => setStage('menu')}
          onToggleProviderEnabled={handleToggleProviderEnabled}
          onAddCustomAi={handleAddCustomAi}
          onDeleteCustomAi={handleDeleteCustomAi}
          onReconnectProvider={(pid) => {
            setSingleLoginProvider(pid);
            setLoginReturnStage('settings');
            setStage('login');
          }}
          onSignOutProvider={(pid) => {
            const cfg = resolveProviderConfig(pid, providersMap);
            setAccounts((prev) => ({ ...prev, [pid]: 'not_signed_in' }));
            showToast(`Signed out and cleared cookies for ${cfg.name}.`);
          }}
          onToggleDesktopSite={(pid) => {
            setSettings((prev) => ({
              ...prev,
              desktopSite: {
                ...prev.desktopSite,
                [pid]: !prev.desktopSite[pid],
              },
            }));
          }}
          onSaveEndpointOverride={(
            providerId: AiProviderId,
            config: ProviderEndpointConfig | null,
          ) => {
            setSettings((prev) => {
              const next = { ...(prev.endpointOverrides ?? {}) };
              if (config === null) {
                delete next[providerId];
              } else {
                next[providerId] = config;
              }
              return { ...prev, endpointOverrides: next };
            });
            showToast(
              config === null
                ? 'Cleared endpoint override (using WebView Bridge).'
                : `Saved endpoint override for ${resolveProviderConfig(providerId, providersMap).name}.`,
            );
          }}
          onReorderFallback={handleReorderFallback}
          onSetDefaultCooldown={(hours: CooldownDurationHours) => {
            setSettings((prev) => ({ ...prev, defaultCooldownHours: hours }));
            showToast(`Default cooldown set to ${hours}h.`);
          }}
          onToggleAutoCopy={() =>
            setSettings((prev) => ({
              ...prev,
              autoCopyHandoff: !prev.autoCopyHandoff,
            }))
          }
          onCreateProject={handleCreateProject}
          onUpdateGoal={handleUpdateGoal}
          onDeleteProject={handleDeleteProject}
          onOpenAndroidSource={() => setAndroidSheetOpen(true)}
          onResetIntroAndWizard={() => {
            setOnboardingComplete(false);
            setReplayingIntro(false);
            setSingleLoginProvider(null);
            setAccounts({});
            setStage('intro');
          }}
        />
        <AndroidSourceSheet
          open={androidSheetOpen}
          onClose={() => setAndroidSheetOpen(false)}
          onCopyText={(text, label) => void copyToClipboard(text, label)}
          onToast={showToast}
        />
        {toastNode}
      </>
    );
  }

  // STAGE 3A: Live AI Workspace ("All-in-One Chat" default + "WebView Tabs")
  return (
    <div className="flex flex-col h-dvh bg-[#0D0D10] text-[#F5F5F7] overflow-hidden stage-enter">
      {/* Compact Top App Bar with Mode Switcher */}
      <header className="flex items-center justify-between gap-2 px-3 sm:px-5 h-14 bg-[#17171D] border-b border-[#282832] shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => setStage('menu')}
            aria-label="Back to Main Menu"
            className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-[#D4D4D8] hover:text-white hover:bg-[#23232C] transition-colors shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          </button>

          {/* Top Workspace Mode Switcher */}
          <div
            role="tablist"
            aria-label="Workspace mode"
            className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-[#0D0D10] border border-[#282832] shrink-0"
          >
            <button
              type="button"
              role="tab"
              aria-selected={workspaceMode === 'unified'}
              onClick={() => setWorkspaceMode('unified')}
              className={`inline-flex items-center gap-1.5 h-8 px-2.5 sm:px-3 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                workspaceMode === 'unified'
                  ? 'bg-[#E53935] text-white'
                  : 'text-[#A1A1AA] hover:text-white'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">All-in-One Chat</span>
              <span className="sm:hidden">Unified</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={workspaceMode === 'tabs'}
              onClick={() => setWorkspaceMode('tabs')}
              className={`inline-flex items-center gap-1.5 h-8 px-2.5 sm:px-3 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                workspaceMode === 'tabs'
                  ? 'bg-[#E53935] text-white'
                  : 'text-[#A1A1AA] hover:text-white'
              }`}
            >
              <Globe className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">WebView Tabs</span>
              <span className="sm:hidden">Tabs</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setProjectDrawerOpen(true)}
            aria-label={`Switch project, current project ${activeProject.name}`}
            className="hidden md:inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md bg-[#23232C] border border-[#343440] text-xs font-medium text-[#E4E4E7] hover:text-white min-w-0 max-w-[165px] cursor-pointer"
          >
            <FolderOpen className="w-3.5 h-3.5 text-[#A1A1AA] shrink-0" aria-hidden="true" />
            <span className="truncate">{activeProject.name}</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setProjectDrawerOpen(true)}
            aria-label="Open project workspace drawer"
            className="inline-flex md:hidden items-center justify-center w-9 h-9 rounded-lg text-[#A1A1AA] hover:text-white hover:bg-[#23232C] cursor-pointer"
          >
            <FolderOpen className="w-4 h-4" aria-hidden="true" />
          </button>

          {workspaceMode === 'tabs' && (
            <button
              type="button"
              onClick={() => {
                const cfg = resolveProviderConfig(activeProvider, providersMap);
                setReloadCounts((prev) => ({
                  ...prev,
                  [activeProvider]: (prev[activeProvider] ?? 0) + 1,
                }));
                showToast(`Reloaded ${cfg.name} pane.`);
              }}
              aria-label={`Reload ${resolveProviderConfig(activeProvider, providersMap).name} pane`}
              className="hidden sm:inline-flex items-center justify-center w-9 h-9 rounded-lg text-[#A1A1AA] hover:text-white hover:bg-[#23232C] cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
            </button>
          )}

          <button
            type="button"
            onClick={() => setAndroidSheetOpen(true)}
            aria-label="View Android Kotlin and Jetpack Compose source code"
            className="hidden sm:inline-flex items-center gap-1.5 h-9 px-2.5 rounded-lg bg-[#23232C] border border-[#343440] text-xs font-medium text-[#D4D4D8] hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileCode2 className="w-4 h-4" aria-hidden="true" />
            <span className="hidden lg:inline">Android Code</span>
          </button>

          <button
            type="button"
            onClick={() => setTeamSheetOpen(true)}
            aria-label="Open Team Workflow bottom sheet"
            className="inline-flex items-center gap-1.5 h-9 px-2.5 rounded-lg bg-[#23232C] border border-[#343440] text-xs font-medium text-[#D4D4D8] hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Users className="w-4 h-4" aria-hidden="true" />
            <span className="hidden lg:inline">Team</span>
          </button>

          <button
            type="button"
            onClick={() => setHandoffModalOpen(true)}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-[#23232C] border border-[#E53935]/55 text-xs font-semibold text-red-200 hover:bg-[#E53935] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowRightLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Handoff</span>
          </button>
        </div>
      </header>

      {/* Subtle Project Goal & Fallback Strip */}
      <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-2 bg-[#121217] border-b border-[#282832] text-xs text-[#A1A1AA] shrink-0">
        <p className="truncate max-w-2xl">
          <span className="text-white font-medium mr-1.5">{activeProject.name}:</span>
          {activeProject.goal}
        </p>
        <div className="hidden lg:flex items-center gap-1.5 shrink-0 text-[11px] text-[#71717A] tabular-nums">
          <span>LRU: {mountedProviderIds.length}/{MAX_LRU_WEBVIEWS} warm</span>
          <span aria-hidden="true">·</span>
          {syncedFallbackOrder.slice(0, 3).map((pid, idx) => (
            <span key={pid} className="inline-flex items-center gap-1">
              <span
                className={
                  isProviderOnCooldown(pid, cooldowns, now)
                    ? 'text-amber-400/90 line-through'
                    : pid === activeProvider
                      ? 'text-white font-medium'
                      : 'text-[#A1A1AA]'
                }
              >
                {resolveProviderConfig(pid, providersMap).shortName}
              </span>
              {idx < Math.min(2, syncedFallbackOrder.length - 1) && (
                <ArrowRight className="w-3 h-3 text-[#52525B]" aria-hidden="true" />
              )}
            </span>
          ))}
          {syncedFallbackOrder.length > 3 && (
            <span className="text-[#71717A]">+{syncedFallbackOrder.length - 3}</span>
          )}
          <span aria-hidden="true">·</span>
          <button
            type="button"
            onClick={() => setProjectDrawerOpen(true)}
            className="text-[#D4D4D8] hover:text-white underline underline-offset-2 cursor-pointer"
          >
            {activeProject.contextLog.length} saved
          </button>
        </div>
      </div>

      {/* Handoff continuation banner */}
      {handoffBanner && (
        <HandoffBanner
          banner={handoffBanner}
          providers={providersMap}
          onPasteAndContinue={handlePasteAndContinue}
          onCopy={() => copyToClipboard(handoffBanner.prompt, 'handoff prompt')}
          onDismiss={() => setHandoffBanner(null)}
        />
      )}

      {/* Main Workspace Area */}
      <main className="flex-1 flex flex-col min-h-0 relative">
        {workspaceMode === 'unified' ? (
          <UnifiedChatView
            project={activeProject}
            providersMap={providersMap}
            enabledProviders={enabledProviders}
            activeProvider={activeProvider}
            messages={currentUnifiedMessages}
            draft={unifiedDraft}
            teamReplyEnabled={teamReplyEnabled}
            workingProviderId={workingProviderId}
            workingRoleLabel={workingRoleLabel}
            cooldowns={cooldowns}
            endpointOverrides={settings.endpointOverrides}
            now={now}
            onDraftChange={setUnifiedDraft}
            onSelectProvider={(pid) => selectProvider(pid, true)}
            onToggleTeamReply={() => setTeamReplyEnabled((prev) => !prev)}
            onSendMessage={(prompt) => void handleUnifiedSend(prompt)}
            onRetryWithNextAi={(failed) => void handleRetryWithNextAi(failed)}
            onSimulateLimitHit={handleSimulateLimitHit}
            onCaptureManualReply={handleCaptureManualReply}
            onSaveToContext={(title, content, pid) =>
              handleSaveToContext(title, content, pid ?? 'manual')
            }
            onDeleteMessage={(msgId) =>
              setUnifiedThreads((prev) => ({
                ...prev,
                [activeProject.id]: (prev[activeProject.id] ?? []).filter(
                  (m) => m.id !== msgId,
                ),
              }))
            }
            onToast={showToast}
          />
        ) : (
          mountedProviderIds.map((providerId) => (
            <PersistentPane
              key={providerId}
              providerId={providerId}
              providerConfig={resolveProviderConfig(providerId, providersMap)}
              active={activeProvider === providerId}
              projectName={activeProject.name}
              messages={getThread(activeProject.id, providerId)}
              draft={drafts[providerId] ?? ''}
              cooldown={cooldowns[providerId]}
              desktopSiteEnabled={Boolean(settings.desktopSite[providerId])}
              now={now}
              reloadCount={reloadCounts[providerId] ?? 0}
              onDraftChange={(value) =>
                setDrafts((prev) => ({ ...prev, [providerId]: value }))
              }
              onAddMessage={(role, content) =>
                handleAddMessage(providerId, role, content)
              }
              onDeleteMessage={(msgId) => handleDeleteMessage(providerId, msgId)}
              onSaveToContext={(title, content) =>
                handleSaveToContext(title, content, providerId)
              }
              onSetCooldown={(hours) => handleSetCooldown(providerId, hours)}
              onLimitHit={() => {
                selectProvider(providerId);
                setHandoffModalOpen(true);
              }}
              onToast={showToast}
            />
          ))
        )}
        {toastNode}
      </main>

      {/* Horizontally Scrollable AI Switcher Bar (shown in WebView Tabs mode) */}
      {workspaceMode === 'tabs' && !keyboardOpen && (
        <nav
          aria-label="Enabled AI providers"
          className="flex items-stretch bg-[#17171D] border-t border-[#282832] shrink-0"
        >
          <div className="flex-1 flex items-stretch overflow-x-auto">
            {enabledProviders.map((provider) => {
              const isSelected = activeProvider === provider.id;
              const isWarm = mountedProviderIds.includes(provider.id);
              const cd = cooldowns[provider.id];
              const isCooling = Boolean(cd && cd.expiresAt > now);
              const hasDraft = Boolean(drafts[provider.id]?.trim());

              return (
                <button
                  key={provider.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => selectProvider(provider.id)}
                  className={`relative flex items-center justify-center gap-1.5 h-13 px-4 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isSelected
                      ? 'text-white bg-[#1F1F27]'
                      : 'text-[#A1A1AA] hover:text-[#E4E4E7]'
                  }`}
                >
                  {isSelected && (
                    <span
                      className="absolute top-0 left-3 right-3 h-0.5 bg-[#E53935] rounded-b"
                      aria-hidden="true"
                    />
                  )}
                  <ProviderIcon
                    providerId={provider.id}
                    className={`w-4 h-4 shrink-0 ${isSelected ? 'text-[#E53935]' : ''}`}
                  />
                  <span>{provider.shortName}</span>
                  {isCooling && cd ? (
                    <span className="inline-flex items-center gap-0.5 text-[10px] font-mono text-amber-400 tabular-nums">
                      <Clock className="w-2.5 h-2.5" aria-hidden="true" />
                      {formatCooldownRemaining(cd.expiresAt, now)}
                    </span>
                  ) : hasDraft ? (
                    <span className="text-[10px] text-[#71717A]">Draft</span>
                  ) : isWarm && !isSelected ? (
                    <span className="text-[10px] text-[#52525E]" aria-label="Cached in memory">
                      •
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setAllAisDrawerOpen(true)}
            aria-label={`Open All AIs drawer (${enabledProviders.length} active)`}
            className="flex items-center justify-center gap-1.5 h-13 px-4 border-l border-[#282832] bg-[#17171D] text-xs font-semibold text-white hover:bg-[#23232C] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LayoutGrid className="w-4 h-4 text-[#E53935]" aria-hidden="true" />
            <span className="hidden sm:inline">All AIs</span>
            <span className="text-[11px] font-mono text-[#A1A1AA] tabular-nums">
              {enabledProviders.length}
            </span>
          </button>
        </nav>
      )}

      {/* Modals & Drawers */}
      <HandoffModal
        key={handoffModalOpen ? `${activeProvider}-${activeProject.id}` : 'closed'}
        open={handoffModalOpen}
        providers={providersMap}
        enabledIds={enabledProviderIds}
        sourceProvider={activeProvider}
        project={activeProject}
        initialTranscript={activeTranscript}
        cooldowns={cooldowns}
        defaultCooldownHours={settings.defaultCooldownHours}
        now={now}
        onClose={() => setHandoffModalOpen(false)}
        onConfirm={handleConfirmHandoff}
        onToast={showToast}
      />

      <ProjectDrawer
        open={projectDrawerOpen}
        providers={providersMap}
        enabledIds={enabledProviderIds}
        projects={projects}
        activeProject={activeProject}
        cooldowns={cooldowns}
        now={now}
        onClose={() => setProjectDrawerOpen(false)}
        onSelectProject={(projectId) => {
          setActiveProjectId(projectId);
          setActiveTeamStep(0);
        }}
        onCreateProject={handleCreateProject}
        onUpdateGoal={handleUpdateGoal}
        onDeleteProject={handleDeleteProject}
        onAddContext={(title, content) =>
          handleSaveToContext(title, content, 'manual')
        }
        onDeleteContext={handleDeleteContext}
        onReorderFallback={handleReorderFallback}
        onSetCooldown={handleSetCooldown}
        onCopyText={(text, label) => void copyToClipboard(text, label)}
      />

      <AllAisDrawer
        open={allAisDrawerOpen}
        providers={enabledProviders}
        activeProvider={activeProvider}
        lruCachedIds={mountedProviderIds}
        accounts={accounts}
        cooldowns={cooldowns}
        now={now}
        onClose={() => setAllAisDrawerOpen(false)}
        onSelectProvider={(pid) => selectProvider(pid, workspaceMode === 'unified')}
        onAddCustomAi={handleAddCustomAi}
      />

      <TeamWorkflowSheet
        open={teamSheetOpen}
        providers={providersMap}
        enabledIds={enabledProviderIds}
        project={activeProject}
        activeProvider={activeProvider}
        activeStepIndex={activeTeamStep}
        onClose={() => setTeamSheetOpen(false)}
        onUpdateStep={handleUpdateTeamStep}
        onStartStep={(idx, brief) => void handleStartTeamStep(idx, brief)}
        onPassOutputToNext={(idx) => void handlePassOutputToNext(idx)}
        onBroadcastSingle={handleBroadcastSingle}
        onBroadcastAll={handleBroadcastAll}
      />

      <AndroidSourceSheet
        open={androidSheetOpen}
        onClose={() => setAndroidSheetOpen(false)}
        onCopyText={(text, label) => void copyToClipboard(text, label)}
        onToast={showToast}
      />
    </div>
  );
}
