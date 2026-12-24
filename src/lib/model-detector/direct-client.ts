export type DetectorProtocol =
  | 'openai_chat'
  | 'openai_responses'
  | 'anthropic_messages'
  | 'gemini_generate';

export const DEFAULT_DETECTOR_MAX_TOKENS = 4096;

const BLOCKED_SELF_HOSTS = new Set(['aiplans.dev', 'www.aiplans.dev']);

/**
 * Validates a target endpoint URL and blocks self-origin targets (preventing
 * accidental key transmission to aiplans.dev or the current page origin).
 */
export function validateTargetEndpoint(rawUrl: string, currentOrigin?: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new RangeError('Invalid endpoint URL');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new RangeError('Endpoint must use http:// or https://');
  }
  if (parsed.username || parsed.password) {
    throw new RangeError('Endpoint URL must not embed credentials');
  }
  const hostLower = parsed.hostname.toLowerCase();
  if (BLOCKED_SELF_HOSTS.has(hostLower)) {
    throw new RangeError('Endpoint cannot point to aiplans.dev');
  }
  if (currentOrigin) {
    try {
      const cur = new URL(currentOrigin);
      if (cur.origin === parsed.origin) {
        throw new RangeError('Endpoint cannot point to the current site origin');
      }
    } catch (err) {
      if (err instanceof RangeError) throw err;
    }
  }
  return parsed;
}

export function validateModelIdentifier(model: string): string {
  const trimmed = model.trim();
  if (!trimmed || trimmed.length > 160 || !/^[a-zA-Z0-9._:/-]+$/.test(trimmed)) {
    throw new RangeError('Invalid model identifier');
  }
  return trimmed;
}

export type DirectRequestSpec = {
  url: string;
  targetOrigin: string;
  headers: Record<string, string>;
  body: string;
};

export function buildDirectRequestSpec(params: {
  protocol: DetectorProtocol;
  endpoint: string;
  apiKey: string;
  model: string;
  prompt: string;
  maxTokens?: number;
  currentOrigin?: string;
}): DirectRequestSpec {
  const parsed = validateTargetEndpoint(params.endpoint, params.currentOrigin);
  const model = validateModelIdentifier(params.model);
  const maxTokens = Math.max(DEFAULT_DETECTOR_MAX_TOKENS, params.maxTokens ?? DEFAULT_DETECTOR_MAX_TOKENS);
  const base = parsed.href.replace(/\/+$/, '');

  if (params.protocol === 'anthropic_messages') {
    const url = base.endsWith('/messages') ? base : `${base}/messages`;
    return {
      url,
      targetOrigin: parsed.origin,
      headers: {
        'content-type': 'application/json',
        'x-api-key': params.apiKey,
        'anthropic-version': '2023-06-01',
        // Required by Anthropic API for direct browser CORS requests
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({
        model,
        max_tokens: maxTokens,
        temperature: 0.7,
        messages: [{ role: 'user', content: params.prompt }],
      }),
    };
  }

  if (params.protocol === 'gemini_generate') {
    const url = base.includes(':generateContent')
      ? base
      : `${base}/models/${encodeURIComponent(model)}:generateContent`;
    return {
      url,
      targetOrigin: parsed.origin,
      headers: {
        'content-type': 'application/json',
        'x-goog-api-key': params.apiKey,
      },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: params.prompt }] }],
        generationConfig: { maxOutputTokens: maxTokens, temperature: 0.7 },
      }),
    };
  }

  if (params.protocol === 'openai_responses') {
    const url = base.endsWith('/responses') ? base : `${base}/responses`;
    return {
      url,
      targetOrigin: parsed.origin,
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${params.apiKey}`,
      },
      body: JSON.stringify({
        model,
        max_output_tokens: maxTokens,
        temperature: 0.7,
        input: params.prompt,
      }),
    };
  }

  // Default: openai_chat
  const url = base.endsWith('/chat/completions') ? base : `${base}/chat/completions`;
  return {
    url,
    targetOrigin: parsed.origin,
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${params.apiKey}`,
    },
    body: JSON.stringify({
      model,
      max_tokens: maxTokens,
      temperature: 0.7,
      messages: [{ role: 'user', content: params.prompt }],
    }),
  };
}

export type DirectCallResult =
  | {
    ok: true;
    httpStatus: number;
    text: string;
    finishReason?: string;
    latencyMs: number;
  }
  | {
    ok: false;
    kind: 'network_or_cors' | 'http_error' | 'parse_error';
    httpStatus?: number;
    message: string;
    latencyMs: number;
  };

