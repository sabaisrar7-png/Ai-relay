import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTeamStepPrompt,
  buildUnifiedCarryOverPrompt,
  cleanAndroidUserAgent,
  extractLatestAssistantOutput,
  extractTranscriptFromMessages,
  formatCooldownRemaining,
  formatHandoffPrompt,
  getAccountStatus,
  getProviderBadgeStyle,
  isProviderOnCooldown,
  pickNextProvider,
  reorderFallbackOrder,
  syncFallbackOrder,
  touchLruCache,
  validateCustomAiInput,
  validateProjectInput,
} from './relayEngine';
import type { ChatMessage, ContextEntry } from '../types';

const now = 1_700_000_000_000;

test('touchLruCache keeps at most maxSize entries and evicts least recently used', () => {
  let cache: string[] = [];
  for (const id of ['gemini', 'chatgpt', 'claude', 'deepseek', 'grok']) {
    cache = touchLruCache(cache, id, 5);
  }
  assert.deepEqual(cache, ['gemini', 'chatgpt', 'claude', 'deepseek', 'grok']);

  // Accessing gemini moves it to most recent, so adding perplexity evicts chatgpt.
  cache = touchLruCache(cache, 'gemini', 5);
  cache = touchLruCache(cache, 'perplexity', 5);
  assert.deepEqual(cache, ['claude', 'deepseek', 'grok', 'gemini', 'perplexity']);
  assert.equal(cache.includes('chatgpt'), false);
});

test('syncFallbackOrder preserves order and appends newly enabled custom AIs', () => {
  const synced = syncFallbackOrder(
    ['chatgpt', 'claude', 'gemini', 'disabled_ai'],
    ['gemini', 'chatgpt', 'claude', 'meta_muse', 'custom_1'],
  );
  assert.deepEqual(synced, ['chatgpt', 'claude', 'gemini', 'meta_muse', 'custom_1']);
});

test('validateCustomAiInput accepts valid URLs and rejects invalid ones', () => {
  const ok = validateCustomAiInput('You.com', 'you.com/search');
  assert.equal(ok.valid, true);
  assert.equal(ok.normalizedUrl, 'https://you.com/search');
  assert.equal(ok.host, 'you.com');

  assert.equal(validateCustomAiInput('', 'https://you.com').valid, false);
  assert.equal(validateCustomAiInput('Bad', 'not a url').valid, false);
});

test('pickNextProvider handles dynamic lists and skips cooldown providers', () => {
  const order = ['chatgpt', 'claude', 'gemini', 'deepseek', 'meta_muse'];
  assert.equal(pickNextProvider('chatgpt', order, {}, now), 'claude');
  assert.equal(
    pickNextProvider(
      'chatgpt',
      order,
      { claude: { expiresAt: now + 60_000 } },
      now,
    ),
    'gemini',
  );
  assert.equal(
    pickNextProvider(
      'meta_muse',
      order,
      { chatgpt: { expiresAt: now + 60_000 } },
      now,
    ),
    'claude',
  );
  assert.equal(
    pickNextProvider(
      'chatgpt',
      ['chatgpt', 'claude'],
      { claude: { expiresAt: now + 60_000 } },
      now,
    ),
    null,
  );
});

test('isProviderOnCooldown handles expired and active timers accurately', () => {
  assert.equal(isProviderOnCooldown('gemini', {}, now), false);
  assert.equal(
    isProviderOnCooldown('gemini', { gemini: { expiresAt: now + 1000 } }, now),
    true,
  );
  assert.equal(
    isProviderOnCooldown('gemini', { gemini: { expiresAt: now } }, now),
    false,
  );
});

test('formatCooldownRemaining renders readable durations', () => {
  assert.equal(formatCooldownRemaining(now - 5000, now), 'Ready');
  assert.equal(formatCooldownRemaining(now + 45 * 60_000, now), '45m');
  assert.equal(formatCooldownRemaining(now + 3 * 60 * 60_000, now), '3h');
  assert.equal(formatCooldownRemaining(now + (2 * 60 + 15) * 60_000, now), '2h 15m');
});

test('reorderFallbackOrder moves providers safely within bounds', () => {
  assert.deepEqual(
    reorderFallbackOrder(['chatgpt', 'claude', 'gemini'], 'gemini', -1),
    ['chatgpt', 'gemini', 'claude'],
  );
  assert.deepEqual(
    reorderFallbackOrder(['chatgpt', 'claude', 'gemini'], 'chatgpt', -1),
    ['chatgpt', 'claude', 'gemini'],
  );
  assert.deepEqual(
    reorderFallbackOrder(['chatgpt', 'claude', 'gemini'], 'chatgpt', 1),
    ['claude', 'chatgpt', 'gemini'],
  );
});

