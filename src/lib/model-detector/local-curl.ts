import {
  buildDirectRequestSpec,
  extractTextFromProviderJson,
  type DetectorProtocol,
} from './direct-client';

export type ShellPlatform = 'posix' | 'powershell';

function escapePosixSingleQuote(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

function escapePowerShellSingleQuote(value: string): string {
  return `'${value.replace(/'/g, `''`)}'`;
}

/**
 * Generates a key-free local command (reads $API_KEY / $env:API_KEY from environment).
 * - POSIX (macOS/Linux): uses `base64 | tr -d '\n'` (macOS BSD base64 compatible, NO `-w 0`)
 *   and appends `-w '\n__HTTP_STATUS__:%{http_code}'` with NO `-L` (redirects disabled).
 * - PowerShell (Windows): uses `-MaximumRedirection 0` and outputs the same tagged envelope.
 */
export function buildLocalCurlCommand(params: {
  platform: ShellPlatform;
  protocol: DetectorProtocol;
  endpoint: string;
  model: string;
  prompt: string;
  currentOrigin?: string;
}): string {
  const spec = buildDirectRequestSpec({
    protocol: params.protocol,
    endpoint: params.endpoint,
    apiKey: '__PLACEHOLDER__',
    model: params.model,
    prompt: params.prompt,
    currentOrigin: params.currentOrigin,
  });

  if (params.platform === 'powershell') {
    const authHeaderLine = params.protocol === 'anthropic_messages'
      ? `  'x-api-key' = $env:API_KEY; 'anthropic-version' = '2023-06-01'`
      : params.protocol === 'gemini_generate'
        ? `  'x-goog-api-key' = $env:API_KEY`
        : `  'Authorization' = "Bearer $($env:API_KEY)"`;
    return [
      `$body = ${escapePowerShellSingleQuote(spec.body)}`,
      `$resp = Invoke-WebRequest -Method Post -Uri ${escapePowerShellSingleQuote(spec.url)} -MaximumRedirection 0 -ContentType 'application/json' -Headers @{ ${authHeaderLine} } -Body $body -SkipHttpErrorCheck`,
      `$b64 = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($resp.Content))`,
      `Write-Output ("__B64__:" + $b64)`,
      `Write-Output ("__HTTP_STATUS__:" + [int]$resp.StatusCode)`,
    ].join('; ');
  }

  // POSIX bash/zsh (macOS & Linux)
  const headerFlags: string[] = ['-H', escapePosixSingleQuote('content-type: application/json')];
  if (params.protocol === 'anthropic_messages') {
    headerFlags.push('-H', `"x-api-key: $API_KEY"`, '-H', escapePosixSingleQuote('anthropic-version: 2023-06-01'));
  } else if (params.protocol === 'gemini_generate') {
    headerFlags.push('-H', `"x-goog-api-key: $API_KEY"`);
  } else {
    headerFlags.push('-H', `"authorization: Bearer $API_KEY"`);
  }

  return [
    `aiplans_resp=$(curl -sS --max-time 90 -w '\\n__HTTP_STATUS__:%{http_code}'`,
    `-X POST ${escapePosixSingleQuote(spec.url)}`,
    ...headerFlags,
    `--data-raw ${escapePosixSingleQuote(spec.body)})`,
    `&& aiplans_http_status=$(printf '%s' "$aiplans_resp" | tail -n 1 | sed 's/^__HTTP_STATUS__://')`,
    `&& aiplans_body=$(printf '%s' "$aiplans_resp" | sed '$d')`,
    `&& printf '__B64__:%s\\n__HTTP_STATUS__:%s\\n' "$(printf '%s' "$aiplans_body" | base64 | tr -d '\\n')" "$aiplans_http_status"`,
  ].join(' ');
}

export type UnpackedLocalCurl =
  | {
    ok: true;
    httpStatus: number;
    text: string;
    finishReason?: string;
  }
  | {
    ok: false;
    httpStatus: number | null;
    reason: string;
  };

function decodeBase64Utf8(b64: string): string {
  const cleaned = b64.replace(/\s+/g, '');
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(cleaned, 'base64').toString('utf8');
  }
  const bin = atob(cleaned);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

export function unpackLocalCurlOutput(rawOutput: string, protocol: DetectorProtocol): UnpackedLocalCurl {
  const statusMatch = rawOutput.match(/__HTTP_STATUS__:(\d{3})/);
  const b64Match = rawOutput.match(/__B64__:([A-Za-z0-9+/=]+)/);
  const httpStatus = statusMatch ? Number(statusMatch[1]) : null;

  if (httpStatus !== null && (httpStatus < 200 || httpStatus >= 300)) {
    return { ok: false, httpStatus, reason: `Upstream returned HTTP ${httpStatus}` };
  }
  if (!b64Match) {
    return { ok: false, httpStatus, reason: 'Missing __B64__ payload marker in pasted output' };
  }

  let bodyText: string;
  try {
    bodyText = decodeBase64Utf8(b64Match[1]);
  } catch {
    return { ok: false, httpStatus, reason: 'Invalid base64 payload' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(bodyText);
  } catch {
    return { ok: false, httpStatus, reason: 'Response body is not valid JSON' };
  }

  const extracted = extractTextFromProviderJson(protocol, parsed);
  if (!extracted) {
    return { ok: false, httpStatus, reason: 'Unable to extract assistant text for selected protocol' };
  }

  return { ok: true, httpStatus: httpStatus ?? 200, text: extracted.text, finishReason: extracted.finishReason };
}

export type CrossExitComparison = {
  exitAStatus: string;
  exitBStatus: string;
  divergent: boolean;
  summary: string;
};

export function compareCrossExitOutcomes(exitAStatus: string, exitBStatus: string): CrossExitComparison {
  const divergent = exitAStatus !== exitBStatus;
  return {
    exitAStatus,
    exitBStatus,
    divergent,
    summary: divergent
      ? `Exit A (${exitAStatus}) diverged from Exit B (${exitBStatus})`
      : `Both exits produced identical status (${exitAStatus})`,
  };
}
