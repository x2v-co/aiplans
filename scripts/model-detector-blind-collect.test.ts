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
} from './model-detector-blind-collect';

test('Codex PR #532 P2-1: --dry-run shares strict config validation and rejects [{}]', () => {
  assert.throws(() => validateBlindCollectConfig([{}]), TypeError);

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

test('Codex PR #532 P1: end-to-end collect -> score -> EvalSampleRecord JSONL -> model-detector-eval.ts', async () => {
  const seq300 = Array.from({ length: 300 }, (_, i) => (i % 355) + 1).join(', ');
  const mockResponsesFetch = (async () => new Response(
    JSON.stringify({ status: 'completed', output_text: seq300 }),
    { status: 200, headers: { 'content-type': 'application/json' } },
  )) as typeof fetch;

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
      inputPricePerMTok: 10,
      outputPricePerMTok: 40,
    },
  ]);

  const { evalRecords, rawSequences } = await collectAndScoreTargets({
    targets,
    env: { TEST_KEY: 'sk-synthetic' },
    fetcher: mockResponsesFetch,
  });

  assert.equal(evalRecords.length, 2);
  assert.equal(rawSequences.length, 2);
  assert.equal(rawSequences[0].integerSequences.length, 3);
  assert.equal(rawSequences[0].integerSequences[0].length, 300);

  // Feed collected JSONL directly into scripts/model-detector-eval.ts and verify zero schema errors
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aiplans-blind-e2e-'));
  try {
    const jsonlPath = path.join(tmp, 'eval.jsonl');
    fs.writeFileSync(jsonlPath, `${evalRecords.map((r) => JSON.stringify(r)).join('\n')}\n`);
    const out = execFileSync(
      'npx',
      ['tsx', 'scripts/model-detector-eval.ts', '--input', jsonlPath, '--mode', 'pilot'],
      { cwd: process.cwd(), encoding: 'utf8' },
    );
    const parsed = JSON.parse(out) as { strataCount: number; summaries: { releaseApproved: boolean }[] };
    assert.equal(parsed.strataCount, 1);
    assert.equal(parsed.summaries[0].releaseApproved, false);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
