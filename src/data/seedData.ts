import { ProjectRecord, TeamStepConfig, ThreadMap, UnifiedThreadMap } from '../types';

export function createDefaultTeamSteps(): TeamStepConfig[] {
  return [
    {
      id: 'step-planner',
      roleName: 'Planner',
      providerId: 'gemini',
      instruction:
        'Break the task down into clear milestones, edge cases, and acceptance criteria before writing any final output.',
    },
    {
      id: 'step-builder',
      roleName: 'Builder / Coder',
      providerId: 'claude',
      instruction:
        'Implement the complete solution based on the plan. Keep code clean, idiomatic, and ready to run.',
    },
    {
      id: 'step-reviewer',
      roleName: 'Reviewer / Fixer',
      providerId: 'chatgpt',
      instruction:
        'Audit the implementation for subtle bugs, missing states, or regressions, and supply exact fixes.',
    },
  ];
}

const baseTime = Date.now() - 1000 * 60 * 90;

export const SEED_PROJECTS: ProjectRecord[] = [
  {
    id: 'proj-coding',
    name: 'Coding Project',
    goal: 'Build AI Relay Hub in Kotlin and Jetpack Compose with 12+ AI web workspaces (LRU cache of 5 active WebViews), local project persistence, cooldown-aware auto handoff, and a Team Relay bottom sheet.',
    contextLog: [
      {
        id: 'ctx-1',
        title: 'WebView LRU Cache',
        content:
          'Keep up to 5 most-recently-used WebViews mounted in memory inside a Compose Box using a LinkedHashMap LRU cache and toggle View.VISIBLE / View.GONE.',
        sourceProvider: 'chatgpt',
        createdAt: baseTime + 1000 * 60 * 10,
      },
      {
        id: 'ctx-2',
        title: 'User-Agent Cleaning Rule',
        content:
          'Strip "; wv" and "Version/x.x" from WebSettings.userAgentString while preserving the device Chrome version so Google and Cloudflare login flows stay intact.',
        sourceProvider: 'claude',
        createdAt: baseTime + 1000 * 60 * 25,
      },
      {
        id: 'ctx-3',
        title: 'Storage Choice',
        content:
          'Use Preferences DataStore with kotlinx.serialization JSON string for projects, custom AIs, context checkpoints, fallback order, and cooldown expiry timestamps.',
        sourceProvider: 'gemini',
        createdAt: baseTime + 1000 * 60 * 40,
      },
    ],
    fallbackOrder: [
      'chatgpt',
      'claude',
      'gemini',
      'deepseek',
      'grok',
      'perplexity',
      'qwen',
      'kimi',
      'mistral',
      'copilot',
      'meta_ai',
      'meta_muse',
    ],
    teamSteps: createDefaultTeamSteps(),
    createdAt: baseTime,
    updatedAt: baseTime + 1000 * 60 * 40,
  },
  {
    id: 'proj-video',
    name: 'Video Script',
    goal: 'Write a tight 6-minute YouTube walkthrough covering how AI Relay Hub eliminates lost chat limits across Gemini, ChatGPT, and Claude.',
    contextLog: [
      {
        id: 'ctx-v1',
        title: 'Hook Structure',
        content:
          'Open on the frustration of hitting a mid-debug message limit in ChatGPT and losing 20 minutes of project context.',
        sourceProvider: 'gemini',
        createdAt: baseTime + 1000 * 60 * 12,
      },
      {
        id: 'ctx-v2',
        title: 'Demo Sequence',
        content:
          'Show instant tab switching first, then trigger a simulated 3-hour cooldown on Claude and run Auto Handoff directly into Gemini.',
        sourceProvider: 'claude',
        createdAt: baseTime + 1000 * 60 * 28,
      },
    ],
    fallbackOrder: ['chatgpt', 'claude', 'gemini'],
    teamSteps: [
      {
        id: 'step-v1',
        roleName: 'Outline Strategist',
        providerId: 'gemini',
        instruction: 'Structure pacing, timestamps, and visual B-roll cues for high viewer retention.',
      },
      {
        id: 'step-v2',
        roleName: 'Script Writer',
        providerId: 'claude',
        instruction: 'Draft natural spoken voiceover lines with concise transitions and punchy hooks.',
      },
      {
        id: 'step-v3',
        roleName: 'Editor & Tightener',
        providerId: 'chatgpt',
        instruction: 'Trim filler phrasing, sharpen the call to action, and flag weak transitions.',
      },
    ],
    createdAt: baseTime - 1000 * 60 * 120,
    updatedAt: baseTime + 1000 * 60 * 28,
  },
  {
    id: 'proj-homework',
    name: 'Homework',
    goal: 'Complete Operating Systems lab notes on virtual memory paging, TLB hit ratios, and page replacement algorithms with worked examples.',
    contextLog: [
      {
        id: 'ctx-h1',
        title: 'Formulas Verified',
        content:
          'EAT = alpha * (TLB + mem) + (1 - alpha) * (TLB + 2 * mem). Keep units consistent in nanoseconds.',
        sourceProvider: 'gemini',
        createdAt: baseTime + 1000 * 60 * 15,
      },
    ],
    fallbackOrder: ['chatgpt', 'claude', 'gemini'],
    teamSteps: [
      {
        id: 'step-h1',
        roleName: 'Concept Explainer',
        providerId: 'gemini',
        instruction: 'Explain core intuition and derive the key equations step by step.',
      },
      {
        id: 'step-h2',
        roleName: 'Worked Examples',
        providerId: 'claude',
        instruction: 'Work through two numeric practice problems showing every intermediate step.',
      },
      {
        id: 'step-h3',
        roleName: 'Answer Checker',
        providerId: 'chatgpt',
        instruction: 'Verify arithmetic, check units, and summarize common exam traps.',
      },
    ],
    createdAt: baseTime - 1000 * 60 * 240,
    updatedAt: baseTime + 1000 * 60 * 15,
  },
];

