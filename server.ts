import 'dotenv/config';
import express, { Request, Response } from 'express';
import fs from 'fs';
import net from 'net';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const GEMINI_MODEL = 'gemini-helium';
const MAX_MESSAGES = 60;
const MAX_TOTAL_CHARS = 120_000;
const REQUEST_TIMEOUT_MS = 25_000;

const geminiApiKey = (process.env.GEMINI_API_KEY || '').trim();
const geminiClient = geminiApiKey
  ? new GoogleGenAI({
      apiKey: geminiApiKey,
      httpOptions: {
        headers: { 'User-Agent': 'aistudio-build' },
        timeout: 30_000,
      },
    })
  : null;

interface ChatInputMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
  providerName?: string;
}

interface EndpointOverride {
  baseUrl?: string;
  apiKey?: string;
  model?: string;
}

function extractErrorDetails(err: unknown): { status: number; message: string } {
  if (!err || typeof err !== 'object') {
    return { status: 500, message: 'Unexpected server error while contacting the AI provider.' };
  }
  const e = err as {
    status?: unknown;
    code?: unknown;
    message?: unknown;
    error?: { code?: unknown; status?: unknown; message?: unknown };
  };
  let status = 500;
  if (typeof e.status === 'number' && e.status >= 400 && e.status < 600) {
    status = e.status;
  } else if (typeof e.error?.code === 'number' && e.error.code >= 400 && e.error.code < 600) {
    status = e.error.code;
  }
  const rawMessage =
    typeof e.message === 'string' && e.message.trim()
      ? e.message.trim()
      : typeof e.error?.message === 'string' && e.error.message.trim()
        ? e.error.message.trim()
        : 'Upstream AI request failed.';

  if (status === 500) {
    if (/429|RESOURCE_EXHAUSTED|rate[_\s-]?limit|quota/i.test(rawMessage)) status = 429;
    else if (/401|UNAUTHENTICATED|invalid[_\s-]?api[_\s-]?key/i.test(rawMessage)) status = 401;
    else if (/403|PERMISSION_DENIED/i.test(rawMessage)) status = 403;
    else if (/404|NOT_FOUND/i.test(rawMessage)) status = 404;
    else if (/400|INVALID_ARGUMENT/i.test(rawMessage)) status = 400;
  }

  return {
    status,
    message: rawMessage.slice(0, 420),
  };
}

function isPrivateOrBlockedIp(ip: string): boolean {
  const version = net.isIP(ip);
  if (version === 4) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
      return true;
    }
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }
  if (version === 6) {
    const lower = ip.toLowerCase();
    if (lower === '::1' || lower === '::') return true;
    if (lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80:')) return true;
    if (lower.startsWith('::ffff:')) {
      const mapped = lower.slice('::ffff:'.length);
      if (net.isIP(mapped) === 4) return isPrivateOrBlockedIp(mapped);
    }
    return false;
  }
  return false;
}

function validateExternalBaseUrl(rawUrl: string): { ok: true; completionsUrl: string; cleanBaseUrl: string } | { ok: false; error: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { ok: false, error: 'Base URL is required.' };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'Enter a valid full Base URL (for example, https://openrouter.ai/api/v1).' };
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { ok: false, error: 'Base URL must use https:// or http://.' };
  }
  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    !hostname ||
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    hostname === 'metadata.google.internal' ||
    isPrivateOrBlockedIp(hostname)
  ) {
    return {
      ok: false,
      error: 'For safety, private, loopback, and local metadata addresses are not allowed as provider endpoints.',
    };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, error: 'Do not embed credentials inside the Base URL.' };
  }
  const cleanBase = parsed.toString().replace(/\/+$/, '');
  const completionsUrl = cleanBase.endsWith('/chat/completions')
    ? cleanBase
    : `${cleanBase}/chat/completions`;
  return { ok: true, completionsUrl, cleanBaseUrl: cleanBase };
}