export function extractTextFromProviderJson(protocol: DetectorProtocol, payload: unknown): { text: string; finishReason?: string } | null {
  if (!payload || typeof payload !== 'object') return null;
  const obj = payload as Record<string, unknown>;

  if (protocol === 'anthropic_messages') {
    const content = obj.content;
    if (!Array.isArray(content)) return null;
    const textParts = content
      .filter((b): b is { type: string; text: string } => typeof b === 'object' && b !== null && (b as Record<string, unknown>).type === 'text' && typeof (b as Record<string, unknown>).text === 'string')
      .map((b) => b.text);
    const stopReason = typeof obj.stop_reason === 'string' ? obj.stop_reason : undefined;
    return { text: textParts.join('\n'), finishReason: stopReason };
  }

  if (protocol === 'gemini_generate') {
    const candidates = obj.candidates;
    if (!Array.isArray(candidates) || candidates.length === 0) return null;
    const first = candidates[0] as Record<string, unknown>;
    const content = first.content as Record<string, unknown> | undefined;
    const parts = Array.isArray(content?.parts) ? content.parts : [];
    const textParts = parts
      .filter((p): p is { text: string } => typeof p === 'object' && p !== null && typeof (p as Record<string, unknown>).text === 'string')
      .map((p) => p.text);
    const finishReason = typeof first.finishReason === 'string' ? first.finishReason.toLowerCase() : undefined;
    return { text: textParts.join('\n'), finishReason };
  }

  if (protocol === 'openai_responses') {
    const status = typeof obj.status === 'string' ? obj.status : undefined;
    const incompleteDetails = obj.incomplete_details && typeof obj.incomplete_details === 'object'
      ? (obj.incomplete_details as Record<string, unknown>)
      : null;
    const incompleteReason = typeof incompleteDetails?.reason === 'string' ? incompleteDetails.reason : undefined;
    const finishReason = status === 'incomplete'
      ? (incompleteReason === 'max_output_tokens'
        ? 'max_tokens'
        : incompleteReason
          ? `incomplete:${incompleteReason}`
          : 'incomplete')
      : undefined;

    // OpenAI Responses API exposes top-level output_text or output[].content[].text
    if (typeof obj.output_text === 'string') {
      return { text: obj.output_text, finishReason };
    }
    const output = obj.output;
    if (!Array.isArray(output)) {
      // Reasoning models may exhaust max_output_tokens before emitting any visible output text.
      if (status === 'incomplete') return { text: '', finishReason };
      return null;
    }
    const chunks: string[] = [];
    for (const item of output) {
      if (!item || typeof item !== 'object') continue;
      const content = (item as Record<string, unknown>).content;
      if (!Array.isArray(content)) continue;
      for (const part of content) {
        if (part && typeof part === 'object' && typeof (part as Record<string, unknown>).text === 'string') {
          chunks.push((part as Record<string, unknown>).text as string);
        }
      }
    }
    if (chunks.length === 0) {
      if (status === 'incomplete') return { text: '', finishReason };
      return null;
    }
    return { text: chunks.join('\n'), finishReason };
  }

  const choices = obj.choices;
  if (!Array.isArray(choices) || choices.length === 0) return null;
  const first = choices[0] as Record<string, unknown>;
  const message = first.message as Record<string, unknown> | undefined;
  const content = typeof message?.content === 'string' ? message.content : '';
  const finishReason = typeof first.finish_reason === 'string' ? first.finish_reason : undefined;
  return { text: content, finishReason };
}

/**
 * Executes a direct browser fetch with strict security flags:
 * - redirect: 'error' (never follow 302 with credentials)
 * - credentials: 'omit'
 * - referrerPolicy: 'no-referrer'
 */
export async function executeDirectProbe(params: {
  protocol: DetectorProtocol;
  endpoint: string;
  apiKey: string;
  model: string;
  prompt: string;
  currentOrigin?: string;
  signal?: AbortSignal;
  fetcher?: typeof fetch;
}): Promise<DirectCallResult> {
  const spec = buildDirectRequestSpec(params);
  const fn = params.fetcher ?? fetch;
  const start = Date.now();
  try {
    const resp = await fn(spec.url, {
      method: 'POST',
      mode: 'cors',
      credentials: 'omit',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
      signal: params.signal,
      headers: spec.headers,
      body: spec.body,
    });
    const latencyMs = Date.now() - start;
    if (!resp.ok) {
      return { ok: false, kind: 'http_error', httpStatus: resp.status, message: `HTTP ${resp.status}`, latencyMs };
    }
    const json = (await resp.json()) as unknown;
    const extracted = extractTextFromProviderJson(params.protocol, json);
    if (!extracted) {
      return { ok: false, kind: 'parse_error', httpStatus: resp.status, message: 'Unable to parse model text from response JSON', latencyMs };
    }
    return { ok: true, httpStatus: resp.status, text: extracted.text, finishReason: extracted.finishReason, latencyMs };
  } catch (err) {
    const latencyMs = Date.now() - start;
    return {
      ok: false,
      kind: 'network_or_cors',
      message: err instanceof Error ? err.message : 'Network or CORS error',
      latencyMs,
    };
  }
}