export const SEED_THREADS: ThreadMap = {
  'proj-coding': {
    chatgpt: [
      {
        id: 'm-c1',
        role: 'user',
        content:
          'Design the CookieManager and file upload wiring for three persistent Android WebViews so login sessions survive app restarts.',
        timestamp: baseTime + 1000 * 60 * 42,
      },
      {
        id: 'm-c2',
        role: 'assistant',
        content:
          'Call CookieManager.getInstance().apply { setAcceptCookie(true); setAcceptThirdPartyCookies(webView, true) } on setup, then call CookieManager.getInstance().flush() inside Activity.onPause(). For file uploads, override WebChromeClient.onShowFileChooser and forward the ValueCallback<Array<Uri>> to ActivityResultContracts.StartActivityForResult(). Next step: wire the IME inset handler so the bottom bar auto-hides when the software keyboard opens.',
        timestamp: baseTime + 1000 * 60 * 44,
      },
    ],
    claude: [
      {
        id: 'm-cl1',
        role: 'user',
        content:
          'Write the Kotlin helper that cleans WebSettings.userAgentString safely before loading Gemini, ChatGPT, and Claude.',
        timestamp: baseTime + 1000 * 60 * 30,
      },
      {
        id: 'm-cl2',
        role: 'assistant',
        content:
          'fun cleanUserAgent(raw: String): String = raw.replace(Regex(";\\\\s*wv\\\\b"), "").replace(Regex("\\\\bVersion/\\\\d+(?:\\\\.\\\\d+)*\\\\s*"), "").replace(Regex("\\\\s{2,}"), " ").trim(). This removes the WebView marker while preserving the installed Chrome version token.',
        timestamp: baseTime + 1000 * 60 * 32,
      },
    ],
    gemini: [
      {
        id: 'm-g1',
        role: 'user',
        content:
          'Outline the acceptance checklist for our single-activity Compose shell before coding starts.',
        timestamp: baseTime + 1000 * 60 * 20,
      },
      {
        id: 'm-g2',
        role: 'assistant',
        content:
          '1) Zero reload on tab switch via View.VISIBLE / View.GONE inside a Box. 2) Hardware back button navigates active WebView history before finishing activity. 3) Handoff packages Goal + Context Log + extracted DOM text and skips providers with active cooldown timers.',
        timestamp: baseTime + 1000 * 60 * 22,
      },
    ],
  },
  'proj-video': {
    chatgpt: [
      {
        id: 'mv-c1',
        role: 'user',
        content: 'Tighten the 20-second intro hook for clarity and energy.',
        timestamp: baseTime + 1000 * 60 * 30,
      },
      {
        id: 'mv-c2',
        role: 'assistant',
        content:
          '"Nothing kills momentum faster than hitting a message limit halfway through a build. Here is how I switch between ChatGPT, Claude, and Gemini in one tap without repeating my project context."',
        timestamp: baseTime + 1000 * 60 * 31,
      },
    ],
    claude: [
      {
        id: 'mv-cl1',
        role: 'user',
        content: 'Draft the live demo narration for the Team Relay bottom sheet.',
        timestamp: baseTime + 1000 * 60 * 24,
      },
      {
        id: 'mv-cl2',
        role: 'assistant',
        content:
          'Start with Gemini as Planner, pass its milestone checklist straight to Claude as Builder, and finish with ChatGPT reviewing edge cases—all while saving every checkpoint into the shared Context Log.',
        timestamp: baseTime + 1000 * 60 * 26,
      },
    ],
    gemini: [
      {
        id: 'mv-g1',
        role: 'user',
        content: 'Map out the 6-minute chapter breakdown.',
        timestamp: baseTime + 1000 * 60 * 14,
      },
      {
        id: 'mv-g2',
        role: 'assistant',
        content:
          '0:00 Problem hook · 0:45 Persistent 3-tab shell · 2:10 Cooldowns & Auto Handoff · 3:50 Team Relay pipeline · 5:15 Wrap-up & Kotlin architecture.',
        timestamp: baseTime + 1000 * 60 * 16,
      },
    ],
  },
  'proj-homework': {
    chatgpt: [
      {
        id: 'mh-c1',
        role: 'user',
        content: 'Check my TLB effective access time calculation for alpha = 0.90, TLB = 10ns, RAM = 100ns.',
        timestamp: baseTime + 1000 * 60 * 18,
      },
      {
        id: 'mh-c2',
        role: 'assistant',
        content:
          'Hit case: 10 + 100 = 110ns. Miss case: 10 + 200 = 210ns. EAT = 0.90(110) + 0.10(210) = 99 + 21 = 120ns. Your units and substitution are correct.',
        timestamp: baseTime + 1000 * 60 * 19,
      },
    ],
    claude: [],
    gemini: [
      {
        id: 'mh-g1',
        role: 'user',
        content: 'Explain why Belady’s anomaly affects FIFO but not LRU.',
        timestamp: baseTime + 1000 * 60 * 12,
      },
      {
        id: 'mh-g2',
        role: 'assistant',
        content:
          'LRU is a stack algorithm: the set of pages kept in n frames is always a subset of the pages kept in n + 1 frames. FIFO lacks this inclusion property, so adding a frame can occasionally increase page faults.',
        timestamp: baseTime + 1000 * 60 * 13,
      },
    ],
  },
};

