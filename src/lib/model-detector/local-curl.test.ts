import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import test from 'node:test';
import { buildDirectRequestSpec, validateTargetEndpoint } from './direct-client';
import { buildLocalCurlCommand, compareCrossExitOutcomes, unpackLocalCurlOutput } from './local-curl';
import { buildWhitelistedReportExport } from './report-export';

test('validateTargetEndpoint blocks aiplans.dev, current origin, embedded credentials, and non-HTTP schemes', () => {
  assert.throws(() => validateTargetEndpoint('https://aiplans.dev/v1'), /aiplans\.dev/);
  assert.throws(() => validateTargetEndpoint('https://www.aiplans.dev/api'), /aiplans\.dev/);
  assert.throws(() => validateTargetEndpoint('https://my-host.test/v1', 'https://my-host.test'), /current site origin/);
  assert.throws(() => validateTargetEndpoint('https://user:pass@api.example.com/v1'), /credentials/);
  assert.throws(() => validateTargetEndpoint('javascript:alert(1)'), /http/);
});

test('Anthropic direct spec includes anthropic-dangerous-direct-browser-access and max_tokens >= 4096', () => {
  const spec = buildDirectRequestSpec({
    protocol: 'anthropic_messages',
    endpoint: 'https://api.anthropic.com/v1',
    apiKey: 'sk-ant-test',
    model: 'claude-opus-5.5',
    prompt: 'hello',
  });
  assert.equal(spec.headers['anthropic-dangerous-direct-browser-access'], 'true');
  assert.equal(spec.targetOrigin, 'https://api.anthropic.com');
  const body = JSON.parse(spec.body) as { max_tokens: number };
  assert.ok(body.max_tokens >= 4096);
});

test('local curl command uses macOS-safe base64, no -L redirect, env var API key, and HTTP status tag', () => {
  const posix = buildLocalCurlCommand({
    platform: 'posix',
    protocol: 'openai_chat',
    endpoint: 'https://api.example.com/v1',
    model: 'gpt-6.3-astra',
    prompt: `test's prompt`,
  });
  assert.ok(posix.includes("base64 | tr -d '\\n'"));
  assert.ok(!posix.includes('base64 -w'));
  assert.ok(!posix.includes(' -L '));
  assert.ok(posix.includes('__HTTP_STATUS__:%{http_code}'));
  assert.ok(posix.includes('$API_KEY'));
  assert.ok(!posix.includes('__PLACEHOLDER__'));

  const ps = buildLocalCurlCommand({
    platform: 'powershell',
    protocol: 'anthropic_messages',
    endpoint: 'https://api.anthropic.com/v1',
    model: 'claude-opus-5.5',
    prompt: 'hello',
  });
  assert.ok(ps.includes('-MaximumRedirection 0'));
  assert.ok(ps.includes('$env:API_KEY'));

  // OpenAI Responses API protocol spec & unpacking
  const respSpec = buildDirectRequestSpec({
    protocol: 'openai_responses',
    endpoint: 'https://api.openai.com/v1',
    apiKey: 'sk-test',
    model: 'gpt-6.3-astra',
    prompt: 'hello',
  });
  assert.equal(respSpec.url, 'https://api.openai.com/v1/responses');
  const respPayload = Buffer.from(JSON.stringify({
    status: 'completed',
    output_text: '["x","y"]',
  })).toString('base64');
  const unpackedResp = unpackLocalCurlOutput(`__B64__:${respPayload}\n__HTTP_STATUS__:200\n`, 'openai_responses');
  assert.equal(unpackedResp.ok, true);
  if (unpackedResp.ok) assert.equal(unpackedResp.text, '["x","y"]');

  // Codex PR #532 P2-2: Responses API incomplete_details.reason handling (including 0 visible output on max_output_tokens)
  const emptyMaxTok = Buffer.from(JSON.stringify({
    status: 'incomplete',
    incomplete_details: { reason: 'max_output_tokens' },
    output: [],
  })).toString('base64');
  const unpackedEmpty = unpackLocalCurlOutput(`__B64__:${emptyMaxTok}\n__HTTP_STATUS__:200\n`, 'openai_responses');
  assert.equal(unpackedEmpty.ok, true);
  if (unpackedEmpty.ok) {
    assert.equal(unpackedEmpty.text, '');
    assert.equal(unpackedEmpty.finishReason, 'max_tokens');
  }

  const contentFilter = Buffer.from(JSON.stringify({
    status: 'incomplete',
    incomplete_details: { reason: 'content_filter' },
    output_text: 'partial',
  })).toString('base64');
  const unpackedFilter = unpackLocalCurlOutput(`__B64__:${contentFilter}\n__HTTP_STATUS__:200\n`, 'openai_responses');
  assert.equal(unpackedFilter.ok, true);
  if (unpackedFilter.ok) {
    assert.equal(unpackedFilter.finishReason, 'incomplete:content_filter');
  }
});