function sanitizeMessages(raw: unknown): { ok: true; messages: ChatInputMessage[] } | { ok: false; error: string } {
  if (!Array.isArray(raw) || raw.length === 0) {
    return { ok: false, error: 'At least one message is required.' };
  }
  if (raw.length > MAX_MESSAGES) {
    return { ok: false, error: `Conversation exceeds maximum window of ${MAX_MESSAGES} messages.` };
  }
  let totalChars = 0;
  const messages: ChatInputMessage[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') {
      return { ok: false, error: 'Invalid message payload.' };
    }
    const obj = item as Record<string, unknown>;
    const role = obj.role;
    const content = obj.content;
    if (role !== 'user' && role !== 'assistant' && role !== 'system') {
      return { ok: false, error: 'Message role must be user, assistant, or system.' };
    }
    if (typeof content !== 'string') {
      return { ok: false, error: 'Message content must be a string.' };
    }
    totalChars += content.length;
    if (totalChars > MAX_TOTAL_CHARS) {
      return { ok: false, error: 'Message history exceeds the maximum request size.' };
    }
    const providerName =
      typeof obj.providerName === 'string' && obj.providerName.trim()
        ? obj.providerName.trim().slice(0, 48)
        : undefined;
    messages.push({ role, content, providerName });
  }
  return { ok: true, messages };
}

function buildGeminiPromptFromHistory(messages: ChatInputMessage[]): string {
  const cleaned = messages.filter((m) => m.content.trim().length > 0);
  if (cleaned.length === 1 && cleaned[0].role === 'user') {
    return cleaned[0].content;
  }
  const history = cleaned.slice(0, -1);
  const latest = cleaned[cleaned.length - 1];
  const transcript = history
    .map((m) => {
      if (m.role === 'user') return `User: ${m.content.trim()}`;
      if (m.role === 'system') return `System: ${m.content.trim()}`;
      const label = m.providerName || 'Assistant';
      return `${label}: ${m.content.trim()}`;
    })
    .join('\n\n');

  if (!transcript) return latest.content;
  if (latest.role === 'user') {
    return `Conversation so far (may include replies from other AI models in the same shared thread):\n\n${transcript}\n\nLatest user message:\n${latest.content.trim()}`;
  }
  return `${transcript}\n\n${latest.providerName || 'Assistant'}: ${latest.content.trim()}`;
}

function writeSse(res: Response, payload: Record<string, unknown>): void {
  if (!res.writableEnded) {
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  }
}

async function parseUpstreamErrorText(upstream: globalThis.Response): Promise<string> {
  try {
    const text = await upstream.text();
    if (!text) return `Provider returned HTTP ${upstream.status}.`;
    try {
      const json = JSON.parse(text) as { error?: { message?: string } | string; message?: string };
      if (typeof json.error === 'string' && json.error.trim()) return json.error.trim().slice(0, 320);
      if (json.error && typeof json.error === 'object' && typeof json.error.message === 'string') {
        return json.error.message.trim().slice(0, 320);
      }
      if (typeof json.message === 'string' && json.message.trim()) return json.message.trim().slice(0, 320);
    } catch {
      // plain text fallback
    }
    return text.slice(0, 320);
  } catch {
    return `Provider returned HTTP ${upstream.status}.`;
  }
}

function useBuiltInGemini(providerId: string, endpoint?: EndpointOverride): boolean {
  if (providerId !== 'gemini') return false;
  return !endpoint?.baseUrl?.trim() && !endpoint?.apiKey?.trim();
}

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    ok: true,
    geminiConfigured: Boolean(geminiClient),
    geminiModel: GEMINI_MODEL,
  });
});