export const SEED_UNIFIED_THREADS: UnifiedThreadMap = {
  'proj-coding': [
    {
      id: 'u-1',
      kind: 'user',
      content:
        'Outline the cleanest architecture for keeping 12+ AI web chatbots fast inside one Android Compose app without any API keys.',
      timestamp: baseTime + 1000 * 60 * 10,
    },
    {
      id: 'u-2',
      kind: 'assistant',
      providerId: 'gemini',
      roleLabel: 'Planner',
      content:
        'Use a hybrid shell: keep an LRU cache of up to 5 active WebViews in memory (destroying the eldest cleanly on eviction) and route all messages through a single unified chat timeline stored per project in Preferences DataStore.',
      timestamp: baseTime + 1000 * 60 * 12,
      viaBridge: 'webview_bridge',
    },
    {
      id: 'u-3',
      kind: 'system_divider',
      content: 'Switched from Gemini to Claude',
      timestamp: baseTime + 1000 * 60 * 14,
    },
    {
      id: 'u-4',
      kind: 'assistant',
      providerId: 'claude',
      roleLabel: 'Builder / Coder',
      content:
        'Wrap each WebView with a lightweight JS adapter (injectPrompt, submitPrompt, observeLatestReply via MutationObserver). Add a "Peek Live WebView" sheet so CAPTCHAs or login prompts never block the unified thread.',
      timestamp: baseTime + 1000 * 60 * 16,
      viaBridge: 'webview_bridge',
    },
    {
      id: 'u-5',
      kind: 'user',
      content: 'What happens if ChatGPT hits its message limit mid-thread?',
      timestamp: baseTime + 1000 * 60 * 18,
    },
    {
      id: 'u-6',
      kind: 'error',
      providerId: 'chatgpt',
      content:
        'ChatGPT reached its message cap before finishing the reply. Tap below to continue seamlessly with the next available AI in your chain.',
      failed: true,
      retryPrompt: 'What happens if ChatGPT hits its message limit mid-thread?',
      timestamp: baseTime + 1000 * 60 * 19,
    },
  ],
  'proj-video': [
    {
      id: 'uv-1',
      kind: 'user',
      content: 'Draft a punchy 15-second opener showcasing All-in-One Chat.',
      timestamp: baseTime + 1000 * 60 * 22,
    },
    {
      id: 'uv-2',
      kind: 'assistant',
      providerId: 'meta_muse',
      content:
        '"Stop copy-pasting prompts across twelve browser tabs. Ask Gemini to plan, switch to Claude to build, and finish with DeepSeek—all inside one continuous chat thread."',
      timestamp: baseTime + 1000 * 60 * 24,
      viaBridge: 'webview_bridge',
    },
  ],
  'proj-homework': [
    {
      id: 'uh-1',
      kind: 'user',
      content: 'Give me the TLB effective access time formula with units.',
      timestamp: baseTime + 1000 * 60 * 15,
    },
    {
      id: 'uh-2',
      kind: 'assistant',
      providerId: 'deepseek',
      content:
        'EAT = α(t_TLB + t_mem) + (1 - α)(t_TLB + 2·t_mem). Example: with α = 0.90, t_TLB = 10ns, and t_mem = 100ns, EAT = 0.90(110) + 0.10(210) = 120ns.',
      timestamp: baseTime + 1000 * 60 * 17,
      viaBridge: 'webview_bridge',
    },
  ],
};