test('formatHandoffPrompt includes goal, checkpoints, and custom provider name', () => {
  const log: ContextEntry[] = [
    {
      id: '1',
      title: 'Auth Schema',
      content: 'Use DataStore Preferences for local project serialization.',
      sourceProvider: 'claude',
      createdAt: now,
    },
  ];
  const prompt = formatHandoffPrompt({
    projectGoal: 'Build AI Relay Hub in Kotlin',
    contextLog: log,
    recentTranscript: 'Assistant: Next we wire the WebViewClient.',
    sourceProvider: 'meta_muse',
    targetProvider: 'deepseek',
  });
  assert.match(prompt, /previous AI \(Meta Muse\) hit its limit\./);
  assert.match(prompt, /Project Goal: Build AI Relay Hub in Kotlin\./);
  assert.match(prompt, /Auth Schema: Use DataStore Preferences/);
});

test('extractTranscriptFromMessages and extractLatestAssistantOutput return recent content', () => {
  const messages: ChatMessage[] = [
    { id: '1', role: 'user', content: 'Draft outline', timestamp: now },
    { id: '2', role: 'assistant', content: 'Here is the outline.', timestamp: now + 1 },
    { id: '3', role: 'user', content: 'Expand section 2', timestamp: now + 2 },
  ];
  const transcript = extractTranscriptFromMessages(messages, 2);
  assert.equal(transcript.includes('Draft outline'), false);
  assert.equal(transcript.includes('Here is the outline.'), true);
  assert.equal(transcript.includes('Expand section 2'), true);
  assert.equal(extractLatestAssistantOutput(messages), 'Here is the outline.');
});

test('cleanAndroidUserAgent strips ; wv and Version/x.x while keeping Chrome version', () => {
  const raw =
    'Mozilla/5.0 (Linux; Android 14; Pixel 8; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/128.0.6613.127 Mobile Safari/537.36';
  const cleaned = cleanAndroidUserAgent(raw);
  assert.equal(cleaned.includes('; wv'), false);
  assert.equal(cleaned.includes('Version/4.0'), false);
  assert.equal(cleaned.includes('Chrome/128.0.6613.127'), true);
});

test('buildTeamStepPrompt formats role handoff clearly', () => {
  const result = buildTeamStepPrompt({
    projectName: 'Coding Project',
    projectGoal: 'Ship clean Compose UI',
    contextLog: [],
    roleName: 'Builder / Coder',
    roleInstruction: 'Write production Kotlin code',
    previousOutput: 'Step 1 architecture plan ready.',
    initialBrief: '',
  });
  assert.match(result, /Your Role: Builder \/ Coder/);
  assert.match(result, /Step 1 architecture plan ready\./);
});

test('validateProjectInput rejects empty fields and accepts valid input', () => {
  assert.equal(validateProjectInput('', 'Some goal').valid, false);
  assert.equal(validateProjectInput('Valid', '   ').valid, false);
  assert.equal(validateProjectInput('API Sprint', 'Migrate endpoints cleanly').valid, true);
});

test('getAccountStatus prioritizes cooldown over connected and flags signed-out accounts', () => {
  assert.equal(getAccountStatus('gemini', true, {}, now).status, 'connected');
  assert.equal(getAccountStatus('gemini', false, {}, now).status, 'not_signed_in');
  assert.equal(
    getAccountStatus('chatgpt', true, { chatgpt: { expiresAt: now + 3 * 3_600_000 } }, now).status,
    'cooldown',
  );
  assert.match(
    getAccountStatus('chatgpt', true, { chatgpt: { expiresAt: now + 90 * 60_000 } }, now).label,
    /1h 30m/,
  );
});

test('buildUnifiedCarryOverPrompt packages goal, rolling history, and switch header', () => {
  const prompt = buildUnifiedCarryOverPrompt({
    projectGoal: 'Ship unified Android chat',
    contextLog: [
      { id: '1', title: 'UI', content: 'Single LazyColumn timeline', sourceProvider: 'gemini', createdAt: now },
    ],
    recentMessages: [
      { kind: 'user', content: 'Design the bottom input bar' },
      { kind: 'assistant', providerId: 'chatgpt', content: 'Include a Model Switcher pill.' },
      { kind: 'system_divider', content: 'Switched from ChatGPT to Claude' },
    ],
    userPrompt: 'Now implement the Compose composable.',
    previousProvider: 'chatgpt',
    targetProvider: 'claude',
  });
  assert.match(prompt, /Continuing seamlessly from ChatGPT to Claude/);
  assert.match(prompt, /Project Goal: Ship unified Android chat/);
  assert.match(prompt, /Include a Model Switcher pill\./);
  assert.equal(prompt.includes('Switched from ChatGPT to Claude'), false);
  assert.match(prompt, /Now implement the Compose composable\./);
});

test('getProviderBadgeStyle returns distinct tint classes for built-in and custom providers', () => {
  assert.notEqual(getProviderBadgeStyle('chatgpt'), getProviderBadgeStyle('claude'));
  assert.notEqual(getProviderBadgeStyle('gemini'), getProviderBadgeStyle('meta_muse'));
  assert.ok(getProviderBadgeStyle('custom_xyz').includes('text-'));
});