app.post('/api/test-connection', async (req: Request, res: Response) => {
  const body = (req.body || {}) as {
    providerId?: unknown;
    endpoint?: EndpointOverride;
  };
  const providerId = typeof body.providerId === 'string' ? body.providerId.trim() : '';
  const endpoint = body.endpoint && typeof body.endpoint === 'object' ? body.endpoint : undefined;

  if (!providerId) {
    res.status(400).json({ ok: false, status: 400, error: 'Missing providerId.' });
    return;
  }

  const startedAt = Date.now();

  if (useBuiltInGemini(providerId, endpoint)) {
    if (!geminiClient) {
      res.status(503).json({
        ok: false,
        status: 503,
        error: 'Built-in Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }
    try {
      const interaction = await geminiClient.interactions.create({
        model: GEMINI_MODEL,
        input: 'Reply with OK only.',
        generation_config: { thinking_level: 'minimal' },
        store: false,
      });
      const latencyMs = Date.now() - startedAt;
      const preview = (interaction.output_text || '').trim().slice(0, 40);
      res.json({
        ok: true,
        status: 200,
        latencyMs,
        model: GEMINI_MODEL,
        message: preview ? `Connected (${latencyMs}ms)` : `Connected (${latencyMs}ms)`,
      });
    } catch (err) {
      const { status, message } = extractErrorDetails(err);
      res.status(status).json({
        ok: false,
        status,
        latencyMs: Date.now() - startedAt,
        model: GEMINI_MODEL,
        error: message,
      });
    }
    return;
  }

  const baseUrl = typeof endpoint?.baseUrl === 'string' ? endpoint.baseUrl.trim() : '';
  const apiKey = typeof endpoint?.apiKey === 'string' ? endpoint.apiKey.trim() : '';
  const model = typeof endpoint?.model === 'string' ? endpoint.model.trim() : '';

  const urlCheck = validateExternalBaseUrl(baseUrl);
  if (!urlCheck.ok) {
    res.status(400).json({ ok: false, status: 400, error: urlCheck.error });
    return;
  }
  if (!apiKey) {
    res.status(400).json({ ok: false, status: 400, error: 'API Key is required for this provider.' });
    return;
  }
  if (!model) {
    res.status(400).json({ ok: false, status: 400, error: 'Model ID is required for this provider.' });
    return;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);

  try {
    const upstream = await fetch(urlCheck.completionsUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [{ role: 'user', content: 'Reply with OK' }],
        max_tokens: 8,
        stream: false,
      }),
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (!upstream.ok) {
      const errMsg = await parseUpstreamErrorText(upstream);
      res.status(upstream.status).json({
        ok: false,
        status: upstream.status,
        latencyMs: Date.now() - startedAt,
        model,
        error: errMsg,
      });
      return;
    }

    const latencyMs = Date.now() - startedAt;
    res.json({
      ok: true,
      status: upstream.status,
      latencyMs,
      model,
      message: `Connected (${latencyMs}ms)`,
    });
  } catch (err) {
    clearTimeout(timeout);
    const isAbort = err instanceof Error && err.name === 'AbortError';
    res.status(isAbort ? 504 : 502).json({
      ok: false,
      status: isAbort ? 504 : 502,
      latencyMs: Date.now() - startedAt,
      model,
      error: isAbort
        ? 'Connection test timed out after 15 seconds.'
        : 'Could not reach the provider endpoint URL. Check the Base URL and network access.',
    });
  }
});

app.post('/api/chat/stream', async (req: Request, res: Response) => {
  const body = (req.body || {}) as {
    providerId?: unknown;
    messages?: unknown;
    systemInstruction?: unknown;
    endpoint?: EndpointOverride;
  };

  const providerId = typeof body.providerId === 'string' ? body.providerId.trim() : '';
  const systemInstruction =
    typeof body.systemInstruction === 'string' ? body.systemInstruction.trim().slice(0, 8_000) : '';
  const endpoint = body.endpoint && typeof body.endpoint === 'object' ? body.endpoint : undefined;

  if (!providerId) {
    res.status(400).json({ ok: false, status: 400, error: 'Missing providerId.' });
    return;
  }

  const parsedMessages = sanitizeMessages(body.messages);
  if (!parsedMessages.ok) {
    res.status(400).json({ ok: false, status: 400, error: parsedMessages.error });
    return;
  }

  const messages = parsedMessages.messages;

  // Built-in Gemini via server-side @google/genai Interactions API
  if (useBuiltInGemini(providerId, endpoint)) {
    if (!geminiClient) {
      res.status(503).json({
        ok: false,
        status: 503,
        error: 'Built-in Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const promptInput = buildGeminiPromptFromHistory(messages);
    try {
      const stream = await geminiClient.interactions.create({
        model: GEMINI_MODEL,
        input: promptInput,
        system_instruction:
          systemInstruction ||
          'You are participating in AI Relay Hub, a shared multi-model workspace. Give clear, concise, practical answers. Build directly on prior messages from other models when present.',
        stream: true,
        store: false,
      });

      let emitted = false;
      for await (const event of stream) {
        if (res.writableEnded || res.destroyed) break;
        if (event.event_type === 'step.delta' && event.delta.type === 'text' && event.delta.text) {
          emitted = true;
          writeSse(res, { type: 'delta', text: event.delta.text });
        }
      }
      if (!emitted && !res.writableEnded) {
        writeSse(res, {
          type: 'error',
          status: 502,
          message: 'Gemini returned an empty response. Please try again.',
        });
      } else {
        writeSse(res, { type: 'done', model: GEMINI_MODEL });
      }
    } catch (err) {
      const { status, message } = extractErrorDetails(err);
      writeSse(res, { type: 'error', status, message });
    } finally {
      if (!res.writableEnded) res.end();
    }
    return;
  }

  // OpenAI-compatible external provider
  const baseUrl = typeof endpoint?.baseUrl === 'string' ? endpoint.baseUrl.trim() : '';
  const apiKey = typeof endpoint?.apiKey === 'string' ? endpoint.apiKey.trim() : '';
  const model = typeof endpoint?.model === 'string' ? endpoint.model.trim() : '';

  if (!baseUrl || !apiKey || !model) {
    res.status(400).json({
      ok: false,
      status: 400,
      unconfigured: true,
      error: 'Provider endpoint is not configured yet. Open Settings > Connections to set Base URL, API Key, and Model ID.',
    });
    return;
  }

  const urlCheck = validateExternalBaseUrl(baseUrl);
  if (!urlCheck.ok) {
    res.status(400).json({ ok: false, status: 400, error: urlCheck.error });
    return;
  }

  const formattedMessages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [];
  if (systemInstruction) {
    formattedMessages.push({ role: 'system', content: systemInstruction });
  }
  for (const m of messages) {
    if (!m.content.trim()) continue;
    if (m.role === 'assistant' && m.providerName) {
      formattedMessages.push({
        role: 'assistant',
        content: `[${m.providerName}]: ${m.content}`,
      });
    } else {
      formattedMessages.push({ role: m.role, content: m.content });
    }
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  req.on('close', () => {
    clearTimeout(timeout);
    if (!res.writableEnded) controller.abort();
  });

  let upstream: globalThis.Response;
  try {
    upstream = await fetch(urlCheck.completionsUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: formattedMessages,
        stream: true,
      }),
      signal: controller.signal,
    });
  } catch (err) {
    clearTimeout(timeout);
    const isAbort = err instanceof Error && err.name === 'AbortError';
    res.status(isAbort ? 504 : 502).json({
      ok: false,
      status: isAbort ? 504 : 502,
      error: isAbort
        ? 'Provider request timed out before streaming began.'
        : 'Failed to connect to the configured provider Base URL.',
    });
    return;
  }

  if (!upstream.ok) {
    clearTimeout(timeout);
    const errMsg = await parseUpstreamErrorText(upstream);
    res.status(upstream.status).json({
      ok: false,
      status: upstream.status,
      error: errMsg,
    });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  try {
    const reader = upstream.body?.getReader();
    if (!reader) {
      writeSse(res, { type: 'error', status: 502, message: 'Provider response did not include a readable stream.' });
      res.end();
      return;
    }
    const decoder = new TextDecoder();
    let buffer = '';
    let emitted = false;

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      clearTimeout(timeout);
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || !trimmed.startsWith('data:')) continue;
        const dataStr = trimmed.slice(5).trim();
        if (dataStr === '[DONE]') {
          continue;
        }
        try {
          const parsed = JSON.parse(dataStr) as {
            choices?: Array<{ delta?: { content?: string }; text?: string }>;
            error?: { message?: string };
          };
          if (parsed.error?.message) {
            writeSse(res, { type: 'error', status: 502, message: parsed.error.message });
            res.end();
            return;
          }
          const deltaText = parsed.choices?.[0]?.delta?.content ?? parsed.choices?.[0]?.text ?? '';
          if (typeof deltaText === 'string' && deltaText.length > 0) {
            emitted = true;
            writeSse(res, { type: 'delta', text: deltaText });
          }
        } catch {
          // ignore malformed keepalive chunk
        }
      }
    }

    if (!emitted) {
      writeSse(res, {
        type: 'error',
        status: 502,
        message: 'Provider finished streaming without returning text content.',
      });
    } else {
      writeSse(res, { type: 'done', model });
    }
  } catch (err) {
    if (!res.writableEnded) {
      const isAbort = err instanceof Error && err.name === 'AbortError';
      writeSse(res, {
        type: 'error',
        status: isAbort ? 504 : 502,
        message: isAbort ? 'Stream timed out.' : 'Stream interrupted while reading from provider.',
      });
    }
  } finally {
    clearTimeout(timeout);
    if (!res.writableEnded) res.end();
  }
});

async function startServer(): Promise<void> {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const fallbackDist = fs.existsSync(distDir) ? distDir : __dirname;
    app.use(express.static(fallbackDist));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(fallbackDist, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AI Relay Hub server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
