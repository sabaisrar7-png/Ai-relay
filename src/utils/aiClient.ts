import { EndpointConfig, ProviderId } from '../types';

export interface StreamChatMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
  providerName?: string;
}

export interface StreamChatResult {
  ok: boolean;
  text: string;
  model?: string;
  statusCode?: number;
  unconfigured?: boolean;
  error?: string;
}

export interface HealthResponse {
  ok: boolean;
  geminiConfigured: boolean;
  geminiModel: string;
}

export interface TestConnectionResponse {
  ok: boolean;
  status: number;
  latencyMs?: number;
  model?: string;
  message?: string;
  error?: string;
}

export async function fetchServerHealth(): Promise<HealthResponse> {
  try {
    const res = await fetch('/api/health');
    if (!res.ok) return { ok: false, geminiConfigured: false, geminiModel: 'gemini-helium' };
    return (await res.json()) as HealthResponse;
  } catch {
    return { ok: false, geminiConfigured: false, geminiModel: 'gemini-helium' };
  }
}

export async function testProviderConnection(
  providerId: ProviderId,
  endpoint?: EndpointConfig,
): Promise<TestConnectionResponse> {
  try {
    const res = await fetch('/api/test-connection', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ providerId, endpoint }),
    });
    const data = (await res.json()) as Partial<TestConnectionResponse>;
    return {
      ok: Boolean(res.ok && data.ok),
      status: typeof data.status === 'number' ? data.status : res.status,
      latencyMs: data.latencyMs,
      model: data.model,
      message: data.message,
      error: data.error || (!res.ok ? `Connection failed (${res.status})` : undefined),
    };
  } catch {
    return {
      ok: false,
      status: 0,
      error: 'Could not reach the studio server.',
    };
  }
}

export async function streamProviderReply(params: {
  providerId: ProviderId;
  messages: StreamChatMessage[];
  systemInstruction?: string;
  endpoint?: EndpointConfig;
  signal?: AbortSignal;
  onDelta: (chunk: string) => void;
}): Promise<StreamChatResult> {
  let response: Response;
  try {
    response = await fetch('/api/chat/stream', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        providerId: params.providerId,
        messages: params.messages,
        systemInstruction: params.systemInstruction,
        endpoint: params.endpoint,
      }),
      signal: params.signal,
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return { ok: false, text: '', error: 'Stopped.' };
    }
    return {
      ok: false,
      text: '',
      statusCode: 0,
      error: 'Network error while connecting to the server.',
    };
  }

  const contentType = response.headers.get('content-type') || '';
  if (!response.ok || !contentType.includes('text/event-stream')) {
    try {
      const errJson = (await response.json()) as {
        error?: string;
        status?: number;
        unconfigured?: boolean;
      };
      return {
        ok: false,
        text: '',
        statusCode: errJson.status ?? response.status,
        unconfigured: Boolean(errJson.unconfigured),
        error: errJson.error || `Request failed (${response.status}).`,
      };
    } catch {
      return {
        ok: false,
        text: '',
        statusCode: response.status,
        error: `Request failed (${response.status}).`,
      };
    }
  }

  const reader = response.body?.getReader();
  if (!reader) {
    return { ok: false, text: '', statusCode: 502, error: 'Empty stream response.' };
  }

  const decoder = new TextDecoder();
  let buffer = '';
  let fullText = '';
  let model: string | undefined;

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) continue;
        const raw = trimmed.slice(5).trim();
        if (!raw) continue;
        try {
          const event = JSON.parse(raw) as {
            type?: string;
            text?: string;
            model?: string;
            status?: number;
            message?: string;
          };
          if (event.type === 'delta' && typeof event.text === 'string') {
            fullText += event.text;
            params.onDelta(event.text);
          } else if (event.type === 'done') {
            model = event.model;
          } else if (event.type === 'error') {
            return {
              ok: false,
              text: fullText,
              statusCode: event.status ?? 502,
              error: event.message || 'Provider returned an error.',
            };
          }
        } catch {
          // ignore keepalive chunks
        }
      }
    }
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return { ok: false, text: fullText, error: 'Stopped.' };
    }
    return {
      ok: false,
      text: fullText,
      statusCode: 502,
      error: 'Stream interrupted.',
    };
  }

  if (!fullText.trim()) {
    return { ok: false, text: '', statusCode: 502, error: 'Empty reply received.' };
  }

  return { ok: true, text: fullText, model };
}
