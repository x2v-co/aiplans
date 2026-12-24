import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  collectAndScoreTargets,
  validateBlindCollectConfig,
  type BlindCollectTarget,
  type DualEngineScorerFn,
} from './model-detector-blind-collect';
import { generateCsp7Probe, verifyCsp7Response } from '../src/lib/model-detector/csp-probe';

test('Codex PR #532 P2-1 & R2 P2: --dry-run rejects [{}] and trims targetId before deduplicating', () => {
  assert.throws(() => validateBlindCollectConfig([{}]), TypeError);

  const base = {
    protocol: 'openai_responses',
    endpoint: 'https://api.example.com/v1',
    apiKeyEnv: 'TEST_KEY',
    claimedModel: 'gpt-6.3-astra',
    cohort: 'in_library_genuine',
    stratumClient: 'direct',
    roundsPerSample: 3,
    samples: 1,
  };
  // Trimmed duplicate targetId MUST be rejected immediately
  assert.throws(
    () => validateBlindCollectConfig([{ ...base, targetId: 'dup' }, { ...base, targetId: ' dup ' }]),
    /duplicated/,
  );

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aiplans-blind-dry-'));
  try {
    const badCfg = path.join(tmp, 'bad.json');
    fs.writeFileSync(badCfg, '[{}]');
    assert.throws(
      () => execFileSync('npx', ['tsx', 'scripts/model-detector-blind-collect.ts', '--config', badCfg, '--dry-run'], {
        cwd: process.cwd(),
        stdio: 'pipe',
      }),
    );
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('Codex PR #532 R2 P1 & P2: requires explicit scorer, records null cost when unpriced, and passes E2E into model-detector-eval.ts', async () => {
  const seq300 = Array.from({ length: 300 }, (_, i) => (i % 355) + 1).join(', ');
  const mockResponsesFetch = (async () => new Response(
    JSON.stringify({ status: 'completed', output_text: seq300 }),
    { status: 200, headers: { 'content-type': 'application/json' } },
  )) as typeof fetch;

  // Intentionally omit token prices -> estimatedCostUsd MUST be null (never 0)
  const targets: BlindCollectTarget[] = validateBlindCollectConfig([
    {
      targetId: 't-genuine',
      protocol: 'openai_responses',
      endpoint: 'https://api.example.com/v1',
      apiKeyEnv: 'TEST_KEY',
      claimedModel: 'gpt-6.3-astra',
      cohort: 'in_library_genuine',
      stratumClient: 'direct',
      roundsPerSample: 3,
      samples: 2,
    },
  ]);

  const explicitScorer: DualEngineScorerFn = ({ target, validRounds }) => ({
    indexedModels: new Set([target.claimedModel]),
    dubias: {
      engine: 'dubias',
      status: 'attributed',
      validRoundCount: validRounds,
      topCandidates: [{ modelId: target.claimedModel, probability: 0.9 }],
      attributedModel: target.claimedModel,
      reason: 'mock matched',
    },
    modeltrace: {
      engine: 'modeltrace',
      status: 'attributed',
      validRoundCount: validRounds,
      topCandidates: [{ modelId: target.claimedModel, probability: 0.88 }],
      attributedModel: target.claimedModel,
      reason: 'mock matched',
    },
  });

  const { evalRecords, rawSequences } = await collectAndScoreTargets({
    targets,
    env: { TEST_KEY: 'sk-synthetic' },
    fetcher: mockResponsesFetch,
    scorer: explicitScorer,
  });

  assert.equal(evalRecords.length, 2);
  assert.equal(evalRecords[0].verdict, 'match');
  assert.equal(evalRecords[0].estimatedCostUsd, null);
  assert.equal(rawSequences[0].integerSequences[0].length, 300);

  // Feed collected JSONL directly into scripts/model-detector-eval.ts
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aiplans-blind-e2e-'));
  try {
    const jsonlPath = path.join(tmp, 'eval.jsonl');
    fs.writeFileSync(jsonlPath, `${evalRecords.map((r) => JSON.stringify(r)).join('\n')}\n`);
    const out = execFileSync(
      'npx',
      ['tsx', 'scripts/model-detector-eval.ts', '--input', jsonlPath, '--mode', 'pilot'],
      { cwd: process.cwd(), encoding: 'utf8' },
    );
    const parsed = JSON.parse(out) as {
      strataCount: number;
      summaries: { releaseApproved: boolean; costSummary: { costKnownSampleCount: number; meanCostUsd: number | null } }[];
    };
    assert.equal(parsed.strataCount, 1);
    assert.equal(parsed.summaries[0].releaseApproved, false);
    assert.equal(parsed.summaries[0].costSummary.costKnownSampleCount, 0);
    assert.equal(parsed.summaries[0].costSummary.meanCostUsd, null);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('Codex PR #532 R2 P2: empty Responses content_filter is classified as upstream_error, NOT truncated', () => {
  const probe = generateCsp7Probe('0'.repeat(64), 'en');
  const res = verifyCsp7Response(probe, '', { finishReason: 'incomplete:content_filter' });
  assert.equal(res.status, 'upstream_error');
});