test('Codex PR #530 P1-1: generated POSIX command executes cleanly under BOTH zsh and bash without read-only status error', () => {
  const cmd = buildLocalCurlCommand({
    platform: 'posix',
    protocol: 'openai_chat',
    endpoint: 'https://api.example.com/v1',
    model: 'gpt-6.3-astra',
    prompt: `test's prompt`,
  });
  // Shadow curl with a shell function returning a valid synthetic HTTP 200 OpenAI JSON payload
  const sampleJson = JSON.stringify({ choices: [{ message: { content: '["a","b"]' }, finish_reason: 'stop' }] });
  const stub = `curl() { printf '%s\\n__HTTP_STATUS__:200' '${sampleJson}'; }; `;
  for (const shell of ['bash', 'zsh']) {
    const out = execFileSync(shell, ['-c', `${stub}${cmd}`], {
      env: { ...process.env, API_KEY: 'sk-synthetic' },
      encoding: 'utf8',
    });
    const unpacked = unpackLocalCurlOutput(out, 'openai_chat');
    assert.equal(unpacked.ok, true, `${shell} failed to produce unpackable output: ${out}`);
    if (unpacked.ok) {
      assert.equal(unpacked.httpStatus, 200);
      assert.equal(unpacked.text, '["a","b"]');
    }
  }
});

test('unpackLocalCurlOutput distinguishes HTTP 429/401 upstream errors from valid responses', () => {
  const err429 = unpackLocalCurlOutput('__B64__:e30=\n__HTTP_STATUS__:429\n', 'openai_chat');
  assert.equal(err429.ok, false);
  if (!err429.ok) assert.equal(err429.httpStatus, 429);

  const validPayload = Buffer.from(JSON.stringify({
    choices: [{ message: { content: '["a","b"]' }, finish_reason: 'stop' }],
  })).toString('base64');
  const ok = unpackLocalCurlOutput(`__B64__:${validPayload}\n__HTTP_STATUS__:200\n`, 'openai_chat');
  assert.equal(ok.ok, true);
  if (ok.ok) assert.equal(ok.text, '["a","b"]');

  assert.equal(compareCrossExitOutcomes('completed_valid', 'logic_mismatch').divergent, true);
});

test('buildWhitelistedReportExport strips any non-whitelisted sensitive fields', () => {
  const exported = buildWhitelistedReportExport({
    mode: 'direct',
    claimedModel: 'claude-opus-5.5',
    seed: '0'.repeat(64),
    csp7Status: 'completed_valid',
    latencyMs: 412.7,
    exportedAt: '2026-12-24T00:00:00Z',
  });
  assert.deepEqual(Object.keys(exported).sort(), [
    'claimedModel',
    'csp7Status',
    'exportedAt',
    'identityGateStatus',
    'latencyMs',
    'mode',
    'schemaVersion',
    'seed',
  ]);
  assert.equal(exported.latencyMs, 413);
});
